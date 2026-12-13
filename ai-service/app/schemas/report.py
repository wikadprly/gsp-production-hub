"""Pydantic schemas for POST /reports/generate — AI automated reporting."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class ReportGenerateRequest(BaseModel):
    """Data metrik operasional GSP Apparel untuk disusun menjadi laporan otomatis oleh AI."""

    period_label: str = Field(..., examples=["30 Hari Terakhir (14 Nov – 13 Des 2026)"])
    date_from: str = Field(..., examples=["2026-11-14"])
    date_to: str = Field(..., examples=["2026-12-13"])
    focus_prompt: str | None = Field(
        None,
        description="Fokus tambahan opsional dari admin (mis. 'fokus evaluasi keterlambatan bordir').",
    )
    metrics: dict[str, Any] = Field(
        ...,
        description="Agregasi statistik pesanan, pengiriman bertahap, customer repeat, risiko, dan WhatsApp/AI.",
    )


class ReportGenerateResponse(BaseModel):
    """Laporan operasional otomatis hasil AI."""

    title: str
    summary: str
    content_md: str
    sumber: Literal["llm", "rule_based"] = "llm"
    model: str
