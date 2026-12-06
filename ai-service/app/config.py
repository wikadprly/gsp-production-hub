import logging
from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent  # folder ai-service/
# Gemini menolak batas waktu di bawah 10 detik ("Minimum allowed deadline is 10s").
MIN_GEMINI_TIMEOUT_MS = 10000

logger = logging.getLogger(__name__)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash"
    gemini_timeout_ms: int = 10000
    prompt_version: str = "v1"
    model_path: str = "models/risk_model.joblib"
    allowed_origins: str = "http://localhost:4000,http://localhost:5173"

    @field_validator("gemini_timeout_ms")
    @classmethod
    def _min_timeout(cls, v: int) -> int:
        if v < MIN_GEMINI_TIMEOUT_MS:
            logger.warning(
                "GEMINI_TIMEOUT_MS=%s di bawah minimum Gemini, dinaikkan ke %s.", v, MIN_GEMINI_TIMEOUT_MS
            )
            return MIN_GEMINI_TIMEOUT_MS
        return v

    @property
    def origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def model_file(self) -> Path:
        path = Path(self.model_path)
        return path if path.is_absolute() else BASE_DIR / path


@lru_cache
def get_settings() -> Settings:
    return Settings()
