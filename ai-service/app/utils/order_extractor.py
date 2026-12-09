"""Rule-based extractor & normalizer untuk chat pesanan GSP Apparel.

Dipakai di dua tempat:

1. **Fallback** ``POST /parse-order`` ketika LLM API gagal, timeout, kuota habis,
   atau API key belum diisi — sehingga endpoint tidak pernah mengembalikan HTTP 500
   hanya karena layanan eksternal bermasalah.
2. **Post-processing** output LLM — menormalkan nama produk ke 8 kategori resmi,
   tanggal ke ``YYYY-MM-DD``, jumlah ke ``int``, dan satuan ke ``pcs/buah/unit``.

Pola kalimat diturunkan dari sheet *Data Parsing* (3.000 chat sintetis) ditambah
variasi slang WhatsApp / Jawa-Semarang yang umum.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date, timedelta

# ── Produk ────────────────────────────────────────────────────────────────────
# Urutan penting: pola paling spesifik dicek lebih dulu.
PRODUCT_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    (
        "Kemeja PDH Organisasi",
        re.compile(r"\b(?:kemeja\s+pdh|pdh|pdl|kemeja\s+organisasi|kmj\s+pdh)\b", re.I),
    ),
    ("Jaket Angkatan", re.compile(r"\b(?:jaket|jacket|jaket\s+angkatan)s?\b", re.I)),
    (
        "ID Card",
        re.compile(r"\b(?:id\s*-?\s*card|kartu\s+(?:id|identitas|nama)|name\s*tag)s?\b", re.I),
    ),
    ("Lanyard", re.compile(r"\b(?:lanyard|tali\s+id(?:\s*card)?)s?\b", re.I)),
    ("Vest", re.compile(r"\b(?:vest|rompi)s?\b", re.I)),
    (
        "Kaos",
        re.compile(r"\b(?:kaos|kaus|kaos\s+oblong|t\s*-?\s*shirt|tshirt|oblong)s?\b", re.I),
    ),
    ("Pin", re.compile(r"\b(?:pin|bros|badge)s?\b", re.I)),
    ("Plakat", re.compile(r"\b(?:plakat|piagam|trophy|trofi)s?\b", re.I)),
]

PRODUCT_CATEGORIES: tuple[str, ...] = tuple(name for name, _ in PRODUCT_PATTERNS)


def canonical_product(value: str | None) -> str | None:
    """Petakan teks produk bebas ke kategori resmi; kembalikan teks asli jika tidak cocok."""
    if value is None:
        return None
    text = str(value).strip()
    if not text or text.lower() in {"null", "none", "-"}:
        return None
    for name in PRODUCT_CATEGORIES:
        if text.lower() == name.lower():
            return name
    for name, pattern in PRODUCT_PATTERNS:
        if pattern.search(text):
            return name
    return text


def find_products(text: str) -> list[tuple[int, str]]:
    """Semua kategori produk yang disebut, urut posisi kemunculan pertama."""
    found: dict[str, int] = {}
    taken: list[tuple[int, int]] = []
    for name, pattern in PRODUCT_PATTERNS:
        for m in pattern.finditer(text):
            # Hindari tumpang-tindih, mis. "kemeja PDH" vs "PDH"
            if any(m.start() < e and m.end() > s for s, e in taken):
                continue
            taken.append((m.start(), m.end()))
            if name not in found or m.start() < found[name]:
                found[name] = m.start()
    return sorted(((pos, name) for name, pos in found.items()), key=lambda x: x[0])


# ── Bilangan (angka & kata) ───────────────────────────────────────────────────
_UNITS = {
    "nol": 0, "satu": 1, "dua": 2, "tiga": 3, "empat": 4, "lima": 5,
    "enam": 6, "tujuh": 7, "delapan": 8, "sembilan": 9,
}
_SPECIAL = {"sepuluh": 10, "sebelas": 11, "seratus": 100, "seribu": 1000}
_MULT = {"belas", "puluh", "ratus", "ribu"}
NUMBER_WORDS = set(_UNITS) | set(_SPECIAL) | _MULT
_NUMBER_WORD_RE = "|".join(sorted(NUMBER_WORDS, key=len, reverse=True))
NUMBER_PHRASE_RE = re.compile(rf"\b(?:{_NUMBER_WORD_RE})(?:\s+(?:{_NUMBER_WORD_RE}))*\b", re.I)


def words_to_int(phrase: str) -> int | None:
    """Konversi bilangan kata Bahasa Indonesia ke int, mis. 'seratus empat puluh empat' → 144."""
    tokens = phrase.lower().split()
    if not tokens or any(t not in NUMBER_WORDS for t in tokens):
        return None
    total = group = last = 0
    for tok in tokens:
        if tok in _UNITS:
            last += _UNITS[tok]
        elif tok == "seribu":
            total += 1000
        elif tok in _SPECIAL:
            group += _SPECIAL[tok]
        elif tok == "belas":
            group += last + 10
            last = 0
        elif tok == "puluh":
            group += last * 10
            last = 0
        elif tok == "ratus":
            group += last * 100
            last = 0
        elif tok == "ribu":
            total += (group + last) * 1000
            group = last = 0
    value = total + group + last
    return value if value > 0 else None


def to_int(value: object) -> int | None:
    """Coerce output LLM (int / '180' / '180 pcs' / 'seratus') ke int positif."""
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return int(value) if value > 0 else None
    text = str(value).strip().lower().replace(".", "")
    m = re.search(r"\d+", text)
    if m:
        n = int(m.group())
        return n if n > 0 else None
    m = NUMBER_PHRASE_RE.search(text)
    return words_to_int(m.group()) if m else None


# ── Satuan ────────────────────────────────────────────────────────────────────
UNIT_ALIASES = {
    "pcs": "pcs", "pc": "pcs", "psc": "pcs", "pieces": "pcs", "piece": "pcs",
    "buah": "buah", "bh": "buah", "biji": "buah", "bji": "buah", "iji": "buah",
    "unit": "unit", "units": "unit",
}
UNIT_MULTIPLIERS = {"lusin": 12, "kodi": 20}
_UNIT_WORD_RE = "|".join(sorted([*UNIT_ALIASES, *UNIT_MULTIPLIERS], key=len, reverse=True))


def normalize_unit(value: object) -> str | None:
    if value is None:
        return None
    text = str(value).strip().lower()
    if not text or text in {"null", "none", "-"}:
        return None
    return UNIT_ALIASES.get(text, "pcs" if text in UNIT_MULTIPLIERS else text)


# ── Tanggal ───────────────────────────────────────────────────────────────────
MONTHS = {
    "januari": 1, "jan": 1, "january": 1,
    "februari": 2, "feb": 2, "pebruari": 2, "february": 2,
    "maret": 3, "mar": 3, "march": 3,
    "april": 4, "apr": 4,
    "mei": 5, "may": 5,
    "juni": 6, "jun": 6, "june": 6,
    "juli": 7, "jul": 7, "july": 7,
    "agustus": 8, "agu": 8, "agt": 8, "ags": 8, "aug": 8, "august": 8,
    "september": 9, "sep": 9, "sept": 9,
    "oktober": 10, "okt": 10, "oct": 10, "october": 10,
    "november": 11, "nov": 11, "nop": 11,
    "desember": 12, "des": 12, "dec": 12, "december": 12,
}
_MONTH_RE = "|".join(sorted(MONTHS, key=len, reverse=True))

DATE_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("ymd", re.compile(r"\b(\d{4})-(\d{1,2})-(\d{1,2})\b")),
    ("dmy", re.compile(r"\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})\b")),
    ("dmy2", re.compile(r"\b(\d{1,2})/(\d{1,2})/(\d{2})\b")),
    (
        "d_month_y",
        re.compile(rf"\b(\d{{1,2}})(?:st|nd|rd|th)?\s+({_MONTH_RE})\.?(?:\s+(\d{{4}}))?\b", re.I),
    ),
    (
        "month_d_y",
        re.compile(rf"\b({_MONTH_RE})\.?\s+(\d{{1,2}})(?:st|nd|rd|th)?,?(?:\s+(\d{{4}}))?\b", re.I),
    ),
]

_RELATIVE_DAYS = {"hari ini": 0, "besok": 1, "besuk": 1, "bsk": 1, "lusa": 2}


def _safe_date(y: int, m: int, d: int) -> date | None:
    try:
        return date(y, m, d)
    except ValueError:
        return None


def _roll_forward(d: date | None, ref: date) -> date | None:
    """Tanggal tanpa tahun yang sudah lewat dianggap tahun berikutnya."""
    if d is None:
        return None
    if d < ref:
        return _safe_date(d.year + 1, d.month, d.day)
    return d


def find_dates(text: str, ref: date | None = None) -> list[tuple[int, int, date]]:
    """Cari semua tanggal eksplisit → list (start, end, date), urut posisi."""
    ref = ref or date.today()
    results: list[tuple[int, int, date]] = []
    taken: list[tuple[int, int]] = []
    for kind, pattern in DATE_PATTERNS:
        for m in pattern.finditer(text):
            if any(m.start() < e and m.end() > s for s, e in taken):
                continue
            d: date | None = None
            g = m.groups()
            if kind == "ymd":
                d = _safe_date(int(g[0]), int(g[1]), int(g[2]))
            elif kind == "dmy":
                d = _safe_date(int(g[2]), int(g[1]), int(g[0]))
            elif kind == "dmy2":
                d = _safe_date(2000 + int(g[2]), int(g[1]), int(g[0]))
            elif kind == "d_month_y":
                month = MONTHS[g[1].lower()]
                d = (
                    _safe_date(int(g[2]), month, int(g[0]))
                    if g[2]
                    else _roll_forward(_safe_date(ref.year, month, int(g[0])), ref)
                )
            elif kind == "month_d_y":
                month = MONTHS[g[0].lower()]
                d = (
                    _safe_date(int(g[2]), month, int(g[1]))
                    if g[2]
                    else _roll_forward(_safe_date(ref.year, month, int(g[1])), ref)
                )
            if d is not None:
                taken.append((m.start(), m.end()))
                results.append((m.start(), m.end(), d))
    return sorted(results, key=lambda x: x[0])


def find_relative_date(text: str, ref: date | None = None) -> date | None:
    """Ekspresi relatif sederhana: besok, lusa, N hari/minggu lagi, akhir bulan."""
    ref = ref or date.today()
    t = text.lower()
    m = re.search(r"\b(\d+|" + _NUMBER_WORD_RE + r")\s+(hari|minggu|pekan|bulan)\s+(?:lagi|ke\s*depan)\b", t)
    if m:
        n = to_int(m.group(1)) or 0
        unit = m.group(2)
        if unit == "hari":
            return ref + timedelta(days=n)
        if unit in {"minggu", "pekan"}:
            return ref + timedelta(weeks=n)
        month = ref.month - 1 + n
        return _safe_date(ref.year + month // 12, month % 12 + 1, min(ref.day, 28))
    m = re.search(rf"\bakhir\s+(?:bulan\s+)?({_MONTH_RE})\b", t)
    if m:
        month = MONTHS[m.group(1)]
        nxt = _safe_date(ref.year + (month // 12), month % 12 + 1, 1)
        return _roll_forward(nxt - timedelta(days=1) if nxt else None, ref)
    if re.search(r"\bakhir\s+bulan\s+(?:ini)?\b", t):
        nxt = _safe_date(ref.year + (ref.month // 12), ref.month % 12 + 1, 1)
        return nxt - timedelta(days=1) if nxt else None
    for phrase, days in _RELATIVE_DAYS.items():
        if re.search(rf"\b{phrase}\b", t):
            return ref + timedelta(days=days)
    return None


def normalize_deadline(value: object, ref: date | None = None) -> str | None:
    """Normalisasi string tanggal bebas ke ``YYYY-MM-DD``; None jika tidak terbaca."""
    if value is None:
        return None
    text = str(value).strip()
    if not text or text.lower() in {"null", "none", "-"}:
        return None
    dates = find_dates(text, ref)
    if dates:
        return dates[0][2].isoformat()
    rel = find_relative_date(text, ref)
    return rel.isoformat() if rel else None


# ── Nama pelanggan ────────────────────────────────────────────────────────────
_NAME_STOP = r"(?=\s*(?:[.,;!?\n]|$|\s+(?:ya|yah|kak|min|mas|mbak|deadline|dl|due|tgl|tanggal|untuk|buat|bwt|kanggo|mohon|tolong|terima|makasih|thanks|event|acara|kok|sudah|udah|belum|blm|kemarin|kmrn|dibatalkan|dibatalin|minta)\b))"
_ORG_PREFIX = r"(?:hima|bem|ukm|osis|dpm|pt|cv|panitia|karang\s+taruna|pramuka|sman?|smkn?|smpn?)"
NAME_PATTERNS: list[re.Pattern[str]] = [
    re.compile(rf"\bnama\s+(?:pemesan(?:nya)?|instansi(?:nya)?|organisasi(?:nya)?|komunitas(?:nya)?|pelanggan)\s*(?::|adalah)?\s*(.+?){_NAME_STOP}", re.I),
    # "a.n" / "an." wajib bertitik agar "85rb an kan?" tidak terbaca sebagai "atas nama".
    re.compile(rf"\b(?:atas\s+nama|a\.\s?n\b\.?|an\.)\s*:?\s+(.+?){_NAME_STOP}", re.I),
    re.compile(rf"\bnama\s*:\s*(.+?){_NAME_STOP}", re.I),
    re.compile(rf"\bpesanan(?:nya)?\s+(?:untuk|dari|buat)\s+(.+?){_NAME_STOP}", re.I),
    re.compile(rf"\b(?:saya|sy|kami|aku|kulo)\s+dari\s+(.+?){_NAME_STOP}", re.I),
    re.compile(rf"\bjenenge\s+(.+?){_NAME_STOP}", re.I),
    # Fallback: "untuk HIMA ELEKTRO", "for HIMA HI event", "kaos pesanan HIMA TEKNIK kemarin"
    re.compile(rf"\b(?:untuk|for|dari|pesanan(?:nya)?)\s+({_ORG_PREFIX}\b.+?){_NAME_STOP}", re.I),
]


def find_customer_name(text: str) -> str | None:
    for pattern in NAME_PATTERNS:
        m = pattern.search(text)
        if m:
            name = m.group(1).strip(" :-\"'")
            if 1 <= len(name.split()) <= 8 and len(name) >= 2:
                return name
    return None


# ── Jumlah & satuan ───────────────────────────────────────────────────────────
_QTY_TOKEN = rf"(\d+|(?:{_NUMBER_WORD_RE})(?:\s+(?:{_NUMBER_WORD_RE}))*)"
QTY_WITH_UNIT_RE = re.compile(rf"\b{_QTY_TOKEN}\s*({_UNIT_WORD_RE})\b", re.I)
QTY_AFTER_KEYWORD_RE = re.compile(
    rf"\b(?:sebanyak|sejumlah|jumlah(?:nya)?|kebutuhan(?:nya)?|total(?:nya)?|qty|jml)\s*:?\s*{_QTY_TOKEN}\b",
    re.I,
)
QTY_BEFORE_PRODUCT_RE = re.compile(
    rf"\b(?:pesan|pesen|order|bikin|buat|ambil|tambah)\s+{_QTY_TOKEN}\s+(?=[a-z])",
    re.I,
)
_PRODUCT_HEAD = r"(?:kemeja|pdh|jaket|jacket|id\s*card|kartu|lanyard|tali|vest|rompi|kaos|kaus|t-?shirt|tshirt|pin|plakat)"
QTY_DIRECT_PRODUCT_RE = re.compile(rf"\b{_QTY_TOKEN}\s+(?={_PRODUCT_HEAD})", re.I)


def _qty_value(token: str) -> int | None:
    return int(token) if token.isdigit() else words_to_int(token)


def _mask(text: str, spans: list[tuple[int, int]]) -> str:
    chars = list(text)
    for s, e in spans:
        chars[s:e] = " " * (e - s)
    return "".join(chars)


# ── Harga & status pembayaran ─────────────────────────────────────────────────
_PRICE_SUFFIX = {"rb": 1000, "ribu": 1000, "ewu": 1000, "k": 1000, "jt": 1_000_000, "juta": 1_000_000}
_PRICE_SUFFIX_RE = "|".join(sorted(_PRICE_SUFFIX, key=len, reverse=True))
PRICE_PATTERNS: list[re.Pattern[str]] = [
    # 45rb, Rp 45rb, 1,5jt, 160 ewu, 150k
    re.compile(rf"\b(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*({_PRICE_SUFFIX_RE})\b", re.I),
    # Rp45.000, Rp 250.000,00
    re.compile(r"\brp\.?\s*(\d{1,3}(?:[.,]\d{3})+|\d+)(?:,\d{2})?", re.I),
    # 4.500 per pcs, 2500/biji (angka tanpa "rp"/"rb" tetapi diikuti satuan harga)
    re.compile(r"\b(\d{1,3}(?:\.\d{3})+|\d{3,})\s*(?:/|per\s*)(?:pcs|pc|biji|buah|unit|item)\b", re.I),
]
# Nominal yang BUKAN harga satuan: total, anggaran, atau besaran DP/transfer.
_NOT_UNIT_PRICE_RE = re.compile(
    r"\b(?:total(?:nya)?|semua(?:nya)?|seluruh(?:nya)?|keseluruhan|budget|bujet|anggaran|"
    r"dp|uang\s+muka|transfer|tf|bayar|pelunasan)\b[^.,;\n]{0,12}$",
    re.I,
)

_DP_NEGATION_RE = re.compile(
    r"\b(?:gak|ga|nggak|ngga|ndak|tidak|tanpa|belum|blm)\s+(?:usah\s+|pakai\s+|pake\s+|bisa\s+|perlu\s+)?"
    r"(?:dp|uang\s+muka)\b",
    re.I,
)
_DP_RE = re.compile(
    r"\b(?:dp(?:nya)?|d\.p\.?|uang\s+muka|down\s*payment|panjar|"
    r"bayar\s+(?:setengah|separuh|sebagian|\d{1,2}\s*%))\b",
    re.I,
)
_LUNAS_RE = re.compile(
    r"(?<!belum\s)(?<!blm\s)\b(?:lunas|bayar\s+(?:full|penuh|lunas)|full\s+payment|"
    r"pembayaran\s+penuh|cash\s+full)\b",
    re.I,
)


def parse_price(value: object) -> int | None:
    """Ubah nominal bebas ('45rb', 'Rp45.000', '1,5jt', 45000) ke Rupiah (int)."""
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return int(value) if value > 0 else None
    text = str(value).strip().lower()
    if not text or text in {"null", "none", "-"}:
        return None
    m = re.search(rf"(\d+(?:[.,]\d+)?)\s*({_PRICE_SUFFIX_RE})\b", text)
    if m:
        number = float(m.group(1).replace(",", "."))
        return int(round(number * _PRICE_SUFFIX[m.group(2)])) or None
    m = re.search(r"\d{1,3}(?:[.,]\d{3})+|\d+", text)
    if not m:
        return None
    n = int(re.sub(r"[.,]", "", m.group()))
    return n if n > 0 else None


def find_unit_prices(text: str) -> list[tuple[int, int, int]]:
    """Harga satuan yang disebut → list (start, end, rupiah), urut posisi.

    Nominal yang didahului 'total', 'budget', 'DP', 'transfer', dst. diabaikan karena
    itu bukan harga per pcs.
    """
    out: list[tuple[int, int, int]] = []
    taken: list[tuple[int, int]] = []
    for pattern in PRICE_PATTERNS:
        for m in pattern.finditer(text):
            if any(m.start() < e and m.end() > s for s, e in taken):
                continue
            taken.append((m.start(), m.end()))
            if _NOT_UNIT_PRICE_RE.search(text[max(0, m.start() - 30) : m.start()]):
                continue
            value = parse_price(m.group())
            if value is not None and value >= 500:
                out.append((m.start(), m.end(), value))
    return sorted(out, key=lambda x: x[0])


def find_payment_status(text: str) -> str | None:
    """'DP' jika menyebut DP/uang muka, 'Lunas' jika bayar penuh; None jika tidak disebut."""
    cleaned = _DP_NEGATION_RE.sub(" ", text)
    if _DP_RE.search(cleaned):
        return "DP"
    if _LUNAS_RE.search(cleaned):
        return "Lunas"
    return None


def normalize_payment_status(value: object) -> str | None:
    """Normalisasi output LLM ('dp', 'Uang Muka', 'LUNAS') ke 'DP' / 'Lunas' / None."""
    if value is None:
        return None
    text = str(value).strip()
    if not text or text.lower() in {"null", "none", "-"}:
        return None
    return find_payment_status(text)


@dataclass
class ExtractedItem:
    produk: str | None = None
    jumlah: int | None = None
    satuan: str | None = None
    catatan: str | None = None
    harga_satuan: int | None = None


@dataclass
class ExtractedOrder:
    nama_pelanggan: str | None = None
    daftar_barang: list[ExtractedItem] = field(default_factory=list)
    deadline: str | None = None
    status_pembayaran: str | None = None

    @property
    def filled_fields(self) -> int:
        first = self.daftar_barang[0] if self.daftar_barang else ExtractedItem()
        return sum(
            v is not None
            for v in (self.nama_pelanggan, first.produk, first.jumlah, self.deadline)
        )


def _quantities(text: str) -> list[tuple[int, int, str | None]]:
    """List (posisi, jumlah, satuan) — tanggal & harga sudah di-mask sebelumnya."""
    out: list[tuple[int, int, str | None]] = []
    taken: list[tuple[int, int]] = []
    for m in QTY_WITH_UNIT_RE.finditer(text):
        n = _qty_value(m.group(1))
        if n is None:
            continue
        unit = m.group(2).lower()
        if unit in UNIT_MULTIPLIERS:
            n, unit_norm = n * UNIT_MULTIPLIERS[unit], "pcs"
        else:
            unit_norm = UNIT_ALIASES[unit]
        out.append((m.start(), n, unit_norm))
        taken.append((m.start(), m.end()))
    for regex in (QTY_AFTER_KEYWORD_RE, QTY_BEFORE_PRODUCT_RE, QTY_DIRECT_PRODUCT_RE):
        for m in regex.finditer(text):
            s, e = m.start(1), m.end(1)
            if any(s < te and e > ts for ts, te in taken):
                continue
            n = _qty_value(m.group(1))
            if n is None:
                continue
            out.append((s, n, None))
            taken.append((s, e))
    return sorted(out, key=lambda x: x[0])


_PRICE_RE = re.compile(r"\b(?:rp\.?\s*)?\d+(?:[.,]\d+)*\s*(?:rb|ribu|k|jt|juta)\b|\brp\.?\s*\d[\d.,]*", re.I)
# Kalimat yang menceritakan pesanan LAMA ("Kak, kemarin pesan 20 kaos harga 40rb.") tidak boleh
# menyumbang produk/jumlah/harga pesanan baru — kecuali kalimat itu juga berisi niat memesan.
_PAST_ORDER_RE = re.compile(
    r"\b(?:kemarin|kmrn|kemaren|bulan\s+lalu|minggu\s+lalu|tahun\s+lalu|yang\s+lalu|waktu\s+itu|pernah\s+pesan)\b",
    re.I,
)
_ORDER_NOW_RE = re.compile(
    r"\b(?:mau|mw|mo|pengen|pgn|ingin|tambah|sekarang|skrg|arep|badhe|tolong|minta)\b", re.I
)
_SENTENCE_RE = re.compile(r"[^.!?\n]+")


_COMPLAINT_RE = re.compile(
    r"\b(?:belum\s+jadi|kok\s+belum|(?:sudah|udah)\s+telat|terlambat|luntur|rusak|cacat|sobek|"
    r"salah\s+(?:ukuran|cetak|tulisan|warna|sablon|bordir|kirim)|komplain|kecewa|direvisi|revisi)\b",
    re.I,
)
_OTHER_RE = re.compile(
    r"\b(?:dibatalkan|dibatalin|batalkan|batal|cancel|pelunasan\s+untuk\s+pesanan|"
    r"transfer\s+pelunasan|(?:sudah|udah)\s+sampai)\b",
    re.I,
)


def detect_non_order_intent(text: str) -> str | None:
    """Kata kunci keluhan / pembatalan / konfirmasi bayar → 'keluhan' / 'lainnya'; else None.

    Dipakai fallback rule-based agar pesan seperti "pesanan jaket kok belum jadi" tidak dianggap
    pesanan baru hanya karena menyebut produk.
    """
    if _COMPLAINT_RE.search(text):
        return "keluhan"
    if _OTHER_RE.search(text):
        return "lainnya"
    return None


def _past_order_spans(text: str) -> list[tuple[int, int]]:
    return [
        (m.start(), m.end())
        for m in _SENTENCE_RE.finditer(text)
        if _PAST_ORDER_RE.search(m.group()) and not _ORDER_NOW_RE.search(m.group())
    ]


_SIZE_BREAKDOWN_RE = re.compile(r"\b(?:xs|s|m|l|xl|xxl|\dxl)\s*[:=]?\s*\d+\b", re.I)
_TOTAL_RE = re.compile(rf"\btotal(?:nya)?\s*:?\s*{_QTY_TOKEN}", re.I)


def extract_order(text: str, ref: date | None = None) -> ExtractedOrder:
    """Ekstraksi rule-based: nama, daftar barang (produk/jumlah/satuan), deadline."""
    ref = ref or date.today()
    dates = find_dates(text, ref)
    deadline = dates[0][2].isoformat() if dates else None
    if deadline is None:
        rel = find_relative_date(text, ref)
        deadline = rel.isoformat() if rel else None

    masked = _mask(text, [(s, e) for s, e, _ in dates])
    masked = _mask(masked, _past_order_spans(masked))
    prices = find_unit_prices(masked)
    price_spans = [(m.start(), m.end()) for m in _PRICE_RE.finditer(masked)]
    price_spans += [(m.start(), m.end()) for p in PRICE_PATTERNS for m in p.finditer(masked)]
    masked = _mask(masked, price_spans)

    if _TOTAL_RE.search(masked):
        # "S 10, M 25, Total 50 pcs" → hanya total yang dipakai
        masked = _mask(masked, [(m.start(), m.end()) for m in _SIZE_BREAKDOWN_RE.finditer(masked)])

    products = find_products(masked)
    quantities = _quantities(masked)
    custom = "custom" if re.search(r"\bcustom\b", text, re.I) else None

    items: list[ExtractedItem] = []
    if products:
        used: set[int] = set()
        for idx, (p_pos, name) in enumerate(products):
            next_pos = products[idx + 1][0] if idx + 1 < len(products) else len(masked)
            prev_pos = products[idx - 1][0] if idx > 0 else -1
            # Kuantitas terdekat yang berada di "wilayah" produk ini
            candidates = [
                (abs(q_pos - p_pos), qi)
                for qi, (q_pos, _, _) in enumerate(quantities)
                if qi not in used and prev_pos < q_pos < next_pos
            ]
            qty: tuple[int, int, str | None] | None = None
            if candidates:
                qi = min(candidates)[1]
                used.add(qi)
                qty = quantities[qi]
            items.append(
                ExtractedItem(
                    produk=name,
                    jumlah=qty[1] if qty else None,
                    satuan=qty[2] if qty else None,
                    catatan=custom,
                )
            )
        if len(products) == 1 and items[0].jumlah is None and quantities:
            _, n, unit = quantities[-1]
            items[0].jumlah, items[0].satuan = n, unit
    elif quantities:
        _, n, unit = quantities[0]
        items.append(ExtractedItem(produk=None, jumlah=n, satuan=unit, catatan=custom))

    _assign_prices(items, masked, prices)

    return ExtractedOrder(
        nama_pelanggan=find_customer_name(text),
        daftar_barang=items,
        deadline=deadline,
        status_pembayaran=find_payment_status(text),
    )


def _assign_prices(
    items: list[ExtractedItem],
    text: str,
    prices: list[tuple[int, int, int]],
) -> None:
    """Pasangkan harga satuan ke barang.

    Satu barang → harga pertama. Banyak barang → tiap harga milik produk yang disebut
    paling dekat sebelum nominalnya ("Kaos 50rb, lanyard 10rb").
    """
    if not items or not prices:
        return
    if len(items) == 1:
        items[0].harga_satuan = prices[0][2]
        return
    mentions = sorted(
        (m.start(), name) for name, pattern in PRODUCT_PATTERNS for m in pattern.finditer(text)
    )
    by_name = {item.produk: item for item in items if item.produk}
    for start, _, value in prices:
        before = [name for pos, name in mentions if pos < start]
        item = by_name.get(before[-1]) if before else None
        if item is not None and item.harga_satuan is None:
            item.harga_satuan = value
