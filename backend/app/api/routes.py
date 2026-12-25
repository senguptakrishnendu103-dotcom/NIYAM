from datetime import date, datetime, timezone
from typing import Any, TypedDict
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from jwt import PyJWKClient
from jwt.exceptions import PyJWTError
from jwt.exceptions import PyJWKClientConnectionError

from app.assistant.workspace_assistant import answer_workspace_question
from app.compliance.rules_engine import (
    RuleDefinitionError,
    evaluate_requirements,
    validate_rule_definition,
)
from app.core.config import settings
from app.core.supabase import download_supabase_storage_object, supabase_request
from app.documents.pdf_extractor import PdfExtractionError, extract_pdf_text
from app.schemas.schemas import (
    AssessmentCreate,
    AssessmentResponse,
    ComplianceRequirementResponse,
    DocumentCreate,
    DocumentResponse,
    DocumentTextExtractionResponse,
    HealthResponse,
    RegulatoryAuthorityResponse,
    RegulatoryRequirementCreate,
    RegulatoryRequirementResponse,
    RegulatoryRequirementUpdate,
    RegulatoryRuleVersionCreate,
    RegulatoryRuleVersionResponse,
    RegulatoryRuleVersionReview,
    RegulatorySourceCreate,
    RegulatorySourceResponse,
    RegulatorySourceUpdate,
    WorkspaceAssistantQuery,
    WorkspaceAssistantResponse,
)

router = APIRouter()
bearer = HTTPBearer(auto_error=False)


class CurrentUser(TypedDict):
    id: str
    email: str | None
    access_token: str


@router.get("/health", response_model=HealthResponse)
def health():
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        supabase_configured=settings.supabase_configured,
    )


def get_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> CurrentUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="A valid Supabase access token is required")
    if not settings.supabase_url:
        raise HTTPException(status_code=503, detail="Backend Supabase configuration is missing")

    issuer = f"{settings.supabase_url.rstrip('/')}/auth/v1"
    try:
        jwks = PyJWKClient(f"{issuer}/.well-known/jwks.json")
        signing_key = jwks.get_signing_key_from_jwt(credentials.credentials)
        claims = jwt.decode(
            credentials.credentials,
            signing_key.key,
            algorithms=["ES256", "RS256"],
            audience="authenticated",
            issuer=issuer,
        )
    except PyJWKClientConnectionError as exc:
        raise HTTPException(status_code=503, detail="Supabase token verification service is unavailable") from exc
    except PyJWTError as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired Supabase access token") from exc

    if not claims.get("sub"):
        raise HTTPException(status_code=401, detail="Supabase access token has no user identity")
    return {
        "id": claims["sub"],
        "email": claims.get("email"),
        "access_token": credentials.credentials,
    }


@router.get("/me")
def current_user(user: CurrentUser = Depends(get_current_user)):
    return {"data": {"id": user["id"], "email": user["email"]}}


def get_regulatory_reviewer(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    reviewers = supabase_request(
        "GET",
        "regulatory_reviewers",
        user["access_token"],
        params={
            "select": "role",
            "user_id": f"eq.{user['id']}",
            "is_active": "eq.true",
        },
    )
    if not isinstance(reviewers, list) or not any(
        isinstance(reviewer, dict) and reviewer.get("role") in {"admin", "reviewer"}
        for reviewer in reviewers
    ):
        raise HTTPException(status_code=403, detail="Regulatory reviewer access is required")
    return user


@router.get("/regulatory/authorities", response_model=list[RegulatoryAuthorityResponse])
def list_regulatory_authorities(user: CurrentUser = Depends(get_current_user)):
    return supabase_request(
        "GET",
        "regulatory_authorities",
        user["access_token"],
        params={"select": "*", "order": "name.asc"},
    )


@router.get("/regulatory/sources", response_model=list[RegulatorySourceResponse])
def list_regulatory_sources(user: CurrentUser = Depends(get_current_user)):
    return supabase_request(
        "GET",
        "regulatory_sources",
        user["access_token"],
        params={"select": "*", "order": "title.asc"},
    )


def _postgrest_in_filter(values: list[str]) -> str:
    quoted_values = []
    for value in values:
        escaped = value.replace("\\", "\\\\").replace('"', '\\"')
        quoted_values.append(f'"{escaped}"')
    return f"in.({','.join(quoted_values)})"


def _load_facility_and_requirements(
    facility_id: UUID,
    access_token: str,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    facilities = supabase_request(
        "GET",
        "facilities",
        access_token,
        params={
            "select": (
                "id,name,facility_type,state,city,district,organisation_size,ownership_type,"
                "bed_capacity,services,equipment,staffing,relevant_compliance_areas"
            ),
            "id": f"eq.{facility_id}",
        },
    )
    if not isinstance(facilities, list) or any(not isinstance(item, dict) for item in facilities):
        raise HTTPException(status_code=502, detail="Supabase returned invalid facility data")
    if not facilities:
        raise HTTPException(status_code=404, detail="Facility was not found")
    facility = facilities[0]

    requirements = supabase_request(
        "GET",
        "regulatory_requirements",
        access_token,
        params={"select": "*", "order": "requirement_id.asc"},
    )
    if not isinstance(requirements, list) or any(
        not isinstance(item, dict) for item in requirements
    ):
        raise HTTPException(status_code=502, detail="Supabase returned invalid regulatory requirements")
    if not requirements:
        return facility, []

    today = date.today()
    requirement_ids = [item["requirement_id"] for item in requirements if item.get("requirement_id")]
    versions: list[dict[str, Any]] = []
    if requirement_ids:
        version_rows = supabase_request(
            "GET",
            "regulatory_rule_versions",
            access_token,
            params={
                "select": (
                    "requirement_id,version,rule_definition,source_id,effective_from,"
                    "effective_until,human_review_status"
                ),
                "requirement_id": _postgrest_in_filter(requirement_ids),
                "human_review_status": "eq.approved",
                "and": (
                    f"(or(effective_from.is.null,effective_from.lte.{today.isoformat()}),"
                    f"or(effective_until.is.null,effective_until.gte.{today.isoformat()}))"
                ),
                "order": "requirement_id.asc,version.desc",
            },
        )
        if not isinstance(version_rows, list) or any(
            not isinstance(item, dict) for item in version_rows
        ):
            raise HTTPException(status_code=502, detail="Supabase returned invalid regulatory rule versions")
        versions = version_rows

    versions_by_requirement: dict[str, list[dict[str, Any]]] = {}
    for version in versions:
        requirement_id = version.get("requirement_id")
        if isinstance(requirement_id, str):
            versions_by_requirement.setdefault(requirement_id, []).append(version)

    source_ids = {
        source_id
        for source_id in (
            [item.get("source_id") for item in requirements]
            + [version.get("source_id") for version in versions]
        )
        if isinstance(source_id, str)
    }
    sources_by_id: dict[str, dict[str, Any]] = {}
    if source_ids:
        source_rows = supabase_request(
            "GET",
            "regulatory_sources",
            access_token,
            params={
                "select": (
                    "id,title,issuing_authority,official_source_url,source_status,"
                    "verification_status,human_review_status,last_verified_at"
                ),
                "id": _postgrest_in_filter(sorted(source_ids)),
            },
        )
        if not isinstance(source_rows, list) or any(
            not isinstance(item, dict) for item in source_rows
        ):
            raise HTTPException(status_code=502, detail="Supabase returned invalid regulatory sources")
        sources_by_id = {
            item["id"]: item for item in source_rows if isinstance(item.get("id"), str)
        }

    checklist_requirements = []
    for requirement in requirements:
        requirement_id = requirement.get("requirement_id")
        matching_versions = versions_by_requirement.get(requirement_id, [])
        active_version = (
            matching_versions[0] if len(matching_versions) == 1 else None
        )
        source_id = (
            active_version.get("source_id") if active_version and active_version.get("source_id")
            else requirement.get("source_id")
        )
        source = sources_by_id.get(source_id) if isinstance(source_id, str) else None
        checklist_requirements.append(
            {
                **requirement,
                "source": source,
                "active_rule_version": active_version,
                "issuing_authority": (
                    requirement.get("issuing_authority")
                    or (source.get("issuing_authority") if source else None)
                ),
            }
        )

    profile = {
        **facility,
        "country": "India",
    }
    return facility, evaluate_requirements(profile, checklist_requirements, as_of=today)


@router.get(
    "/facilities/{facility_id}/requirements",
    response_model=list[ComplianceRequirementResponse],
)
def evaluate_facility_requirements(
    facility_id: UUID,
    user: CurrentUser = Depends(get_current_user),
):
    _, requirements = _load_facility_and_requirements(facility_id, user["access_token"])
    return requirements


def _validated_rows(value: object, detail: str) -> list[dict[str, Any]]:
    if not isinstance(value, list) or any(not isinstance(item, dict) for item in value):
        raise HTTPException(status_code=502, detail=detail)
    return value


@router.post(
    "/facilities/{facility_id}/assistant/query",
    response_model=WorkspaceAssistantResponse,
)
def query_workspace_assistant(
    facility_id: UUID,
    payload: WorkspaceAssistantQuery,
    user: CurrentUser = Depends(get_current_user),
):
    _, requirements = _load_facility_and_requirements(facility_id, user["access_token"])
    token = user["access_token"]
    evidence_query = {
        "facility_id": f"eq.{facility_id}",
        "order": "created_at.desc",
    }
    evidence_columns = "id,requirement_id,evidence_label,uploaded_document_id,review_status,created_at"
    try:
        evidence_links = _validated_rows(
            supabase_request(
                "GET",
                "compliance_evidence_links",
                token,
                params={
                    **evidence_query,
                    "select": f"{evidence_columns},expiry_date,review_notes",
                },
            ),
            "Supabase returned invalid compliance evidence links",
        )
    except HTTPException as exc:
        detail = exc.detail if isinstance(exc.detail, str) else ""
        missing_new_columns = exc.status_code == 400 and any(
            column in detail for column in ("expiry_date", "review_notes")
        )
        if not missing_new_columns:
            raise
        evidence_links = _validated_rows(
            supabase_request(
                "GET",
                "compliance_evidence_links",
                token,
                params={**evidence_query, "select": evidence_columns},
            ),
            "Supabase returned invalid compliance evidence links",
        )
    documents = _validated_rows(
        supabase_request(
            "GET",
            "uploaded_documents",
            token,
            params={
                "select": "id,file_name,document_category",
                "facility_id": f"eq.{facility_id}",
                "order": "uploaded_at.desc",
            },
        ),
        "Supabase returned invalid document metadata",
    )
    assessments = _validated_rows(
        supabase_request(
            "GET",
            "compliance_assessments",
            token,
            params={
                "select": "id,assessment_name,assessment_status,overall_progress,created_at",
                "facility_id": f"eq.{facility_id}",
                "order": "created_at.desc",
            },
        ),
        "Supabase returned invalid assessment records",
    )
    return answer_workspace_question(
        question=payload.question,
        requirements=requirements,
        evidence_links=evidence_links,
        documents=documents,
        assessments=assessments,
    )


@router.post("/regulatory/sources", response_model=RegulatorySourceResponse, status_code=201)
def create_regulatory_source(
    payload: RegulatorySourceCreate,
    user: CurrentUser = Depends(get_regulatory_reviewer),
):
    rows = supabase_request(
        "POST",
        "regulatory_sources",
        user["access_token"],
        params={"select": "*"},
        payload=payload.model_dump(mode="json", exclude_none=True),
        prefer="return=representation",
    )
    if not isinstance(rows, list) or not rows:
        raise HTTPException(status_code=502, detail="Supabase did not return the created source")
    return rows[0]


@router.patch("/regulatory/sources/{source_id}", response_model=RegulatorySourceResponse)
def update_regulatory_source(
    source_id: UUID,
    payload: RegulatorySourceUpdate,
    user: CurrentUser = Depends(get_regulatory_reviewer),
):
    update = payload.model_dump(mode="json", exclude_unset=True)
    source_content_fields = {
        "title",
        "issuing_authority",
        "official_source_url",
        "jurisdiction",
        "source_type",
        "authority_id",
        "publication_date",
        "effective_date",
        "version",
    }
    if source_content_fields.intersection(update):
        update.update({
            "source_status": "unknown",
            "verification_status": "unverified",
            "human_review_status": "pending_review",
            "last_verified_at": None,
        })
    rows = supabase_request(
        "PATCH",
        "regulatory_sources",
        user["access_token"],
        params={"id": f"eq.{source_id}", "select": "*"},
        payload=update,
        prefer="return=representation",
    )
    if not isinstance(rows, list) or not rows:
        raise HTTPException(status_code=404, detail="Regulatory source was not found")
    return rows[0]


def _get_reviewed_current_source(user: CurrentUser, source_id: UUID) -> dict[str, Any]:
    rows = supabase_request(
        "GET",
        "regulatory_sources",
        user["access_token"],
        params={
            "select": "id,official_source_url,source_status,verification_status,human_review_status,last_verified_at",
            "id": f"eq.{source_id}",
        },
    )
    if not isinstance(rows, list) or not rows or not isinstance(rows[0], dict):
        raise HTTPException(status_code=422, detail="An existing official source is required for approval")
    source = rows[0]
    if (
        source.get("source_status") != "current"
        or source.get("verification_status") != "verified"
        or source.get("human_review_status") != "approved"
        or not source.get("official_source_url")
        or not source.get("last_verified_at")
    ):
        raise HTTPException(
            status_code=422,
            detail="Approve and verify the current official source before approving this requirement or rule",
        )
    return source


def _postgrest_eq_filter(value: str) -> str:
    escaped = value.replace("\\", "\\\\").replace('"', '\\"')
    return f'eq."{escaped}"'


@router.get(
    "/regulatory/requirements",
    response_model=list[RegulatoryRequirementResponse],
)
def list_regulatory_requirements(user: CurrentUser = Depends(get_current_user)):
    return supabase_request(
        "GET",
        "regulatory_requirements",
        user["access_token"],
        params={"select": "*", "order": "jurisdiction.asc,title.asc"},
    )


@router.post(
    "/regulatory/requirements",
    response_model=RegulatoryRequirementResponse,
    status_code=201,
)
def create_regulatory_requirement(
    payload: RegulatoryRequirementCreate,
    user: CurrentUser = Depends(get_regulatory_reviewer),
):
    rows = supabase_request(
        "POST",
        "regulatory_requirements",
        user["access_token"],
        params={"select": "*"},
        payload={
            **payload.model_dump(mode="json", exclude_none=True),
            "source_status": "unknown",
            "human_review_status": "needs_research",
            "created_by": user["id"],
        },
        prefer="return=representation",
    )
    if not isinstance(rows, list) or not rows:
        raise HTTPException(status_code=502, detail="Supabase did not return the created requirement")
    return rows[0]


@router.patch(
    "/regulatory/requirements/{requirement_id}",
    response_model=RegulatoryRequirementResponse,
)
def update_regulatory_requirement(
    requirement_id: str,
    payload: RegulatoryRequirementUpdate,
    user: CurrentUser = Depends(get_regulatory_reviewer),
):
    current_rows = supabase_request(
        "GET",
        "regulatory_requirements",
        user["access_token"],
        params={
            "select": "requirement_id,source_id,source_status,human_review_status",
            "requirement_id": _postgrest_eq_filter(requirement_id),
        },
    )
    if not isinstance(current_rows, list) or not current_rows:
        raise HTTPException(status_code=404, detail="Regulatory requirement was not found")
    current = current_rows[0]
    update = payload.model_dump(mode="json", exclude_unset=True)
    target_source_id = update.get("source_id", current.get("source_id"))
    if payload.human_review_status == "approved":
        if update.get("source_status", current.get("source_status")) != "current":
            raise HTTPException(status_code=422, detail="A requirement can only be approved as current")
        if not target_source_id:
            raise HTTPException(status_code=422, detail="An official source is required before approval")
        _get_reviewed_current_source(user, UUID(str(target_source_id)))
        update.update({
            "source_status": "current",
            "last_verified_at": datetime.now(timezone.utc).isoformat(),
            "last_reviewed_by": user["id"],
        })
    elif "human_review_status" in update:
        update["last_reviewed_by"] = user["id"]
    elif (
        current.get("human_review_status") == "approved"
        and {
            "title",
            "description",
            "jurisdiction",
            "applicable_facility_types",
            "applicable_conditions",
            "issuing_authority_id",
            "regulatory_basis",
            "source_id",
            "provision_reference",
            "required_supporting_documents",
            "official_application_url",
            "official_proforma_url",
            "verification_url",
            "effective_from",
            "effective_until",
        }.intersection(update)
    ):
        update["human_review_status"] = "pending_review"
        update["last_reviewed_by"] = user["id"]

    rows = supabase_request(
        "PATCH",
        "regulatory_requirements",
        user["access_token"],
        params={
            "requirement_id": _postgrest_eq_filter(requirement_id),
            "select": "*",
        },
        payload=update,
        prefer="return=representation",
    )
    if not isinstance(rows, list) or not rows:
        raise HTTPException(status_code=404, detail="Regulatory requirement was not found")
    return rows[0]


@router.get(
    "/regulatory/requirements/{requirement_id}/versions",
    response_model=list[RegulatoryRuleVersionResponse],
)
def list_regulatory_rule_versions(
    requirement_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    requirements = supabase_request(
        "GET",
        "regulatory_requirements",
        user["access_token"],
        params={
            "select": "requirement_id",
            "requirement_id": _postgrest_eq_filter(requirement_id),
        },
    )
    if not isinstance(requirements, list) or not requirements:
        raise HTTPException(status_code=404, detail="Regulatory requirement was not found")
    return supabase_request(
        "GET",
        "regulatory_rule_versions",
        user["access_token"],
        params={
            "select": "*",
            "requirement_id": _postgrest_eq_filter(requirement_id),
            "order": "version.desc",
        },
    )


@router.post(
    "/regulatory/requirements/{requirement_id}/versions",
    response_model=RegulatoryRuleVersionResponse,
    status_code=201,
)
def create_regulatory_rule_version(
    requirement_id: str,
    payload: RegulatoryRuleVersionCreate,
    user: CurrentUser = Depends(get_regulatory_reviewer),
):
    requirements = supabase_request(
        "GET",
        "regulatory_requirements",
        user["access_token"],
        params={
            "select": "requirement_id,source_id",
            "requirement_id": _postgrest_eq_filter(requirement_id),
        },
    )
    if not isinstance(requirements, list) or not requirements:
        raise HTTPException(status_code=404, detail="Regulatory requirement was not found")
    try:
        validate_rule_definition(payload.rule_definition)
    except RuleDefinitionError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    rows = supabase_request(
        "POST",
        "regulatory_rule_versions",
        user["access_token"],
        params={"select": "*"},
        payload={
            **payload.model_dump(mode="json", exclude_none=True),
            "requirement_id": requirement_id,
            "human_review_status": "needs_research",
            "created_by": user["id"],
        },
        prefer="return=representation",
    )
    if not isinstance(rows, list) or not rows:
        raise HTTPException(status_code=502, detail="Supabase did not return the created rule version")
    return rows[0]


@router.patch(
    "/regulatory/requirements/{requirement_id}/versions/{version_id}",
    response_model=RegulatoryRuleVersionResponse,
)
def review_regulatory_rule_version(
    requirement_id: str,
    version_id: UUID,
    payload: RegulatoryRuleVersionReview,
    user: CurrentUser = Depends(get_regulatory_reviewer),
):
    version_rows = supabase_request(
        "GET",
        "regulatory_rule_versions",
        user["access_token"],
        params={
            "select": "*",
            "id": f"eq.{version_id}",
            "requirement_id": _postgrest_eq_filter(requirement_id),
        },
    )
    if not isinstance(version_rows, list) or not version_rows:
        raise HTTPException(status_code=404, detail="Regulatory rule version was not found")
    version = version_rows[0]
    update: dict[str, object] = {
        "human_review_status": payload.human_review_status,
        "reviewed_by": user["id"],
        "reviewed_at": datetime.now(timezone.utc).isoformat(),
    }
    if payload.human_review_status == "approved":
        requirement_rows = supabase_request(
            "GET",
            "regulatory_requirements",
            user["access_token"],
            params={
                "select": "source_id,source_status,human_review_status",
                "requirement_id": _postgrest_eq_filter(requirement_id),
            },
        )
        if not isinstance(requirement_rows, list) or not requirement_rows:
            raise HTTPException(status_code=404, detail="Regulatory requirement was not found")
        requirement = requirement_rows[0]
        if (
            requirement.get("human_review_status") != "approved"
            or requirement.get("source_status") != "current"
        ):
            raise HTTPException(
                status_code=422,
                detail="Approve the requirement and verify its current source before approving a rule version",
            )
        target_source_id = version.get("source_id") or requirement.get("source_id")
        if not target_source_id:
            raise HTTPException(status_code=422, detail="An official source is required before approval")
        _get_reviewed_current_source(user, UUID(str(target_source_id)))
        try:
            validate_rule_definition(version.get("rule_definition"))
        except RuleDefinitionError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    rows = supabase_request(
        "PATCH",
        "regulatory_rule_versions",
        user["access_token"],
        params={"id": f"eq.{version_id}", "select": "*"},
        payload=update,
        prefer="return=representation",
    )
    if not isinstance(rows, list) or not rows:
        raise HTTPException(status_code=404, detail="Regulatory rule version was not found")
    return rows[0]


@router.get("/assessments", response_model=list[AssessmentResponse])
def list_assessments(
    facility_id: UUID = Query(),
    user: CurrentUser = Depends(get_current_user),
):
    return supabase_request(
        "GET",
        "compliance_assessments",
        user["access_token"],
        params={
            "select": "*",
            "facility_id": f"eq.{facility_id}",
            "order": "created_at.desc",
        },
    )


@router.post("/assessments", response_model=AssessmentResponse, status_code=201)
def create_assessment(payload: AssessmentCreate, user: CurrentUser = Depends(get_current_user)):
    rows = supabase_request(
        "POST",
        "compliance_assessments",
        user["access_token"],
        params={"select": "*"},
        payload={
            "facility_id": str(payload.facility_id),
            "assessment_name": payload.assessment_name,
            "assessment_status": "Not yet assessed",
            "overall_progress": 0,
            "created_by": user["id"],
        },
        prefer="return=representation",
    )
    if not isinstance(rows, list) or not rows:
        raise HTTPException(status_code=502, detail="Supabase did not return the created assessment")
    return rows[0]


@router.get("/documents", response_model=list[DocumentResponse])
def list_documents(
    facility_id: UUID = Query(),
    user: CurrentUser = Depends(get_current_user),
):
    return supabase_request(
        "GET",
        "uploaded_documents",
        user["access_token"],
        params={
            "select": "*",
            "facility_id": f"eq.{facility_id}",
            "order": "uploaded_at.desc",
        },
    )


@router.post("/documents", response_model=DocumentResponse, status_code=201)
def create_document(payload: DocumentCreate, user: CurrentUser = Depends(get_current_user)):
    path_parts = payload.storage_path.split("/")
    expected_prefix = f"{payload.facility_id}/{user['id']}/"
    if (
        len(path_parts) != 3
        or not payload.storage_path.startswith(expected_prefix)
        or not path_parts[2].endswith(".pdf")
    ):
        raise HTTPException(status_code=422, detail="Storage path must belong to this user and facility")
    try:
        UUID(path_parts[2][:-4])
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Storage path must contain a UUID PDF filename") from exc

    rows = supabase_request(
        "POST",
        "uploaded_documents",
        user["access_token"],
        params={"select": "*"},
        payload={
            "facility_id": str(payload.facility_id),
            "uploaded_by": user["id"],
            "file_name": payload.file_name,
            "storage_path": payload.storage_path,
            "file_type": "application/pdf",
            "file_size": payload.file_size,
            "document_category": payload.document_category,
            "processing_status": "uploaded",
            "review_status": "Not reviewed",
        },
        prefer="return=representation",
    )
    if not isinstance(rows, list) or not rows:
        raise HTTPException(status_code=502, detail="Supabase did not return the created document")
    return rows[0]


@router.get(
    "/documents/{document_id}/extract-text",
    response_model=DocumentTextExtractionResponse,
)
def extract_document_text(
    document_id: UUID,
    user: CurrentUser = Depends(get_current_user),
):
    documents = supabase_request(
        "GET",
        "uploaded_documents",
        user["access_token"],
        params={
            "select": "id,facility_id,storage_path,file_type,file_size",
            "id": f"eq.{document_id}",
        },
    )
    if not isinstance(documents, list) or any(not isinstance(item, dict) for item in documents):
        raise HTTPException(status_code=502, detail="Supabase returned invalid document metadata")
    if not documents:
        raise HTTPException(status_code=404, detail="Document was not found")
    document = documents[0]
    if document.get("file_type") != "application/pdf":
        raise HTTPException(status_code=415, detail="Only PDF documents can be extracted")
    if not isinstance(document.get("file_size"), int) or document["file_size"] > 20 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Document exceeds the extraction size limit")

    storage_path = document.get("storage_path")
    facility_id = document.get("facility_id")
    if not isinstance(storage_path, str) or not isinstance(facility_id, str):
        raise HTTPException(status_code=502, detail="Document storage metadata is incomplete")
    path_parts = storage_path.split("/")
    try:
        valid_path = (
            len(path_parts) == 3
            and str(UUID(path_parts[0])) == facility_id
            and str(UUID(path_parts[1])) == path_parts[1]
            and path_parts[2].endswith(".pdf")
            and str(UUID(path_parts[2][:-4])) == path_parts[2][:-4]
        )
    except ValueError:
        valid_path = False
    if not valid_path:
        raise HTTPException(status_code=502, detail="Document storage path is invalid")

    content = download_supabase_storage_object(
        storage_path,
        user["access_token"],
        max_bytes=20 * 1024 * 1024,
    )
    try:
        return extract_pdf_text(content)
    except PdfExtractionError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
