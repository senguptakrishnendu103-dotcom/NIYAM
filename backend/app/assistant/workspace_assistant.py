from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from datetime import date, datetime
from typing import Any

ASSISTANT_DISCLAIMER = (
    "Deterministic answer from saved NIYAM records and reviewed catalog entries. "
    "No generative model is called. This is not legal advice; a qualified person must review it."
)

_STATUS_LABELS = {
    "APPLICABLE": "Potential match",
    "NOT_APPLICABLE": "No match in this rule",
    "NEEDS_INFORMATION": "Needs facility details",
    "NEEDS_RESEARCH": "Needs source review",
}

_STOPWORDS = {
    "a", "about", "all", "an", "and", "any", "are", "as", "assessment", "assessments", "at",
    "be", "by", "can", "checklist", "compliance", "could", "current", "do", "does", "document",
    "documents", "evidence", "explain", "facilities", "facility", "for", "from", "gap", "gaps",
    "has", "have", "here", "how", "i", "in", "is", "it", "list", "me", "missing", "my", "need",
    "needed", "niyam", "of", "on", "or", "our", "overview", "pdf", "pdfs", "please", "preparation",
    "prepare", "progress", "regulatory", "requirement", "requirements", "review", "reviewed",
    "saved", "save", "should", "show", "status", "summarise", "summarize", "summary", "tell",
    "that", "the", "their", "there", "this", "to", "upload", "uploaded", "use", "using", "was",
    "we", "were", "what", "when", "where", "which", "who", "why", "will", "with", "workspace",
    "would", "you", "your",
}


def _text(value: object) -> str:
    return value.strip() if isinstance(value, str) else ""


def _title(requirement: Mapping[str, Any]) -> str:
    return _text(requirement.get("title")) or "Untitled requirement"


def _source(requirement: Mapping[str, Any]) -> Mapping[str, Any]:
    source = requirement.get("source")
    return source if isinstance(source, Mapping) else {}


def _requirement_citation(requirement: Mapping[str, Any]) -> dict[str, Any]:
    source = _source(requirement)
    last_verified_at = source.get("last_verified_at")
    if not isinstance(last_verified_at, (str, datetime)):
        last_verified_at = None
    return {
        "kind": "regulatory_requirement",
        "id": _text(requirement.get("requirement_id")) or None,
        "title": _title(requirement),
        "detail": _text(requirement.get("reason")) or None,
        "status": _text(requirement.get("status")) or None,
        "source_title": _text(source.get("title")) or None,
        "source_url": _text(source.get("url")) or None,
        "last_verified_at": last_verified_at,
    }


def _record_citation(
    *,
    record_id: str | None,
    title: str,
    detail: str,
    status: str | None = None,
) -> dict[str, Any]:
    return {
        "kind": "facility_record",
        "id": record_id,
        "title": title,
        "detail": detail,
        "status": status,
        "source_title": None,
        "source_url": None,
        "last_verified_at": None,
    }


def _add_citation(
    citations: list[dict[str, Any]],
    seen: set[tuple[object, object, object]],
    citation: dict[str, Any],
) -> None:
    key = (citation.get("kind"), citation.get("id"), citation.get("title"))
    if key in seen:
        return
    seen.add(key)
    citations.append(citation)


def _links_for(
    links: Sequence[Mapping[str, Any]],
    requirement_id: object,
    label: str,
) -> list[Mapping[str, Any]]:
    return [
        link
        for link in links
        if link.get("requirement_id") == requirement_id and link.get("evidence_label") == label
    ]


def _document_name(link: Mapping[str, Any], documents_by_id: Mapping[str, Mapping[str, Any]]) -> str:
    document_id = link.get("uploaded_document_id")
    document = documents_by_id.get(str(document_id)) if document_id is not None else None
    return _text(document.get("file_name")) if document else "linked PDF"


def _slot_states(
    applicable: Sequence[Mapping[str, Any]],
    links: Sequence[Mapping[str, Any]],
) -> tuple[int, int, list[tuple[Mapping[str, Any], str]], list[tuple[Mapping[str, Any], str, list[Mapping[str, Any]]]]]:
    total = 0
    reviewed = 0
    missing: list[tuple[Mapping[str, Any], str]] = []
    waiting: list[tuple[Mapping[str, Any], str, list[Mapping[str, Any]]]] = []
    for requirement in applicable:
        requirement_id = requirement.get("requirement_id")
        labels = requirement.get("required_supporting_documents")
        if not isinstance(labels, list):
            continue
        for label in labels:
            if not isinstance(label, str) or not label.strip():
                continue
            total += 1
            matching_links = _links_for(links, requirement_id, label)
            if not matching_links:
                missing.append((requirement, label))
            elif any(link.get("review_status") == "reviewed" for link in matching_links):
                reviewed += 1
            else:
                waiting.append((requirement, label, matching_links))
    return total, reviewed, missing, waiting


def _applicable(requirements: Sequence[Mapping[str, Any]]) -> list[Mapping[str, Any]]:
    return [
        requirement
        for requirement in requirements
        if requirement.get("status") == "APPLICABLE" and requirement.get("requirement_id")
    ]


def _needs_information(requirements: Sequence[Mapping[str, Any]]) -> list[Mapping[str, Any]]:
    return [
        requirement
        for requirement in requirements
        if requirement.get("status") == "NEEDS_INFORMATION" and requirement.get("requirement_id")
    ]


def _unreviewed(requirements: Sequence[Mapping[str, Any]]) -> list[Mapping[str, Any]]:
    return [requirement for requirement in requirements if requirement.get("status") == "NEEDS_RESEARCH"]


def _classify_intent(question: str) -> str:
    normalized = question.casefold()
    if any(
        keyword in normalized
        for keyword in ("expir", "renew", "lapse", "expiry date", "due date")
    ):
        return "expiring_evidence"
    if any(
        keyword in normalized
        for keyword in (
            "missing", "gap", "unlinked", "not linked", "no link", "evidence", "follow-up",
            "follow up", "pending",
        )
    ):
        return "missing_evidence"
    if any(
        keyword in normalized
        for keyword in (
            "prepar", "readiness", "ready for review", "checklist", "what documents",
            "which documents", "documents do i need", "documents are required",
            "documents required", "required documents", "what do i need", "evidence needed",
        )
    ):
        return "review_preparation"
    if any(keyword in normalized for keyword in ("assessment", "summar")):
        return "assessment_summary"
    return "requirement_search"


def _link_expiry_date(link: Mapping[str, Any]) -> date | None:
    value = link.get("expiry_date")
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if not isinstance(value, str):
        return None
    try:
        return date.fromisoformat(value[:10])
    except ValueError:
        return None


def _expiring_evidence_answer(
    requirements: Sequence[Mapping[str, Any]],
    links: Sequence[Mapping[str, Any]],
    documents_by_id: Mapping[str, Mapping[str, Any]],
    *,
    as_of: date | None = None,
) -> dict[str, Any]:
    today = as_of or date.today()
    unreviewed = _unreviewed(requirements)
    requirements_by_id = {
        str(requirement.get("requirement_id")): requirement
        for requirement in requirements
        if requirement.get("requirement_id")
    }
    citations: list[dict[str, Any]] = []
    seen: set[tuple[object, object, object]] = set()
    lines: list[str] = []

    dated: list[tuple[int, Mapping[str, Any], date]] = []
    undated = 0
    for link in links:
        expiry = _link_expiry_date(link)
        if expiry is None:
            undated += 1
            continue
        dated.append(((expiry - today).days, link, expiry))

    if not dated:
        lines.append(
            "No saved evidence links have a recorded expiry date, so I cannot identify expired "
            "or expiring evidence."
        )
        if links:
            lines.append(f"{len(links)} linked evidence record(s) have no expiry date recorded.")
        if unreviewed:
            lines.append(
                f"{len(unreviewed)} catalog item(s) are still awaiting authorised review and are "
                "excluded from this answer."
            )
        lines.append(
            "Recorded expiry dates are facility planning metadata and do not establish legal compliance."
        )
        return {
            "intent": "expiring_evidence",
            "answer": "\n".join(lines),
            "citations": [],
            "disclaimer": ASSISTANT_DISCLAIMER,
        }

    dated.sort(key=lambda item: (item[0], _document_name(item[1], documents_by_id).casefold()))
    expired = [item for item in dated if item[0] < 0]
    due_today = [item for item in dated if item[0] == 0]
    soon = [item for item in dated if 0 < item[0] <= 30]
    later = [item for item in dated if item[0] > 30]

    def requirement_for(link: Mapping[str, Any]) -> Mapping[str, Any] | None:
        requirement_id = link.get("requirement_id")
        if requirement_id is None:
            return None
        return requirements_by_id.get(str(requirement_id))

    def describe(days: int, link: Mapping[str, Any], expiry: date) -> str:
        requirement = requirement_for(link)
        requirement_title = (
            _title(requirement)
            if requirement is not None
            else _text(link.get("requirement_id")) or "Unknown requirement"
        )
        label = _text(link.get("evidence_label")) or "Unspecified evidence"
        document_name = _document_name(link, documents_by_id)
        review_status = _text(link.get("review_status"))
        review_label = {
            "reviewed": "reviewed by facility",
            "pending_review": "awaiting facility review",
            "needs_follow_up": "needs follow-up",
        }.get(review_status, review_status or "status unknown")
        if days < 0:
            timing = f"expired {expiry.isoformat()} ({abs(days)} day(s) ago)"
        elif days == 0:
            timing = f"expires today ({expiry.isoformat()})"
        else:
            timing = f"expires {expiry.isoformat()} (in {days} day(s))"
        return f"- {requirement_title} — {label}: {document_name}; {timing}; {review_label}"

    def cite(days: int, link: Mapping[str, Any], expiry: date) -> None:
        requirement = requirement_for(link)
        if requirement is not None and requirement.get("status") != "NEEDS_RESEARCH":
            _add_citation(citations, seen, _requirement_citation(requirement))
        label = _text(link.get("evidence_label")) or "Unspecified evidence"
        document_name = _document_name(link, documents_by_id)
        review_status = _text(link.get("review_status")) or None
        timing = (
            f"expired {expiry.isoformat()}"
            if days < 0
            else f"expires {expiry.isoformat()}"
        )
        record_id = _text(link.get("id")) or None
        _add_citation(
            citations,
            seen,
            _record_citation(
                record_id=record_id,
                title=f"{document_name} — {label}",
                detail=f"{timing}; requirement {_text(link.get('requirement_id')) or 'unknown'}",
                status=review_status,
            ),
        )

    lines.append(
        f"{len(dated)} linked evidence item(s) have a recorded expiry date. Recorded expiry dates "
        "are facility planning metadata, not verified legal expiry dates."
    )

    def add_group(heading: str, group: list[tuple[int, Mapping[str, Any], date]]) -> None:
        if not group:
            return
        lines.append(heading)
        for days, link, expiry in group:
            lines.append(describe(days, link, expiry))
            cite(days, link, expiry)

    add_group("Expired:", expired)
    add_group("Expires today:", due_today)
    add_group("Expiring within 30 days:", soon)
    add_group("Later expiry dates:", later)

    if not expired and not due_today and not soon:
        lines.append("No linked evidence is recorded as expired or expiring within 30 days.")
    if undated:
        lines.append(f"{undated} linked evidence record(s) have no recorded expiry date.")
    if unreviewed:
        lines.append(
            f"{len(unreviewed)} catalog item(s) are still awaiting authorised review and are "
            "excluded from this answer."
        )
    lines.append(
        "This list does not establish compliance; a qualified person must verify the evidence."
    )
    return {
        "intent": "expiring_evidence",
        "answer": "\n".join(lines),
        "citations": citations,
        "disclaimer": ASSISTANT_DISCLAIMER,
    }


def _missing_evidence_answer(
    requirements: Sequence[Mapping[str, Any]],
    links: Sequence[Mapping[str, Any]],
    documents_by_id: Mapping[str, Mapping[str, Any]],
) -> dict[str, Any]:
    applicable = _applicable(requirements)
    needs_information = _needs_information(requirements)
    unreviewed = _unreviewed(requirements)
    citations: list[dict[str, Any]] = []
    seen: set[tuple[object, object, object]] = set()
    lines: list[str] = []

    if not applicable:
        lines.append(
            "No approved rule result currently matches this facility, so I cannot identify "
            "specific evidence gaps from the reviewed catalog."
        )
        if needs_information:
            lines.append("Some reviewed rules need more facility details first:")
            for requirement in needs_information:
                reason = _text(requirement.get("reason")) or "More facility details are required."
                lines.append(f"- {_title(requirement)}: {reason}")
                _add_citation(citations, seen, _requirement_citation(requirement))
        if unreviewed:
            lines.append(
                f"{len(unreviewed)} catalog item(s) are still awaiting authorised review and are "
                "excluded from this answer."
            )
        lines.append("This does not mean the facility has no regulatory obligations.")
        return {
            "intent": "missing_evidence",
            "answer": "\n".join(lines),
            "citations": citations,
            "disclaimer": ASSISTANT_DISCLAIMER,
        }

    total, reviewed_count, missing, waiting = _slot_states(applicable, links)
    for requirement in applicable:
        _add_citation(citations, seen, _requirement_citation(requirement))

    lines.append(
        f"Evidence coverage: {reviewed_count} of {total} supporting-document slot(s) are marked "
        "reviewed by your facility team."
    )
    if total == 0:
        lines.append("The matching requirements list no supporting documents in the reviewed catalog.")
    if missing:
        lines.append("Missing a linked PDF:")
        for requirement, label in missing:
            lines.append(f"- {_title(requirement)} — {label}")
    if waiting:
        lines.append("Linked but not yet marked reviewed:")
        for requirement, label, matching_links in waiting:
            link_parts = []
            for link in matching_links:
                link_status = _text(link.get("review_status"))
                status_label = {
                    "pending_review": "awaiting facility review",
                    "needs_follow_up": "needs follow-up",
                }.get(link_status, link_status or "status unknown")
                link_parts.append(f"{_document_name(link, documents_by_id)} ({status_label})")
            lines.append(f"- {_title(requirement)} — {label}: {', '.join(link_parts)}")
    if not missing and not waiting and total > 0:
        lines.append(
            "Every listed supporting-document slot has at least one linked PDF marked reviewed. "
            "Facility review is not a legal compliance determination."
        )
    elif missing or waiting:
        lines.append(
            "Linking or marking a PDF reviewed does not establish legal compliance; a qualified "
            "person must verify the evidence."
        )
    if needs_information:
        lines.append(
            f"{len(needs_information)} reviewed rule result(s) also need more facility details "
            "before evidence can be identified:"
        )
        for requirement in needs_information:
            reason = _text(requirement.get("reason")) or "More facility details are required."
            lines.append(f"- {_title(requirement)}: {reason}")
            _add_citation(citations, seen, _requirement_citation(requirement))
    if unreviewed:
        lines.append(
            f"{len(unreviewed)} catalog item(s) are still awaiting authorised review and are "
            "excluded from this answer."
        )
    return {
        "intent": "missing_evidence",
        "answer": "\n".join(lines),
        "citations": citations,
        "disclaimer": ASSISTANT_DISCLAIMER,
    }


def _review_preparation_answer(
    requirements: Sequence[Mapping[str, Any]],
    links: Sequence[Mapping[str, Any]],
    documents: Sequence[Mapping[str, Any]],
) -> dict[str, Any]:
    applicable = _applicable(requirements)
    needs_information = _needs_information(requirements)
    unreviewed = _unreviewed(requirements)
    citations: list[dict[str, Any]] = []
    seen: set[tuple[object, object, object]] = set()
    lines: list[str] = []

    if applicable:
        lines.append(f"{len(applicable)} reviewed rule result(s) currently match this facility:")
        for requirement in applicable:
            labels = requirement.get("required_supporting_documents")
            clean_labels = [
                label.strip() for label in labels if isinstance(label, str) and label.strip()
            ] if isinstance(labels, list) else []
            document_text = "; ".join(clean_labels) if clean_labels else "no supporting documents listed"
            lines.append(f"- {_title(requirement)} — supporting documents: {document_text}")
            _add_citation(citations, seen, _requirement_citation(requirement))
        total, reviewed_count, missing, waiting = _slot_states(applicable, links)
        if total > 0:
            lines.append(
                f"Evidence coverage: {reviewed_count} of {total} slot(s) marked reviewed; "
                f"{len(missing)} slot(s) have no linked PDF; {len(waiting)} linked slot(s) "
                "await facility review."
            )
        else:
            lines.append("No supporting document labels are listed for these rule results.")
    else:
        lines.append(
            "No reviewed rule result currently matches this facility's saved profile and location."
        )

    if needs_information:
        lines.append("Needs more facility details before a rule can be evaluated:")
        for requirement in needs_information:
            reason = _text(requirement.get("reason")) or "More facility details are required."
            lines.append(f"- {_title(requirement)}: {reason}")
            _add_citation(citations, seen, _requirement_citation(requirement))
    if unreviewed:
        lines.append(
            f"{len(unreviewed)} catalog item(s) are still awaiting authorised review and are "
            "excluded from this answer."
        )
    lines.append(
        "Before review, update the facility profile where details are unknown, upload relevant "
        "PDFs, and link them to evidence slots on the Compliance Assessments page."
    )
    lines.append(
        "Uploaded PDFs are catalogued by metadata only; extracted text is not stored or searched. "
        "Uploading alone does not establish evidence."
    )
    if documents:
        lines.append(f"{len(documents)} facility PDF(s) are currently catalogued.")
    return {
        "intent": "review_preparation",
        "answer": "\n".join(lines),
        "citations": citations,
        "disclaimer": ASSISTANT_DISCLAIMER,
    }


def _assessment_summary_answer(
    requirements: Sequence[Mapping[str, Any]],
    documents: Sequence[Mapping[str, Any]],
    assessments: Sequence[Mapping[str, Any]],
) -> dict[str, Any]:
    citations: list[dict[str, Any]] = []
    seen: set[tuple[object, object, object]] = set()
    lines: list[str] = []

    if assessments:
        lines.append(f"{len(assessments)} saved assessment record(s):")
        for assessment in assessments:
            name = _text(assessment.get("assessment_name")) or "Unnamed assessment"
            status = _text(assessment.get("assessment_status")) or "status unknown"
            progress = assessment.get("overall_progress")
            progress_text = f"{progress}% recorded progress" if isinstance(progress, int) else "progress not recorded"
            lines.append(f"- {name} — {status}; {progress_text}")
            assessment_id = _text(assessment.get("id")) or None
            _add_citation(
                citations,
                seen,
                _record_citation(
                    record_id=assessment_id,
                    title=name,
                    detail=f"{status} · {progress_text}",
                    status=status,
                ),
            )
    else:
        lines.append("No assessment records have been saved for this facility yet.")

    if documents:
        categories = sorted({
            category
            for category in (_text(document.get("document_category")) for document in documents)
            if category
        })
        detail = (
            f"{len(documents)} uploaded PDF(s); categories: "
            f"{', '.join(categories) if categories else 'not recorded'}; extracted text is not stored or searched."
        )
        lines.append(f"Uploaded documents: {detail}")
    else:
        detail = "No uploaded PDFs are catalogued for this facility."
        lines.append(f"Uploaded documents: {detail}")
    _add_citation(
        citations,
        seen,
        _record_citation(
            record_id=None,
            title="Uploaded documents (metadata)",
            detail=detail,
        ),
    )

    applicable = _applicable(requirements)
    needs_information = _needs_information(requirements)
    unreviewed = _unreviewed(requirements)
    checklist_detail = (
        f"{len(applicable)} applicable match(es), {len(needs_information)} needing facility details, "
        f"{len(unreviewed)} awaiting authorised review."
    )
    lines.append(f"Reviewed facility checklist: {checklist_detail}")
    _add_citation(
        citations,
        seen,
        _record_citation(
            record_id=None,
            title="Facility requirement checklist",
            detail=checklist_detail,
        ),
    )
    lines.append("This summary reflects saved NIYAM records only and is not a compliance determination.")
    return {
        "intent": "assessment_summary",
        "answer": "\n".join(lines),
        "citations": citations,
        "disclaimer": ASSISTANT_DISCLAIMER,
    }


def _question_tokens(question: str) -> list[str]:
    tokens: list[str] = []
    for token in re.findall(r"[a-z0-9]+", question.casefold()):
        if len(token) <= 1 or token in _STOPWORDS or token in tokens:
            continue
        tokens.append(token)
    return tokens


def _contains_token(text: str, token: str) -> bool:
    return re.search(rf"(?<![a-z0-9]){re.escape(token)}", text.casefold()) is not None


def _requirement_search_answer(
    question: str,
    requirements: Sequence[Mapping[str, Any]],
) -> dict[str, Any]:
    reviewed = [
        requirement for requirement in requirements
        if requirement.get("status") != "NEEDS_RESEARCH" and requirement.get("requirement_id")
    ]
    unreviewed = _unreviewed(requirements)
    tokens = _question_tokens(question)
    citations: list[dict[str, Any]] = []
    seen: set[tuple[object, object, object]] = set()

    if not tokens:
        lines = [
            "I could not identify a specific topic in that question. Ask about missing evidence, "
            "review preparation, an assessment summary, or include a keyword from the reviewed "
            "regulatory checklist."
        ]
        if unreviewed:
            lines.append(
                f"{len(unreviewed)} catalog item(s) are still awaiting authorised review and are "
                "excluded from search."
            )
        return {
            "intent": "requirement_search",
            "answer": "\n".join(lines),
            "citations": [],
            "disclaimer": ASSISTANT_DISCLAIMER,
        }

    scored: list[tuple[int, Mapping[str, Any]]] = []
    for requirement in reviewed:
        title = _title(requirement)
        description = _text(requirement.get("description"))
        provision = _text(requirement.get("provision_reference"))
        jurisdiction = _text(requirement.get("jurisdiction"))
        authority = _text(requirement.get("issuing_authority"))
        requirement_id = _text(requirement.get("requirement_id"))
        labels = requirement.get("required_supporting_documents")
        evidence_labels = [
            label.strip() for label in labels if isinstance(label, str) and label.strip()
        ] if isinstance(labels, list) else []

        score = 0
        for token in tokens:
            if _contains_token(title, token) or any(_contains_token(label, token) for label in evidence_labels):
                score += 2
            if (
                _contains_token(description, token)
                or _contains_token(provision, token)
                or _contains_token(jurisdiction, token)
                or _contains_token(authority, token)
                or _contains_token(requirement_id, token)
            ):
                score += 1
        if score:
            scored.append((score, requirement))

    if not scored:
        lines = [
            "None of the reviewed requirement results in this facility's checklist matched your "
            "question. The assistant only searches the saved reviewed catalog and does not query "
            "external sources or invent citations."
        ]
        if unreviewed:
            lines.append(
                f"{len(unreviewed)} catalog item(s) are still awaiting authorised review and are "
                "not included."
            )
        return {
            "intent": "requirement_search",
            "answer": "\n".join(lines),
            "citations": [],
            "disclaimer": ASSISTANT_DISCLAIMER,
        }

    scored.sort(key=lambda item: (-item[0], _title(item[1]).casefold()))
    top_matches = scored[:5]
    lines = [f"I found {len(top_matches)} reviewed checklist result(s) matching your question:"]
    for _, requirement in top_matches:
        status = _text(requirement.get("status"))
        status_label = _STATUS_LABELS.get(status, status or "Status unknown")
        reason = _text(requirement.get("reason")) or "No evaluation reason recorded."
        lines.append(f"- {_title(requirement)} — {status_label}: {reason}")
        labels = requirement.get("required_supporting_documents")
        clean_labels = [
            label.strip() for label in labels if isinstance(label, str) and label.strip()
        ] if isinstance(labels, list) else []
        if clean_labels:
            lines.append(f"  Supporting documents: {'; '.join(clean_labels)}")
        source = _source(requirement)
        source_title = _text(source.get("title"))
        source_url = _text(source.get("url"))
        if source_title or source_url:
            lines.append(f"  Source: {source_title or source_url}")
        _add_citation(citations, seen, _requirement_citation(requirement))
    if len(scored) > len(top_matches):
        lines.append(
            f"{len(scored) - len(top_matches)} additional match(es) were not shown; narrow the "
            "question to focus the list."
        )
    if unreviewed:
        lines.append(
            f"{len(unreviewed)} catalog item(s) are still awaiting authorised review and are "
            "excluded from search."
        )
    lines.append(
        "Only entries from the reviewed catalog are searched; no external source is queried and "
        "no citation is invented."
    )
    return {
        "intent": "requirement_search",
        "answer": "\n".join(lines),
        "citations": citations,
        "disclaimer": ASSISTANT_DISCLAIMER,
    }


def answer_workspace_question(
    *,
    question: str,
    requirements: Sequence[Mapping[str, Any]],
    evidence_links: Sequence[Mapping[str, Any]],
    documents: Sequence[Mapping[str, Any]],
    assessments: Sequence[Mapping[str, Any]],
) -> dict[str, Any]:
    clean_question = question.strip()
    if not clean_question:
        raise ValueError("Question cannot be blank")
    intent = _classify_intent(clean_question)
    if intent == "expiring_evidence":
        documents_by_id = {
            str(document["id"]): document
            for document in documents
            if isinstance(document, Mapping) and document.get("id") is not None
        }
        return _expiring_evidence_answer(requirements, evidence_links, documents_by_id)
    if intent == "missing_evidence":
        documents_by_id = {
            str(document["id"]): document
            for document in documents
            if isinstance(document, Mapping) and document.get("id") is not None
        }
        return _missing_evidence_answer(requirements, evidence_links, documents_by_id)
    if intent == "review_preparation":
        return _review_preparation_answer(requirements, evidence_links, documents)
    if intent == "assessment_summary":
        return _assessment_summary_answer(requirements, documents, assessments)
    return _requirement_search_answer(clean_question, requirements)
