from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator


class Settings(BaseSettings):
    app_name: str = "NIYAM API"
    environment: str = "development"
    cors_origins: str = "http://localhost:5173"
    supabase_url: str | None = None
    supabase_anon_key: str | None = None

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @field_validator("supabase_url")
    @classmethod
    def validate_supabase_url(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        from urllib.parse import urlparse

        parsed = urlparse(value)
        if parsed.scheme not in {"https", "http"} or not parsed.netloc:
            raise ValueError("SUPABASE_URL must be a valid HTTP(S) project URL")
        return value.rstrip("/")

    @field_validator("supabase_anon_key")
    @classmethod
    def validate_supabase_anon_key(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        if not (value.startswith("sb_publishable_") or value.startswith("eyJ")):
            raise ValueError("SUPABASE_ANON_KEY must be a Supabase publishable or legacy anon key")
        return value

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_anon_key)


settings = Settings()
