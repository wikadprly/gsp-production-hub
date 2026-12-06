import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import health, parse_order

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Model risiko (/risk-score) akan dimuat di sini sekali saat startup.
    app.state.risk_model = None
    yield


settings = get_settings()

app = FastAPI(
    title="GSP Production Hub - AI Service",
    description="Parsing pesanan berbasis Gemini dan skor risiko keterlambatan. Data sintetis.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(parse_order.router)
