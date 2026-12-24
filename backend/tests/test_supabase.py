import httpx
import pytest
from fastapi import HTTPException

from app.core import supabase
from app.core.config import settings


def test_supabase_request_forwards_anon_key_and_user_token(monkeypatch):
    monkeypatch.setattr(settings, "supabase_url", "https://project.example.supabase.co")
    monkeypatch.setattr(settings, "supabase_anon_key", "public-anon-key")
    calls = []

    def fake_request(method, url, **kwargs):
        calls.append((method, url, kwargs))
        return httpx.Response(200, json=[{"id": "row-1"}])

    monkeypatch.setattr(supabase.httpx, "request", fake_request)

    result = supabase.supabase_request(
        "GET",
        "compliance_assessments",
        "signed-in-user-token",
        params={"facility_id": "eq.facility-1"},
    )

    assert result == [{"id": "row-1"}]
    method, url, kwargs = calls[0]
    assert method == "GET"
    assert url == "https://project.example.supabase.co/rest/v1/compliance_assessments"
    assert kwargs["headers"]["apikey"] == "public-anon-key"
    assert kwargs["headers"]["Authorization"] == "Bearer signed-in-user-token"
    assert kwargs["params"]["facility_id"] == "eq.facility-1"


def test_supabase_request_reports_missing_configuration(monkeypatch):
    monkeypatch.setattr(settings, "supabase_url", None)
    monkeypatch.setattr(settings, "supabase_anon_key", None)

    with pytest.raises(HTTPException) as error:
        supabase.supabase_request("GET", "uploaded_documents", "token")

    assert error.value.status_code == 503


def test_supabase_server_errors_are_reported_as_bad_gateway(monkeypatch):
    monkeypatch.setattr(settings, "supabase_url", "https://project.example.supabase.co")
    monkeypatch.setattr(settings, "supabase_anon_key", "public-anon-key")
    monkeypatch.setattr(
        supabase.httpx,
        "request",
        lambda *args, **kwargs: httpx.Response(500, json={"message": "database unavailable"}),
    )

    with pytest.raises(HTTPException) as error:
        supabase.supabase_request("GET", "uploaded_documents", "token")

    assert error.value.status_code == 502
    assert error.value.detail == "database unavailable"


def test_storage_download_forwards_user_token_and_enforces_size(monkeypatch):
    monkeypatch.setattr(settings, "supabase_url", "https://project.example.supabase.co")
    monkeypatch.setattr(settings, "supabase_anon_key", "public-anon-key")
    calls = []

    class StreamResponse:
        def __init__(self, response):
            self.response = response

        def __enter__(self):
            return self.response

        def __exit__(self, *args):
            self.response.close()

    def fake_stream(method, url, **kwargs):
        calls.append((method, url, kwargs))
        return StreamResponse(httpx.Response(200, content=b"%PDF-1.7"))

    monkeypatch.setattr(supabase.httpx, "stream", fake_stream)

    result = supabase.download_supabase_storage_object(
        "facility/user/file name.pdf",
        "signed-in-user-token",
        max_bytes=100,
    )

    assert result == b"%PDF-1.7"
    method, url, kwargs = calls[0]
    assert method == "GET"
    assert url.endswith("/storage/v1/object/niyam-documents/facility/user/file%20name.pdf")
    assert kwargs["headers"]["apikey"] == "public-anon-key"
    assert kwargs["headers"]["Authorization"] == "Bearer signed-in-user-token"


def test_storage_download_rejects_oversized_response(monkeypatch):
    monkeypatch.setattr(settings, "supabase_url", "https://project.example.supabase.co")
    monkeypatch.setattr(settings, "supabase_anon_key", "public-anon-key")

    class StreamResponse:
        def __enter__(self):
            return httpx.Response(200, content=b"four")

        def __exit__(self, *args):
            return None

    monkeypatch.setattr(supabase.httpx, "stream", lambda *args, **kwargs: StreamResponse())

    with pytest.raises(HTTPException) as error:
        supabase.download_supabase_storage_object("facility/user/file.pdf", "token", max_bytes=3)

    assert error.value.status_code == 413
