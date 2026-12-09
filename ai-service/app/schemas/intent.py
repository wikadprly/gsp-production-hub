"""Pydantic models for POST /classify-intent."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

IntentType = Literal[
    "pesanan_baru",
    "pertanyaan_produk",
    "keluhan",
    "lainnya",
]


class IntentRequest(BaseModel):
    """Teks pesan pelanggan untuk diklasifikasikan niatnya."""

    raw_text: str = Field(
        ...,
        min_length=1,
        examples=[
            "mw psn kmj pdh 35 bji bwt tgl 12 bln dpn bs g min"
        ],
    )


class IntentResponse(BaseModel):
    """Hasil klasifikasi intent lokal (4 kelas + status ambiguitas)."""

    intent: IntentType = Field(
        ...,
        description="Label intent akhir setelah menerapkan confidence threshold",
        examples=["pesanan_baru"],
    )
    raw_intent: IntentType = Field(
        ...,
        description="Label intent mentah dengan probabilitas tertinggi sebelum threshold",
        examples=["pesanan_baru"],
    )
    confidence: float = Field(
        ...,
        ge=0.0,
        le=1.0,
        description="Probabilitas prediksi kelas tertinggi (0-1)",
        examples=[0.9159],
    )
    is_ambiguous: bool = Field(
        ...,
        description="True jika confidence < confidence_threshold (perlu eskalasi LLM / review)",
        examples=[False],
    )
    should_parse_order: bool = Field(
        ...,
        description="True jika pesan perlu diteruskan ke LLM parser (pesanan_baru atau ambigu)",
        examples=[True],
    )
    model_version: str = Field(..., examples=["1.1.0"])
    confidence_threshold: float = Field(..., examples=[0.6])
