"""Tests for POST /risk-score using binary probability (0-1), level, and alasan."""

from __future__ import annotations

from pathlib import Path

import pytest

from app.schemas.risk_score import RiskScoreRequest
from app.services.risk_service import RiskService


@pytest.mark.anyio
async def test_risk_score_high_risk_from_dates(client):
    # Contoh baris 1 Data Dummy: BEM NIRMALA 2064 (selisih -7 hari -> Tinggi)
    payload = {
        "barang": "Kaos",
        "jumlah": 180,
        "progres": "Diterima",
        "estimasi_sisa_pengerjaan": 8,
        "deadline": "2026-09-20",
        "waktu_penilaian": "2026-09-19",
    }
    resp = await client.post("/risk-score", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert 0.0 <= body["risk_score"] <= 1.0
    assert body["risk_score"] >= body["thresholds"]["tinggi"]
    assert body["level"] == "Tinggi"
    assert body["model_version"] == "1.0.0"
    assert "180 Kaos" in body["alasan"]
    assert "kekurangan 7 hari" in body["alasan"]
    assert body["features_used"]["Sisa Hari Deadline"] == 1
    assert body["features_used"]["Selisih Waktu Pengerjaan"] == -7


@pytest.mark.anyio
async def test_risk_score_low_risk_safe_buffer(client):
    payload = {
        "barang": "Kaos",
        "jumlah": 50,
        "progres": "Produksi",
        "estimasi_sisa_pengerjaan": 3,
        "sisa_hari_deadline": 12,
    }
    resp = await client.post("/risk-score", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert 0.0 <= body["risk_score"] < body["thresholds"]["sedang"]
    assert body["level"] == "Rendah"
    assert "50 Kaos" in body["alasan"]
    assert body["features_used"]["Selisih Waktu Pengerjaan"] == 9


@pytest.mark.anyio
async def test_risk_score_completed_order(client):
    payload = {
        "barang": "Lanyard",
        "jumlah": 150,
        "progres": "Selesai",
        "estimasi_sisa_pengerjaan": 0,
        "sisa_hari_deadline": 5,
    }
    resp = await client.post("/risk-score", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert body["risk_score"] == 0.0
    assert body["level"] == "Rendah"
    assert "Selesai" in body["alasan"]


@pytest.mark.anyio
async def test_risk_score_missing_deadline(client):
    resp = await client.post(
        "/risk-score",
        json={
            "barang": "Pin",
            "jumlah": 400,
            "progres": "Diterima",
            "estimasi_sisa_pengerjaan": 5,
        },
    )
    assert resp.status_code == 422


def test_risk_service_fallback_when_model_missing(tmp_path: Path):
    svc = RiskService(model_path=tmp_path / "nonexistent.joblib")
    svc.load_model()
    assert not svc.is_model_loaded
    assert svc.model_version == "rule-based-fallback"

    res = svc.predict(
        RiskScoreRequest(
            barang="Jaket Angkatan",
            jumlah=120,
            progres="Diterima",
            estimasi_sisa_pengerjaan=10,
            sisa_hari_deadline=5,
        )
    )
    assert 0.0 <= res.risk_score <= 1.0
    assert res.level == "Tinggi"
    assert "120 Jaket Angkatan" in res.alasan
