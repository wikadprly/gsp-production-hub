"""Tests for POST /parse-order (LLM selalu di-mock; tidak ada panggilan jaringan)."""

from __future__ import annotations

import asyncio
import json
from unittest.mock import AsyncMock, patch

import pytest

from app.config import settings
from app.schemas.parse_order import Barang, HasilParsing
from app.services.parser_service import (
    REF_PLACEHOLDER,
    LLMError,
    ParserService,
    load_prompt,
)

ORDER_TEXT = (
    "Selamat sore, Kak. saya mau pesan kaus sebanyak 180 buah. "
    "Target selesainya tanggal 20 September 2026. "
    "Tolong dicatat atas nama BEM NIRMALA."
)

MOCK_RESULT = HasilParsing(
    intent="pesanan_baru",
    nama_pelanggan="BEM NIRMALA",
    daftar_barang=[Barang(produk="Kaos", jumlah=180, satuan="buah", catatan=None)],
    deadline="2026-09-20",
    raw_text="mock",
    confidence=0.95,
)

# Output LLM "mentah" yang belum rapi → harus dinormalisasi post-processing
RAW_LLM_JSON = json.dumps(
    {
        "intent": "pesanan_baru",
        "nama_pelanggan": "BEM NIRMALA",
        "daftar_barang": [{"produk": "kaus", "jumlah": "180", "satuan": "Buah", "catatan": ""}],
        "deadline": "20 September 2026",
        "confidence": 1.4,
    }
)


@pytest.fixture
def llm_keys(monkeypatch):
    """Aktifkan Gemini dengan API key palsu."""
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-gemini-key")
    monkeypatch.setattr(settings, "GEMINI_MODEL", "gemini-test")


@pytest.fixture
def no_llm_keys(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")


# ── Kontrak endpoint ──────────────────────────────────────────────────────────
@pytest.mark.anyio
@patch(
    "app.services.parser_service.parser_service.parse",
    new_callable=AsyncMock,
    return_value=MOCK_RESULT,
)
async def test_parse_order_success(mock_parse, client):
    resp = await client.post("/parse-order", json={"raw_text": ORDER_TEXT})
    assert resp.status_code == 200
    body = resp.json()
    assert body["intent"] == "pesanan_baru"
    assert body["nama_pelanggan"] == "BEM NIRMALA"
    assert body["daftar_barang"][0]["produk"] == "Kaos"
    assert body["daftar_barang"][0]["jumlah"] == 180


@pytest.mark.anyio
async def test_parse_order_empty_text(client):
    resp = await client.post("/parse-order", json={"raw_text": ""})
    assert resp.status_code == 422


# ── Jalur LLM + post-processing ───────────────────────────────────────────────
@pytest.mark.anyio
@patch("app.services.parser_service.ParserService._call_llm", new_callable=AsyncMock)
async def test_llm_output_is_normalized(mock_llm, client, llm_keys):
    mock_llm.return_value = f"```json\n{RAW_LLM_JSON}\n```"
    resp = await client.post("/parse-order", json={"raw_text": ORDER_TEXT})
    assert resp.status_code == 200
    body = resp.json()
    assert body["sumber"] == "llm"
    assert body["model"] == "gemini/gemini-test"
    assert body["deadline"] == "2026-09-20"
    assert body["confidence"] == 1.0
    assert body["daftar_barang"] == [
        {"produk": "Kaos", "jumlah": 180, "satuan": "buah", "catatan": None, "harga_satuan": None}
    ]
    assert body["status_pembayaran"] is None


@pytest.mark.anyio
@patch("app.services.parser_service.ParserService._call_llm", new_callable=AsyncMock)
async def test_reference_date_is_injected_into_prompt(mock_llm, client, llm_keys):
    mock_llm.return_value = RAW_LLM_JSON
    resp = await client.post(
        "/parse-order",
        json={"raw_text": "mau pesan kaos 30 pcs buat besok, atas nama HIMA X", "tanggal_referensi": "2026-03-02"},
    )
    assert resp.status_code == 200
    system_prompt = mock_llm.await_args.args[1]
    assert "2026-03-02" in system_prompt
    assert REF_PLACEHOLDER not in system_prompt


# ── Fallback: tidak boleh lagi HTTP 500 ───────────────────────────────────────
@pytest.mark.anyio
@pytest.mark.parametrize(
    "failure",
    [
        Exception("429 RESOURCE_EXHAUSTED: quota exceeded"),
        Exception("401 API key not valid"),
    ],
)
async def test_llm_error_falls_back_to_rule_based(client, llm_keys, failure):
    with patch(
        "app.services.parser_service.ParserService._call_llm",
        new_callable=AsyncMock,
        side_effect=failure,
    ):
        resp = await client.post("/parse-order", json={"raw_text": ORDER_TEXT})
    assert resp.status_code == 200
    body = resp.json()
    assert body["sumber"] == "rule_based"
    assert body["model"] == "rule-based"
    assert body["nama_pelanggan"] == "BEM NIRMALA"
    assert body["deadline"] == "2026-09-20"
    assert body["daftar_barang"][0]["produk"] == "Kaos"
    assert body["daftar_barang"][0]["jumlah"] == 180
    assert body["confidence"] <= 0.7


@pytest.mark.anyio
@patch("app.services.parser_service.ParserService._call_llm", new_callable=AsyncMock)
async def test_invalid_json_falls_back_to_rule_based(mock_llm, client, llm_keys):
    mock_llm.return_value = "Maaf, saya tidak bisa membantu."
    resp = await client.post("/parse-order", json={"raw_text": ORDER_TEXT})
    assert resp.status_code == 200
    assert resp.json()["sumber"] == "rule_based"


@pytest.mark.anyio
async def test_timeout_falls_back_to_rule_based(client, llm_keys, monkeypatch):
    monkeypatch.setattr(settings, "LLM_TIMEOUT_SECONDS", 0.05)

    async def slow(*_args, **_kwargs):
        await asyncio.sleep(1)
        return RAW_LLM_JSON

    with patch("app.services.parser_service.ParserService._call_llm", side_effect=slow):
        resp = await client.post("/parse-order", json={"raw_text": ORDER_TEXT})
    assert resp.status_code == 200
    assert resp.json()["sumber"] == "rule_based"


@pytest.mark.anyio
@patch("app.services.parser_service.ParserService._call_llm", new_callable=AsyncMock)
async def test_missing_api_key_skips_llm(mock_llm, client, no_llm_keys):
    resp = await client.post("/parse-order", json={"raw_text": ORDER_TEXT})
    assert resp.status_code == 200
    assert resp.json()["sumber"] == "rule_based"
    mock_llm.assert_not_awaited()


@pytest.mark.anyio
@patch("app.services.parser_service.ParserService._call_llm", new_callable=AsyncMock)
async def test_placeholder_api_key_is_treated_as_missing(mock_llm, client, monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "your-gemini-api-key")
    resp = await client.post("/parse-order", json={"raw_text": ORDER_TEXT})
    assert resp.json()["sumber"] == "rule_based"
    mock_llm.assert_not_awaited()


# ── Unit: helper ──────────────────────────────────────────────────────────────
def test_extract_json_tolerates_surrounding_text():
    data = ParserService.extract_json('Berikut hasilnya:\n{"intent": "lainnya"}\nSemoga membantu')
    assert data == {"intent": "lainnya"}


def test_extract_json_rejects_garbage():
    with pytest.raises(LLMError):
        ParserService.extract_json("bukan json")


def test_postprocess_non_order_and_bad_values():
    res = ParserService.postprocess(
        {"intent": "INVALID", "nama_pelanggan": "null", "daftar_barang": {"produk": "rompi"},
         "deadline": "secepatnya", "confidence": "tinggi"},
        "x",
    )
    assert res.intent == "pesanan_baru"
    assert res.nama_pelanggan is None
    assert res.daftar_barang[0].produk == "Vest"
    assert res.deadline is None
    assert res.confidence == 0.8


@pytest.mark.parametrize("version", ["v1", "v2", "v3"])
def test_prompt_files_exist(version):
    prompt = load_prompt(version)
    assert "Kemeja PDH Organisasi" in prompt


def test_postprocess_price_and_payment():
    res = ParserService.postprocess(
        {"intent": "pesanan_baru", "nama_pelanggan": "HIMA X",
         "daftar_barang": [{"produk": "kaos", "jumlah": 10, "harga_satuan": "45rb"},
                           {"produk": "lanyard", "jumlah": 10, "harga_satuan": "Rp8.000"}],
         "status_pembayaran": "dp", "confidence": 0.9},
        "x",
    )
    assert [b.harga_satuan for b in res.daftar_barang] == [45000, 8000]
    assert res.status_pembayaran == "DP"

    lunas = ParserService.postprocess({"intent": "pesanan_baru", "status_pembayaran": "LUNAS"}, "x")
    assert lunas.status_pembayaran == "Lunas"
    invalid = ParserService.postprocess({"intent": "pesanan_baru", "status_pembayaran": "cicilan"}, "x")
    assert invalid.status_pembayaran is None


def test_postprocess_payment_ignored_for_non_order():
    res = ParserService.postprocess({"intent": "lainnya", "status_pembayaran": "Lunas"}, "x")
    assert res.status_pembayaran is None


@pytest.mark.anyio
async def test_rule_based_fallback_extracts_price_and_payment(client, no_llm_keys):
    text = "Kak mau pesan kaos 100 pcs harga 45rb per pcs, DP dulu ya. Atas nama HIMA SIPIL, deadline 20 Maret 2026"
    resp = await client.post("/parse-order", json={"raw_text": text, "tanggal_referensi": "2026-03-02"})
    body = resp.json()
    assert body["sumber"] == "rule_based"
    assert body["daftar_barang"][0]["jumlah"] == 100
    assert body["daftar_barang"][0]["harga_satuan"] == 45000
    assert body["status_pembayaran"] == "DP"


def test_prompt_v3_covers_price_and_payment():
    prompt = load_prompt("v3")
    assert REF_PLACEHOLDER in prompt
    assert '"harga_satuan"' in prompt and '"status_pembayaran"' in prompt
    assert prompt.count("JSON: {") >= 5


def test_prompt_v2_is_few_shot_with_reference_date():
    prompt = load_prompt("v2")
    assert REF_PLACEHOLDER in prompt
    assert prompt.count("JSON: {") >= 5


# ── Retry error sementara (5xx) ───────────────────────────────────────────────
class _FakeGeminiError(Exception):
    def __init__(self, code: int):
        super().__init__(f"{code} error")
        self.code = code


@pytest.mark.anyio
async def test_transient_503_is_retried_then_succeeds(client, llm_keys, monkeypatch):
    monkeypatch.setattr(settings, "LLM_RETRY_BACKOFF_SECONDS", 0)
    with patch(
        "app.services.parser_service.ParserService._call_llm",
        new_callable=AsyncMock,
        side_effect=[_FakeGeminiError(503), RAW_LLM_JSON],
    ) as mock_llm:
        resp = await client.post("/parse-order", json={"raw_text": ORDER_TEXT})
    assert resp.json()["sumber"] == "llm"
    assert mock_llm.await_count == 2


@pytest.mark.anyio
async def test_permanent_error_is_not_retried(client, llm_keys, monkeypatch):
    monkeypatch.setattr(settings, "LLM_RETRY_BACKOFF_SECONDS", 0)
    with patch(
        "app.services.parser_service.ParserService._call_llm",
        new_callable=AsyncMock,
        side_effect=_FakeGeminiError(429),
    ) as mock_llm:
        resp = await client.post("/parse-order", json={"raw_text": ORDER_TEXT})
    assert resp.json()["sumber"] == "rule_based"
    assert mock_llm.await_count == 1


@pytest.mark.anyio
async def test_retries_exhausted_falls_back(client, llm_keys, monkeypatch):
    monkeypatch.setattr(settings, "LLM_RETRY_BACKOFF_SECONDS", 0)
    with patch(
        "app.services.parser_service.ParserService._call_llm",
        new_callable=AsyncMock,
        side_effect=_FakeGeminiError(503),
    ) as mock_llm:
        resp = await client.post("/parse-order", json={"raw_text": ORDER_TEXT})
    assert resp.json()["sumber"] == "rule_based"
    assert mock_llm.await_count == settings.LLM_MAX_RETRIES + 1
