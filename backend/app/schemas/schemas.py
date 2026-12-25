from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator, model_validator


class HealthResponse(BaseModel):
    status: str
    service: str
    supabase_configured: bool


class AssessmentCreate(BaseModel):
    facility_id: UUID
    assessment_name: str = Field(min_length=1, max_length=200)

    @field_validator("assessment_name")
    @classmethod
    def strip_assessment_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Assessment name cannot be blank")
        return value


class AssessmentResponse(BaseModel):
    id: UUID
    facility_id: UUID
    assessment_name: str
    assessment_status: str
    overall_progress: int
    created_by: UUID
    created_at: datetime
    updated_at: datetime


class DocumentCreate(BaseModel):
    facility_id: UUID
    file_name: str = Field(min_length=1, max_length=255)
    storage_path: str = Field(min_length=1, max_length=512)
    file_size: int = Field(gt=0, le=20 * 1024 * 1024)
    document_category: str = Field(min_length=1, max_length=100)

    @field_validator("file_name", "document_category")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Value cannot be blank")
        return value


class DocumentResponse(BaseModel):
    id: UUID
    facility_id: UUID
    uploaded_by: UUID
    file_name: str
    storage_path: str
    file_type: Literal["application/pdf"]
    file_size: int
    document_category: str
    processing_status: Literal["uploaded", "pending", "processing", "processed", "failed"]
    review_status: str
    uploaded_at: datetime
    updated_at: datetime


class DocumentTextExtractionResponse(BaseModel):
    status: Literal["TEXT_EXTRACTED", "NO_TEXT_FOUND"]
    page_count: int
    pages_checked: int
    pages_with_text: int
    text: str
    text_truncated: bool


RegulatorySourceType = Literal["act", "rule", "regulation", "guidance", "portal", "form", "other"]
RegulatorySourceStatus = Literal["current", "superseded", "unavailable", "unknown"]
HumanReviewStatus = Literal["needs_research", "pending_review", "approved", "rejected"]


class RegulatoryAuthorityResponse(BaseModel):
    id: UUID
    code: str
    name: str
    jurisdiction: str
    official_website: str


class RegulatorySourceCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=300)
    issuing_authority: str | None = Field(default=None, max_length=250)
    official_source_url: HttpUrl
    jurisdiction: str = Field(min_length=1, max_length=120)
    source_type: RegulatorySourceType
    authority_id: UUID | None = None
    publication_date: date | None = None
    effective_date: date | None = None
    version: str | None = Field(default=None, max_length=100)
    source_notes: str | None = None

    @field_validator("title", "issuing_authority", "jurisdiction", "version")
    @classmethod
    def strip_source_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Value cannot be blank")
        return value


class RegulatorySourceUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=300)
    issuing_authority: str | None = Field(default=None, max_length=250)
    official_source_url: HttpUrl | None = None
    jurisdiction: str | None = Field(default=None, min_length=1, max_length=120)
    source_type: RegulatorySourceType | None = None
    authority_id: UUID | None = None
    publication_date: date | None = None
    effective_date: date | None = None
    version: str | None = Field(default=None, max_length=100)
    source_status: RegulatorySourceStatus | None = None
    verification_status: Literal["unverified", "verified", "unavailable"] | None = None
    human_review_status: HumanReviewStatus | None = None
    last_verified_at: datetime | None = None
    source_notes: str | None = None

    @model_validator(mode="after")
    def validate_update_fields(self):
        if not self.model_fields_set:
            raise ValueError("At least one source field must be supplied")
        for field in ("title", "jurisdiction", "source_type"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        return self

    @field_validator("title", "issuing_authority", "jurisdiction", "version")
    @classmethod
    def strip_source_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Value cannot be blank")
        return value


class RegulatorySourceResponse(BaseModel):
    id: UUID
    title: str
    issuing_authority: str | None
    official_source_url: str | None
    jurisdiction: str | None
    publication_date: date | None
    effective_date: date | None
    version: str | None
    last_verified_at: datetime | None
    verification_status: str
    authority_id: UUID | None
    source_type: RegulatorySourceType
    source_status: RegulatorySourceStatus
    human_review_status: HumanReviewStatus
    source_notes: str | None
    created_at: datetime
    updated_at: datetime


class RegulatoryRequirementCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requirement_id: str = Field(min_length=2, max_length=120)
    title: str = Field(min_length=1, max_length=250)
    description: str = ""
    jurisdiction: str = Field(min_length=1, max_length=120)
    applicable_facility_types: list[str] = Field(default_factory=list)
    applicable_conditions: dict[str, object] = Field(default_factory=dict)
    issuing_authority_id: UUID | None = None
    regulatory_basis: str | None = None
    source_id: UUID | None = None
    provision_reference: str | None = None
    required_supporting_documents: list[str] = Field(default_factory=list)
    official_application_url: HttpUrl | None = None
    official_proforma_url: HttpUrl | None = None
    verification_url: HttpUrl | None = None
    effective_from: date | None = None
    effective_until: date | None = None

    @field_validator("requirement_id", "title", "jurisdiction")
    @classmethod
    def strip_requirement_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Value cannot be blank")
        return value

    @model_validator(mode="after")
    def validate_effective_range(self):
        if self.effective_until and self.effective_from and self.effective_until < self.effective_from:
            raise ValueError("effective_until cannot be before effective_from")
        return self


class RegulatoryRequirementUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=250)
    description: str | None = None
    jurisdiction: str | None = Field(default=None, min_length=1, max_length=120)
    applicable_facility_types: list[str] | None = None
    applicable_conditions: dict[str, object] | None = None
    issuing_authority_id: UUID | None = None
    regulatory_basis: str | None = None
    source_id: UUID | None = None
    provision_reference: str | None = None
    required_supporting_documents: list[str] | None = None
    official_application_url: HttpUrl | None = None
    official_proforma_url: HttpUrl | None = None
    verification_url: HttpUrl | None = None
    effective_from: date | None = None
    effective_until: date | None = None
    source_status: RegulatorySourceStatus | None = None
    human_review_status: HumanReviewStatus | None = None

    @model_validator(mode="after")
    def validate_update_fields(self):
        if not self.model_fields_set:
            raise ValueError("At least one requirement field must be supplied")
        for field in (
            "title",
            "description",
            "jurisdiction",
            "applicable_facility_types",
            "applicable_conditions",
            "source_status",
            "human_review_status",
        ):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        if (
            self.effective_until
            and self.effective_from
            and self.effective_until < self.effective_from
        ):
            raise ValueError("effective_until cannot be before effective_from")
        return self

    @field_validator("title", "jurisdiction")
    @classmethod
    def strip_requirement_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Value cannot be blank")
        return value


class RegulatoryRequirementResponse(BaseModel):
    requirement_id: str
    title: str
    description: str
    jurisdiction: str
    applicable_facility_types: list[str]
    applicable_conditions: dict[str, object]
    issuing_authority_id: UUID | None
    regulatory_basis: str | None
    source_id: UUID | None
    provision_reference: str | None
    required_supporting_documents: list[str]
    official_application_url: str | None
    official_proforma_url: str | None
    verification_url: str | None
    effective_from: date | None
    effective_until: date | None
    last_verified_at: datetime | None
    source_status: RegulatorySourceStatus
    human_review_status: HumanReviewStatus
    created_by: UUID | None
    last_reviewed_by: UUID | None
    created_at: datetime
    updated_at: datetime


class RegulatoryRuleVersionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: int = Field(gt=0)
    rule_definition: dict[str, object]
    source_id: UUID | None = None
    effective_from: date | None = None
    effective_until: date | None = None

    @model_validator(mode="after")
    def validate_effective_range(self):
        if self.effective_until and self.effective_from and self.effective_until < self.effective_from:
            raise ValueError("effective_until cannot be before effective_from")
        return self


class RegulatoryRuleVersionReview(BaseModel):
    model_config = ConfigDict(extra="forbid")

    human_review_status: HumanReviewStatus


class RegulatoryRuleVersionResponse(BaseModel):
    id: UUID
    requirement_id: str
    version: int
    rule_definition: dict[str, object]
    source_id: UUID | None
    effective_from: date | None
    effective_until: date | None
    human_review_status: HumanReviewStatus
    reviewed_by: UUID | None
    reviewed_at: datetime | None
    created_by: UUID | None
    created_at: datetime


class ComplianceRequirementSource(BaseModel):
    title: str | None
    url: str | None
    last_verified_at: datetime | None


class ComplianceRequirementResponse(BaseModel):
    requirement_id: str | None
    title: str | None
    description: str | None
    required_supporting_documents: list[str]
    status: Literal[
        "APPLICABLE",
        "NOT_APPLICABLE",
        "NEEDS_INFORMATION",
        "NEEDS_RESEARCH",
    ]
    human_review_required: bool
    reason: str
    jurisdiction: str | None
    issuing_authority: str | None
    provision_reference: str | None
    official_application_url: str | None
    official_proforma_url: str | None
    verification_url: str | None
    source: ComplianceRequirementSource


WorkspaceAssistantIntent = Literal[
    "missing_evidence",
    "expiring_evidence",
    "review_preparation",
    "assessment_summary",
    "requirement_search",
]


class WorkspaceAssistantQuery(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=1, max_length=500)

    @field_validator("question")
    @classmethod
    def strip_question(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Question cannot be blank")
        return value


class WorkspaceAssistantCitation(BaseModel):
    kind: Literal["regulatory_requirement", "facility_record"]
    id: str | None
    title: str
    detail: str | None
    status: str | None
    source_title: str | None
    source_url: str | None
    last_verified_at: datetime | None


class WorkspaceAssistantResponse(BaseModel):
    intent: WorkspaceAssistantIntent
    answer: str
    citations: list[WorkspaceAssistantCitation]
    disclaimer: str
    human_review_required: bool = True
