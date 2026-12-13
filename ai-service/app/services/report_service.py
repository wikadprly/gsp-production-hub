"""AI Automated Report Generator Service.

Menyusun laporan manajerial produksi, pengiriman bertahap, pelanggan (repeat order),
risiko keterlambatan, dan aktivitas WhatsApp/AI secara otomatis dengan Gemini + fallback template.
"""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Any

from app.config import settings
from app.schemas.report import ReportGenerateRequest, ReportGenerateResponse
from app.services.parser_service import is_llm_configured

logger = logging.getLogger(__name__)

REPORT_SYSTEM_PROMPT = """Kamu adalah asisten analis operasional untuk manajemen UMKM konveksi GSP Apparel (Semarang).
Susun laporan manajerial dalam format Markdown Bahasa Indonesia yang terstruktur, jelas, dan berbasis data JSON yang diberikan (JANGAN mengarang angka di luar data).

Struktur wajib laporan:
1. ## Ringkasan Eksekutif (3-4 kalimat padat)
2. ## Kinerja Pesanan & Produksi (volume pesanan, pcs, status, nilai transaksi)
3. ## Monitoring Pengiriman Bertahap & Sisa Kirim (soroti pesanan Dikirim Sebagian & total sisa pcs yang harus dikirim)
4. ## Analisis Pelanggan & Repeat Order (pelanggan aktif, pelanggan berulang, pelanggan teratas)
5. ## Risiko Keterlambatan & Kapasitas Bordir (pesanan risiko tinggi, terlambat, beban batch bordir @12 pcs)
6. ## Aktivitas WhatsApp Business & AI (sebaran intent & balasan otomatis)
7. ## Rekomendasi Tindak Lanjut Prioritas (3-5 poin konkret untuk admin & tim produksi)
"""


def _fmt_rupiah(value: Any) -> str:
    try:
        n = int(round(float(value)))
    except (TypeError, ValueError):
        n = 0
    return f"Rp{n:,}".replace(",", ".")


def _build_deterministic_report(req: ReportGenerateRequest) -> tuple[str, str, str]:
    m = req.metrics or {}
    orders = m.get("orders", {}) if isinstance(m.get("orders"), dict) else {}
    delivery = m.get("delivery", {}) if isinstance(m.get("delivery"), dict) else {}
    customers = m.get("customers", {}) if isinstance(m.get("customers"), dict) else {}
    risk = m.get("risk", {}) if isinstance(m.get("risk"), dict) else {}
    wa = m.get("whatsappAi", {}) if isinstance(m.get("whatsappAi"), dict) else {}

    total_orders = int(orders.get("totalInPeriod", 0))
    total_pcs = int(orders.get("totalQuantityInPeriod", 0))
    revenue_est = orders.get("estimatedRevenueInPeriod", 0)
    active_orders = int(orders.get("activeTotal", 0))
    partial_count = int(delivery.get("partialDeliveryOrders", 0))
    remaining_ship_pcs = int(delivery.get("totalRemainingShipmentPcs", 0))
    shipments_in_period = int(delivery.get("shipmentsRecordedInPeriod", 0))
    total_customers = int(customers.get("totalCustomers", 0))
    repeat_customers = int(customers.get("repeatCustomers", 0))
    top_customers = customers.get("topCustomers", []) or []
    high_risk = int(risk.get("highRiskActive", 0))
    overdue = int(risk.get("overdueActive", 0))
    embroidery_batches = int(risk.get("activeEmbroideryBatches", 0))
    wa_total = int(wa.get("whatsappMessagesInPeriod", 0))
    wa_auto = int(wa.get("autoRepliesInPeriod", 0))
    ai_logs = int(wa.get("aiParseLogsInPeriod", 0))

    title = f"Laporan Operasional GSP Apparel — {req.period_label}"
    summary = (
        f"Periode {req.period_label}: tercatat {total_orders} pesanan ({total_pcs:,} pcs, estimasi {_fmt_rupiah(revenue_est)}), "
        f"{active_orders} pesanan aktif ({high_risk} risiko tinggi, {overdue} terlambat), "
        f"serta {partial_count} pesanan dalam pengiriman bertahap dengan sisa kirim {remaining_ship_pcs:,} pcs."
    ).replace(",", ".")

    top_cust_lines = (
        "\n".join(
            f"- **{c.get('name', '-')}**: {c.get('ordersCount', 0)} pesanan ({c.get('totalQty', 0)} pcs)"
            for c in top_customers[:5]
        )
        if top_customers
        else "- Belum ada transaksi pelanggan pada periode ini."
    )

    focus_section = (
        f"\n> **Fokus Evaluasi Admin:** {req.focus_prompt}\n" if req.focus_prompt else ""
    )

    content_md = f"""# {title}
*Rentang data: {req.date_from} s.d. {req.date_to}*
{focus_section}
## Ringkasan Eksekutif
{summary} Total pelanggan terdaftar saat ini mencapai **{total_customers} customer** (termasuk **{repeat_customers} pelanggan repeat order**). Integrasi WhatsApp Business & AI Chatbot memproses **{wa_total} pesan WhatsApp** ({wa_auto} balasan otomatis) dan **{ai_logs} analisis teks AI**.

## Kinerja Pesanan & Produksi
- **Pesanan masuk periode ini:** {total_orders} pesanan ({total_pcs} pcs)
- **Estimasi nilai pesanan periode ini:** {_fmt_rupiah(revenue_est)}
- **Total pesanan aktif saat ini:** {active_orders} pesanan
- **Distribusi status aktif:** Pengajuan {orders.get('pengajuan', 0)} · Diterima {orders.get('diterima', 0)} · Produksi {orders.get('produksi', 0)} · Dikirim Sebagian {partial_count}

## Monitoring Pengiriman Bertahap & Sisa Kirim
- **Pesanan berstatus Dikirim Sebagian:** {partial_count} pesanan
- **Total sisa barang belum dikirim (pesanan parsial):** {remaining_ship_pcs} pcs
- **Jumlah tahap pengiriman dicatat pada periode ini:** {shipments_in_period} tahap

## Analisis Pelanggan & Repeat Order
- **Total customer terdaftar:** {total_customers} customer
- **Customer repeat order (>= 2 pesanan):** {repeat_customers} customer
- **Customer paling aktif:**
{top_cust_lines}

## Risiko Keterlambatan & Kapasitas Bordir
- **Pesanan aktif risiko tinggi:** {high_risk} pesanan
- **Pesanan aktif melewati tenggat:** {overdue} pesanan
- **Estimasi beban mesin bordir aktif:** {embroidery_batches} proses (@12 pcs/proses)

## Aktivitas WhatsApp Business & AI
- **Total pesan WhatsApp tercatat:** {wa_total} pesan ({wa_auto} dibalas otomatis oleh AI Chatbot)
- **Total riwayat analisis AI parsing:** {ai_logs} pesan

## Rekomendasi Tindak Lanjut Prioritas
1. Prioritaskan penjadwalan produksi & slot mesin bordir pada **{high_risk} pesanan risiko tinggi** dan **{overdue} pesanan terlambat**.
2. Pantau penyelesaian sisa **{remaining_ship_pcs} pcs** pada **{partial_count} pesanan pengiriman bertahap** agar tahap pengiriman berikutnya tepat waktu.
3. Berikan layanan cepat bagi **{repeat_customers} pelanggan repeat order** dengan memanfaatkan tombol *Pesan Ulang* dan tautan riwayat customer.
4. Tinjau pesan WhatsApp yang ditandai *perlu tindak lanjut admin* (khususnya keluhan/revisi) dalam masa garansi 5 hari.
"""
    return title, summary, content_md.strip()


class ReportService:
    """Service untuk membuat laporan otomatis dengan Gemini LLM + fallback deterministik."""

    def __init__(self) -> None:
        self._gemini_client: Any | None = None

    async def generate(self, req: ReportGenerateRequest) -> ReportGenerateResponse:
        title, summary, fallback_md = _build_deterministic_report(req)

        if is_llm_configured():
            try:
                llm_md = await asyncio.wait_for(
                    self._generate_llm_report(req),
                    timeout=settings.LLM_TIMEOUT_SECONDS,
                )
                cleaned = llm_md.strip()
                if cleaned and len(cleaned) >= 120:
                    return ReportGenerateResponse(
                        title=title,
                        summary=summary,
                        content_md=cleaned,
                        sumber="llm",
                        model=f"gemini/{settings.GEMINI_MODEL}",
                    )
            except Exception as exc:
                logger.warning("Gemini report generator gagal, memakai template deterministik: %s", exc)

        return ReportGenerateResponse(
            title=title,
            summary=summary,
            content_md=fallback_md,
            sumber="rule_based",
            model="template-report-v1",
        )

    async def _generate_llm_report(self, req: ReportGenerateRequest) -> str:
        from google import genai
        from google.genai import types

        if self._gemini_client is None:
            self._gemini_client = genai.Client(api_key=settings.GEMINI_API_KEY)

        user_prompt = (
            f"Periode Laporan: {req.period_label} ({req.date_from} s.d. {req.date_to})\n"
            f"Fokus Admin: {req.focus_prompt or 'Ringkasan operasional menyeluruh'}\n\n"
            f"DATA METRIK AKTUAL (JSON):\n{json.dumps(req.metrics, ensure_ascii=False, indent=2)}"
        )

        response = await self._gemini_client.aio.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=user_prompt,
            config=types.GenerateContentConfig(
                system_instruction=REPORT_SYSTEM_PROMPT,
                temperature=0.25,
            ),
        )
        return response.text or ""


report_service = ReportService()
