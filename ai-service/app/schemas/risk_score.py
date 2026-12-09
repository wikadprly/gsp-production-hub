"""Pydantic models for POST /risk-score.

Diselaraskan dengan Data_Dummy_GSP_Apparel (1).xlsx dan pipeline klasifikasi biner
(probabilitas risiko keterlambatan 0-1) pada notebooks/Model_Risiko.ipynb.
"""

from __future__ import annotations

from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator

BarangType = Literal[
    "ID Card",
    "Jaket Angkatan",
    "Kaos",
    "Kemeja PDH Organisasi",
    "Lanyard",
    "Pin",
    "Plakat",
    "Vest",
]

ProgresType = Literal["Pengajuan", "Diterima", "Produksi", "Selesai"]

LevelRisikoType = Literal["Rendah", "Sedang", "Tinggi"]


class RiskScoreRequest(BaseModel):
    """Input fitur untuk prediksi probabilitas risiko keterlambatan (0-1).

    Kirim ``sisa_hari_deadline`` langsung ATAU pasangan ``deadline``
    (+ opsional ``waktu_penilaian``, default hari ini).
    """

    barang: BarangType = Field(..., examples=["Jaket Angkatan"])
    jumlah: int = Field(..., ge=1, examples=[120])
    progres: ProgresType = Field(..., examples=["Diterima"])
    estimasi_sisa_pengerjaan: int = Field(
        ...,
        ge=0,
        description="Estimasi Sisa Pengerjaan (Hari)",
        examples=[10],
    )
    sisa_hari_deadline: int | None = Field(
        None,
        description="Sisa Hari Deadline (negatif jika sudah melewati tenggat)",
        examples=[5],
    )
    deadline: date | None = Field(None, examples=["2026-09-20"])
    waktu_penilaian: date | None = Field(None, examples=["2026-09-15"])

    @model_validator(mode="after")
    def validate_deadline_input(self) -> "RiskScoreRequest":
        if self.sisa_hari_deadline is None and self.deadline is None:
            raise ValueError(
                "Harus mengisi 'sisa_hari_deadline' atau 'deadline'."
            )
        return self


class RiskScoreResponse(BaseModel):
    """Hasil prediksi risiko keterlambatan (probabilitas 0-1, level, dan alasan)."""

    risk_score: float = Field(
        ...,
        ge=0.0,
        le=1.0,
        description="Probabilitas risiko keterlambatan (0.0 - 1.0)",
        examples=[0.8786],
    )
    level: LevelRisikoType = Field(
        ...,
        description="Level risiko: Rendah (< 0.4), Sedang (0.4 - 0.7), Tinggi (>= 0.7)",
        examples=["Tinggi"],
    )
    alasan: str = Field(
        ...,
        description="Penjelasan singkat faktor utama risiko pesanan",
        examples=[
            "Deadline tinggal 5 hari untuk 120 Jaket Angkatan, sedangkan estimasi sisa pengerjaan 10 hari (kekurangan 5 hari; status: Diterima)."
        ],
    )
    model_version: str = Field(
        ...,
        description="Versi artefak model yang digunakan untuk inferensi",
        examples=["1.0.0"],
    )
    thresholds: dict[str, float] = Field(
        ...,
        description="Ambang probabilitas pemetaan level risiko",
        examples=[{"sedang": 0.4, "tinggi": 0.7}],
    )
    features_used: dict[str, Any] = Field(
        ...,
        description="6 fitur input yang dipakai model sesuai Model_Risiko.ipynb",
    )
