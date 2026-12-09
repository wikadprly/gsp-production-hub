"""Pydantic schemas for POST /parse-order.

Diselaraskan dengan sheet Data Parsing & Data Dummy pada
Data_Dummy_GSP_Apparel.xlsx serta Data_Dictionary.md.
"""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

BarangKategori = Literal[
    "ID Card",
    "Jaket Angkatan",
    "Kaos",
    "Kemeja PDH Organisasi",
    "Lanyard",
    "Pin",
    "Plakat",
    "Vest",
]


SumberParsing = Literal["llm", "rule_based", "pre_filter"]
StatusPembayaran = Literal["DP", "Lunas"]


class ParseOrderRequest(BaseModel):
    """Teks chat pelanggan dari WhatsApp atau input Excel."""

    raw_text: str = Field(
        ...,
        min_length=1,
        examples=[
            "Selamat sore, Kak. saya mau pesan kaus sebanyak 180 buah. "
            "Target selesainya tanggal 20 September 2026. "
            "Tolong dicatat atas nama BEM NIRMALA. Boleh dibantu ya, Kak?"
        ],
    )
    tanggal_referensi: date | None = Field(
        None,
        description=(
            "Tanggal acuan untuk tanggal relatif ('besok', '2 minggu lagi', "
            "tanggal tanpa tahun). Default: hari ini (server)."
        ),
        examples=["2026-09-10"],
    )


class Barang(BaseModel):
    """Detail satu item barang pesanan GSP Apparel."""

    produk: BarangKategori | str | None = Field(
        None,
        description="Kategori produk GSP Apparel (mis. Kaos, Lanyard, Jaket Angkatan)",
        examples=["Kaos"],
    )
    jumlah: int | None = Field(None, examples=[180])
    satuan: str | None = Field(None, examples=["buah"])
    catatan: str | None = Field(None, examples=["custom"])
    harga_satuan: int | None = Field(
        None,
        ge=0,
        description=(
            "Harga per pcs dalam Rupiah yang disebut/dikonfirmasi pelanggan (mis. '45rb' -> 45000). "
            "null jika hanya total/budget yang disebut. Saran AI — admin tetap memastikan."
        ),
        examples=[45000],
    )


class HasilParsing(BaseModel):
    """Output terstruktur hasil parsing GenAI."""

    intent: Literal[
        "pesanan_baru",
        "pertanyaan_produk",
        "keluhan",
        "lainnya",
    ] = Field(..., description="Klasifikasi intent pesan")
    nama_pelanggan: str | None = Field(None, examples=["BEM NIRMALA"])
    daftar_barang: list[Barang] = Field(default_factory=list)
    deadline: str | None = Field(
        None,
        description="Tanggal deadline (dinormalisasi ke YYYY-MM-DD jika memungkinkan)",
        examples=["2026-09-20"],
    )
    status_pembayaran: StatusPembayaran | None = Field(
        None,
        description=(
            "'DP' jika pelanggan menyebut DP/uang muka, 'Lunas' jika bayar penuh; null jika tidak "
            "disebut. Hanya pengakuan pelanggan — admin wajib memverifikasi bukti transfer."
        ),
        examples=["DP"],
    )
    raw_text: str = Field(..., description="Teks asli yang di-parse")
    confidence: float = Field(..., ge=0, le=1)
    sumber: SumberParsing = Field(
        "llm",
        description=(
            "Asal hasil: 'llm' (Gemini), 'rule_based' (fallback saat LLM gagal "
            "/ API key kosong — sebaiknya dicek admin), 'pre_filter' (pesan non-pesanan, "
            "LLM tidak dipanggil)"
        ),
    )
    model: str | None = Field(
        None,
        description="Model yang menghasilkan output, mis. 'gemini/gemini-3.5-flash-lite' atau 'rule-based'",
        examples=["gemini/gemini-3.5-flash-lite"],
    )
