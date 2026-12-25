from copy import deepcopy
from datetime import date

import pytest

from app.compliance.rules_engine import RuleDefinitionError, evaluate_requirements


TODAY = date(2026, 12, 24)


@pytest.fixture
def synthetic_profile():
    return {
        "country": "India",
        "state": "West Bengal",
        "city": "Kolkata",
        "facility_type": "Clinic",
        "bed_capacity": 0,
        "services": {
            "generates_biomedical_waste": True,
            "has_pharmacy": False,
        },
    }


@pytest.fixture
def synthetic_approved_rule():
    return {
        "requirement_id": "SYNTHETIC-TEST-ONLY",
        "title": "Synthetic rule fixture - not a legal requirement",
        "jurisdiction": "West Bengal",
        "issuing_authority": "Synthetic test authority",
        "provision_reference": "Synthetic test provision",
        "official_application_url": None,
        "official_proforma_url": None,
        "verification_url": None,
        "effective_from": "2026-01-01",
        "effective_until": None,
        "last_verified_at": "2026-12-24T00:00:00Z",
        "source_status": "current",
        "human_review_status": "approved",
        "source": {
            "title": "Synthetic source fixture",
            "official_source_url": "https://example.invalid/synthetic-source",
            "source_status": "current",
            "verification_status": "verified",
            "human_review_status": "approved",
            "last_verified_at": "2026-12-24T00:00:00Z",
        },
        "active_rule_version": {
            "human_review_status": "approved",
            "effective_from": "2026-01-01",
            "effective_until": None,
            "rule_definition": {
                "facility_types": ["Clinic"],
                "conditions": {
                    "all": [
                        {
                            "field": "services.generates_biomedical_waste",
                            "operator": "eq",
                            "value": True,
                        },
                        {
                            "any": [
                                {
                                    "field": "services.has_pharmacy",
                                    "operator": "eq",
                                    "value": True,
                                },
                                {
                                    "field": "bed_capacity",
                                    "operator": "eq",
                                    "value": 0,
                                },
                            ]
                        },
                    ]
                },
            },
        },
    }


def test_approved_current_rule_matches_all_and_any_conditions(
    synthetic_profile,
    synthetic_approved_rule,
):
    result = evaluate_requirements(
        synthetic_profile,
        [synthetic_approved_rule],
        as_of=TODAY,
    )

    assert len(result) == 1
    assert result[0]["status"] == "APPLICABLE"
    assert result[0]["requirement_id"] == "SYNTHETIC-TEST-ONLY"
    assert result[0]["source"]["url"] == "https://example.invalid/synthetic-source"


def test_false_condition_is_not_applicable(synthetic_profile, synthetic_approved_rule):
    synthetic_profile["services"]["generates_biomedical_waste"] = False

    result = evaluate_requirements(
        synthetic_profile,
        [synthetic_approved_rule],
        as_of=TODAY,
    )

    assert result[0]["status"] == "NOT_APPLICABLE"


def test_missing_profile_field_needs_more_information(synthetic_profile, synthetic_approved_rule):
    del synthetic_profile["services"]["generates_biomedical_waste"]

    result = evaluate_requirements(
        synthetic_profile,
        [synthetic_approved_rule],
        as_of=TODAY,
    )

    assert result[0]["status"] == "NEEDS_INFORMATION"


def test_unreviewed_requirement_is_never_recommended(synthetic_profile, synthetic_approved_rule):
    synthetic_approved_rule["human_review_status"] = "needs_research"

    result = evaluate_requirements(
        synthetic_profile,
        [synthetic_approved_rule],
        as_of=TODAY,
    )

    assert result[0]["status"] == "NEEDS_RESEARCH"


def test_unreviewed_rule_version_is_never_recommended(synthetic_profile, synthetic_approved_rule):
    synthetic_approved_rule["active_rule_version"]["human_review_status"] = "pending_review"

    result = evaluate_requirements(
        synthetic_profile,
        [synthetic_approved_rule],
        as_of=TODAY,
    )

    assert result[0]["status"] == "NEEDS_RESEARCH"


def test_unverified_source_is_never_recommended(synthetic_profile, synthetic_approved_rule):
    synthetic_approved_rule["source"]["verification_status"] = "unverified"

    result = evaluate_requirements(
        synthetic_profile,
        [synthetic_approved_rule],
        as_of=TODAY,
    )

    assert result[0]["status"] == "NEEDS_RESEARCH"


def test_draft_checklist_shows_candidate_documents_only_in_its_declared_scope(
    synthetic_profile,
    synthetic_approved_rule,
):
    synthetic_profile["facility_type"] = "Diagnostic laboratory"
    synthetic_approved_rule["human_review_status"] = "needs_research"
    synthetic_approved_rule["applicable_facility_types"] = ["Diagnostic laboratory"]
    synthetic_approved_rule["description"] = "Draft entry; confirm before use."
    synthetic_approved_rule["required_supporting_documents"] = ["Trade licence"]

    result = evaluate_requirements(
        synthetic_profile,
        [synthetic_approved_rule],
        as_of=TODAY,
    )

    assert result[0]["status"] == "NEEDS_RESEARCH"
    assert result[0]["description"] == "Draft entry; confirm before use."
    assert result[0]["required_supporting_documents"] == ["Trade licence"]

    synthetic_profile["state"] = "Assam"
    assert evaluate_requirements(
        synthetic_profile,
        [synthetic_approved_rule],
        as_of=TODAY,
    ) == []

    synthetic_profile["state"] = "West Bengal"
    synthetic_profile["facility_type"] = "Clinic"
    assert evaluate_requirements(
        synthetic_profile,
        [synthetic_approved_rule],
        as_of=TODAY,
    ) == []


def test_superseded_source_is_omitted(synthetic_profile, synthetic_approved_rule):
    synthetic_approved_rule["source"]["source_status"] = "superseded"

    result = evaluate_requirements(
        synthetic_profile,
        [synthetic_approved_rule],
        as_of=TODAY,
    )

    assert result == []


def test_expired_rule_version_is_omitted(synthetic_profile, synthetic_approved_rule):
    synthetic_approved_rule["active_rule_version"]["effective_until"] = "2026-12-23"

    result = evaluate_requirements(
        synthetic_profile,
        [synthetic_approved_rule],
        as_of=TODAY,
    )

    assert result == []


def test_other_facility_type_is_not_returned(synthetic_profile, synthetic_approved_rule):
    synthetic_profile["facility_type"] = "Hospital"

    result = evaluate_requirements(
        synthetic_profile,
        [synthetic_approved_rule],
        as_of=TODAY,
    )

    assert result == []


def test_malformed_approved_condition_fails_explicitly(synthetic_profile, synthetic_approved_rule):
    rule = deepcopy(synthetic_approved_rule)
    rule["active_rule_version"]["rule_definition"]["conditions"] = {
        "field": "services.generates_biomedical_waste",
        "operator": "eval",
        "value": True,
    }

    with pytest.raises(RuleDefinitionError, match="Unsupported condition operator"):
        evaluate_requirements(synthetic_profile, [rule], as_of=TODAY)
