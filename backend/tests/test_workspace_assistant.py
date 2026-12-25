import pytest
from datetime import date, timedelta

from app.assistant.workspace_assistant import ASSISTANT_DISCLAIMER, answer_workspace_question


def requirement_fixture(**overrides):
    requirement = {
        "requirement_id": "SYNTHETIC-TEST-ONLY",
        "title": "Synthetic requirement fixture - not a legal requirement",
        "description": "Test fixture only.",
        "required_supporting_documents": ["Fire NOC", "Staff list"],
        "status": "APPLICABLE",
        "human_review_required": True,
        "reason": "Approved rule conditions match this facility.",
        "jurisdiction": "West Bengal",
        "issuing_authority": "Synthetic authority",
        "provision_reference": "Synthetic provision",
        "official_application_url": None,
        "official_proforma_url": None,
        "verification_url": None,
        "source": {
            "title": "Synthetic official source",
            "url": "https://example.invalid/synthetic-source",
            "last_verified_at": "2026-12-24T00:00:00Z",
        },
    }
    return {**requirement, **overrides}


def answer(question, *, requirements, links=None, documents=None, assessments=None):
    return answer_workspace_question(
        question=question,
        requirements=requirements,
        evidence_links=links or [],
        documents=documents or [],
        assessments=assessments or [],
    )


def test_missing_evidence_reports_unlinked_and_pending_slots_with_source():
    requirement = requirement_fixture()
    links = [{
        "id": "link-1",
        "requirement_id": "SYNTHETIC-TEST-ONLY",
        "evidence_label": "Staff list",
        "uploaded_document_id": "doc-1",
        "review_status": "pending_review",
    }]
    documents = [{"id": "doc-1", "file_name": "staff.pdf", "document_category": "Staffing"}]

    result = answer("What evidence is missing?", requirements=[requirement], links=links, documents=documents)

    assert result["intent"] == "missing_evidence"
    assert "0 of 2 supporting-document slot(s)" in result["answer"]
    assert "Missing a linked PDF" in result["answer"]
    assert "Fire NOC" in result["answer"]
    assert "staff.pdf (awaiting facility review)" in result["answer"]
    assert result["citations"][0]["kind"] == "regulatory_requirement"
    assert result["citations"][0]["source_url"] == "https://example.invalid/synthetic-source"
    assert result["disclaimer"] == ASSISTANT_DISCLAIMER


def test_missing_evidence_marks_fully_reviewed_slots_as_covered():
    requirement = requirement_fixture()
    links = [
        {
            "requirement_id": "SYNTHETIC-TEST-ONLY",
            "evidence_label": label,
            "uploaded_document_id": f"doc-{index}",
            "review_status": "reviewed",
        }
        for index, label in enumerate(["Fire NOC", "Staff list"])
    ]

    result = answer("Show evidence gaps", requirements=[requirement], links=links)

    assert "2 of 2 supporting-document slot(s)" in result["answer"]
    assert "Every listed supporting-document slot" in result["answer"]
    assert "Missing a linked PDF" not in result["answer"]


def test_missing_evidence_excludes_unreviewed_catalog_items():
    requirement = requirement_fixture(
        status="NEEDS_RESEARCH",
        reason="Source and rule version require authorised review.",
    )

    result = answer("What evidence is missing?", requirements=[requirement])

    assert result["intent"] == "missing_evidence"
    assert "No approved rule result currently matches" in result["answer"]
    assert "1 catalog item(s) are still awaiting authorised review" in result["answer"]
    assert result["citations"] == []


def test_review_preparation_lists_documents_and_information_gaps():
    applicable = requirement_fixture()
    needs_information = requirement_fixture(
        requirement_id="NEEDS-INFO",
        title="Needs-info fixture",
        status="NEEDS_INFORMATION",
        reason="More facility details are needed to evaluate this rule.",
    )
    unreviewed = requirement_fixture(
        requirement_id="DRAFT",
        title="Draft fixture",
        status="NEEDS_RESEARCH",
        reason="Source and rule version require authorised review.",
    )

    result = answer(
        "How should I prepare for review?",
        requirements=[applicable, needs_information, unreviewed],
        documents=[{"id": "doc-1", "file_name": "policy.pdf", "document_category": "Policy"}],
    )

    assert result["intent"] == "review_preparation"
    assert "Fire NOC; Staff list" in result["answer"]
    assert "Needs-info fixture" in result["answer"]
    assert "1 catalog item(s) are still awaiting authorised review" in result["answer"]
    assert len(result["citations"]) == 2


def test_assessment_summary_uses_saved_records_only():
    assessments = [{
        "id": "assessment-1",
        "assessment_name": "Facility readiness",
        "assessment_status": "Not yet assessed",
        "overall_progress": 25,
    }]
    documents = [
        {"id": "doc-1", "file_name": "policy.pdf", "document_category": "Policy"},
        {"id": "doc-2", "file_name": "licence.pdf", "document_category": "Licensing"},
    ]

    result = answer(
        "Summarise this assessment",
        requirements=[requirement_fixture()],
        documents=documents,
        assessments=assessments,
    )

    assert result["intent"] == "assessment_summary"
    assert "Facility readiness — Not yet assessed; 25% recorded progress" in result["answer"]
    assert "2 uploaded PDF(s)" in result["answer"]
    assert "Licensing, Policy" in result["answer"]
    assert {citation["kind"] for citation in result["citations"]} == {"facility_record"}


def test_requirement_search_matches_reviewed_filter_and_returns_citations():
    matching = requirement_fixture(
        title="Biomedical waste authorisation fixture",
        description="Synthetic biomedical waste handling fixture.",
        required_supporting_documents=["Biomedical waste authorisation"],
    )
    other = requirement_fixture(
        requirement_id="OTHER",
        title="Fire safety fixture",
        description="Synthetic fire safety fixture.",
        required_supporting_documents=["Fire NOC"],
    )

    result = answer(
        "What are the biomedical waste requirements?",
        requirements=[matching, other],
    )

    assert result["intent"] == "requirement_search"
    assert "Biomedical waste authorisation fixture" in result["answer"]
    assert "Fire safety fixture" not in result["answer"]
    assert len(result["citations"]) == 1
    assert result["citations"][0]["title"] == "Biomedical waste authorisation fixture"
    assert result["citations"][0]["source_url"] == "https://example.invalid/synthetic-source"


def test_requirement_search_does_not_invent_a_match():
    result = answer("What about underwater basket weaving?", requirements=[requirement_fixture()])

    assert result["intent"] == "requirement_search"
    assert "matched your question" in result["answer"]
    assert "does not query external sources or invent citations" in result["answer"]
    assert result["citations"] == []


def test_blank_question_is_rejected():
    with pytest.raises(ValueError, match="cannot be blank"):
        answer("   ", requirements=[])


def test_expiring_evidence_groups_and_cites_saved_links():
    today = date.today()
    requirement = requirement_fixture(required_supporting_documents=["Fire NOC", "Staff list"])
    links = [
        {
            "id": "link-expired",
            "requirement_id": "SYNTHETIC-TEST-ONLY",
            "evidence_label": "Fire NOC",
            "uploaded_document_id": "doc-1",
            "review_status": "reviewed",
            "expiry_date": (today - timedelta(days=2)).isoformat(),
        },
        {
            "id": "link-soon",
            "requirement_id": "SYNTHETIC-TEST-ONLY",
            "evidence_label": "Staff list",
            "uploaded_document_id": "doc-2",
            "review_status": "pending_review",
            "expiry_date": (today + timedelta(days=10)).isoformat(),
        },
    ]
    documents = [
        {"id": "doc-1", "file_name": "fire-noc.pdf"},
        {"id": "doc-2", "file_name": "staff-list.pdf"},
    ]

    result = answer(
        "What evidence is expiring soon?",
        requirements=[requirement],
        links=links,
        documents=documents,
    )

    assert result["intent"] == "expiring_evidence"
    assert "2 linked evidence item(s) have a recorded expiry date" in result["answer"]
    assert "Expired:" in result["answer"]
    assert "Fire NOC: fire-noc.pdf; expired" in result["answer"]
    assert "Expiring within 30 days:" in result["answer"]
    assert "Staff list: staff-list.pdf; expires" in result["answer"]
    assert "reviewed by facility" in result["answer"]
    assert "awaiting facility review" in result["answer"]
    assert {citation["kind"] for citation in result["citations"]} == {
        "regulatory_requirement",
        "facility_record",
    }
    assert any(citation["title"] == "fire-noc.pdf — Fire NOC" for citation in result["citations"])
    assert result["disclaimer"] == ASSISTANT_DISCLAIMER


def test_expiring_evidence_reports_missing_expiry_dates():
    requirement = requirement_fixture()
    links = [{
        "id": "link-undated",
        "requirement_id": "SYNTHETIC-TEST-ONLY",
        "evidence_label": "Fire NOC",
        "uploaded_document_id": "doc-1",
        "review_status": "pending_review",
        "expiry_date": None,
    }]

    result = answer("What is due for renewal?", requirements=[requirement], links=links)

    assert result["intent"] == "expiring_evidence"
    assert "No saved evidence links have a recorded expiry date" in result["answer"]
    assert "1 linked evidence record(s) have no expiry date recorded" in result["answer"]
    assert result["citations"] == []


def test_expiring_evidence_excludes_unreviewed_catalog_items():
    requirement = requirement_fixture(status="NEEDS_RESEARCH")
    result = answer("What evidence expires soon?", requirements=[requirement], links=[])

    assert result["intent"] == "expiring_evidence"
    assert "1 catalog item(s) are still awaiting authorised review" in result["answer"]
    assert result["citations"] == []
