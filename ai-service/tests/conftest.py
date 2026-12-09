"""Shared test fixtures."""

from __future__ import annotations

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.services.intent_service import intent_service
from app.services.risk_service import risk_service


@pytest.fixture
async def client():
    """Async test client for FastAPI (ensures startup models are loaded)."""
    risk_service.load_model()
    intent_service.load_model()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
