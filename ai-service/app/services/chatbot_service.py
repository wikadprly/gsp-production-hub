"""Unified WhatsApp Business AI Chatbot Service.

Satu alur tunggal untuk:
1. Klasifikasi intent & parsing pesanan (`parser_service`)
2. Penyusunan balasan otomatis WhatsApp Business berbasis Gemini + RAG knowledge context
3. Fallback template deterministik bila Gemini belum terkonfigurasi / timeout
"""

from __future__ import annotations

import asyncio
import logging
from datetime import date
from typing import Any

from app.config import settings
from app.schemas.chatbot import (
    ChatbotOrderContext,
    ChatbotReplyRequest,
    ChatbotReplyResponse,
)
from app.schemas.parse_order import HasilParsing
from app.services.parser_service import is_llm_configured, parser_service

logger = logging.getLogger(__name__)

CHATBOT_SYSTEM_PROMPT = """Kamu adalah asisten resmi WhatsApp Business milik GSP Apparel (konveksi di Gayamsari, Semarang).
Tugasmu menyusun balasan WhatsApp dalam Bahasa Indonesia yang ramah, ringkas, sopan, dan akurat (maksimal 5 kalimat, gunakan sapaan 'Kak').

Aturan penting:
- Gunakan informasi dari KONTEKS PENGETAHUAN jika tersedia (jangan mengarang harga pasti di luar rentang yang disebut).
- Jika pesan adalah pesanan baru, konfirmasikan detail yang berhasil terbaca (produk, jumlah, tenggat) dan sebutkan dengan sopan detail yang masih perlu dilengkapi (mis. tautan desain Google Drive, rincian ukuran, atau konfirmasi DP).
- Jika customer menanyakan pengiriman bertahap (parsial), sampaikan bahwa GSP Apparel mendukung pencatatan pengiriman bertahap dan gratis ongkir wilayah Pulau Jawa.
- Jika pesan adalah keluhan/revisi, minta maaf dengan empati, sampaikan garansi revisi 5 hari, dan informasikan bahwa admin produksi akan segera menindaklanjuti.
- Jangan menulis format JSON atau markdown berat; tulis teks percakapan WhatsApp biasa.
"""


def _build_rule_based_reply(
    req: ChatbotReplyRequest,
    parsed: HasilParsing,
) -> tuple[str, list[str], bool]:
    greeting = f"Halo Kak {req.sender_name}!" if req.sender_name else "Halo Kak!"
    intent = parsed.intent

    if intent == "pesanan_baru":
        item = parsed.daftar_barang[0] if parsed.daftar_barang else None
        parts: list[str] = []
        if item and item.produk:
            qty_text = f" sebanyak {item.jumlah} {item.satuan or 'pcs'}" if item.jumlah else ""
            parts.append(f"{item.produk}{qty_text}")
        if parsed.deadline:
            parts.append(f"target selesai {parsed.deadline}")

        missing: list[str] = []
        if not item or not item.produk:
            missing.append("jenis produk")
        if not item or not item.jumlah:
            missing.append("jumlah pcs")
        if not parsed.deadline:
            missing.append("target tanggal selesai")

        summary = ", ".join(parts) if parts else "permintaan pesanan Anda"
        follow_up = (
            f" Mohon bantu lengkapi {', '.join(missing)} serta tautan desain Google Drive agar bisa segera kami catat ke antrean produksi."
            if missing
            else " Mohon kirimkan tautan desain Google Drive dan rincian ukuran (jika ada) agar admin dapat segera mengonfirmasi harga & DP."
        )
        reply = (
            f"{greeting} Terima kasih sudah menghubungi GSP Apparel. "
            f"Kami sudah mencatat draf awal untuk {summary}.{follow_up}"
        )
        actions = [
            "Tinjau draf pesanan dan simpan ke daftar pesanan",
            "Konfirmasi harga satuan & pembayaran DP dengan customer",
        ]
        return reply, actions, True

    if intent == "keluhan":
        order_ref = ""
        if req.recent_orders:
            latest = req.recent_orders[0]
            order_ref = f" terkait pesanan {latest.order_code} ({latest.product})"
        reply = (
            f"{greeting} Mohon maaf atas ketidaknyamanannya{order_ref}. "
            "Keluhan Anda sudah kami tandai prioritas untuk segera dicek tim admin & produksi GSP Apparel. "
            "Sesuai kebijakan kami, tersedia garansi revisi maksimal 5 hari sejak barang diterima — boleh kirimkan foto bagian yang perlu direvisi ya Kak."
        )
        actions = [
            "Segera hubungi customer untuk verifikasi foto & jadwal revisi",
            "Periksa riwayat pesanan terkait di menu Pesanan",
        ]
        return reply, actions, True

    if intent == "pertanyaan_produk":
        snippet = req.knowledge_context[0].content if req.knowledge_context else (
            "Kami melayani Kemeja PDH Organisasi, Jaket Angkatan, Vest, Kaos, Lanyard, ID Card, Plakat, dan Pin "
            "dengan gratis ongkir wilayah Pulau Jawa serta dukungan pengiriman bertahap."
        )
        reply = (
            f"{greeting} Terima kasih sudah bertanya ke GSP Apparel. {snippet} "
            "Jika sudah ada rencana jumlah pcs dan target tanggal selesai, boleh diinfokan ya Kak agar kami bantu hitungkan estimasinya."
        )
        actions = [
            "Kirim katalog/estimasi harga bila customer membutuhkan detail bahan",
        ]
        return reply, actions, False

    # lainnya
    if req.recent_orders and any(
        kw in req.raw_text.lower() for kw in ("status", "progres", "progress", "kirim", "sampai", "resi")
    ):
        latest: ChatbotOrderContext = req.recent_orders[0]
        ship_info = (
            f" (terkirim {latest.shipped_qty}/{latest.quantity} pcs, sisa kirim {max(0, latest.quantity - latest.shipped_qty)} pcs)"
            if latest.shipped_qty > 0 and latest.shipped_qty < latest.quantity
            else ""
        )
        reply = (
            f"{greeting} Pesanan terbaru Anda {latest.order_code} ({latest.product} {latest.quantity} pcs) "
            f"saat ini berstatus {latest.status}{ship_info} dengan target {latest.deadline}. "
            "Bila ada perubahan atau permintaan pengiriman bertahap, silakan infokan di sini ya Kak."
        )
        return reply, ["Pantau progres pesanan customer"], False

    snippet = req.knowledge_context[0].content if req.knowledge_context else (
        "GSP Apparel berlokasi di Gayamsari, Semarang (buka Senin–Sabtu 09.00–17.00 WIB)."
    )
    reply = (
        f"{greeting} {snippet} "
        "Ada kebutuhan pemesanan konveksi atau pertanyaan lain yang bisa kami bantu hari ini, Kak?"
    )
    return reply, ["Tindak lanjut bila customer membalas kembali"], False


class ChatbotService:
    """Unified chatbot reply generator using Gemini + parser_service + rule-based fallback."""

    def __init__(self) -> None:
        self._gemini_client: Any | None = None

    async def reply(self, req: ChatbotReplyRequest) -> ChatbotReplyResponse:
        ref = req.tanggal_referensi or date.today()
        parsed = await parser_service.parse(req.raw_text, ref=ref)
        parsed_order = parsed if parsed.intent == "pesanan_baru" else None

        fallback_reply, actions, handoff = _build_rule_based_reply(req, parsed)

        if is_llm_configured():
            try:
                llm_reply = await asyncio.wait_for(
                    self._generate_llm_reply(req, parsed),
                    timeout=settings.LLM_TIMEOUT_SECONDS,
                )
                cleaned = llm_reply.strip()
                if cleaned:
                    return ChatbotReplyResponse(
                        intent=parsed.intent,
                        confidence=parsed.confidence,
                        reply_text=cleaned,
                        suggested_actions=actions,
                        should_handoff_to_admin=handoff,
                        parsed_order=parsed_order,
                        sumber="llm",
                        model=f"gemini/{settings.GEMINI_MODEL}",
                    )
            except Exception as exc:
                logger.warning("Gemini chatbot gagal, memakai fallback template: %s", exc)

        return ChatbotReplyResponse(
            intent=parsed.intent,
            confidence=parsed.confidence,
            reply_text=fallback_reply,
            suggested_actions=actions,
            should_handoff_to_admin=handoff,
            parsed_order=parsed_order,
            sumber="rule_based",
            model="rule-based-chatbot",
        )

    async def _generate_llm_reply(self, req: ChatbotReplyRequest, parsed: HasilParsing) -> str:
        from google import genai
        from google.genai import types

        if self._gemini_client is None:
            self._gemini_client = genai.Client(api_key=settings.GEMINI_API_KEY)

        knowledge_lines = [
            f"- [{k.category}] {k.title}: {k.content}" for k in req.knowledge_context[:4]
        ]
        order_lines = [
            f"- {o.order_code}: {o.product} ({o.quantity} pcs, terkirim {o.shipped_qty} pcs, status {o.status}, target {o.deadline})"
            for o in req.recent_orders[:3]
        ]

        parsed_summary = (
            f"Intent terdeteksi: {parsed.intent} (confidence {parsed.confidence:.2f}). "
            f"Pelanggan: {parsed.nama_pelanggan or req.sender_name or '-'}, "
            f"Barang: {[(b.produk, b.jumlah) for b in parsed.daftar_barang]}, "
            f"Deadline: {parsed.deadline or '-'}."
        )

        prompt_parts = [
            f"Nama pengirim: {req.sender_name or 'Customer'}",
            f"Analisis awal: {parsed_summary}",
        ]
        if order_lines:
            prompt_parts.append("Riwayat pesanan customer:\n" + "\n".join(order_lines))
        if knowledge_lines:
            prompt_parts.append("KONTEKS PENGETAHUAN GSP APPAREL:\n" + "\n".join(knowledge_lines))
        prompt_parts.append(f"Pesan masuk customer:\n{req.raw_text}")

        response = await self._gemini_client.aio.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents="\n\n".join(prompt_parts),
            config=types.GenerateContentConfig(
                system_instruction=CHATBOT_SYSTEM_PROMPT,
                temperature=0.35,
            ),
        )
        return response.text or ""


chatbot_service = ChatbotService()
