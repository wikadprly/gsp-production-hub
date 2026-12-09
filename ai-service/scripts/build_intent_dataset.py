"""Generate synthetic 4-class intent dataset and 12+ ambigous/out-of-context test cases.

Usage: python scripts/build_intent_dataset.py
"""

from __future__ import annotations

import json
import random
from pathlib import Path

import pandas as pd

SEED = 42
DATA_DIR = Path(__file__).resolve().parent.parent / "data" / "synthetic"
PARSING_JSONL = DATA_DIR / "gsp_chat_parsing_input.jsonl"
OUT_DATASET = DATA_DIR / "intent_dataset.csv"
OUT_EDGE_CASES = DATA_DIR / "intent_edge_cases.csv"

def load_jsonl_orders(limit: int = 80) -> list[dict]:
    """Ambil sampel acak dari gsp_chat_parsing_input.jsonl sebagai bagian kelas pesanan_baru."""
    rows: list[dict] = []
    with PARSING_JSONL.open("r", encoding="utf-8") as f:
        for line in f:
            item = json.loads(line)
            rows.append({
                "text": item["chat"].replace("\n", " ").strip(),
                "intent": "pesanan_baru",
                "source": "jsonl_parsing",
            })
    rng = random.Random(SEED)
    rng.shuffle(rows)
    return rows[:limit]

def build_template_samples() -> list[dict]:
    """Bangun variasi kalimat informal Bahasa Indonesia untuk ke-4 kelas.
    
    TUGASMU DI SINI:
    Perkaya daftar sapaan, produk, dan template kalimat di tiap kelas
    agar menghasilkan minimal ~100-120 sampel unik per kelas!
    """
    rng = random.Random(SEED)
    sapaan = ["Halo kak", "Permisi min", "Siang kak", "Pagi min", "Malam kak", "Kak", "Min", ""]
    produk = [
        "kaos", "kaus oblong", "jaket angkatan", "kemeja PDH",
        "PDH organisasi", "lanyard", "ID card", "pin", "plakat", "vest", "rompi",
    ]
    qty_list = [12, 24, 30, 50, 75, 100, 150, 200]
    waktu = ["minggu depan", "tanggal 20", "akhir bulan", "10 hari lagi", "bulan depan"]

    samples: list[dict] = []

    # 1. Tambahan pesanan_baru gaya WA singkat/informal (target ~50 baris)
    order_templates = [
        "{sapaan} mau pesan {produk} {qty} pcs buat {waktu}",
        "{sapaan} fix order {qty} {produk} ya, deadline {waktu}",
        "{sapaan} saya mau bikin {produk} jumlah {qty} buah untuk acara kampus",
        "{sapaan} jadi pesen {produk} {qty} pcs, desain nyusul sore ini",
        "{sapaan} bisa buatin {produk} {qty} pcs nggak, butuh {waktu}",
        "{sapaan} mau pesan {produk} {qty} pcs, deadline {waktu}",
        "{sapaan} tolong catat pesanan {produk} {qty} unit atas nama panitia, target {waktu}",
        "{sapaan} mau repeat order {produk} sebanyak {qty} pcs untuk {waktu}",
        "{sapaan} kami fix ambil {qty} pcs {produk}, minta dibikinkan invoice DP ya",
        "{sapaan} izin order {produk} custom {qty} buah, dipakai {waktu}",
    ]
    for _ in range(55):
        tpl = rng.choice(order_templates)
        text = " ".join(
            tpl.format(
                sapaan=rng.choice(sapaan),
                produk=rng.choice(produk),
                qty=rng.choice(qty_list),
                waktu=rng.choice(waktu),
            ).split()
        )
        samples.append({"text": text, "intent": "pesanan_baru", "source": "synthetic_informal"})

    # 2. Pertanyaan produk (target ~120 baris)
    question_templates = [
        "{sapaan} harga {produk} satuan berapa ya?",
        "{sapaan} minimal order bikin {produk} berapa pcs?",
        "{sapaan} kalau {produk} pakai bahan cotton combed 30s atau drill ada?",
        "{sapaan} estimasi pengerjaan {produk} {qty} pcs biasanya berapa hari?",
        "{sapaan} bisa bordir atau sablon plastisol untuk {produk}?",
        "{sapaan} boleh minta price list atau katalog {produk}?",
        "{sapaan} lokasi konveksi GSP Apparel di Semarang sebelah mana ya?",
        "{sapaan} kalau mau pesan {produk} custom desain, bisa nggak?",
        "{sapaan} size chart atau ukuran {produk} sampai big size ada?",
        "{sapaan} kalau bikin {produk} DP-nya minimal berapa persen ya?",
        "{sapaan} ongkir ke luar kota buat {qty} pcs {produk} kena berapa?",
        "{sapaan} pilihan warna {produk} yang ready apa aja?",
        "{sapaan} bisa request sampel atau mockup {produk} dulu nggak?",
        "{sapaan} pelunasannya pas barang jadi atau di awal?",
    ]
    for _ in range(120):
        tpl = rng.choice(question_templates)
        text = tpl.format(
            sapaan=rng.choice(sapaan),
            produk=rng.choice(produk),
            qty=rng.choice(qty_list)
        ).strip()
        samples.append({"text": text, "intent": "pertanyaan_produk", "source": "synthetic_informal"})
        
    # 3. Keluhan (target ~120 baris)
    complaint_templates = [
        "{sapaan} pesanan {produk} kami jumlahnya kurang dari yang dipesan",
        "{sapaan} hasil sablon {produk} kemarin ada yang luntur dan terkelupas",
        "{sapaan} kenapa pesanan {produk} kami belum jadi padahal sudah lewat deadline?",
        "{sapaan} jahitan di bagian lengan {produk} banyak yang lepas, bisa revisi?",
        "{sapaan} warna {produk} yang dikirim beda dengan desain yang kita sepakati",
        "{sapaan} ukuran {produk} yang datang ketuker, pesannya XL kok dapat M semua",
        "{sapaan} bordir logo di {produk} posisinya miring, gimana solusinya?",
        "{sapaan} dari kemarin chat ditanya update {produk} responnya lambat banget",
        "{sapaan} ada beberapa {produk} cacat kain kena noda, minta garansi tukar",
        "{sapaan} karena {produk} salah cetak dan telat, ini bisa refund atau gimana?",
        "{sapaan} hasil bordir {produk} kurang rapi dan benangnya berantakan",
        "{sapaan} barang {produk} yang diterima nggak sesuai garansi, tolong ditindaklanjuti",
    ]
    for _ in range(120):
        tpl = rng.choice(complaint_templates)
        text = tpl.format(
            sapaan=rng.choice(sapaan),
            produk=rng.choice(produk)
        ).strip()
        samples.append({"text": text, "intent": "keluhan", "source": "synthetic_informal"})
    
    # 4. Lainnya / out-of-context (target ~120 baris)
    other_static = [
        "Halo kak", "Permisi", "Tes", "Min", "Halo min", "Selamat pagi",
        "Selamat siang kak", "Selamat malam min", "Assalamualaikum kak",
        "Terima kasih kak barang sudah sampai dengan aman",
        "Makasih banyak ya min, bagus banget hasilnya",
        "Alhamdulillah paket sudah diterima dengan baik, terima kasih",
        "Oke siap kak, makasih infonya ya",
        "Baik min, terima kasih banyak sudah dibantu",
        "Maaf salah kirim pesan", "Salah sambung kak maaf",
        "Waduh maaf min salah chat grup",
        "Promo pinjaman online cair 5 menit klik link ini",
        "Jual pulsa dan paket data murah meriah",
        "Info loker Semarang dong kak",
        "Nanti jam 7 jadi nongkrong gak?",
        "Menu nasi goreng spesial masih buka?",
        "Cuaca Semarang hari ini hujan terus ya",
        "Bro nanti futsal jadi jam berapa?",
        "Titip absen kuliah pagi dong",
    ]
    for msg in other_static:
        samples.append({"text": msg, "intent": "lainnya", "source": "synthetic_other"})

    # Generator variasi kelas lainnya agar jumlah seimbang (~120 total)
    other_sapaan = ["Kak", "Min", "Mas", "Mbak", "Halo", "Bro", ""]
    other_topik_ooc = [
        "sepatu olahraga", "helm motor", "pulsa all operator", "voucher game",
        "kopi susu literan", "catering nasi kotak", "servis laptop", "tiket konser",
        "kos-kosan dekat kampus", "sewa proyektor", "jasa ketik skripsi", "kue ulang tahun",
    ]
    other_spam = [
        "pinjaman cepat tanpa jaminan", "slot bonus member baru",
        "investasi kripto profit harian", "jasa tambah followers IG",
        "kredit HP tanpa DP", "promo kartu kredit bebas iuran",
    ]
    other_templates = [
        "{sapaan} jual {topik} juga gak?",
        "{sapaan} ada info {topik} daerah Semarang?",
        "{sapaan} maaf salah kirim, tadi mau ngechat toko {topik}",
        "Penawaran spesial {spam}, langsung klik tautan di bio kami",
        "Dapatkan {spam} khusus hari ini saja, balas YA untuk daftar",
        "{sapaan} makasih banget ya, pelayanan ramah dan cepat",
        "{sapaan} oke ditunggu ya, terima kasih sebelumnya",
        "{sapaan} siap, nanti saya kabari lagi kalau ada update",
        "{sapaan} halo, lagi sibuk gak? mau tanya soal {topik}",
    ]
    for _ in range(110):
        tpl = rng.choice(other_templates)
        text = " ".join(
            tpl.format(
                sapaan=rng.choice(other_sapaan),
                topik=rng.choice(other_topik_ooc),
                spam=rng.choice(other_spam),
            ).split()
        )
        samples.append({"text": text, "intent": "lainnya", "source": "synthetic_other"})

    return samples


def build_edge_cases() -> list[dict]:
    """15 skenario AMBIGU & OUT-OF-CONTEXT (terpisah dari data training)."""
    return [
        # --- Kategori: ambigu (8 kasus) ---
        {
            "id": "EDGE-01",
            "text": "Kak kaos 50 pcs kena berapa? Kalau cocok minggu depan aku langsung fix order",
            "expected_intent": "pertanyaan_produk",
            "case_type": "ambigu",
            "notes": "Ada kata 'order' & jumlah, tapi niat utamanya masih tanya harga (belum fix pesan)",
        },
        {
            "id": "EDGE-02",
            "text": "Min mau pesan jaket 40 pcs lagi dong, tapi tolong jangan kayak kemarin ya jahitannya kurang rapi",
            "expected_intent": "pesanan_baru",
            "case_type": "ambigu",
            "notes": "Campur niat pesan baru dengan singgungan keluhan pesanan lama",
        },
        {
            "id": "EDGE-03",
            "text": "Kaos yg kmrn dtg kok sobek 2 biji, bisa ganti baru gak?",
            "expected_intent": "keluhan",
            "case_type": "ambigu",
            "notes": "Singkatan/slang WA berat + tanda tanya seperti pertanyaan, padahal komplain cacat",
        },
        {
            "id": "EDGE-04",
            "text": "mw psn kmj pdh 35 bji bwt tgl 12 bln dpn bs g min",
            "expected_intent": "pesanan_baru",
            "case_type": "ambigu",
            "notes": "Typo dan singkatan ekstrem bahasa WA untuk niat pemesanan",
        },
        {
            "id": "EDGE-05",
            "text": "Mas iso gawe kaos 60 pcs ra? Regane piro per bijine?",
            "expected_intent": "pertanyaan_produk",
            "case_type": "ambigu",
            "notes": "Campuran bahasa Jawa-Indonesia (relevan UMKM Semarang) menanyakan harga & kemampuan produksi",
        },
        {
            "id": "EDGE-06",
            "text": "Kak pesanan PDH BEM yang kemarin kok belum ada kabar ya, sudah lewat 3 hari dari jadwal lho",
            "expected_intent": "keluhan",
            "case_type": "ambigu",
            "notes": "Bernada sopan dengan tanda tanya halus, namun substansinya komplain keterlambatan",
        },
        {
            "id": "EDGE-07",
            "text": "Min kalau lanyard 100 pcs jadi 2 hari bisa? Kalau bisa sekalian catat atas nama HIMA TI",
            "expected_intent": "pertanyaan_produk",
            "case_type": "ambigu",
            "notes": "Bersyarat ('kalau bisa'), belum pasti order sebelum konfirmasi kesanggupan deadline",
        },
        {
            "id": "EDGE-08",
            "text": "Kak maaf banget, pesanan plakat kemarin kayaknya kita cancel dulu ya karena acara diundur",
            "expected_intent": "lainnya",
            "case_type": "ambigu",
            "notes": "Pembatalan pesanan (bukan pesanan baru, bukan tanya produk, bukan komplain kualitas)",
        },
        # --- Kategori: out_of_context (7 kasus) ---
        {
            "id": "EDGE-09",
            "text": "Kak jual sepatu futsal ukuran 42 gak?",
            "expected_intent": "lainnya",
            "case_type": "out_of_context",
            "notes": "Bertanya produk di luar katalog konveksi GSP Apparel",
        },
        {
            "id": "EDGE-10",
            "text": "p",
            "expected_intent": "lainnya",
            "case_type": "out_of_context",
            "notes": "Chat 1 karakter tanpa informasi apa pun",
        },
        {
            "id": "EDGE-11",
            "text": "??? 12345 !!!",
            "expected_intent": "lainnya",
            "case_type": "out_of_context",
            "notes": "Tanda baca dan angka acak tanpa makna",
        },
        {
            "id": "EDGE-12",
            "text": "BUTUH DANA CEPAT? Cair 10 juta dalam 3 menit bunga 0% hubungi wa.me/08123456789",
            "expected_intent": "lainnya",
            "case_type": "out_of_context",
            "notes": "Pesan spam promosi pinjaman online",
        },
        {
            "id": "EDGE-13",
            "text": "Sudah saya transfer DP 50% lewat BCA ya kak, bukti transfer menyusul",
            "expected_intent": "lainnya",
            "case_type": "out_of_context",
            "notes": "Konfirmasi administrasi pembayaran, bukan pemesanan baru/pertanyaan/keluhan",
        },
        {
            "id": "EDGE-14",
            "text": "Maaf kak ini nomor bengkel motor dekat Undip bukan ya?",
            "expected_intent": "lainnya",
            "case_type": "out_of_context",
            "notes": "Salah sambung di luar konteks usaha konveksi",
        },
        {
            "id": "EDGE-15",
            "text": "Good morning, do you offer international freight forwarding from Jakarta to Singapore?",
            "expected_intent": "lainnya",
            "case_type": "out_of_context",
            "notes": "Bahasa Inggris dan topik logistik internasional di luar domain GSP Apparel",
        },
    ]


def main() -> None:
    all_rows = load_jsonl_orders(limit=80) + build_template_samples()
    df = pd.DataFrame(all_rows).drop_duplicates(subset=["text"]).reset_index(drop=True)
    df_edge = pd.DataFrame(build_edge_cases())

    # Validasi anti-leakage (case-insensitive) antara dataset training & edge cases
    overlap = set(df["text"].str.lower().str.strip()) & set(
        df_edge["text"].str.lower().str.strip()
    )
    assert not overlap, f"Ditemukan overlap dengan edge cases: {overlap}"

    df.to_csv(OUT_DATASET, index=False, encoding="utf-8")
    df_edge.to_csv(OUT_EDGE_CASES, index=False, encoding="utf-8")

    print("=== Ringkasan intent_dataset.csv ===")
    print(f"Total baris unik: {len(df)}")
    print(df["intent"].value_counts())
    print("\n=== Ringkasan intent_edge_cases.csv ===")
    print(f"Total kasus uji: {len(df_edge)}")
    print(df_edge["case_type"].value_counts())
    print("\nValidasi anti-leakage (train vs edge cases): OK (0 overlap)")

if __name__ == "__main__":
    main()