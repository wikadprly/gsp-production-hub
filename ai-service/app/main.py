"""FastAPI application entry-point."""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import chatbot, health, intent, parse_order, report, risk_score
from app.services.intent_service import intent_service
from app.services.risk_service import risk_service


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Load ML models once at startup."""
    risk_service.load_model()
    intent_service.load_model()
    yield


app = FastAPI(
    title="GSP AI Service",
    description=(
        "Layanan AI untuk Sistem Informasi Manajemen Produksi & Pelanggan "
        "GSP Apparel — parsing pesanan via GenAI dan prediksi risiko keterlambatan."
    ),
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(intent.router)
app.include_router(parse_order.router)
app.include_router(risk_score.router)
app.include_router(chatbot.router)
app.include_router(report.router)
