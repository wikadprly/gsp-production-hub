from typing import Annotated

from fastapi import APIRouter, Depends

from app.config import Settings, get_settings
from app.schemas.parse_order import ParseOrderRequest, ParseOrderResponse
from app.services import parser_service

router = APIRouter(tags=["parsing"])


@router.post(
    "/parse-order",
    response_model=ParseOrderResponse,
    summary="Ubah teks chat WhatsApp/Excel menjadi data pesanan terstruktur",
    description=(
        "Selalu merespons 200. Jika Gemini gagal (API key kosong, timeout, kuota habis, "
        "JSON tidak valid), `berhasil=false`, `data=null`, dan alasannya ada di `pesan_error`, "
        "sehingga backend bisa beralih ke parser cadangan."
    ),
)
async def parse_order(
    req: ParseOrderRequest, settings: Annotated[Settings, Depends(get_settings)]
) -> ParseOrderResponse:
    return await parser_service.parse_order(req, settings)
