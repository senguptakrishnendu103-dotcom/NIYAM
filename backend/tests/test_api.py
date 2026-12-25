from io import BytesIO
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from pypdf import PdfWriter
from app.api import routes
from app.core.config import settings
from app.main import app

client = TestClient(app)


def regulatory_requirement_fixture(**overrides):
    requirement = {
        "requirement_id": "SYNTHETIC-TEST-ONLY",
        "title": "Synthetic requirement - not a legal requirement",
        "description": "Test fixture only.",
        "jurisdiction": "West Bengal",
        "applicable_facility_types": ["Clinic"],
        "applicable_conditions": {},
        "issuing_authority_id": None,
        "regulatory_basis": None,
        "source_id": None,
        "provision_reference": None,
        "required_supporting_documents": [],
        "official_application_url": None,
        "official_proforma_url": None,
        "verification_url": None,
        "effective_from": None,
        "effective_until": None,
        "last_verified_at": None,
        "source_status": "unknown",
        "human_review_status": "needs_research",
        "created_by": "11111111-1111-4111-8111-111111111111",
        "last_reviewed_by": None,
        "created_at": "2026-12-24T12:00:00Z",
        "updated_at": "2026-12-24T12:00:00Z",
    }
    return {**requirement, **overrides}


def blank_pdf_bytes():
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    output = BytesIO()
    writer.write(output)
    return output.getvalue()


@pytest.fixture
def authenticated_user():
    app.dependency_overrides[routes.get_current_user] = lambda: {
        "id": "11111111-1111-4111-8111-111111111111",
        "email": "member@example.com",
        "access_token": "user-access-token",
    }
    yield
    app.dependency_overrides.clear()


def test_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_health_reports_supabase_configuration(monkeypatch):
    monkeypatch.setattr(settings, "supabase_url", None)
    monkeypatch.setattr(settings, "supabase_anon_key", None)
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["supabase_configured"] is False


def test_private_endpoint_rejects_missing_token():
    response = client.get("/api/me")
    assert response.status_code == 401
    assert response.json()["detail"] == "A valid Supabase access token is required"


def test_private_endpoint_accepts_valid_supabase_token(monkeypatch):
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    issuer = "https://project.example.supabase.co/auth/v1"
    monkeypatch.setattr(settings, "supabase_url", "https://project.example.supabase.co")
    monkeypatch.setattr(
        routes,
        "PyJWKClient",
        lambda _: SimpleNamespace(
            get_signing_key_from_jwt=lambda __: SimpleNamespace(key=private_key.public_key())
        ),
    )
    token = jwt.encode(
        {"sub": "user-123", "email": "member@example.com", "aud": "authenticated", "iss": issuer},
        private_key,
        algorithm="RS256",
    )

    response = client.get("/api/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    assert response.json() == {"data": {"id": "user-123", "email": "member@example.com"}}


def test_private_endpoint_rejects_wrong_issuer(monkeypatch):
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setattr(settings, "supabase_url", "https://project.example.supabase.co")
    monkeypatch.setattr(
        routes,
        "PyJWKClient",
        lambda _: SimpleNamespace(
            get_signing_key_from_jwt=lambda __: SimpleNamespace(key=private_key.public_key())
        ),
    )
    token = jwt.encode(
        {"sub": "user-123", "aud": "authenticated", "iss": "https://attacker.example/auth/v1"},
        private_key,
        algorithm="RS256",
    )

    response = client.get("/api/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


def test_list_regulatory_sources_keeps_sources_visible_with_review_status(monkeypatch, authenticated_user):
    source = {
        "id": "55555555-5555-4555-8555-555555555555",
        "title": "West Bengal licence lookup",
        "issuing_authority": "West Bengal Health Department",
        "official_source_url": "https://ce.wb.gov.in/viewYourLicense.jsp",
        "jurisdiction": "West Bengal",
        "publication_date": None,
        "effective_date": None,
        "version": None,
        "last_verified_at": "2026-12-24T00:00:00+05:30",
        "verification_status": "unverified",
        "authority_id": None,
        "source_type": "portal",
        "source_status": "current",
        "human_review_status": "needs_research",
        "source_notes": "Portal checked; legal requirements not reviewed.",
        "created_at": "2026-12-24T00:00:00Z",
        "updated_at": "2026-12-24T00:00:00Z",
    }
    monkeypatch.setattr(routes, "supabase_request", lambda *args, **kwargs: [source])

    response = client.get("/api/regulatory/sources")

    assert response.status_code == 200
    assert response.json()[0]["human_review_status"] == "needs_research"
    assert response.json()[0]["verification_status"] == "unverified"


def test_regulatory_source_creation_requires_reviewer(monkeypatch, authenticated_user):
    calls = []

    def fake_supabase_request(*args, **kwargs):
        calls.append((args, kwargs))
        return []

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)
    response = client.post(
        "/api/regulatory/sources",
        json={
            "title": "Example government portal",
            "official_source_url": "https://example.gov.in/portal",
            "jurisdiction": "West Bengal",
            "source_type": "portal",
        },
    )

    assert response.status_code == 403
    assert len(calls) == 1
    assert calls[0][0][1] == "regulatory_reviewers"


def test_reviewer_source_creation_starts_unapproved(monkeypatch, authenticated_user):
    created = {
        "id": "55555555-5555-4555-8555-555555555555",
        "title": "Example government portal",
        "issuing_authority": None,
        "official_source_url": "https://example.gov.in/portal",
        "jurisdiction": "West Bengal",
        "publication_date": None,
        "effective_date": None,
        "version": None,
        "last_verified_at": None,
        "verification_status": "unverified",
        "authority_id": None,
        "source_type": "portal",
        "source_status": "unknown",
        "human_review_status": "needs_research",
        "source_notes": None,
        "created_at": "2026-12-24T00:00:00Z",
        "updated_at": "2026-12-24T00:00:00Z",
    }
    calls = []

    def fake_supabase_request(*args, **kwargs):
        calls.append((args, kwargs))
        if args[1] == "regulatory_reviewers":
            return [{"role": "reviewer"}]
        return [created]

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)
    response = client.post(
        "/api/regulatory/sources",
        json={
            "title": "Example government portal",
            "official_source_url": "https://example.gov.in/portal",
            "jurisdiction": "West Bengal",
            "source_type": "portal",
        },
    )

    assert response.status_code == 201
    assert response.json()["human_review_status"] == "needs_research"
    inserted = calls[1][1]["payload"]
    assert inserted["title"] == "Example government portal"
    assert "human_review_status" not in inserted
    assert calls[1][0][2] == "user-access-token"


def test_reviewer_can_record_source_review(monkeypatch, authenticated_user):
    source_id = "55555555-5555-4555-8555-555555555555"
    reviewed = {
        "id": source_id,
        "title": "Example government portal",
        "issuing_authority": None,
        "official_source_url": "https://example.gov.in/portal",
        "jurisdiction": "West Bengal",
        "publication_date": None,
        "effective_date": None,
        "version": None,
        "last_verified_at": "2026-12-24T12:00:00Z",
        "verification_status": "verified",
        "authority_id": None,
        "source_type": "portal",
        "source_status": "current",
        "human_review_status": "approved",
        "source_notes": "Reviewed against the official portal.",
        "created_at": "2026-12-24T00:00:00Z",
        "updated_at": "2026-12-24T12:00:00Z",
    }
    calls = []

    def fake_supabase_request(*args, **kwargs):
        calls.append((args, kwargs))
        if args[1] == "regulatory_reviewers":
            return [{"role": "admin"}]
        return [reviewed]

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)
    response = client.patch(
        f"/api/regulatory/sources/{source_id}",
        json={
            "source_status": "current",
            "verification_status": "verified",
            "human_review_status": "approved",
            "last_verified_at": "2026-12-24T12:00:00Z",
        },
    )

    assert response.status_code == 200
    assert response.json()["human_review_status"] == "approved"
    assert calls[1][0][0] == "PATCH"
    assert calls[1][1]["payload"]["human_review_status"] == "approved"
    assert calls[1][1]["params"]["id"] == f"eq.{source_id}"


def test_editing_source_content_resets_verification(monkeypatch, authenticated_user):
    source_id = "55555555-5555-4555-8555-555555555555"
    updated = {
        "id": source_id,
        "title": "Updated official source",
        "issuing_authority": None,
        "official_source_url": "https://example.gov.in/updated",
        "jurisdiction": "West Bengal",
        "publication_date": None,
        "effective_date": None,
        "version": None,
        "last_verified_at": None,
        "verification_status": "unverified",
        "authority_id": None,
        "source_type": "portal",
        "source_status": "unknown",
        "human_review_status": "pending_review",
        "source_notes": None,
        "created_at": "2026-12-24T00:00:00Z",
        "updated_at": "2026-12-24T12:00:00Z",
    }
    calls = []

    def fake_supabase_request(method, table, token, *, params=None, payload=None, **kwargs):
        calls.append((method, table, payload))
        if table == "regulatory_reviewers":
            return [{"role": "reviewer"}]
        return [updated]

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)
    response = client.patch(
        f"/api/regulatory/sources/{source_id}",
        json={
            "official_source_url": "https://example.gov.in/updated",
            "source_status": "current",
            "verification_status": "verified",
            "human_review_status": "approved",
            "last_verified_at": "2026-12-24T12:00:00Z",
        },
    )

    assert response.status_code == 200
    update_payload = calls[1][2]
    assert update_payload["source_status"] == "unknown"
    assert update_payload["verification_status"] == "unverified"
    assert update_payload["human_review_status"] == "pending_review"
    assert update_payload["last_verified_at"] is None


def test_reviewer_requirement_creation_starts_unapproved(monkeypatch, authenticated_user):
    created = regulatory_requirement_fixture()
    calls = []

    def fake_supabase_request(method, table, token, *, params=None, payload=None, **kwargs):
        calls.append((method, table, token, params, payload))
        if table == "regulatory_reviewers":
            return [{"role": "reviewer"}]
        return [created]

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)
    response = client.post(
        "/api/regulatory/requirements",
        json={
            "requirement_id": "SYNTHETIC-TEST-ONLY",
            "title": "Synthetic requirement - not a legal requirement",
            "jurisdiction": "West Bengal",
        },
    )

    assert response.status_code == 201
    assert response.json()["human_review_status"] == "needs_research"
    assert response.json()["source_status"] == "unknown"
    saved = calls[1][4]
    assert saved["human_review_status"] == "needs_research"
    assert saved["source_status"] == "unknown"
    assert saved["created_by"] == "11111111-1111-4111-8111-111111111111"


def test_editing_approved_requirement_requires_reapproval(monkeypatch, authenticated_user):
    source_id = "55555555-5555-4555-8555-555555555555"
    calls = []

    def fake_supabase_request(method, table, token, *, params=None, payload=None, **kwargs):
        calls.append((method, table, payload))
        if table == "regulatory_reviewers":
            return [{"role": "reviewer"}]
        if method == "GET":
            return [{
                "requirement_id": "SYNTHETIC-TEST-ONLY",
                "source_id": source_id,
                "source_status": "current",
                "human_review_status": "approved",
            }]
        return [regulatory_requirement_fixture(
            title="Updated title",
            source_id=source_id,
            source_status="current",
            human_review_status="pending_review",
            last_reviewed_by="11111111-1111-4111-8111-111111111111",
        )]

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)
    response = client.patch(
        "/api/regulatory/requirements/SYNTHETIC-TEST-ONLY",
        json={"title": "Updated title"},
    )

    assert response.status_code == 200
    update_payload = next(call[2] for call in calls if call[0] == "PATCH")
    assert update_payload["human_review_status"] == "pending_review"
    assert update_payload["last_reviewed_by"] == "11111111-1111-4111-8111-111111111111"


def test_requirement_approval_requires_verified_current_source(monkeypatch, authenticated_user):
    source_id = "55555555-5555-4555-8555-555555555555"
    calls = []

    def fake_supabase_request(method, table, token, *, params=None, payload=None, **kwargs):
        calls.append((method, table, params, payload))
        if table == "regulatory_reviewers":
            return [{"role": "admin"}]
        if table == "regulatory_requirements":
            return [regulatory_requirement_fixture(
                source_id=source_id,
                source_status="current",
                human_review_status="pending_review",
            )]
        if table == "regulatory_sources":
            return [{
                "id": source_id,
                "official_source_url": "https://example.invalid/synthetic-source",
                "source_status": "current",
                "verification_status": "unverified",
                "human_review_status": "needs_research",
                "last_verified_at": None,
            }]
        raise AssertionError(f"Unexpected Supabase table: {table}")

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)
    response = client.patch(
        "/api/regulatory/requirements/SYNTHETIC-TEST-ONLY",
        json={"human_review_status": "approved", "source_status": "current"},
    )

    assert response.status_code == 422
    assert "Approve and verify the current official source" in response.json()["detail"]
    assert not any(call[0] == "PATCH" for call in calls)


def test_reviewer_requirement_approval_records_reviewer(monkeypatch, authenticated_user):
    source_id = "55555555-5555-4555-8555-555555555555"
    approved = regulatory_requirement_fixture(
        source_id=source_id,
        source_status="current",
        human_review_status="approved",
        last_verified_at="2026-12-24T12:00:00Z",
        last_reviewed_by="11111111-1111-4111-8111-111111111111",
    )
    calls = []

    def fake_supabase_request(method, table, token, *, params=None, payload=None, **kwargs):
        calls.append((method, table, params, payload))
        if table == "regulatory_reviewers":
            return [{"role": "reviewer"}]
        if table == "regulatory_requirements" and method == "GET":
            return [regulatory_requirement_fixture(
                source_id=source_id,
                source_status="current",
                human_review_status="pending_review",
            )]
        if table == "regulatory_sources":
            return [{
                "id": source_id,
                "official_source_url": "https://example.invalid/synthetic-source",
                "source_status": "current",
                "verification_status": "verified",
                "human_review_status": "approved",
                "last_verified_at": "2026-12-24T12:00:00Z",
            }]
        if table == "regulatory_requirements" and method == "PATCH":
            return [approved]
        raise AssertionError(f"Unexpected Supabase operation: {method} {table}")

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)
    response = client.patch(
        "/api/regulatory/requirements/SYNTHETIC-TEST-ONLY",
        json={"human_review_status": "approved", "source_status": "current"},
    )

    assert response.status_code == 200
    assert response.json()["human_review_status"] == "approved"
    update_payload = next(call[3] for call in calls if call[0] == "PATCH")
    assert update_payload["last_reviewed_by"] == "11111111-1111-4111-8111-111111111111"
    assert update_payload["source_status"] == "current"
    assert update_payload["last_verified_at"]


def test_rule_version_creation_starts_unapproved(monkeypatch, authenticated_user):
    version_id = "66666666-6666-4666-8666-666666666666"
    created = {
        "id": version_id,
        "requirement_id": "SYNTHETIC-TEST-ONLY",
        "version": 1,
        "rule_definition": {"facility_types": ["Clinic"], "conditions": {}},
        "source_id": None,
        "effective_from": None,
        "effective_until": None,
        "human_review_status": "needs_research",
        "reviewed_by": None,
        "reviewed_at": None,
        "created_by": "11111111-1111-4111-8111-111111111111",
        "created_at": "2026-12-24T12:00:00Z",
    }
    calls = []

    def fake_supabase_request(method, table, token, *, params=None, payload=None, **kwargs):
        calls.append((method, table, params, payload))
        if table == "regulatory_reviewers":
            return [{"role": "reviewer"}]
        if table == "regulatory_requirements":
            return [{"requirement_id": "SYNTHETIC-TEST-ONLY", "source_id": None}]
        return [created]

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)
    response = client.post(
        "/api/regulatory/requirements/SYNTHETIC-TEST-ONLY/versions",
        json={
            "version": 1,
            "rule_definition": {"facility_types": ["Clinic"], "conditions": {}},
        },
    )

    assert response.status_code == 201
    assert response.json()["human_review_status"] == "needs_research"
    inserted = calls[-1][3]
    assert inserted["human_review_status"] == "needs_research"
    assert inserted["created_by"] == "11111111-1111-4111-8111-111111111111"


def test_rule_version_rejects_unknown_profile_fields(monkeypatch, authenticated_user):
    calls = []

    def fake_supabase_request(method, table, token, *, params=None, payload=None, **kwargs):
        calls.append((method, table))
        if table == "regulatory_reviewers":
            return [{"role": "reviewer"}]
        return [{"requirement_id": "SYNTHETIC-TEST-ONLY", "source_id": None}]

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)
    response = client.post(
        "/api/regulatory/requirements/SYNTHETIC-TEST-ONLY/versions",
        json={
            "version": 1,
            "rule_definition": {
                "facility_types": ["Clinic"],
                "conditions": {
                    "field": "invented_profile_field",
                    "operator": "eq",
                    "value": True,
                },
            },
        },
    )

    assert response.status_code == 422
    assert "Unsupported condition field" in response.json()["detail"]
    assert not any(method == "POST" for method, _ in calls)


def test_rule_version_cannot_be_approved_before_requirement(monkeypatch, authenticated_user):
    source_id = "55555555-5555-4555-8555-555555555555"
    version_id = "66666666-6666-4666-8666-666666666666"
    calls = []

    def fake_supabase_request(method, table, token, *, params=None, payload=None, **kwargs):
        calls.append((method, table, params, payload))
        if table == "regulatory_reviewers":
            return [{"role": "reviewer"}]
        if table == "regulatory_rule_versions":
            return [{
                "id": version_id,
                "requirement_id": "SYNTHETIC-TEST-ONLY",
                "version": 1,
                "rule_definition": {"facility_types": ["Clinic"], "conditions": {}},
                "source_id": source_id,
                "effective_from": None,
                "effective_until": None,
                "human_review_status": "pending_review",
                "reviewed_by": None,
                "reviewed_at": None,
                "created_by": "11111111-1111-4111-8111-111111111111",
                "created_at": "2026-12-24T12:00:00Z",
            }]
        return [{
            "source_id": source_id,
            "source_status": "current",
            "human_review_status": "pending_review",
        }]

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)
    response = client.patch(
        f"/api/regulatory/requirements/SYNTHETIC-TEST-ONLY/versions/{version_id}",
        json={"human_review_status": "approved"},
    )

    assert response.status_code == 422
    assert "Approve the requirement" in response.json()["detail"]
    assert not any(call[0] == "PATCH" for call in calls)


def test_facility_requirement_evaluation_uses_only_approved_current_sources(
    monkeypatch,
    authenticated_user,
):
    facility_id = "22222222-2222-4222-8222-222222222222"
    source_id = "55555555-5555-4555-8555-555555555555"
    requirement = {
        "requirement_id": "SYNTHETIC-TEST-ONLY",
        "title": "Synthetic rule fixture - not a legal requirement",
        "description": "",
        "jurisdiction": "West Bengal",
        "applicable_facility_types": ["Clinic"],
        "applicable_conditions": {},
        "source_id": source_id,
        "provision_reference": "Synthetic test provision",
        "official_application_url": None,
        "official_proforma_url": None,
        "verification_url": None,
        "effective_from": "2000-01-01",
        "effective_until": None,
        "last_verified_at": "2026-12-24T00:00:00Z",
        "source_status": "current",
        "human_review_status": "approved",
    }
    version = {
        "requirement_id": "SYNTHETIC-TEST-ONLY",
        "version": 1,
        "rule_definition": {
            "facility_types": ["Clinic"],
            "conditions": {
                "all": [
                    {"field": "services.inpatient_care", "operator": "eq", "value": True},
                    {"field": "bed_capacity", "operator": "gte", "value": 10},
                    {"field": "staffing.doctors", "operator": "gte", "value": 1},
                ]
            },
        },
        "source_id": source_id,
        "effective_from": "2000-01-01",
        "effective_until": None,
        "human_review_status": "approved",
    }
    source = {
        "id": source_id,
        "title": "Synthetic source fixture",
        "issuing_authority": "Synthetic test authority",
        "official_source_url": "https://example.invalid/synthetic-source",
        "source_status": "current",
        "verification_status": "verified",
        "human_review_status": "approved",
        "last_verified_at": "2026-12-24T00:00:00Z",
    }
    calls = []

    def fake_supabase_request(method, table, token, *, params=None, **kwargs):
        calls.append((method, table, token, params))
        if table == "facilities":
            return [{
                "id": facility_id,
                "name": "Synthetic clinic",
                "facility_type": "Clinic",
                "state": "West Bengal",
                "city": "Kolkata",
                "district": "Kolkata",
                "organisation_size": "Small",
                "ownership_type": "private",
                "bed_capacity": 12,
                "services": {"inpatient_care": True},
                "equipment": {},
                "staffing": {"doctors": 3},
                "relevant_compliance_areas": [],
            }]
        if table == "regulatory_requirements":
            return [requirement]
        if table == "regulatory_rule_versions":
            return [version]
        if table == "regulatory_sources":
            return [source]
        raise AssertionError(f"Unexpected Supabase table: {table}")

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)

    response = client.get(f"/api/facilities/{facility_id}/requirements")

    assert response.status_code == 200
    result = response.json()
    assert len(result) == 1
    assert result[0]["status"] == "APPLICABLE"
    assert result[0]["human_review_required"] is True
    assert result[0]["source"]["url"] == source["official_source_url"]
    assert [call[1] for call in calls] == [
        "facilities",
        "regulatory_requirements",
        "regulatory_rule_versions",
        "regulatory_sources",
    ]
    assert all(call[2] == "user-access-token" for call in calls)
    assert calls[2][3]["human_review_status"] == "eq.approved"
    assert "services,equipment,staffing" in calls[0][3]["select"]


def test_facility_requirement_evaluation_returns_not_found_for_unavailable_facility(
    monkeypatch,
    authenticated_user,
):
    calls = []
    monkeypatch.setattr(
        routes,
        "supabase_request",
        lambda *args, **kwargs: calls.append((args, kwargs)) or [],
    )
    response = client.get(
        "/api/facilities/22222222-2222-4222-8222-222222222222/requirements"
    )

    assert response.status_code == 404
    assert len(calls) == 1
    assert calls[0][0][1] == "facilities"


def test_list_assessments_forwards_user_token_and_facility_filter(monkeypatch, authenticated_user):
    facility_id = "22222222-2222-4222-8222-222222222222"
    calls = []
    monkeypatch.setattr(
        routes,
        "supabase_request",
        lambda *args, **kwargs: calls.append((args, kwargs)) or [],
    )

    response = client.get(f"/api/assessments?facility_id={facility_id}")

    assert response.status_code == 200
    assert response.json() == []
    args, kwargs = calls[0]
    assert args == ("GET", "compliance_assessments", "user-access-token")
    assert kwargs["params"]["facility_id"] == f"eq.{facility_id}"
    assert kwargs["params"]["order"] == "created_at.desc"


def test_create_assessment_uses_authenticated_user_and_safe_defaults(monkeypatch, authenticated_user):
    facility_id = "22222222-2222-4222-8222-222222222222"
    created = {
        "id": "33333333-3333-4333-8333-333333333333",
        "facility_id": facility_id,
        "assessment_name": "Facility readiness",
        "assessment_status": "Not yet assessed",
        "overall_progress": 0,
        "created_by": "11111111-1111-4111-8111-111111111111",
        "created_at": "2026-12-24T12:00:00Z",
        "updated_at": "2026-12-24T12:00:00Z",
    }
    calls = []

    def fake_supabase_request(*args, **kwargs):
        calls.append((args, kwargs))
        return [created]

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)
    response = client.post(
        "/api/assessments",
        json={
            "facility_id": facility_id,
            "assessment_name": "  Facility readiness  ",
            "created_by": "44444444-4444-4444-8444-444444444444",
            "overall_progress": 100,
        },
    )

    assert response.status_code == 201
    assert response.json()["assessment_name"] == "Facility readiness"
    payload = calls[0][1]["payload"]
    assert payload["created_by"] == "11111111-1111-4111-8111-111111111111"
    assert payload["overall_progress"] == 0
    assert payload["assessment_status"] == "Not yet assessed"
    assert payload["assessment_name"] == "Facility readiness"
    assert calls[0][1]["prefer"] == "return=representation"


def test_assessment_name_must_not_be_blank(authenticated_user):
    response = client.post(
        "/api/assessments",
        json={
            "facility_id": "22222222-2222-4222-8222-222222222222",
            "assessment_name": "   ",
        },
    )

    assert response.status_code == 422


def test_list_documents_forwards_user_token_and_facility_filter(monkeypatch, authenticated_user):
    facility_id = "22222222-2222-4222-8222-222222222222"
    calls = []
    monkeypatch.setattr(
        routes,
        "supabase_request",
        lambda *args, **kwargs: calls.append((args, kwargs)) or [],
    )

    response = client.get(f"/api/documents?facility_id={facility_id}")

    assert response.status_code == 200
    assert response.json() == []
    args, kwargs = calls[0]
    assert args == ("GET", "uploaded_documents", "user-access-token")
    assert kwargs["params"]["facility_id"] == f"eq.{facility_id}"
    assert kwargs["params"]["order"] == "uploaded_at.desc"


def test_create_document_enforces_user_owned_storage_path(monkeypatch, authenticated_user):
    calls = []
    monkeypatch.setattr(
        routes,
        "supabase_request",
        lambda *args, **kwargs: calls.append((args, kwargs)) or [],
    )
    response = client.post(
        "/api/documents",
        json={
            "facility_id": "22222222-2222-4222-8222-222222222222",
            "file_name": "evidence.pdf",
            "storage_path": "22222222-2222-4222-8222-222222222222/other-user/33333333-3333-4333-8333-333333333333.pdf",
            "file_size": 1024,
            "document_category": "Facility safety",
        },
    )

    assert response.status_code == 422
    assert calls == []


def test_create_document_sets_upload_identity_from_verified_token(monkeypatch, authenticated_user):
    facility_id = "22222222-2222-4222-8222-222222222222"
    created = {
        "id": "33333333-3333-4333-8333-333333333333",
        "facility_id": facility_id,
        "uploaded_by": "11111111-1111-4111-8111-111111111111",
        "file_name": "evidence.pdf",
        "storage_path": f"{facility_id}/11111111-1111-4111-8111-111111111111/44444444-4444-4444-8444-444444444444.pdf",
        "file_type": "application/pdf",
        "file_size": 1024,
        "document_category": "Facility safety",
        "processing_status": "uploaded",
        "review_status": "Not reviewed",
        "uploaded_at": "2026-12-24T12:00:00Z",
        "updated_at": "2026-12-24T12:00:00Z",
    }
    calls = []

    def fake_supabase_request(*args, **kwargs):
        calls.append((args, kwargs))
        return [created]

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)
    response = client.post(
        "/api/documents",
        json={
            "facility_id": facility_id,
            "file_name": "evidence.pdf",
            "storage_path": created["storage_path"],
            "file_size": 1024,
            "document_category": "Facility safety",
        },
    )

    assert response.status_code == 201
    payload = calls[0][1]["payload"]
    assert payload["uploaded_by"] == "11111111-1111-4111-8111-111111111111"
    assert payload["file_type"] == "application/pdf"
    assert payload["processing_status"] == "uploaded"


def test_document_text_extraction_uses_member_token_for_private_storage(
    monkeypatch,
    authenticated_user,
):
    document_id = "44444444-4444-4444-8444-444444444444"
    facility_id = "22222222-2222-4222-8222-222222222222"
    pdf = blank_pdf_bytes()
    storage_path = (
        f"{facility_id}/11111111-1111-4111-8111-111111111111/"
        "33333333-3333-4333-8333-333333333333.pdf"
    )
    calls = []

    def fake_supabase_request(method, table, token, *, params=None, **kwargs):
        calls.append((method, table, token, params))
        return [{
            "id": document_id,
            "facility_id": facility_id,
            "storage_path": storage_path,
            "file_type": "application/pdf",
            "file_size": len(pdf),
        }]

    storage_calls = []
    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)
    monkeypatch.setattr(
        routes,
        "download_supabase_storage_object",
        lambda path, token, *, max_bytes: storage_calls.append((path, token, max_bytes)) or pdf,
    )

    response = client.get(f"/api/documents/{document_id}/extract-text")

    assert response.status_code == 200
    assert response.json()["status"] == "NO_TEXT_FOUND"
    assert response.json()["page_count"] == 1
    assert calls[0][2] == "user-access-token"
    assert storage_calls == [(storage_path, "user-access-token", 20 * 1024 * 1024)]


def test_document_text_extraction_rejects_invalid_storage_path(
    monkeypatch,
    authenticated_user,
):
    document_id = "44444444-4444-4444-8444-444444444444"
    pdf = blank_pdf_bytes()
    monkeypatch.setattr(
        routes,
        "supabase_request",
        lambda *args, **kwargs: [{
            "id": document_id,
            "facility_id": "22222222-2222-4222-8222-222222222222",
            "storage_path": "wrong-facility/11111111-1111-4111-8111-111111111111/33333333-3333-4333-8333-333333333333.pdf",
            "file_type": "application/pdf",
            "file_size": len(pdf),
        }],
    )
    downloads = []
    monkeypatch.setattr(
        routes,
        "download_supabase_storage_object",
        lambda *args, **kwargs: downloads.append((args, kwargs)) or pdf,
    )

    response = client.get(f"/api/documents/{document_id}/extract-text")

    assert response.status_code == 502
    assert downloads == []


def test_workspace_assistant_uses_only_facility_scoped_records(monkeypatch, authenticated_user):
    facility_id = "22222222-2222-4222-8222-222222222222"
    source_id = "55555555-5555-4555-8555-555555555555"
    requirement = {
        "requirement_id": "SYNTHETIC-TEST-ONLY",
        "title": "Synthetic assistant fixture - not a legal requirement",
        "description": "Test fixture only.",
        "jurisdiction": "West Bengal",
        "applicable_facility_types": ["Clinic"],
        "applicable_conditions": {},
        "source_id": source_id,
        "provision_reference": "Synthetic provision",
        "required_supporting_documents": ["Fire NOC"],
        "official_application_url": None,
        "official_proforma_url": None,
        "verification_url": None,
        "effective_from": "2000-01-01",
        "effective_until": None,
        "last_verified_at": "2026-12-24T00:00:00Z",
        "source_status": "current",
        "human_review_status": "approved",
    }
    version = {
        "requirement_id": "SYNTHETIC-TEST-ONLY",
        "version": 1,
        "rule_definition": {"facility_types": ["Clinic"], "conditions": {}},
        "source_id": source_id,
        "effective_from": "2000-01-01",
        "effective_until": None,
        "human_review_status": "approved",
    }
    source = {
        "id": source_id,
        "title": "Synthetic source fixture",
        "issuing_authority": "Synthetic test authority",
        "official_source_url": "https://example.invalid/synthetic-source",
        "source_status": "current",
        "verification_status": "verified",
        "human_review_status": "approved",
        "last_verified_at": "2026-12-24T00:00:00Z",
    }
    calls = []

    def fake_supabase_request(method, table, token, *, params=None, **kwargs):
        calls.append((method, table, token, params))
        if table == "facilities":
            return [{
                "id": facility_id,
                "name": "Synthetic clinic",
                "facility_type": "Clinic",
                "state": "West Bengal",
                "city": "Kolkata",
                "district": "Kolkata",
                "organisation_size": "Small",
                "ownership_type": "private",
                "bed_capacity": 12,
                "services": {},
                "equipment": {},
                "staffing": {},
                "relevant_compliance_areas": [],
            }]
        if table == "regulatory_requirements":
            return [requirement]
        if table == "regulatory_rule_versions":
            return [version]
        if table == "regulatory_sources":
            return [source]
        if table == "compliance_evidence_links":
            return []
        if table == "uploaded_documents":
            return [{"id": "doc-1", "file_name": "policy.pdf", "document_category": "Policy"}]
        if table == "compliance_assessments":
            return []
        raise AssertionError(f"Unexpected Supabase table: {table}")

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)
    response = client.post(
        f"/api/facilities/{facility_id}/assistant/query",
        json={"question": "What evidence is missing?"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["intent"] == "missing_evidence"
    assert "Synthetic assistant fixture" in body["answer"]
    assert body["citations"][0]["source_url"] == source["official_source_url"]
    assert body["human_review_required"] is True
    assert all(call[2] == "user-access-token" for call in calls)
    scoped_queries = {
        call[1]: call[3]
        for call in calls
        if call[1] in {"compliance_evidence_links", "uploaded_documents", "compliance_assessments"}
    }
    assert set(scoped_queries) == {
        "compliance_evidence_links",
        "uploaded_documents",
        "compliance_assessments",
    }
    assert all(params["facility_id"] == f"eq.{facility_id}" for params in scoped_queries.values())


def test_workspace_assistant_rejects_blank_question(authenticated_user):
    response = client.post(
        "/api/facilities/22222222-2222-4222-8222-222222222222/assistant/query",
        json={"question": "   "},
    )

    assert response.status_code == 422


def test_workspace_assistant_returns_not_found_for_unavailable_facility(
    monkeypatch,
    authenticated_user,
):
    calls = []
    monkeypatch.setattr(
        routes,
        "supabase_request",
        lambda *args, **kwargs: calls.append((args, kwargs)) or [],
    )

    response = client.post(
        "/api/facilities/22222222-2222-4222-8222-222222222222/assistant/query",
        json={"question": "What evidence is missing?"},
    )

    assert response.status_code == 404
    assert len(calls) == 1
    assert calls[0][0][1] == "facilities"


def test_workspace_assistant_falls_back_when_evidence_expiry_migration_is_missing(
    monkeypatch,
    authenticated_user,
):
    facility_id = "22222222-2222-4222-8222-222222222222"
    calls = []

    monkeypatch.setattr(
        routes,
        "_load_facility_and_requirements",
        lambda facility_id, token: ({"id": facility_id}, []),
    )

    def fake_supabase_request(method, table, token, *, params=None, **kwargs):
        calls.append((table, params))
        if table == "compliance_evidence_links":
            if "expiry_date" in params["select"]:
                raise HTTPException(
                    status_code=400,
                    detail="column compliance_evidence_links.expiry_date does not exist",
                )
            return []
        if table in {"uploaded_documents", "compliance_assessments"}:
            return []
        raise AssertionError(f"Unexpected Supabase table: {table}")

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)

    response = client.post(
        f"/api/facilities/{facility_id}/assistant/query",
        json={"question": "What evidence is expiring soon?"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["intent"] == "expiring_evidence"
    assert "No saved evidence links have a recorded expiry date" in body["answer"]
    evidence_calls = [params for table, params in calls if table == "compliance_evidence_links"]
    assert len(evidence_calls) == 2
    assert "expiry_date" in evidence_calls[0]["select"]
    assert "expiry_date" not in evidence_calls[1]["select"]


def test_workspace_assistant_lists_expiring_evidence_from_saved_links(
    monkeypatch,
    authenticated_user,
):
    from datetime import date, timedelta

    facility_id = "22222222-2222-4222-8222-222222222222"
    requirement = {
        "requirement_id": "SYNTHETIC-TEST-ONLY",
        "title": "Synthetic expiry fixture - not a legal requirement",
        "description": "Test fixture only.",
        "jurisdiction": "West Bengal",
        "applicable_facility_types": ["Clinic"],
        "applicable_conditions": {},
        "source_id": "55555555-5555-4555-8555-555555555555",
        "provision_reference": "Synthetic provision",
        "required_supporting_documents": ["Fire NOC"],
        "official_application_url": None,
        "official_proforma_url": None,
        "verification_url": None,
        "effective_from": "2000-01-01",
        "effective_until": None,
        "last_verified_at": "2026-12-24T00:00:00Z",
        "source_status": "current",
        "human_review_status": "approved",
        "status": "APPLICABLE",
        "reason": "Synthetic approved rule match.",
        "source": {
            "title": "Synthetic source fixture",
            "url": "https://example.invalid/synthetic-source",
            "last_verified_at": "2026-12-24T00:00:00Z",
        },
    }
    monkeypatch.setattr(
        routes,
        "_load_facility_and_requirements",
        lambda facility_id, token: ({"id": facility_id}, [requirement]),
    )

    def fake_supabase_request(method, table, token, *, params=None, **kwargs):
        if table == "compliance_evidence_links":
            return [{
                "id": "88888888-8888-4888-8888-888888888888",
                "requirement_id": "SYNTHETIC-TEST-ONLY",
                "evidence_label": "Fire NOC",
                "uploaded_document_id": "99999999-9999-4999-8999-999999999999",
                "review_status": "reviewed",
                "expiry_date": (date.today() + timedelta(days=5)).isoformat(),
                "review_notes": "Synthetic note.",
            }]
        if table == "uploaded_documents":
            return [{
                "id": "99999999-9999-4999-8999-999999999999",
                "file_name": "synthetic-fire-noc.pdf",
                "document_category": "Fire safety",
            }]
        if table == "compliance_assessments":
            return []
        raise AssertionError(f"Unexpected Supabase table: {table}")

    monkeypatch.setattr(routes, "supabase_request", fake_supabase_request)

    response = client.post(
        f"/api/facilities/{facility_id}/assistant/query",
        json={"question": "What evidence is expiring soon?"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["intent"] == "expiring_evidence"
    assert "Expiring within 30 days:" in body["answer"]
    assert "Fire NOC: synthetic-fire-noc.pdf" in body["answer"]
    assert any(citation["kind"] == "facility_record" for citation in body["citations"])
    assert any(citation["kind"] == "regulatory_requirement" for citation in body["citations"])
