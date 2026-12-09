"""Tests for POST /classify-intent, 15 ambiguous/OOC edge cases, and /parse-order pre-filter."""

from __future__ import annotations

from pathlib import Path
from unittest.mock import AsyncMock, patch

import pandas as pd
import pytest

from app.services.intent_service import IntentService

EDGE_CASES_PATH = (
    Path(__file__).resolve().parent.parent
    / "data"
    / "synthetic"
    / "intent_edge_cases.csv"
)


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("text", "expected_intent", "expected_parse"),
    [
        (
            "Halo kak, mau pesan kaos 100 pcs untuk acara BEM tanggal 20 November 2026",
            "pesanan_baru",
            True,
        ),
        (
            "Min harga jaket angkatan per pcs berapa ya dan minimal order berapa?",
            "pertanyaan_produk",
            False,
        ),
        (
            "Kak hasil sablon kaos kami banyak yang luntur, bisa minta revisi?",
            "keluhan",
            False,
        ),
        (
            "Kak jual sepatu futsal ukuran 42 gak?",
            "lainnya",
            False,
        ),
    ],
)
async def test_classify_intent_four_classes(
    client, text: str, expected_intent: str, expected_parse: bool
):
    resp = await client.post("/classify-intent", json={"raw_text": text})
    assert resp.status_code == 200
    body = resp.json()
    assert body["intent"] == expected_intent
    assert body["should_parse_order"] is expected_parse
    assert body["model_version"] == "1.1.0"
    assert 0.0 <= body["confidence"] <= 1.0


@pytest.mark.anyio
async def test_classify_intent_empty_text_returns_422(client):
    resp = await client.post("/classify-intent", json={"raw_text": ""})
    assert resp.status_code == 422


@pytest.mark.anyio
async def test_classify_intent_15_edge_cases_robustness(client):
    df_edge = pd.read_csv(EDGE_CASES_PATH)
    assert len(df_edge) >= 15

    ooc_correct = 0
    ooc_total = 0
    results_by_id = {}

    for row in df_edge.itertuples(index=False):
        resp = await client.post("/classify-intent", json={"raw_text": row.text})
        assert resp.status_code == 200
        body = resp.json()
        results_by_id[row.id] = body
        if row.case_type == "out_of_context":
            ooc_total += 1
            if body["intent"] == "lainnya":
                ooc_correct += 1

    # 100% out-of-context tersaring ke 'lainnya'
    assert ooc_correct == ooc_total == 7

    # Slang WA & bahasa Jawa-Semarang terklasifikasi tepat
    assert results_by_id["EDGE-03"]["intent"] == "keluhan"
    assert results_by_id["EDGE-04"]["intent"] == "pesanan_baru"
    assert results_by_id["EDGE-05"]["intent"] == "pertanyaan_produk"


@pytest.mark.anyio
@patch(
    "app.services.parser_service.ParserService._call_llm",
    new_callable=AsyncMock,
)
async def test_parse_order_prefilter_skips_llm_for_non_order(mock_gemini, client):
    resp = await client.post(
        "/parse-order",
        json={"raw_text": "Kak jual sepatu futsal ukuran 42 gak?"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["intent"] == "lainnya"
    assert body["daftar_barang"] == []
    mock_gemini.assert_not_awaited()


def test_intent_service_fallback_when_model_missing(tmp_path: Path):
    svc = IntentService(model_path=tmp_path / "nonexistent.joblib")
    svc.load_model()
    assert not svc.is_model_loaded
    assert svc.model_version == "rule-based-fallback"

    res = svc.classify("Halo kak mau pesan kaos 50 pcs")
    assert res.intent == "pesanan_baru"
    assert res.should_parse_order is True
