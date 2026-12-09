"""POST /parse-order — GenAI-powered order parsing & intent classification."""

from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException

from app.schemas.parse_order import HasilParsing, ParseOrderRequest
from app.services.parser_service import parser_service

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Order Parsing"])


@router.post("/parse-order", response_model=HasilParsing)
async def parse_order(body: ParseOrderRequest) -> HasilParsing:
    """Parse raw WhatsApp / Excel text into structured order JSON.

    Kegagalan LLM (API key kosong, timeout, kuota habis) **tidak** menghasilkan
    HTTP 500: layanan otomatis jatuh ke parser rule-based dan menandai respons
    dengan ``sumber="rule_based"``.
    """
    try:
        return await parser_service.parse(body.raw_text, ref=body.tanggal_referensi)
    except Exception as exc:  # pragma: no cover — jaring pengaman terakhir
        logger.exception("parse-order gagal total")
        raise HTTPException(status_code=500, detail=str(exc)) from exc
