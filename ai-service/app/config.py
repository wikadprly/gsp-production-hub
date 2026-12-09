"""Application settings loaded from environment / .env file."""

from __future__ import annotations

from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

_AI_SERVICE_DIR = Path(__file__).resolve().parent.parent
_ROOT_DIR = _AI_SERVICE_DIR.parent


class Settings(BaseSettings):
    """Centralised configuration — values come from env vars, root `.env`, or `ai-service/.env`."""

    model_config = SettingsConfigDict(
        env_file=(str(_ROOT_DIR / ".env"), str(_AI_SERVICE_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_ENV: Literal["development", "staging", "production"] = "development"
    LOG_LEVEL: str = "INFO"
    PORT: int = 8000

    ALLOWED_ORIGINS: str = "http://localhost:3000,http://localhost:5173"

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    LLM_TEMPERATURE: float = 0.1
    LLM_TIMEOUT_SECONDS: float = 20.0
    # Retry otomatis untuk error sementara Gemini (HTTP 500/502/503/504), di dalam batas
    # LLM_TIMEOUT_SECONDS yang sama. Error permanen (401/403/429/400) tidak di-retry.
    LLM_MAX_RETRIES: int = 2
    LLM_RETRY_BACKOFF_SECONDS: float = 1.0
    # Versi system prompt di app/prompts/parse_order_<versi>.txt
    PARSER_PROMPT_VERSION: str = "v3"

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]


settings = Settings()
