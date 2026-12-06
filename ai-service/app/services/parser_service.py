"""Parsing teks chat/Excel menjadi data pesanan memakai Gemini structured output."""

from __future__ import annotations

import logging
import time
from datetime import date
from functools import lru_cache
from pathlib import Path

from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import ValidationError

from app.config import Settings
from app.schemas.parse_order import HasilParsing, Intent, ParseOrderRequest, ParseOrderResponse

logger = logging.getLogger(__name__)

PROMPTS_DIR = Path(__file__).resolve().parent.parent / "prompts"
HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
FIELD_WAJIB_PESANAN = ("tugas", "barang", "jumlah", "deadline")


class ParserError(Exception):
    """Kegagalan yang pesannya aman ditampilkan ke backend/admin."""


@lru_cache
def load_prompt(version: str) -> str:
    path = PROMPTS_DIR / f"parse_order_{version}.txt"
    if not path.is_file():
        raise ParserError(f"File prompt versi '{version}' tidak ditemukan ({path.name}).")
    return path.read_text(encoding="utf-8")


def build_system_prompt(version: str, tanggal_pesan: date, sumber: str) -> str:
    return load_prompt(version).format(
        tanggal_pesan=tanggal_pesan.isoformat(),
        hari_pesan=HARI[tanggal_pesan.weekday()],
        sumber=sumber,
    )


@lru_cache
def _get_client(api_key: str, timeout_ms: int) -> genai.Client:
    return genai.Client(api_key=api_key.strip(), http_options=types.HttpOptions(timeout=timeout_ms))


def _postprocess(hasil: HasilParsing) -> HasilParsing:
    """Aturan deterministik setelah output model: tandai field wajib yang kosong."""
    tidak_yakin = list(dict.fromkeys(f.strip() for f in hasil.field_tidak_yakin if f.strip()))
    if hasil.intent == Intent.pesanan_baru:
        for field in FIELD_WAJIB_PESANAN:
            if getattr(hasil, field) is None and field not in tidak_yakin:
                tidak_yakin.append(field)
    return hasil.model_copy(update={"field_tidak_yakin": tidak_yakin})


async def _call_gemini(settings: Settings, system_prompt: str, teks: str) -> HasilParsing:
    client = _get_client(settings.gemini_api_key, settings.gemini_timeout_ms)
    response = await client.aio.models.generate_content(
        model=settings.gemini_model,
        contents=teks,
        config=types.GenerateContentConfig(
            system_instruction=system_prompt,
            response_mime_type="application/json",
            response_schema=HasilParsing,
            temperature=0.0,
            automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
        ),
    )
    raw = response.text
    if not raw:
        raise ParserError("Gemini tidak mengembalikan teks (kemungkinan diblokir safety filter).")
    # Validasi ulang sendiri agar validator skema (format tanggal, dll.) ikut berjalan.
    return HasilParsing.model_validate_json(raw)


def _describe_error(exc: Exception) -> str:
    if isinstance(exc, ParserError):
        return str(exc)
    if isinstance(exc, ValidationError):
        return f"Output Gemini tidak sesuai skema: {exc.error_count()} kesalahan validasi."
    if isinstance(exc, genai_errors.APIError):
        if exc.code == 429:
            return "Kuota Gemini API habis atau terkena rate limit (HTTP 429)."
        if exc.code in (401, 403) or "API_KEY_INVALID" in str(exc):
            return f"GEMINI_API_KEY tidak valid atau tidak punya akses (HTTP {exc.code})."
        detail = (exc.message or "").strip()[:200]
        return f"Gemini API mengembalikan error HTTP {exc.code}" + (f": {detail}" if detail else ".")
    name = type(exc).__name__.lower()
    if "timeout" in name:
        return "Panggilan Gemini melewati batas waktu (timeout)."
    return f"Gagal memanggil Gemini ({type(exc).__name__})."


async def parse_order(req: ParseOrderRequest, settings: Settings) -> ParseOrderResponse:
    start = time.perf_counter()

    def respond(data: HasilParsing | None = None, error: str | None = None) -> ParseOrderResponse:
        return ParseOrderResponse(
            berhasil=data is not None,
            data=data,
            model_ai=settings.gemini_model,
            versi_prompt=settings.prompt_version,
            latency_ms=int((time.perf_counter() - start) * 1000),
            pesan_error=error,
        )

    if not settings.gemini_api_key.strip():
        return respond(error="GEMINI_API_KEY belum dikonfigurasi di ai-service.")

    try:
        system_prompt = build_system_prompt(
            settings.prompt_version, req.tanggal_pesan or date.today(), req.sumber
        )
        hasil = await _call_gemini(settings, system_prompt, req.teks)
        return respond(data=_postprocess(hasil))
    except Exception as exc:  # semua kegagalan dikembalikan sebagai berhasil=false
        logger.warning("parse_order gagal: %r", exc)
        return respond(error=_describe_error(exc))
