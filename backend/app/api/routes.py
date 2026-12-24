from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from jwt import PyJWKClient
from jwt.exceptions import PyJWTError
from jwt.exceptions import PyJWKClientConnectionError

from app.core.config import settings
from app.schemas.schemas import HealthResponse

router = APIRouter()
bearer = HTTPBearer(auto_error=False)


@router.get("/health", response_model=HealthResponse)
def health():
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        supabase_configured=settings.supabase_configured,
    )


def get_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> dict:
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
    return {"id": claims["sub"], "email": claims.get("email")}


@router.get("/me")
def current_user(user: dict = Depends(get_current_user)):
    return {"data": user}
