from urllib.parse import quote

import httpx
from fastapi import HTTPException

from app.core.config import settings


def supabase_request(
    method: str,
    table: str,
    access_token: str,
    *,
    params: dict[str, str] | None = None,
    payload: dict[str, object] | None = None,
    prefer: str | None = None,
) -> object:
    if not settings.supabase_configured:
        raise HTTPException(status_code=503, detail="Backend Supabase configuration is missing")

    headers = {
        "apikey": settings.supabase_anon_key or "",
        "Authorization": f"Bearer {access_token}",
        "Accept": "application/json",
    }
    if payload is not None:
        headers["Content-Type"] = "application/json"
    if prefer:
        headers["Prefer"] = prefer

    try:
        response = httpx.request(
            method,
            f"{settings.supabase_url}/rest/v1/{table}",
            headers=headers,
            params=params,
            json=payload,
            timeout=10,
        )
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=503, detail="Supabase request timed out") from exc
    except httpx.RequestError as exc:
        raise HTTPException(status_code=503, detail="Supabase is unavailable") from exc

    if response.is_error:
        try:
            error = response.json()
        except ValueError:
            error = None
        detail = error.get("message") if isinstance(error, dict) else None
        raise HTTPException(
            status_code=response.status_code if response.status_code < 500 else 502,
            detail=detail or "Supabase could not complete the request",
        )

    if response.status_code == 204:
        return None
    try:
        return response.json()
    except ValueError as exc:
        raise HTTPException(status_code=502, detail="Supabase returned an invalid response") from exc


def download_supabase_storage_object(
    storage_path: str,
    access_token: str,
    *,
    max_bytes: int,
) -> bytes:
    if not settings.supabase_configured:
        raise HTTPException(status_code=503, detail="Backend Supabase configuration is missing")

    encoded_path = "/".join(quote(part, safe="") for part in storage_path.split("/"))
    headers = {
        "apikey": settings.supabase_anon_key or "",
        "Authorization": f"Bearer {access_token}",
        "Accept": "application/pdf",
    }
    content = []
    total_bytes = 0
    try:
        with httpx.stream(
            "GET",
            f"{settings.supabase_url.rstrip('/')}/storage/v1/object/niyam-documents/{encoded_path}",
            headers=headers,
            timeout=20,
        ) as response:
            if response.is_error:
                if response.status_code == 404:
                    raise HTTPException(status_code=404, detail="Stored PDF was not found")
                if response.status_code in {401, 403}:
                    raise HTTPException(status_code=403, detail="Facility access to the stored PDF was denied")
                raise HTTPException(
                    status_code=response.status_code if response.status_code < 500 else 502,
                    detail="Supabase Storage could not return the PDF",
                )
            for chunk in response.iter_bytes():
                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise HTTPException(status_code=413, detail="Stored PDF exceeds the extraction size limit")
                content.append(chunk)
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=503, detail="Supabase Storage request timed out") from exc
    except httpx.RequestError as exc:
        raise HTTPException(status_code=503, detail="Supabase Storage is unavailable") from exc

    return b"".join(content)
