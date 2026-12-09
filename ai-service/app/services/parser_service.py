"""GenAI-powered order parser dengan pre-filter, fallback berlapis, dan post-processing.

Alur ``parse()``:

1. **Pre-filter lokal** (``intent_service``, < 1 ms) — pesan non-pesanan yang jelas
   langsung dikembalikan tanpa memanggil LLM (``sumber="pre_filter"``).
2. **Gemini** (``GEMINI_MODEL``) dengan system prompt few-shot
   ``app/prompts/parse_order_<PARSER_PROMPT_VERSION>.txt``.
3. **Rule-based fallback** (``app/utils/order_extractor.py``) bila Gemini gagal
   (API key kosong, timeout, kuota habis / HTTP 429, JSON tidak valid). Endpoint
   tetap HTTP 200 dengan ``sumber="rule_based"`` agar frontend bisa menandai
   hasil untuk dicek admin.

Output LLM selalu melewati post-processing: produk → 8 kategori resmi, deadline →
``YYYY-MM-DD``, jumlah → ``int``, satuan → ``pcs/buah/unit``, harga → Rupiah ``int``,
status pembayaran → ``DP/Lunas``, confidence → [0, 1].
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
import time
from datetime import date
from functools import lru_cache
from pathlib import Path
from typing import Any

from pydantic import ValidationError

from app.config import settings
from app.schemas.intent import IntentResponse
from app.schemas.parse_order import Barang, HasilParsing
from app.services.intent_service import intent_service
from app.utils.order_extractor import (
    canonical_product,
    detect_non_order_intent,
    extract_order,
    normalize_deadline,
    normalize_payment_status,
    normalize_unit,
    parse_price,
    to_int,
)

logger = logging.getLogger(__name__)

PROMPT_DIR = Path(__file__).resolve().parent.parent / "prompts"
REF_PLACEHOLDER = "{{TANGGAL_REFERENSI}}"
VALID_INTENTS = {"pesanan_baru", "pertanyaan_produk", "keluhan", "lainnya"}
RULE_BASED_MODEL = "rule-based"
TRANSIENT_HTTP_CODES = {500, 502, 503, 504}
# Di atas nilai ini intent model dianggap yakin "pesanan_baru" walau ada kata kunci keluhan/batal.
STRONG_ORDER_CONFIDENCE = 0.8


class LLMError(RuntimeError):
    """LLM tidak tersedia / gagal / output tidak dapat dipakai."""


@lru_cache(maxsize=8)
def load_prompt(version: str) -> str:
    path = PROMPT_DIR / f"parse_order_{version}.txt"
    if not path.exists():
        raise FileNotFoundError(f"Prompt '{version}' tidak ditemukan: {path}")
    return path.read_text(encoding="utf-8")


def build_system_prompt(version: str, ref: date) -> str:
    return load_prompt(version).replace(REF_PLACEHOLDER, ref.isoformat())


def is_llm_configured() -> bool:
    """True jika GEMINI_API_KEY terisi (bukan placeholder dari .env.example)."""
    key = settings.GEMINI_API_KEY.strip()
    return bool(key) and not key.startswith("your-")


class ParserService:
    """Order parsing service (stateless kecuali cache client SDK)."""

    def __init__(self) -> None:
        self._gemini_client: Any | None = None

    # ── Public API ────────────────────────────────────────────────────────────
    async def parse(self, raw_text: str, ref: date | None = None) -> HasilParsing:
        ref = ref or date.today()

        intent_res = intent_service.classify(raw_text)
        if not intent_res.should_parse_order:
            logger.info(
                "Pre-filter skipped LLM call (intent=%s, conf=%.4f)",
                intent_res.intent,
                intent_res.confidence,
            )
            return HasilParsing(
                intent=intent_res.intent,
                nama_pelanggan=None,
                daftar_barang=[],
                deadline=None,
                raw_text=raw_text,
                confidence=intent_res.confidence,
                sumber="pre_filter",
                model=f"intent-model/{intent_res.model_version}",
            )

        if is_llm_configured():
            try:
                return await self.parse_llm(raw_text, ref=ref)
            except LLMError as exc:
                logger.warning("Gemini gagal: %s", exc)
        else:
            logger.warning("GEMINI_API_KEY belum diisi")

        logger.warning("Memakai rule-based fallback")
        return self.parse_rule_based(raw_text, ref=ref, intent_res=intent_res)

    async def parse_llm(
        self,
        raw_text: str,
        *,
        model: str | None = None,
        prompt_version: str | None = None,
        ref: date | None = None,
    ) -> HasilParsing:
        """Satu panggilan Gemini + post-processing. Raise ``LLMError`` jika gagal."""
        if not is_llm_configured():
            raise LLMError("GEMINI_API_KEY belum diisi")
        ref = ref or date.today()
        model = model or settings.GEMINI_MODEL
        system = build_system_prompt(prompt_version or settings.PARSER_PROMPT_VERSION, ref)
        user = f"Pesan pelanggan:\n{raw_text}"

        start = time.perf_counter()
        try:
            text = await asyncio.wait_for(
                self._call_llm_with_retry(model, system, user),
                timeout=settings.LLM_TIMEOUT_SECONDS,
            )
        except asyncio.TimeoutError as exc:
            raise LLMError(f"timeout setelah {settings.LLM_TIMEOUT_SECONDS}s") from exc
        except LLMError:
            raise
        except Exception as exc:  # SDK errors: auth, 429 quota, 5xx, network
            raise LLMError(f"{type(exc).__name__}: {exc}") from exc
        logger.info(
            "Gemini %s selesai dalam %.0f ms",
            model,
            (time.perf_counter() - start) * 1000,
        )

        data = self.extract_json(text)
        return self.postprocess(data, raw_text, ref=ref, model_label=f"gemini/{model}")

    def parse_rule_based(
        self,
        raw_text: str,
        ref: date | None = None,
        intent_res: IntentResponse | None = None,
    ) -> HasilParsing:
        """Ekstraksi regex tanpa LLM. Confidence sengaja rendah (≤ 0.7) → perlu dicek."""
        order = extract_order(raw_text, ref or date.today())
        intent_res = intent_res or intent_service.classify(raw_text)
        # Kata kunci keluhan/pembatalan/konfirmasi bayar mengalahkan intent model yang ragu.
        hint = detect_non_order_intent(raw_text)
        model_sure_order = (
            intent_res.raw_intent == "pesanan_baru" and intent_res.confidence >= STRONG_ORDER_CONFIDENCE
        )
        if hint and not model_sure_order:
            order.daftar_barang = []
            status_pembayaran = None
            intent = hint
            confidence = 0.6
        elif order.daftar_barang and intent_res.should_parse_order:
            intent = "pesanan_baru"
            confidence = min(0.7, 0.3 + 0.1 * order.filled_fields)
            status_pembayaran = order.status_pembayaran
        else:
            # Keluhan / pertanyaan yang kebetulan menyebut produk bukan pesanan baru
            order.daftar_barang = []
            status_pembayaran = None
            intent = intent_res.raw_intent
            confidence = min(0.7, intent_res.confidence * 0.8)
        return HasilParsing(
            intent=intent,
            nama_pelanggan=order.nama_pelanggan,
            daftar_barang=[
                Barang(
                    produk=i.produk,
                    jumlah=i.jumlah,
                    satuan=i.satuan,
                    catatan=i.catatan,
                    harga_satuan=i.harga_satuan,
                )
                for i in order.daftar_barang
            ],
            deadline=order.deadline if intent == "pesanan_baru" else None,
            status_pembayaran=status_pembayaran,
            raw_text=raw_text,
            confidence=round(confidence, 4),
            sumber="rule_based",
            model=RULE_BASED_MODEL,
        )

    # ── LLM call ──────────────────────────────────────────────────────────────
    @staticmethod
    def _is_transient(exc: Exception) -> bool:
        """Error sementara di sisi Google (model penuh / 5xx) — layak dicoba ulang."""
        code = getattr(exc, "code", None)
        if isinstance(code, int):
            return code in TRANSIENT_HTTP_CODES
        text = str(exc)
        return any(marker in text for marker in ("503 UNAVAILABLE", "500 INTERNAL", "504 DEADLINE"))

    async def _call_llm_with_retry(self, model: str, system: str, user: str) -> str:
        """``_call_llm`` dengan exponential backoff untuk error sementara (5xx)."""
        attempts = max(0, settings.LLM_MAX_RETRIES) + 1
        for attempt in range(attempts):
            try:
                return await self._call_llm(model, system, user)
            except Exception as exc:
                if attempt + 1 >= attempts or not self._is_transient(exc):
                    raise
                delay = settings.LLM_RETRY_BACKOFF_SECONDS * (2**attempt)
                logger.warning(
                    "Gemini error sementara (%s), retry %d/%d dalam %.1fs",
                    type(exc).__name__,
                    attempt + 1,
                    attempts - 1,
                    delay,
                )
                await asyncio.sleep(delay)
        raise LLMError("retry Gemini habis")  # pragma: no cover — tidak tercapai

    async def _call_llm(self, model: str, system: str, user: str) -> str:
        """Panggil Gemini dan kembalikan teks mentah (diharapkan JSON)."""
        from google import genai
        from google.genai import types

        if self._gemini_client is None:
            self._gemini_client = genai.Client(api_key=settings.GEMINI_API_KEY)
        response = await self._gemini_client.aio.models.generate_content(
            model=model,
            contents=user,
            config=types.GenerateContentConfig(
                system_instruction=system,
                temperature=settings.LLM_TEMPERATURE,
                response_mime_type="application/json",
            ),
        )
        return response.text or ""

    # ── Post-processing ───────────────────────────────────────────────────────
    @staticmethod
    def extract_json(text: str) -> dict[str, Any]:
        """Ambil objek JSON dari output LLM (toleran terhadap ```json fences & teks sisipan)."""
        text = (text or "").strip()
        if text.startswith("```"):
            text = text.split("\n", 1)[-1].rsplit("```", 1)[0].strip()
        try:
            data = json.loads(text)
        except json.JSONDecodeError:
            m = re.search(r"\{.*\}", text, re.S)
            if not m:
                raise LLMError(f"Output LLM bukan JSON: {text[:200]!r}") from None
            try:
                data = json.loads(m.group())
            except json.JSONDecodeError as exc:
                raise LLMError(f"Output LLM bukan JSON valid: {exc}") from exc
        if isinstance(data, list) and data and isinstance(data[0], dict):
            data = data[0]
        if not isinstance(data, dict):
            raise LLMError("Output LLM bukan objek JSON")
        return data

    @staticmethod
    def postprocess(
        data: dict[str, Any],
        raw_text: str,
        *,
        ref: date | None = None,
        model_label: str | None = None,
    ) -> HasilParsing:
        """Normalisasi output LLM ke skema ``HasilParsing``."""
        ref = ref or date.today()

        intent = str(data.get("intent") or "").strip().lower()
        if intent not in VALID_INTENTS:
            intent = "pesanan_baru"

        raw_items = data.get("daftar_barang") or []
        if isinstance(raw_items, dict):
            raw_items = [raw_items]
        items: list[Barang] = []
        for item in raw_items if isinstance(raw_items, list) else []:
            if not isinstance(item, dict):
                continue
            catatan = item.get("catatan")
            barang = Barang(
                produk=canonical_product(item.get("produk")),
                jumlah=to_int(item.get("jumlah")),
                satuan=normalize_unit(item.get("satuan")),
                catatan=str(catatan).strip() if catatan not in (None, "", "null") else None,
                harga_satuan=parse_price(item.get("harga_satuan")),
            )
            if any(v is not None for v in (barang.produk, barang.jumlah, barang.satuan)):
                items.append(barang)

        nama = data.get("nama_pelanggan")
        nama = str(nama).strip() if nama is not None else None
        if not nama or nama.lower() in {"null", "none", "-"}:
            nama = None

        try:
            confidence = float(data.get("confidence", 0.8))
        except (TypeError, ValueError):
            confidence = 0.8
        confidence = min(max(confidence, 0.0), 1.0)

        try:
            return HasilParsing(
                intent=intent,
                nama_pelanggan=nama,
                daftar_barang=items,
                deadline=normalize_deadline(data.get("deadline"), ref),
                # Status pembayaran hanya relevan untuk pesanan baru.
                status_pembayaran=(
                    normalize_payment_status(data.get("status_pembayaran"))
                    if intent == "pesanan_baru"
                    else None
                ),
                raw_text=raw_text,
                confidence=round(confidence, 4),
                sumber="llm",
                model=model_label,
            )
        except ValidationError as exc:
            raise LLMError(f"Output LLM tidak sesuai skema: {exc}") from exc


parser_service = ParserService()
