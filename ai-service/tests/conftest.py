import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import app


def make_settings(**overrides) -> Settings:
    base = dict(gemini_api_key="", gemini_model="gemini-test", prompt_version="v1")
    base.update(overrides)
    return Settings(_env_file=None, **base)


@pytest.fixture
def client_factory():
    """Buat TestClient dengan Settings tertentu (tanpa membaca .env lokal)."""

    def _factory(**overrides) -> TestClient:
        app.dependency_overrides[get_settings] = lambda: make_settings(**overrides)
        return TestClient(app)

    yield _factory
    app.dependency_overrides.clear()
