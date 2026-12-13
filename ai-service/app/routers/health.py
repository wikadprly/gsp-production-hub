"""GET /health — liveness & readiness probe."""

from __future__ import annotations

from fastapi import APIRouter

from app.config import settings
from app.services.intent_service import intent_service
from app.services.parser_service import is_llm_configured
from app.services.risk_service import risk_service

router = APIRouter(tags=["Health"])


@router.get("/health")
async def health_check() -> dict:
    """Return service health status and loaded ML models state."""
    return {
        "status": "ok",
        "service": "gsp-ai-service",
        "version": "0.1.0",
        "risk_model_loaded": risk_service.is_model_loaded,
        "risk_model_version": risk_service.model_version,
        "intent_model_loaded": intent_service.is_model_loaded,
        "intent_model_version": intent_service.model_version,
        "llm_configured": is_llm_configured(),
        "llm_model": settings.GEMINI_MODEL,
        "parser_prompt_version": settings.PARSER_PROMPT_VERSION,
        "features": {
            "parse_order": True,
            "risk_score": True,
            "whatsapp_chatbot": True,
            "ai_reports": True,
        },
    }
