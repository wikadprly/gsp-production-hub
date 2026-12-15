"""Indonesian WhatsApp slang and Semarang/Javanese chat normalizer.

Ditempatkan di modul ``app.utils.text_normalizer`` agar objek ``Pipeline`` yang
disimpan ke ``models/intent_model.joblib`` dapat di-unpickle dengan aman baik
di notebook, FastAPI, maupun lingkungan deployment (Docker / Render / Railway).
"""

from __future__ import annotations

import re
from typing import Iterable

from sklearn.base import BaseEstimator, TransformerMixin

# Kamus normalisasi umum singkatan chat Indonesia, istilah konveksi, & kosakata Jawa-Semarang
SLANG_MAP: dict[str, str] = {
    # Singkatan umum chat Indonesia
    "yg": "yang",
    "dgn": "dengan",
    "dg": "dengan",
    "utk": "buat",
    "bwt": "buat",
    "bgt": "banget",
    "gk": "gak",
    "ga": "gak",
    "g": "gak",
    "nggak": "gak",
    "enggak": "gak",
    "tdk": "tidak",
    "bs": "bisa",
    "bsa": "bisa",
    "sdh": "sudah",
    "udh": "sudah",
    "udah": "sudah",
    "blm": "belum",
    "dpt": "dapat",
    "dtg": "datang",
    "dtng": "datang",
    "kmrn": "kemarin",
    "kmren": "kemarin",
    "skrg": "sekarang",
    "tgl": "tanggal",
    "bln": "bulan",
    "dpn": "depan",
    "mgg": "minggu",
    "hr": "hari",
    "sy": "saya",
    "aq": "saya",
    "aku": "saya",
    "gw": "saya",
    "gue": "saya",
    "kl": "kalau",
    "klo": "kalau",
    "klu": "kalau",
    "tp": "tapi",
    "tpi": "tapi",
    "krn": "karena",
    "krna": "karena",
    "jd": "jadi",
    "jdi": "jadi",
    "jg": "juga",
    "jga": "juga",
    "dl": "dulu",
    "dlu": "dulu",
    "lg": "lagi",
    "lgi": "lagi",
    "sm": "sama",
    "dr": "dari",
    "dri": "dari",
    "dlm": "dalam",
    "aj": "saja",
    "aja": "saja",
    "brp": "berapa",
    "brpa": "berapa",
    "hrg": "harga",
    "hrga": "harga",
    "kk": "kak",
    "tlng": "tolong",
    "tlg": "tolong",
    "gmn": "gimana",
    "gmna": "gimana",
    "knp": "kenapa",
    "knpa": "kenapa",
    "bnyk": "banyak",
    "krg": "kurang",
    "slh": "salah",
    "gnti": "ganti",
    "rsk": "rusak",
    # Istilah order & konveksi informal
    "mw": "mau",
    "mo": "mau",
    "psn": "pesan",
    "psen": "pesan",
    "pesen": "pesan",
    "ordr": "order",
    "kmj": "kemeja",
    "kmja": "kemeja",
    "jkt": "jaket",
    "jket": "jaket",
    "kaus": "kaos",
    "bji": "pcs",
    "biji": "pcs",
    "uk": "ukuran",
    "ukr": "ukuran",
    "wrn": "warna",
    "wrna": "warna",
    "jht": "jahitan",
    "sbln": "sablon",
    "brdr": "bordir",
    # Kosakata Jawa / Semarang yang sering muncul di chat UMKM
    "iso": "bisa",
    "gawe": "bikin",
    "ngawe": "bikin",
    "nggawe": "bikin",
    "ra": "gak",
    "ora": "gak",
    "orak": "gak",
    "piro": "berapa",
    "pira": "berapa",
    "regane": "harga",
    "regone": "harga",
    "rego": "harga",
    "bijine": "satuan",
    "sijine": "satuan",
    "njaluk": "minta",
    "suwun": "terima kasih",
    "matur": "terima",
    "nuwun": "kasih",
    "piye": "gimana",
    "nggeh": "ya",
    "nggih": "ya",
    "apik": "bagus",
    "suwe": "lama",
    "suwek": "sobek",
}

_TOKEN_RE = re.compile(r"[a-zA-Z0-9]+|[^\s\w]")


def normalize_chat_text(text: str) -> str:
    """Lowercase dan normalkan singkatan chat / kosakata Jawa menjadi bahasa baku ringan."""
    if not isinstance(text, str):
        return ""
    lowered = text.lower().strip()
    if not lowered:
        return ""

    tokens = _TOKEN_RE.findall(lowered)
    normalized = [SLANG_MAP.get(tok, tok) for tok in tokens]
    return " ".join(normalized)


class IndonesianChatNormalizer(BaseEstimator, TransformerMixin):
    """Scikit-learn transformer untuk normalisasi teks chat Indonesia & Jawa."""

    def fit(self, X: Iterable[str], y: object = None) -> "IndonesianChatNormalizer":
        return self

    def transform(self, X: Iterable[str]) -> list[str]:
        return [normalize_chat_text(str(text)) for text in X]
