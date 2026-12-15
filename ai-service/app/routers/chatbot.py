"""POST /chatbot/reply — unified AI Chatbot endpoint."""

from __future__ import annotations

from fastapi import APIRouter

from app.schemas.chatbot import ChatbotReplyRequest, ChatbotReplyResponse
from app.services.chatbot_service import chatbot_service

router = APIRouter(tags=["AI Chatbot"])


@router.post(
    "/chatbot/reply",
    response_model=ChatbotReplyResponse,
    summary="Hasilkan balasan chatbot + draf pesanan dalam satu pipeline AI",
)
async def chatbot_reply(req: ChatbotReplyRequest) -> ChatbotReplyResponse:
    """Satu endpoint terpadu untuk balasan otomatis chatbot AI."""
    return await chatbot_service.reply(req)
