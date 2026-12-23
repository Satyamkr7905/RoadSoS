"""Runtime configuration loaded from environment variables.

All keys are optional. When a key is missing the relevant service falls back
to deterministic local logic / mocked responses so the hackathon demo always
keeps working.
"""

from __future__ import annotations

from functools import lru_cache
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ── AI providers ────────────────────────────────────────────────────────
    gemini_api_key: str = Field(default="", alias="GEMINI_API_KEY")
    openrouteservice_api_key: str = Field(default="", alias="OPENROUTESERVICE_API_KEY")

    # ── Notifications ───────────────────────────────────────────────────────
    twilio_account_sid: str = Field(default="", alias="TWILIO_ACCOUNT_SID")
    twilio_auth_token: str = Field(default="", alias="TWILIO_AUTH_TOKEN")
    twilio_from_number: str = Field(default="", alias="TWILIO_FROM_NUMBER")
    twilio_default_country_code: str = Field(default="91", alias="TWILIO_DEFAULT_COUNTRY_CODE")
    whatsapp_phone_id: str = Field(default="", alias="WHATSAPP_PHONE_ID")
    whatsapp_token: str = Field(default="", alias="WHATSAPP_TOKEN")

    # ── Firebase (optional) ───────────────────────────────────────────────
    firebase_credentials: str = Field(default="", alias="FIREBASE_CREDENTIALS")
    firebase_project_id: str = Field(default="", alias="FIREBASE_PROJECT_ID")
    firebase_db_url: str = Field(default="", alias="FIREBASE_DB_URL")

    # ── Agent orchestration (optional) ────────────────────────────────────
    use_crewai: bool = Field(default=False, alias="USE_CREWAI")

    # ── App ─────────────────────────────────────────────────────────────────
    cors_origins: str = Field(default="*", alias="CORS_ORIGINS")
    app_name: str = "RoadSoS"
    app_version: str = "0.1.0"

    @property
    def cors_origin_list(self) -> List[str]:
        if self.cors_origins.strip() == "*":
            return ["*"]
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def gemini_enabled(self) -> bool:
        return bool(self.gemini_api_key)

    @property
    def twilio_enabled(self) -> bool:
        return bool(self.twilio_account_sid and self.twilio_auth_token and self.twilio_from_number)

    @property
    def whatsapp_enabled(self) -> bool:
        return bool(self.whatsapp_phone_id and self.whatsapp_token)

    @property
    def ors_enabled(self) -> bool:
        return bool(self.openrouteservice_api_key)

    @property
    def firebase_enabled(self) -> bool:
        return bool(self.firebase_credentials)


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
