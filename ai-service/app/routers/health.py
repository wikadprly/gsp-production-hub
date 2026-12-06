from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.config import Settings, get_settings

router = APIRouter(tags=["health"])


@router.get("/health", summary="Status layanan")
async def health(request: Request, settings: Annotated[Settings, Depends(get_settings)]) -> dict:
    return {
        "status": "ok",
        "gemini_configured": bool(settings.gemini_api_key.strip()),
        "gemini_model": settings.gemini_model,
        "prompt_version": settings.prompt_version,
        "risk_model_loaded": getattr(request.app.state, "risk_model", None) is not None,
    }
