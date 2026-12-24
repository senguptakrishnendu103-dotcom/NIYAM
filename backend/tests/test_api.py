from types import SimpleNamespace

from fastapi.testclient import TestClient
import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from app.api import routes
from app.core.config import settings
from app.main import app

client = TestClient(app)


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
