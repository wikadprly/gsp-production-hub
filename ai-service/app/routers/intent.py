"""POST /classify-intent — Local ML 4-class intent classification."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.schemas.intent import IntentRequest, IntentResponse
from app.services.intent_service import intent_service

router = APIRouter(tags=["Intent Classification"])


@router.post("/classify-intent", response_model=IntentResponse)
async def classify_intent(body: IntentRequest) -> IntentResponse:
    """Classify customer message intent into 4 classes without calling LLM."""
    try:
        return intent_service.classify(body.raw_text)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
