from collections.abc import Iterable, Mapping
from datetime import date, datetime
from typing import Any


ConditionResult = bool | None
_MISSING = object()


class RuleDefinitionError(ValueError):
    pass


def validate_rule_definition(rule_definition: object) -> None:
    if not isinstance(rule_definition, Mapping):
        raise RuleDefinitionError("Rule definition must be an object")
    if not set(rule_definition).issubset({"facility_types", "conditions"}):
        raise RuleDefinitionError("Rule definition contains unsupported fields")
    facility_types = rule_definition.get("facility_types")
    if (
        not isinstance(facility_types, list)
        or not facility_types
        or any(not isinstance(value, str) or not value.strip() for value in facility_types)
    ):
        raise RuleDefinitionError("Rule definition must contain non-empty facility_types")
    _validate_condition(rule_definition.get("conditions", {}))


def _validate_condition(condition: object) -> None:
    if condition == {} or condition is None:
        return
    if not isinstance(condition, Mapping):
        raise RuleDefinitionError("Conditions must be objects")

    boolean_keys = [key for key in ("all", "any", "not") if key in condition]
    if boolean_keys:
        if len(boolean_keys) != 1 or len(condition) != 1:
            raise RuleDefinitionError("A boolean condition must contain exactly one of all, any, or not")
        operator = boolean_keys[0]
        operand = condition[operator]
        if operator == "not":
            _validate_condition(operand)
            return
        if not isinstance(operand, list) or not operand:
            raise RuleDefinitionError(f"{operator} conditions must be a non-empty list")
        for child in operand:
            _validate_condition(child)
        return

    if not set(condition).issubset({"field", "operator", "value"}):
        raise RuleDefinitionError("Leaf conditions contain unsupported fields")
    field = condition.get("field")
    operator = condition.get("operator")
    if not isinstance(field, str) or not field or not isinstance(operator, str):
        raise RuleDefinitionError("Leaf conditions require a field and operator")
    field_parts = field.split(".")
    map_fields = {"services", "equipment", "staffing"}
    scalar_fields = {
        "country",
        "state",
        "city",
        "district",
        "facility_type",
        "organisation_size",
        "ownership_type",
        "bed_capacity",
        "relevant_compliance_areas",
    }
    if (
        any(not part for part in field_parts)
        or field_parts[0] not in scalar_fields | map_fields
        or (field_parts[0] in scalar_fields and len(field_parts) != 1)
        or (field_parts[0] in map_fields and len(field_parts) != 2)
    ):
        raise RuleDefinitionError(f"Unsupported condition field: {field}")
    allowed = {"eq", "neq", "in", "not_in", "gt", "gte", "lt", "lte", "exists", "contains"}
    if operator not in allowed:
        raise RuleDefinitionError(f"Unsupported condition operator: {operator}")
    expected = condition.get("value", _MISSING)
    if operator == "exists":
        if expected is not _MISSING and not isinstance(expected, bool):
            raise RuleDefinitionError("Condition operator exists requires a boolean value")
        return
    if expected is _MISSING:
        raise RuleDefinitionError(f"Condition operator {operator} requires a value")
    if operator in {"in", "not_in"} and not isinstance(expected, list):
        raise RuleDefinitionError(f"Condition operator {operator} requires a list value")
    if operator in {"gt", "gte", "lt", "lte"} and (
        not isinstance(expected, (int, float, str)) or isinstance(expected, bool)
    ):
        raise RuleDefinitionError(f"Condition operator {operator} requires a number or string value")
    if operator == "contains" and isinstance(expected, (list, dict)):
        raise RuleDefinitionError("Condition operator contains requires a scalar value")


def evaluate_requirements(
    profile: Mapping[str, Any],
    requirements: Iterable[Mapping[str, Any]],
    *,
    as_of: date | None = None,
) -> list[dict[str, Any]]:
    evaluation_date = as_of or date.today()
    checklist: list[dict[str, Any]] = []

    for requirement in requirements:
        if not _matches_profile_scope(profile, requirement):
            continue
        result = _evaluate_requirement(profile, requirement, evaluation_date)
        if result is not None:
            checklist.append(result)
    return checklist


def _matches_profile_scope(
    profile: Mapping[str, Any],
    requirement: Mapping[str, Any],
) -> bool:
    facility_types = requirement.get("applicable_facility_types")
    facility_type = profile.get("facility_type")
    if isinstance(facility_types, list) and facility_types and isinstance(facility_type, str):
        if "all" not in {value.casefold() for value in facility_types if isinstance(value, str)} and not any(
            isinstance(value, str) and value.casefold() == facility_type.casefold()
            for value in facility_types
        ):
            return False

    jurisdiction = requirement.get("jurisdiction")
    if not isinstance(jurisdiction, str) or not jurisdiction.strip():
        return True
    if jurisdiction.casefold() in {"india", "central"}:
        country = profile.get("country")
        return not isinstance(country, str) or country.casefold() in {"india", "in"}

    state = profile.get("state")
    return not isinstance(state, str) or state.casefold() == jurisdiction.casefold()


def _evaluate_requirement(
    profile: Mapping[str, Any],
    requirement: Mapping[str, Any],
    as_of: date,
) -> dict[str, Any] | None:
    if requirement.get("source_status") == "superseded":
        return None
    if requirement.get("human_review_status") == "rejected":
        return None

    source = requirement.get("source")
    version = requirement.get("active_rule_version")
    if isinstance(source, Mapping) and (
        source.get("source_status") == "superseded"
        or source.get("human_review_status") == "rejected"
    ):
        return None
    if isinstance(version, Mapping) and version.get("human_review_status") == "rejected":
        return None
    if not _is_reviewable(requirement, source, version):
        return _checklist_item(requirement, "NEEDS_RESEARCH", "Source and rule version require authorised review.")

    if not isinstance(source, Mapping) or not isinstance(version, Mapping):
        return _checklist_item(requirement, "NEEDS_RESEARCH", "Source and rule version are incomplete.")
    if source.get("source_status") != "current":
        return _checklist_item(requirement, "NEEDS_RESEARCH", "The source is not confirmed as current.")

    effective_from = _optional_date(requirement.get("effective_from"), "effective_from")
    effective_until = _optional_date(requirement.get("effective_until"), "effective_until")
    version_start = _optional_date(version.get("effective_from"), "version.effective_from")
    version_end = _optional_date(version.get("effective_until"), "version.effective_until")
    if effective_from and as_of < effective_from:
        return None
    if effective_until and as_of > effective_until:
        return None
    if version_start and as_of < version_start:
        return None
    if version_end and as_of > version_end:
        return None

    jurisdiction_match = _jurisdiction_matches(profile, requirement.get("jurisdiction"))
    if jurisdiction_match is False:
        return None
    if jurisdiction_match is None:
        return _checklist_item(requirement, "NEEDS_INFORMATION", "Facility location is needed to determine jurisdiction.")

    rule_definition = version.get("rule_definition")
    validate_rule_definition(rule_definition)
    if not isinstance(rule_definition, Mapping):
        raise RuleDefinitionError("Rule definition must be an object")
    facility_types = rule_definition.get("facility_types")
    if not isinstance(facility_types, list):
        raise RuleDefinitionError("Rule definition must contain facility_types")

    facility_type = profile.get("facility_type")
    if not isinstance(facility_type, str) or not facility_type.strip():
        return _checklist_item(requirement, "NEEDS_INFORMATION", "Facility type is needed to determine applicability.")
    if "all" not in {value.casefold() for value in facility_types if isinstance(value, str)} and not any(
        isinstance(value, str) and value.casefold() == facility_type.casefold()
        for value in facility_types
    ):
        return None

    condition = rule_definition.get("conditions", {})
    matches = _evaluate_condition(profile, condition)
    if matches is None:
        return _checklist_item(requirement, "NEEDS_INFORMATION", "More facility details are needed to evaluate this rule.")
    if not matches:
        return _checklist_item(requirement, "NOT_APPLICABLE", "The approved rule conditions do not match this facility.")
    return _checklist_item(requirement, "APPLICABLE", "Approved rule conditions match this facility.")


def _is_reviewable(
    requirement: Mapping[str, Any],
    source: object,
    version: object,
) -> bool:
    if requirement.get("human_review_status") != "approved":
        return False
    if requirement.get("source_status") != "current":
        return False
    if not requirement.get("last_verified_at"):
        return False
    if not isinstance(source, Mapping):
        return False
    if (
        source.get("source_status") != "current"
        or source.get("verification_status") != "verified"
        or source.get("human_review_status") != "approved"
        or not source.get("official_source_url")
        or not source.get("last_verified_at")
    ):
        return False
    if not isinstance(version, Mapping):
        return False
    return version.get("human_review_status") == "approved"


def _jurisdiction_matches(profile: Mapping[str, Any], jurisdiction: object) -> bool | None:
    if not isinstance(jurisdiction, str) or not jurisdiction.strip():
        return None
    if jurisdiction.casefold() in {"india", "central"}:
        country = profile.get("country")
        if not isinstance(country, str) or not country.strip():
            return None
        return country.casefold() in {"india", "in"}

    state = profile.get("state")
    if not isinstance(state, str) or not state.strip():
        return None
    return state.casefold() == jurisdiction.casefold()


def _evaluate_condition(profile: Mapping[str, Any], condition: object) -> ConditionResult:
    if condition == {} or condition is None:
        return True
    if not isinstance(condition, Mapping):
        raise RuleDefinitionError("Conditions must be objects")

    boolean_keys = [key for key in ("all", "any", "not") if key in condition]
    if boolean_keys:
        if len(boolean_keys) != 1 or len(condition) != 1:
            raise RuleDefinitionError("A boolean condition must contain exactly one of all, any, or not")
        operator = boolean_keys[0]
        operand = condition[operator]
        if operator == "not":
            result = _evaluate_condition(profile, operand)
            return None if result is None else not result
        if not isinstance(operand, list) or not operand:
            raise RuleDefinitionError(f"{operator} conditions must be a non-empty list")
        results = [_evaluate_condition(profile, child) for child in operand]
        if operator == "all":
            if False in results:
                return False
            return None if None in results else True
        if True in results:
            return True
        return None if None in results else False

    field = condition.get("field")
    operator = condition.get("operator")
    if not set(condition).issubset({"field", "operator", "value"}):
        raise RuleDefinitionError("Leaf conditions contain unsupported fields")
    if not isinstance(field, str) or not field or not isinstance(operator, str):
        raise RuleDefinitionError("Leaf conditions require a field and operator")
    allowed = {"eq", "neq", "in", "not_in", "gt", "gte", "lt", "lte", "exists", "contains"}
    if operator not in allowed:
        raise RuleDefinitionError(f"Unsupported condition operator: {operator}")

    actual = _lookup(profile, field)
    expected = condition.get("value", _MISSING)
    if operator == "exists":
        expected_exists = True if expected is _MISSING else expected
        if not isinstance(expected_exists, bool):
            raise RuleDefinitionError("Condition operator exists requires a boolean value")
        return (actual is not _MISSING and actual is not None) is expected_exists
    if actual is _MISSING or actual is None:
        return None
    if expected is _MISSING:
        raise RuleDefinitionError(f"Condition operator {operator} requires a value")

    if operator == "eq":
        return actual == expected
    if operator == "neq":
        return actual != expected
    if operator in {"in", "not_in"}:
        if not isinstance(expected, list):
            raise RuleDefinitionError(f"Condition operator {operator} requires a list value")
        result = actual in expected
        return result if operator == "in" else not result
    if operator == "contains":
        if not isinstance(actual, (str, list, tuple, dict)):
            raise RuleDefinitionError("Condition operator contains requires a string, list, or object field")
        return expected in actual

    try:
        if operator == "gt":
            return actual > expected
        if operator == "gte":
            return actual >= expected
        if operator == "lt":
            return actual < expected
        return actual <= expected
    except TypeError as exc:
        raise RuleDefinitionError(f"Values for condition operator {operator} are not comparable") from exc


def _lookup(profile: Mapping[str, Any], field: str) -> object:
    if any(not part for part in field.split(".")):
        raise RuleDefinitionError("Condition field paths cannot contain empty segments")
    value: object = profile
    for part in field.split("."):
        if not isinstance(value, Mapping) or part not in value:
            return _MISSING
        value = value[part]
    return value


def _optional_date(value: object, field: str) -> date | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        try:
            return date.fromisoformat(value)
        except ValueError as exc:
            raise RuleDefinitionError(f"{field} must be an ISO date") from exc
    raise RuleDefinitionError(f"{field} must be an ISO date")


def _checklist_item(
    requirement: Mapping[str, Any],
    status: str,
    reason: str,
) -> dict[str, Any]:
    source = requirement.get("source")
    source = source if isinstance(source, Mapping) else {}
    return {
        "requirement_id": requirement.get("requirement_id"),
        "title": requirement.get("title"),
        "description": requirement.get("description"),
        "required_supporting_documents": (
            requirement.get("required_supporting_documents")
            if isinstance(requirement.get("required_supporting_documents"), list)
            else []
        ),
        "status": status,
        "human_review_required": True,
        "reason": reason,
        "jurisdiction": requirement.get("jurisdiction"),
        "issuing_authority": requirement.get("issuing_authority"),
        "provision_reference": requirement.get("provision_reference"),
        "official_application_url": requirement.get("official_application_url"),
        "official_proforma_url": requirement.get("official_proforma_url"),
        "verification_url": requirement.get("verification_url"),
        "source": {
            "title": source.get("title"),
            "url": source.get("official_source_url"),
            "last_verified_at": source.get("last_verified_at"),
        },
    }
