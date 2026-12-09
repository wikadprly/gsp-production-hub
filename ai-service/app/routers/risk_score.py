"""POST /risk-score — ML-based order delay risk prediction."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.schemas.risk_score import RiskScoreRequest, RiskScoreResponse
from app.services.risk_service import risk_service

router = APIRouter(tags=["Risk Prediction"])


@router.post("/risk-score", response_model=RiskScoreResponse)
async def predict_risk(body: RiskScoreRequest) -> RiskScoreResponse:
    """Predict delay risk score for a production order."""
    try:
        return risk_service.predict(body)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
