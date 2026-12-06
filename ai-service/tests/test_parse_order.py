"""Tes /parse-order tanpa memanggil Gemini sungguhan (panggilan API di-mock)."""

from datetime import date

import pytest
from google.genai import errors as genai_errors

from app.schemas.parse_order import Barang, HasilParsing
from app.services import parser_service

TEKS = "Sore kak, mau pesan kaus 3 lusin atas nama HMJ Manajemen, deadline 20 Desember. DP dulu ya."


def mock_gemini(monkeypatch, *, raw: str | None = None, exc: Exception | None = None):
    captured: dict = {}

    async def fake_call(settings, system_prompt, teks):
        captured["system_prompt"] = system_prompt
        captured["teks"] = teks
        if exc is not None:
            raise exc
        return HasilParsing.model_validate_json(raw)

    monkeypatch.setattr(parser_service, "_call_gemini", fake_call)
    return captured


def test_tanpa_api_key_berhasil_false(client_factory):
    with client_factory(gemini_api_key="") as client:
        res = client.post("/parse-order", json={"teks": TEKS})
    assert res.status_code == 200
    body = res.json()
    assert body["berhasil"] is False
    assert body["data"] is None
    assert "GEMINI_API_KEY" in body["pesan_error"]
    assert body["model_ai"] == "gemini-test"
    assert body["versi_prompt"] == "v1"


def test_parsing_sukses(client_factory, monkeypatch):
    raw = (
        '{"intent":"pesanan_baru","tugas":"HMJ Manajemen","barang":"Kaos","jumlah":36,'
        '"deadline":"2026-12-20","harga":null,"pembayaran":"DP","catatan":null,"field_tidak_yakin":[]}'
    )
    captured = mock_gemini(monkeypatch, raw=raw)
    with client_factory(gemini_api_key="abc") as client:
        res = client.post(
            "/parse-order", json={"teks": TEKS, "sumber": "whatsapp", "tanggal_pesan": "2026-12-05"}
        )
    body = res.json()
    assert body["berhasil"] is True
    assert body["pesan_error"] is None
    assert body["data"]["barang"] == "Kaos"
    assert body["data"]["jumlah"] == 36
    assert body["data"]["pembayaran"] == "DP"
    assert body["data"]["field_tidak_yakin"] == []
    assert "2026-12-05" in captured["system_prompt"]
    assert "Sabtu" in captured["system_prompt"]
    assert captured["teks"] == TEKS


def test_field_wajib_kosong_ditandai(client_factory, monkeypatch):
    raw = '{"intent":"pesanan_baru","barang":"Vest","jumlah":20,"field_tidak_yakin":["harga"]}'
    mock_gemini(monkeypatch, raw=raw)
    with client_factory(gemini_api_key="abc") as client:
        body = client.post("/parse-order", json={"teks": "pesan rompi 20"}).json()
    assert body["berhasil"] is True
    assert body["data"]["field_tidak_yakin"] == ["harga", "tugas", "deadline"]


def test_bukan_pesanan_tidak_ditandai(client_factory, monkeypatch):
    mock_gemini(monkeypatch, raw='{"intent":"pertanyaan_produk","barang":"Plakat"}')
    with client_factory(gemini_api_key="abc") as client:
        body = client.post("/parse-order", json={"teks": "harga plakat berapa kak?"}).json()
    assert body["data"]["field_tidak_yakin"] == []


def test_alias_text_dari_backend(client_factory, monkeypatch):
    mock_gemini(monkeypatch, raw='{"intent":"lainnya"}')
    with client_factory(gemini_api_key="abc") as client:
        res = client.post("/parse-order", json={"text": "halo kak"})
    assert res.status_code == 200
    assert res.json()["berhasil"] is True


@pytest.mark.parametrize(
    "exc, potongan_pesan",
    [
        (genai_errors.ClientError(429, {"error": {"message": "quota"}}), "Kuota"),
        (genai_errors.ServerError(503, {"error": {"message": "down"}}), "HTTP 503"),
        (TimeoutError("lambat"), "timeout"),
    ],
)
def test_gemini_gagal(client_factory, monkeypatch, exc, potongan_pesan):
    mock_gemini(monkeypatch, exc=exc)
    with client_factory(gemini_api_key="abc") as client:
        body = client.post("/parse-order", json={"teks": TEKS}).json()
    assert body["berhasil"] is False
    assert body["data"] is None
    assert potongan_pesan in body["pesan_error"]


def test_json_tidak_valid(client_factory, monkeypatch):
    mock_gemini(monkeypatch, raw='{"intent":"pesanan_baru","deadline":"20 Desember"}')
    with client_factory(gemini_api_key="abc") as client:
        body = client.post("/parse-order", json={"teks": TEKS}).json()
    assert body["berhasil"] is False
    assert "tidak sesuai skema" in body["pesan_error"]


@pytest.mark.parametrize("payload", [{"teks": "hi"}, {"teks": "x" * 5001}, {"teks": TEKS, "sumber": "ig"}, {}])
def test_validasi_request(client_factory, payload):
    with client_factory() as client:
        assert client.post("/parse-order", json=payload).status_code == 422


def test_prompt_template_terisi():
    prompt = parser_service.build_system_prompt("v1", date(2026, 12, 7), "excel")
    assert "2026-12-07 (Senin)" in prompt
    assert "Sumber pesan: excel" in prompt
    assert "{" not in prompt


def test_schema_bisa_dipakai_gemini():
    """Pastikan SDK google-genai bisa mengonversi HasilParsing menjadi response_schema."""
    from google import genai
    from google.genai import _transformers

    schema = _transformers.t_schema(genai.Client(api_key="dummy"), HasilParsing)
    props = schema.properties
    assert schema.required == ["intent"]
    assert props["barang"].enum == [b.value for b in Barang]
    assert props["jumlah"].nullable is True
    assert "lusin" in props["jumlah"].description
