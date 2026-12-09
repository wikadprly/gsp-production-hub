"""Tests for GET /health."""

from __future__ import annotations

import pytest


@pytest.mark.anyio
async def test_health_returns_ok(client):
    resp = await client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["risk_model_loaded"] is True
    assert body["risk_model_version"] == "1.0.0"
    assert body["intent_model_loaded"] is True
    assert body["intent_model_version"] == "1.1.0"
