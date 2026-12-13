"""POST /reports/generate — AI automated operational report endpoint."""

from __future__ import annotations

from fastapi import APIRouter

from app.schemas.report import ReportGenerateRequest, ReportGenerateResponse
from app.services.report_service import report_service

router = APIRouter(tags=["AI Automated Reports"])


@router.post(
    "/reports/generate",
    response_model=ReportGenerateResponse,
    summary="Hasilkan laporan operasional otomatis berbasis data produksi, pengiriman, customer, & WA",
)
async def generate_report(req: ReportGenerateRequest) -> ReportGenerateResponse:
    """Menyusun laporan manajerial Markdown menggunakan Gemini LLM atau template deterministik."""
    return await report_service.generate(req)
