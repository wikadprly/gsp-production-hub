"""Bangun kunci jawaban (ground truth) parsing chat dari data dummy.

Sumber:
- data/synthetic/gsp_chat_parsing_input.jsonl  -> id_chat, chat (dari notebook Chat_Parsing)
- data/synthetic/Data_Dummy_GSP_Apparel.xlsx   -> sheet "Data Dummy", nilai asli tiap pesanan

`id_chat` adalah nomor baris Excel pada sheet "Data Dummy" (baris 1 = header), jadi indeks
DataFrame = id_chat - 2.

Chat sintetis sengaja tidak selalu lengkap. Karena itu nilai di Excel hanya dipakai sebagai kunci
jawaban jika field tersebut memang disebut di chat. Jika tidak disebut, kunci jawabannya kosong (null).
Script juga mem-parse nilai yang disebut di chat dengan regex dan membandingkannya dengan Excel.
Baris yang tidak konsisten dicatat di kolom `catatan_validasi` dan dikeluarkan dari sampel evaluasi.

Keluaran:
- data/synthetic/ground_truth_parsing.csv  (3000 baris)
- data/synthetic/sampel_evaluasi_150.csv   (150 baris, stratified, random_state=42)

Jalankan dari folder ai-service:  python scripts/build_ground_truth.py
"""

from __future__ import annotations

import argparse
import re
from datetime import date
from pathlib import Path

import pandas as pd

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "data" / "synthetic"
FIELDS = ["tugas", "barang", "jumlah", "deadline", "harga", "pembayaran"]

PRODUK = {
    "Kemeja PDH Organisasi": r"kemeja\s+pdh|pdh\s+organisasi|\bpdh\b",
    "Jaket Angkatan": r"\bjaket\b",
    "Kaos": r"\bkaos\b|\bkaus\b",
    "Lanyard": r"\blanyard\b",
    "ID Card": r"\bid\s*card\b|\bkartu\s+id\b",
    "Vest": r"\bvest\b|\brompi\b",
    "Plakat": r"\bplakat\b",
    "Pin": r"\bpin\b",
}

BULAN = {
    "januari": 1, "februari": 2, "maret": 3, "april": 4, "mei": 5, "juni": 6,
    "juli": 7, "agustus": 8, "september": 9, "oktober": 10, "november": 11, "desember": 12,
}

SATUAN_KATA = {
    "satu": 1, "dua": 2, "tiga": 3, "empat": 4, "lima": 5,
    "enam": 6, "tujuh": 7, "delapan": 8, "sembilan": 9,
}
KATA_ANGKA = set(SATUAN_KATA) | {"se", "sepuluh", "sebelas", "seratus", "puluh", "belas", "ratus"}
UNIT = r"(?:pcs|buah|unit|lusin)"


def kata_ke_angka(tokens: list[str]) -> int | None:
    """'tiga puluh enam' -> 36, 'seratus' -> 100, 'dua ratus' -> 200."""
    total, i = 0, 0
    while i < len(tokens):
        tok, nxt = tokens[i], tokens[i + 1] if i + 1 < len(tokens) else None
        if tok == "seratus":
            total += 100
        elif tok == "sepuluh":
            total += 10
        elif tok == "sebelas":
            total += 11
        elif tok in SATUAN_KATA and nxt in ("ratus", "puluh", "belas"):
            n = SATUAN_KATA[tok]
            total += n * 100 if nxt == "ratus" else n * 10 if nxt == "puluh" else n + 10
            i += 1
        elif tok in SATUAN_KATA:
            total += SATUAN_KATA[tok]
        else:
            return None
        i += 1
    return total or None


def cari_jumlah(teks: str) -> int | None:
    t = teks.lower()
    m = re.search(rf"\b(\d+)\s*({UNIT})\b", t)
    if m:
        n = int(m.group(1))
        return n * 12 if m.group(2) == "lusin" else n
    m = re.search(r"\b(?:jumlahnya|sejumlah|sebanyak|kebutuhannya)\s+(\d+)\b(?![/-])", t)
    if m:
        return int(m.group(1))
    for m in re.finditer(rf"((?:[a-z]+\s+){{1,4}}){UNIT}\b", t):
        words = m.group(1).split()
        # ambil token kata-angka paling belakang yang berurutan
        tail: list[str] = []
        for w in reversed(words):
            if w not in KATA_ANGKA:
                break
            tail.insert(0, w)
        if tail:
            n = kata_ke_angka(tail)
            if n:
                return n * 12 if m.group(0).rstrip().endswith("lusin") else n
    return None


def cari_deadline(teks: str) -> date | None:
    t = teks.lower()
    pola = [
        (r"\b(\d{4})-(\d{1,2})-(\d{1,2})\b", lambda g: (g[0], g[1], g[2])),
        (r"\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b", lambda g: (g[2], g[1], g[0])),
        (rf"\b(\d{{1,2}})\s+({'|'.join(BULAN)})\s+(\d{{4}})\b", lambda g: (g[2], BULAN[g[1]], g[0])),
    ]
    for regex, urut in pola:
        m = re.search(regex, t)
        if m:
            y, mo, d = urut(m.groups())
            return date(int(y), int(mo), int(d))
    return None


def cari_barang(teks: str) -> list[str]:
    t = teks.lower()
    return [nama for nama, regex in PRODUK.items() if re.search(regex, t)]


def bangun(jsonl: Path, excel: Path) -> pd.DataFrame:
    chats = pd.read_json(jsonl, lines=True)
    dummy = pd.read_excel(excel, sheet_name="Data Dummy").rename(columns={"Tanggal Masuk": "tanggal_masuk"})
    dummy.index = dummy.index + 2  # indeks = nomor baris Excel = id_chat
    df = chats.join(dummy, on="id_chat")
    if df["Tugas"].isna().any():
        raise ValueError("Ada id_chat yang tidak punya baris di sheet Data Dummy.")

    rows = []
    for r in df.itertuples(index=False):
        chat = r.chat
        catatan: list[str] = []
        nama = re.sub(r"\s+\d+$", "", r.Tugas).strip()

        tugas = nama if nama.lower() in chat.lower() else None

        barang_chat = cari_barang(chat)
        barang = r.Barang if barang_chat else None
        if len(barang_chat) > 1:
            catatan.append(f"barang ganda {barang_chat}")
        elif barang_chat and barang_chat[0] != r.Barang:
            catatan.append(f"barang chat={barang_chat[0]} excel={r.Barang}")

        jumlah_chat = cari_jumlah(chat)
        jumlah = int(r.Jumlah) if jumlah_chat is not None else None
        if jumlah_chat is not None and jumlah_chat != r.Jumlah:
            catatan.append(f"jumlah chat={jumlah_chat} excel={r.Jumlah}")

        dl_chat = cari_deadline(chat)
        deadline = r.Deadline.date().isoformat() if dl_chat else None
        if dl_chat and dl_chat != r.Deadline.date():
            catatan.append(f"deadline chat={dl_chat} excel={r.Deadline.date()}")

        rows.append(
            {
                "id_chat": r.id_chat,
                "chat": chat,
                "tanggal_pesan": r.tanggal_masuk.date().isoformat(),
                "intent": "pesanan_baru",
                "tugas": tugas,
                "barang": barang,
                "jumlah": jumlah,
                "deadline": deadline,
                "harga": None,  # chat sintetis tidak pernah menyebut harga
                "pembayaran": None,  # chat sintetis tidak pernah menyebut status bayar
                "tugas_excel": r.Tugas,
                "barang_excel": r.Barang,
                "catatan_validasi": "; ".join(catatan) or None,
            }
        )
    out = pd.DataFrame(rows)
    out["jumlah"] = out["jumlah"].astype("Int64")
    out["pola_field"] = out[["tugas", "barang", "jumlah", "deadline"]].notna().apply(
        lambda s: "".join(k[0].upper() if v else "-" for k, v in s.items()), axis=1
    )
    return out


def ambil_sampel(gt: pd.DataFrame, n: int, seed: int) -> pd.DataFrame:
    """Sampel stratified berdasarkan pola kelengkapan field, hanya dari baris yang konsisten."""
    bersih = gt[gt["catatan_validasi"].isna()]
    porsi = (bersih["pola_field"].value_counts(normalize=True) * n).round().astype(int).clip(lower=1)
    while porsi.sum() > n:
        porsi[porsi.idxmax()] -= 1
    while porsi.sum() < n:
        porsi[porsi.idxmax()] += 1
    bagian = [
        bersih[bersih["pola_field"] == pola].sample(k, random_state=seed)
        for pola, k in porsi.items()
        if k > 0
    ]
    return pd.concat(bagian).sort_values("id_chat").reset_index(drop=True)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--jsonl", type=Path, default=DATA / "gsp_chat_parsing_input.jsonl")
    ap.add_argument("--excel", type=Path, default=DATA / "Data_Dummy_GSP_Apparel.xlsx")
    ap.add_argument("--n-sampel", type=int, default=150)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    gt = bangun(args.jsonl, args.excel)
    gt.to_csv(DATA / "ground_truth_parsing.csv", index=False, encoding="utf-8")
    sampel = ambil_sampel(gt, args.n_sampel, args.seed)
    sampel.to_csv(DATA / f"sampel_evaluasi_{args.n_sampel}.csv", index=False, encoding="utf-8")

    print(f"Ground truth: {len(gt)} baris -> {DATA / 'ground_truth_parsing.csv'}")
    print(f"Tidak konsisten dengan Excel: {gt['catatan_validasi'].notna().sum()} baris")
    print("Field disebut di chat:")
    for f in ["tugas", "barang", "jumlah", "deadline"]:
        print(f"  {f:<9} {gt[f].notna().sum():>5} / {len(gt)}")
    print(f"Sampel evaluasi: {len(sampel)} baris, pola field:")
    print(sampel["pola_field"].value_counts().to_string())


if __name__ == "__main__":
    main()
