"""Bangun ground truth evaluasi AI Order Parsing.

Sumber kebenaran adalah sheet ``Data Dummy`` (nilai pesanan sebenarnya) yang
dipasangkan dengan sheet ``Data Parsing`` (kalimat chat) lewat kolom
``Baris Data Dummy``. Karena tidak semua chat menyebut semua field, sebuah field
hanya dianggap *harus terekstrak* jika nilainya benar-benar muncul di chat;
jika tidak, label ground truth-nya ``null`` (parser yang mengisi field tersebut
berarti berhalusinasi).

Output (folder ``data/synthetic``):

* ``ground_truth_parsing.csv``  — 3.000 baris, label per field
* ``sampel_evaluasi_150.csv``   — 150 sampel stratified (hemat kuota LLM)
* ``sampel_tantangan_30.csv``   — 30 kasus sulit buatan tangan (slang WA, Jawa,
  multi-item, tanggal relatif, distraktor harga, pesan non-pesanan)
* ``sampel_harga_pembayaran_20.csv`` — 20 kasus buatan tangan khusus harga satuan &
  status pembayaran (DP/Lunas). Chat di sheet Data Parsing tidak pernah menyebut harga
  maupun pembayaran, sehingga di ground truth 3.000 baris kedua field itu ``null``
  (berguna untuk mengukur halusinasi), dan akurasinya diukur di sampel ini.

Usage:
    python scripts/build_ground_truth.py
"""

from __future__ import annotations

import re
import sys
from datetime import date
from pathlib import Path

import pandas as pd
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.utils.order_extractor import (  # noqa: E402
    NUMBER_PHRASE_RE,
    PRODUCT_PATTERNS,
    UNIT_MULTIPLIERS,
    find_dates,
    find_payment_status,
    find_unit_prices,
    words_to_int,
)

DATA_DIR = ROOT / "data" / "synthetic"
INPUT_JSONL = DATA_DIR / "gsp_chat_parsing_input.jsonl"
EXCEL_CANDIDATES = [
    DATA_DIR / "Data_Dummy_GSP_Apparel.xlsx",
    DATA_DIR / "Data_Dummy_GSP_Apparel (1).xlsx",
]
OUTPUT_CSV = DATA_DIR / "ground_truth_parsing.csv"
SAMPLE_CSV = DATA_DIR / "sampel_evaluasi_150.csv"
CHALLENGE_CSV = DATA_DIR / "sampel_tantangan_30.csv"
PAYMENT_CSV = DATA_DIR / "sampel_harga_pembayaran_20.csv"

SAMPLE_SIZE = 150
RANDOM_STATE = 42

BULAN = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
]
UNIT_RE = re.compile(r"^\s*(pcs|buah|unit)\b", re.I)
MULTIPLIER_RE = re.compile(r"^\s*(lusin|kodi)\b", re.I)

GT_COLUMNS = [
    "id_chat", "chat", "intent", "nama_pelanggan", "produk",
    "jumlah", "satuan", "deadline", "harga_satuan", "status_pembayaran", "tanggal_referensi",
]


def _find_excel() -> Path:
    for path in EXCEL_CANDIDATES:
        if path.exists():
            return path
    raise FileNotFoundError(f"Excel data dummy tidak ditemukan di {DATA_DIR}")


def _customer_name(tugas: str) -> str:
    """'BEM NIRMALA 2064' → 'BEM NIRMALA' (buang kode urut 4 digit)."""
    return re.sub(r"\s+\d{3,}$", "", str(tugas)).strip()


def _label_nama(chat: str, nama: str) -> str | None:
    return nama if nama and nama.lower() in chat.lower() else None


def _label_produk(chat: str, barang: str) -> str | None:
    pattern = dict(PRODUCT_PATTERNS)[barang]
    return barang if pattern.search(chat) else None


def _label_jumlah(chat: str, jumlah: int) -> tuple[int | None, str | None]:
    """Cari jumlah (angka/kata) di chat; kembalikan (jumlah, satuan) jika ada.

    Tanggal di-mask lebih dulu agar hari pada "10 Desember 2026" tidak terbaca
    sebagai jumlah 10. "N lusin" / "N kodi" dinormalisasi ke pcs (×12 / ×20),
    sama dengan aturan pada prompt & post-processing parser.
    """
    chars = list(chat)
    for s, e, _ in find_dates(chat):
        chars[s:e] = " " * (e - s)
    text = "".join(chars)

    candidates: list[tuple[int, int]] = []  # (start, end) of the number token
    for m in re.finditer(r"(?<![\d/\-])\d+(?![\d/\-])", text):
        candidates.append((m.start(), m.end()))
    for m in NUMBER_PHRASE_RE.finditer(text):
        candidates.append((m.start(), m.end()))

    for s, e in sorted(candidates):
        token = text[s:e]
        value = int(token) if token.isdigit() else words_to_int(token)
        if value is None:
            continue
        rest = text[e:]
        multi = MULTIPLIER_RE.match(rest)
        if multi and value * UNIT_MULTIPLIERS[multi.group(1).lower()] == jumlah:
            return jumlah, "pcs"
        if value == jumlah:
            unit = UNIT_RE.match(rest)
            return jumlah, unit.group(1).lower() if unit else None
    return None, None


def _label_deadline(chat: str, deadline: date) -> str | None:
    d = deadline
    renders = {
        f"{d:%d/%m/%Y}", f"{d:%d-%m-%Y}", f"{d:%Y-%m-%d}",
        f"{d.day} {BULAN[d.month - 1]} {d.year}",
        f"{d:%d} {BULAN[d.month - 1]} {d.year}",
    }
    return d.isoformat() if any(r.lower() in chat.lower() for r in renders) else None


def _label_harga(chat: str, harga: int) -> int | None:
    """Harga satuan hanya dilabeli jika nominal yang sama benar-benar disebut di chat."""
    return harga if any(v == harga for _, _, v in find_unit_prices(chat)) else None


def _label_pembayaran(chat: str, pembayaran: str) -> str | None:
    return pembayaran if find_payment_status(chat) == pembayaran else None


def build_ground_truth() -> pd.DataFrame:
    if not INPUT_JSONL.exists():
        raise FileNotFoundError(f"Input file not found: {INPUT_JSONL}")
    chats = pd.read_json(INPUT_JSONL, lines=True)
    dummy = pd.read_excel(_find_excel(), sheet_name="Data Dummy")
    # Baris Excel ke-2 = baris data pertama (index 0)
    dummy["id_chat"] = dummy.index + 2
    df = chats.merge(dummy, on="id_chat", how="left", validate="one_to_one")
    if df["Barang"].isna().any():
        raise ValueError("Ada id_chat yang tidak punya pasangan di sheet Data Dummy")

    rows = []
    for r in df.to_dict("records"):
        chat: str = r["chat"]
        jumlah, satuan = _label_jumlah(chat, int(r["Jumlah"]))
        rows.append(
            {
                "id_chat": r["id_chat"],
                "chat": chat,
                "intent": "pesanan_baru",
                "nama_pelanggan": _label_nama(chat, _customer_name(r["Tugas"])),
                "produk": _label_produk(chat, r["Barang"]),
                "jumlah": jumlah,
                "satuan": satuan,
                "deadline": _label_deadline(chat, pd.Timestamp(r["Deadline"]).date()),
                "harga_satuan": _label_harga(chat, int(r["Harga"])),
                "status_pembayaran": _label_pembayaran(chat, str(r["Pembayaran"])),
                "tanggal_referensi": pd.Timestamp(r["Tanggal Masuk"]).date().isoformat(),
            }
        )
    gt = pd.DataFrame(rows, columns=GT_COLUMNS)
    gt["jumlah"] = gt["jumlah"].astype("Int64")
    gt["harga_satuan"] = gt["harga_satuan"].astype("Int64")
    return gt


def _sanity_report(gt: pd.DataFrame) -> None:
    """Deteksi chat yang menyebut tanggal/jumlah tetapi tidak cocok dengan Data Dummy."""
    has_date = gt["chat"].str.contains(r"\d{1,4}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+[A-Z][a-z]+\s+\d{4}")
    mismatch_date = (has_date & gt["deadline"].isna()).sum()
    has_qty = gt["chat"].str.contains(r"\b\d+\s*(?:pcs|buah|unit)\b", case=False)
    mismatch_qty = (has_qty & gt["jumlah"].isna()).sum()
    print("Kelengkapan field (non-null):")
    for col in ["nama_pelanggan", "produk", "jumlah", "satuan", "deadline",
                "harga_satuan", "status_pembayaran"]:
        print(f"  {col:<15} {gt[col].notna().sum():>5} / {len(gt)}")
    print(f"Chat bertanggal tapi tidak cocok Data Dummy : {mismatch_date}")
    print(f"Chat berjumlah tapi tidak cocok Data Dummy : {mismatch_qty}")


def build_sample(gt: pd.DataFrame) -> pd.DataFrame:
    """150 sampel stratified per produk × kelengkapan field."""
    complete = gt[["nama_pelanggan", "produk", "jumlah", "deadline"]].notna().all(axis=1)
    strata = gt["produk"].fillna("TANPA_PRODUK") + "|" + complete.map({True: "lengkap", False: "parsial"})
    _, sample = train_test_split(
        gt, test_size=SAMPLE_SIZE, stratify=strata, random_state=RANDOM_STATE
    )
    return sample.sort_values("id_chat").reset_index(drop=True)


# Tanggal referensi tetap (Senin, 2 Maret 2026) agar label tanggal relatif deterministik.
_REF = "2026-03-02"
# (chat, intent, nama, produk, jumlah, satuan, deadline, kategori)
CHALLENGE_CASES: list[tuple[str, str, str | None, str | None, str | None, str | None, str | None, str]] = [
    ("kak mw psn kaos 2 lusin bwt tgl 20 maret ya, a.n hima sipil", "pesanan_baru", "hima sipil", "Kaos", "24", "pcs", "2026-03-20", "slang_wa+lusin"),
    ("Mas, aku arep pesen kaos 50 biji yo, kanggo tanggal 15 April. Jenenge BEM FISIP.", "pesanan_baru", "BEM FISIP", "Kaos", "50", "buah", "2026-04-15", "jawa+tanpa_tahun"),
    ("Halo kak, mau pesan 100 pcs lanyard, butuhnya 2 minggu lagi. Atas nama PANITIA PKKMB.", "pesanan_baru", "PANITIA PKKMB", "Lanyard", "100", "pcs", "2026-03-16", "tanggal_relatif"),
    ("pin 200 pcs bisa jadi besok? atas nama OSIS SMA 3", "pesanan_baru", "OSIS SMA 3", "Pin", "200", "pcs", "2026-03-03", "tanggal_relatif"),
    ("Kak saya mau pesan 50 kaos dan 50 lanyard untuk HIMA ELEKTRO, deadline 10/04/2026", "pesanan_baru", "HIMA ELEKTRO", "Kaos|Lanyard", "50|50", None, "2026-04-10", "multi_item"),
    ("Kak, harga kaos 45rb kan? Saya ambil 120 pcs ya, atas nama UKM PALAWA. Deadline 1 Mei 2026.", "pesanan_baru", "UKM PALAWA", "Kaos", "120", "pcs", "2026-05-01", "distraktor_harga"),
    ("Order jaket angkatan: S 10, M 25, L 15. Total 50 pcs. Nama: HIMA KIMIA. Selesai 30 Juni 2026", "pesanan_baru", "HIMA KIMIA", "Jaket Angkatan", "50", "pcs", "2026-06-30", "rincian_ukuran"),
    ("Kak mau order 75 pcs untuk acara dies natalis, deadline 2026-05-20. Atas nama BEM KM.", "pesanan_baru", "BEM KM", None, "75", "pcs", "2026-05-20", "tanpa_produk"),
    ("Kak, minimal order kemeja PDH berapa ya? Bahannya apa aja?", "pertanyaan_produk", None, None, None, None, None, "non_pesanan"),
    ("Kak kaos pesanan HIMA TEKNIK kemarin sablonnya luntur, gimana ini?", "keluhan", "HIMA TEKNIK", None, None, None, None, "non_pesanan"),
    ("Terima kasih kak, barangnya sudah sampai 🙏", "lainnya", None, None, None, None, None, "non_pesanan"),
    ("PERMISI KAK SAYA MAU PESAN ROMPI 40 PCS ATAS NAMA KARANG TARUNA SUKAMAJU DEADLINE 12-05-2026", "pesanan_baru", "KARANG TARUNA SUKAMAJU", "Vest", "40", "pcs", "2026-05-12", "huruf_kapital"),
    ("mau bikin id card 300 buah, deadline 25 Maret ya kak. Saya dari HIMA BIOLOGI", "pesanan_baru", "HIMA BIOLOGI", "ID Card", "300", "buah", "2026-03-25", "tanpa_tahun"),
    ("Kak pesan plakat 5 unit untuk tanggal 10 Januari, atas nama PT MAJU JAYA", "pesanan_baru", "PT MAJU JAYA", "Plakat", "5", "unit", "2027-01-10", "tanpa_tahun_lewat"),
    ("pesan pin seribu pcs atas nama PANITIA WISUDA, deadline 2026-07-01", "pesanan_baru", "PANITIA WISUDA", "Pin", "1000", "pcs", "2026-07-01", "angka_kata"),
    ("Pesan kemeja pdh 35 bji, tgl 12 Agt 2026, an. DPM FT", "pesanan_baru", "DPM FT", "Kemeja PDH Organisasi", "35", "buah", "2026-08-12", "singkatan"),
    ("Halo kak, aku pengen bikin tshirt komunitas 60 pcs. Nama komunitasnya Semarang Runners. Bisa selesai akhir April?", "pesanan_baru", "Semarang Runners", "Kaos", "60", "pcs", "2026-04-30", "tanggal_relatif"),
    ("Mbak, kulo badhe pesen jaket angkatan 80 pcs, kangge tanggal 5 Juni 2026. Atas nama Angkatan 2024 Teknik Sipil.", "pesanan_baru", "Angkatan 2024 Teknik Sipil", "Jaket Angkatan", "80", "pcs", "2026-06-05", "jawa_krama"),
    ("Kak, kemarin pesan 20 kaos. Sekarang mau tambah order lanyard 30 pcs ya, atas nama HIMA FISIKA, deadline 15/03/2026", "pesanan_baru", "HIMA FISIKA", "Lanyard", "30", "pcs", "2026-03-15", "konteks_lampau"),
    ("Pesan kaos oblong 3 kodi kak, a.n. Karang Taruna RW 05, tgl 2026-04-18", "pesanan_baru", "Karang Taruna RW 05", "Kaos", "60", "pcs", "2026-04-18", "kodi"),
    ("Nama: UKM PADUAN SUARA\nProduk: Vest\nJumlah: 45\nDeadline: 22/05/2026", "pesanan_baru", "UKM PADUAN SUARA", "Vest", "45", None, "2026-05-22", "format_formulir"),
    ("Hi kak, I want to order 150 lanyards for HIMA HI event, due April 3rd 2026", "pesanan_baru", "HIMA HI", "Lanyard", "150", None, "2026-04-03", "campur_inggris"),
    ("Kak bisa bikin 10 plakat buat lusa? Pesanan dari BEM UNDIP.", "pesanan_baru", "BEM UNDIP", "Plakat", "10", None, "2026-03-04", "tanggal_relatif"),
    ("Saya mau pesan id card 120 pcs untuk panitia seminar nasional, deadline 9 April 2026", "pesanan_baru", "panitia seminar nasional", "ID Card", "120", "pcs", "2026-04-09", "nama_implisit"),
    ("Kak kalau pesan 100 kaos berapa lama jadinya? harganya berapa?", "pertanyaan_produk", None, None, None, None, None, "non_pesanan"),
    ("Kak pesanan jaket atas nama HIMA GEOLOGI kok belum jadi ya? Sudah telat seminggu.", "keluhan", "HIMA GEOLOGI", None, None, None, None, "non_pesanan"),
    ("kaaak mau pesan kaos 30 pcs dongg 🙏🙏 buat tanggal 17 maret, atas nama OSIS SMPN 2 SEMARANG", "pesanan_baru", "OSIS SMPN 2 SEMARANG", "Kaos", "30", "pcs", "2026-03-17", "slang_wa+emoji"),
    ("Mau pesen pin 250 pcs, bisa jadi akhir bulan ini? Saya dari HIMA STATISTIKA", "pesanan_baru", "HIMA STATISTIKA", "Pin", "250", "pcs", "2026-03-31", "tanggal_relatif"),
    ("Kak mau order kemeja organisasi 2 lusin + vest 1 lusin, atas nama BEM FEB, deadline 20 April 2026", "pesanan_baru", "BEM FEB", "Kemeja PDH Organisasi|Vest", "24|12", "pcs|pcs", "2026-04-20", "multi_item+lusin"),
    ("Kak maaf pesanan kaos atas nama HIMA MESIN dibatalkan dulu ya", "lainnya", "HIMA MESIN", None, None, None, None, "non_pesanan"),
]


# Label harga/pembayaran untuk CHALLENGE_CASES (nomor kasus → (harga_satuan, status_pembayaran));
# kasus yang tidak tercantum bernilai null untuk keduanya.
CHALLENGE_PAYMENT_LABELS: dict[int, tuple[str | None, str | None]] = {
    6: ("45000", None),  # "harga kaos 45rb kan? Saya ambil 120 pcs"
}

# (chat, intent, nama, produk, jumlah, satuan, deadline, harga_satuan, status_pembayaran, kategori)
PAYMENT_CASES: list[tuple[str, str, str | None, str | None, str | None, str | None, str | None, str | None, str | None, str]] = [
    ("Kak mau pesan kaos 100 pcs harga 45rb per pcs ya, DP dulu 50%. Atas nama HIMA SIPIL, deadline 20 Maret 2026", "pesanan_baru", "HIMA SIPIL", "Kaos", "100", "pcs", "2026-03-20", "45000", "DP", "harga_rb+dp"),
    ("Pesan lanyard 200 pcs @Rp8.000, langsung lunas kak. a.n. PANITIA PKKMB, tgl 25/03/2026", "pesanan_baru", "PANITIA PKKMB", "Lanyard", "200", "pcs", "2026-03-25", "8000", "Lunas", "harga_rp+lunas"),
    ("kak aku pesen pin 300 biji, 3rb/pcs kan? tak bayar full sekalian. jenenge OSIS SMA 1, kanggo tanggal 10 April", "pesanan_baru", "OSIS SMA 1", "Pin", "300", "buah", "2026-04-10", "3000", "Lunas", "jawa+bayar_full"),
    ("Mau order jaket angkatan 60 pcs, harganya 150k ya kak. Uang muka sudah saya transfer. Atas nama ANGKATAN 2025 FT, deadline 30 April 2026", "pesanan_baru", "ANGKATAN 2025 FT", "Jaket Angkatan", "60", "pcs", "2026-04-30", "150000", "DP", "harga_k+uang_muka"),
    ("Pesan kemeja PDH 40 pcs atas nama BEM FEB, deadline 15/04/2026. Total 4 juta, saya DP 2 juta dulu.", "pesanan_baru", "BEM FEB", "Kemeja PDH Organisasi", "40", "pcs", "2026-04-15", None, "DP", "total_bukan_harga_satuan"),
    ("Kak pesan id card 150 pcs a.n. HIMA BIOLOGI, deadline 2026-03-28, pembayaran lunas di awal ya", "pesanan_baru", "HIMA BIOLOGI", "ID Card", "150", "pcs", "2026-03-28", None, "Lunas", "lunas_tanpa_harga"),
    ("kak mw psn vest 25 pcs, 85rb an kan? dp dlu ya, a.n ukm pecinta alam, bwt tgl 18 maret", "pesanan_baru", "ukm pecinta alam", "Vest", "25", "pcs", "2026-03-18", "85000", "DP", "slang_wa"),
    ("Pesan plakat 5 unit Rp250.000/unit, atas nama PT MAJU JAYA, deadline 20 April 2026. Pembayaran nanti setelah barang jadi.", "pesanan_baru", "PT MAJU JAYA", "Plakat", "5", "unit", "2026-04-20", "250000", None, "bayar_belakangan"),
    ("Halo kak mau pesan kaos 50 pcs + lanyard 50 pcs. Kaos 50rb, lanyard 10rb. Atas nama HIMA ELEKTRO, deadline 10/04/2026. DP 50% ya", "pesanan_baru", "HIMA ELEKTRO", "Kaos|Lanyard", "50|50", "pcs|pcs", "2026-04-10", "50000|10000", "DP", "multi_item_harga"),
    ("Kak, pesan pin 100 pcs untuk OSIS SMPN 2 SEMARANG tgl 17 maret, harga 4.500 per pcs, belum bisa DP kak, bayar pas ambil aja", "pesanan_baru", "OSIS SMPN 2 SEMARANG", "Pin", "100", "pcs", "2026-03-17", "4500", None, "negasi_dp"),
    ("Pesan kaos 2 lusin a.n. Karang Taruna RW 05 deadline 2026-04-18, sudah saya transfer lunas ya kak", "pesanan_baru", "Karang Taruna RW 05", "Kaos", "24", "pcs", "2026-04-18", None, "Lunas", "transfer_lunas"),
    ("Kak, harga kaos per pcs berapa ya? Kalau DP bisa berapa persen?", "pertanyaan_produk", None, None, None, None, None, None, None, "non_pesanan"),
    ("Kak sudah saya transfer pelunasan untuk pesanan HIMA MESIN ya", "lainnya", "HIMA MESIN", None, None, None, None, None, None, "non_pesanan"),
    ("Mau pesan tshirt komunitas 60 pcs @55rb, nama komunitasnya Semarang Runners, akhir April jadi ya kak. Pembayaran langsung lunas via transfer.", "pesanan_baru", "Semarang Runners", "Kaos", "60", "pcs", "2026-04-30", "55000", "Lunas", "harga_at+lunas"),
    ("PESAN ROMPI 40 PCS HARGA RP 90.000 ATAS NAMA KARANG TARUNA SUKAMAJU DEADLINE 12-05-2026 DP DULU", "pesanan_baru", "KARANG TARUNA SUKAMAJU", "Vest", "40", "pcs", "2026-05-12", "90000", "DP", "huruf_kapital"),
    ("Kak, kemarin pesan kaos harga 40rb. Sekarang mau tambah order lanyard 30 pcs ya, atas nama HIMA FISIKA, deadline 15/03/2026", "pesanan_baru", "HIMA FISIKA", "Lanyard", "30", "pcs", "2026-03-15", None, None, "harga_pesanan_lampau"),
    ("Order jaket angkatan: S 10, M 25, L 15. Total 50 pcs. Harga satuan 175rb, total 8,75jt. Nama: HIMA KIMIA. Selesai 30 Juni 2026. DP 30%.", "pesanan_baru", "HIMA KIMIA", "Jaket Angkatan", "50", "pcs", "2026-06-30", "175000", "DP", "harga_dan_total"),
    ("Kak pesan id card 120 pcs untuk panitia seminar nasional, deadline 9 April 2026, budget kami 1,2 juta", "pesanan_baru", "panitia seminar nasional", "ID Card", "120", "pcs", "2026-04-09", None, None, "budget"),
    ("Mbak, kulo badhe pesen jaket angkatan 80 pcs regi 160 ewu, kangge tanggal 5 Juni 2026. Atas nama Angkatan 2024 Teknik Sipil. Sampun kulo DP.", "pesanan_baru", "Angkatan 2024 Teknik Sipil", "Jaket Angkatan", "80", "pcs", "2026-06-05", "160000", "DP", "jawa_krama"),
    ("pesan pin seribu pcs atas nama PANITIA WISUDA, deadline 2026-07-01, 2500 per biji, lunas", "pesanan_baru", "PANITIA WISUDA", "Pin", "1000", "pcs", "2026-07-01", "2500", "Lunas", "harga_tanpa_rp"),
]


def build_payment_challenge() -> pd.DataFrame:
    rows = [
        {
            "id_chat": f"H{i:02d}",
            "chat": chat,
            "intent": intent,
            "nama_pelanggan": nama,
            "produk": produk,
            "jumlah": jumlah,
            "satuan": satuan,
            "deadline": deadline,
            "harga_satuan": harga,
            "status_pembayaran": bayar,
            "tanggal_referensi": _REF,
            "kategori": kategori,
        }
        for i, (chat, intent, nama, produk, jumlah, satuan, deadline, harga, bayar, kategori) in enumerate(
            PAYMENT_CASES, start=1
        )
    ]
    return pd.DataFrame(rows)


def build_challenge() -> pd.DataFrame:
    rows = [
        {
            "id_chat": f"T{i:02d}",
            "chat": chat,
            "intent": intent,
            "nama_pelanggan": nama,
            "produk": produk,
            "jumlah": jumlah,
            "satuan": satuan,
            "deadline": deadline,
            "harga_satuan": CHALLENGE_PAYMENT_LABELS.get(i, (None, None))[0],
            "status_pembayaran": CHALLENGE_PAYMENT_LABELS.get(i, (None, None))[1],
            "tanggal_referensi": _REF,
            "kategori": kategori,
        }
        for i, (chat, intent, nama, produk, jumlah, satuan, deadline, kategori) in enumerate(
            CHALLENGE_CASES, start=1
        )
    ]
    return pd.DataFrame(rows)


def main() -> None:
    gt = build_ground_truth()
    gt.to_csv(OUTPUT_CSV, index=False, encoding="utf-8")
    print(f"✓ {OUTPUT_CSV.name}: {len(gt)} baris")
    _sanity_report(gt)

    sample = build_sample(gt)
    sample.to_csv(SAMPLE_CSV, index=False, encoding="utf-8")
    print(f"✓ {SAMPLE_CSV.name}: {len(sample)} baris")
    print(sample["produk"].fillna("TANPA_PRODUK").value_counts().to_string())

    challenge = build_challenge()
    challenge.to_csv(CHALLENGE_CSV, index=False, encoding="utf-8")
    print(f"✓ {CHALLENGE_CSV.name}: {len(challenge)} baris")

    payment = build_payment_challenge()
    payment.to_csv(PAYMENT_CSV, index=False, encoding="utf-8")
    print(f"✓ {PAYMENT_CSV.name}: {len(payment)} baris")


if __name__ == "__main__":
    main()
