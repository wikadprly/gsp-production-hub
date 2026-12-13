"""Pydantic schemas for POST /chatbot/reply — unified WhatsApp Business AI Chatbot."""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.parse_order import HasilParsing

ChatbotIntent = Literal["pesanan_baru", "pertanyaan_produk", "keluhan", "lainnya"]


class ChatbotKnowledgeSnippet(BaseModel):
    """Potongan basis pengetahuan dari hasil Vector Search (pgvector / cosine)."""

    title: str
    category: str = "FAQ"
    content: str
    similarity: float | None = None


class ChatbotOrderContext(BaseModel):
    """Ringkasan pesanan aktif/terakhir milik customer (untuk konteks balasan personal)."""

    order_code: str
    product: str
    quantity: int
    shipped_qty: int = 0
    status: str
    deadline: str


class ChatbotReplyRequest(BaseModel):
    """Permintaan balasan terpadu WhatsApp Business + AI Chatbot."""

    raw_text: str = Field(..., min_length=1, description="Isi pesan masuk dari customer.")
    sender_name: str | None = Field(None, description="Nama customer / kontak WhatsApp.")
    tanggal_referensi: date | None = Field(None, description="Acuan tanggal (YYYY-MM-DD).")
    recent_orders: list[ChatbotOrderContext] = Field(
        default_factory=list,
        description="Daftar pesanan terbaru milik customer yang sama (bila repeat customer).",
    )
    knowledge_context: list[ChatbotKnowledgeSnippet] = Field(
        default_factory=list,
        description="Hasil pencarian semantik basis pengetahuan GSP Apparel.",
    )


class ChatbotReplyResponse(BaseModel):
    """Respons terpadu: klasifikasi intent + balasan WA + draf pesanan (jika pesanan baru)."""

    intent: ChatbotIntent
    confidence: float = Field(..., ge=0, le=1)
    reply_text: str = Field(..., description="Teks balasan ramah siap kirim ke WhatsApp Business.")
    suggested_actions: list[str] = Field(default_factory=list)
    should_handoff_to_admin: bool = Field(
        False,
        description="True bila admin perlu segera mengambil alih (mis. keluhan atau pesanan perlu verifikasi).",
    )
    parsed_order: HasilParsing | None = Field(
        None,
        description="Hasil ekstraksi pesanan terstruktur bila intent=pesanan_baru.",
    )
    sumber: Literal["llm", "rule_based"] = "llm"
    model: str
