"""Unit tests for POST /chatbot/reply and POST /reports/generate."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app


def test_chatbot_reply_question_with_knowledge_context(monkeypatch) -> None:
    monkeypatch.setattr("app.services.chatbot_service.is_llm_configured", lambda: False)
    monkeypatch.setattr("app.services.parser_service.is_llm_configured", lambda: False)

    with TestClient(app) as client:
        res = client.post(
            "/chatbot/reply",
            json={
                "raw_text": "Halo Kak, mau tanya harga kemeja PDH organisasi minimal order berapa pcs?",
                "sender_name": "HMJ Manajemen",
                "knowledge_context": [
                    {
                        "title": "Katalog Kemeja PDH Organisasi",
                        "category": "PRODUK",
                        "content": "Kemeja PDH estimasi Rp125.000-Rp145.000/pcs, pengerjaan 7-17 hari.",
                        "similarity": 0.91,
                    }
                ],
            },
        )
    assert res.status_code == 200
    body = res.json()
    assert body["intent"] == "pertanyaan_produk"
    assert "HMJ Manajemen" in body["reply_text"]
    assert "Rp125.000" in body["reply_text"]
    assert body["should_handoff_to_admin"] is False
    assert body["parsed_order"] is None


def test_chatbot_reply_order_produces_parsed_draft(monkeypatch) -> None:
    monkeypatch.setattr("app.services.chatbot_service.is_llm_configured", lambda: False)
    monkeypatch.setattr("app.services.parser_service.is_llm_configured", lambda: False)

    with TestClient(app) as client:
        res = client.post(
            "/chatbot/reply",
            json={
                "raw_text": "Sore Kak, mau pesan Kaos 50 pcs atas nama BEM Teknik, deadline 25 Desember 2026.",
                "sender_name": "BEM Teknik",
                "tanggal_referensi": "2026-12-13",
            },
        )
    assert res.status_code == 200
    body = res.json()
    assert body["intent"] == "pesanan_baru"
    assert body["should_handoff_to_admin"] is True
    assert body["parsed_order"] is not None
    assert body["parsed_order"]["daftar_barang"][0]["produk"] == "Kaos"
    assert body["parsed_order"]["daftar_barang"][0]["jumlah"] == 50


def test_generate_report_deterministic_fallback(monkeypatch) -> None:
    monkeypatch.setattr("app.services.report_service.is_llm_configured", lambda: False)

    with TestClient(app) as client:
        res = client.post(
            "/reports/generate",
            json={
                "period_label": "30 Hari Terakhir",
                "date_from": "2026-11-13",
                "date_to": "2026-12-13",
                "focus_prompt": "Evaluasi pengiriman bertahap",
                "metrics": {
                    "orders": {
                        "totalInPeriod": 18,
                        "totalQuantityInPeriod": 640,
                        "estimatedRevenueInPeriod": 72500000,
                        "activeTotal": 12,
                        "pengajuan": 3,
                        "diterima": 4,
                        "produksi": 4,
                    },
                    "delivery": {
                        "partialDeliveryOrders": 2,
                        "totalRemainingShipmentPcs": 85,
                        "shipmentsRecordedInPeriod": 5,
                    },
                    "customers": {
                        "totalCustomers": 45,
                        "repeatCustomers": 14,
                        "topCustomers": [
                            {"name": "BEM NIRMALA", "ordersCount": 4, "totalQty": 210}
                        ],
                    },
                    "risk": {
                        "highRiskActive": 3,
                        "overdueActive": 1,
                        "activeEmbroideryBatches": 22,
                    },
                    "whatsappAi": {
                        "whatsappMessagesInPeriod": 34,
                        "autoRepliesInPeriod": 17,
                        "aiParseLogsInPeriod": 20,
                    },
                },
            },
        )
    assert res.status_code == 200
    body = res.json()
    assert body["sumber"] == "rule_based"
    assert "30 Hari Terakhir" in body["title"]
    assert "Pengiriman Bertahap" in body["content_md"]
    assert "85 pcs" in body["content_md"]
    assert "BEM NIRMALA" in body["content_md"]
