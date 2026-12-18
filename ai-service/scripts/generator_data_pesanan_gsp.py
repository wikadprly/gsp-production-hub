import argparse
from dataclasses import dataclass
from datetime import date, timedelta
from math import ceil
from pathlib import Path
from random import Random

from openpyxl import Workbook


KOLOM = [
    "Tugas",
    "Progres",
    "Barang",
    "Harga",
    "Jumlah",
    "Deadline",
    "Pembayaran",
    "Tanggal Masuk",
    "Estimasi Durasi (Hari)",
    "Risk Score",
    "Kategori Risiko",
    "Waktu Penilaian",
    "Estimasi Sisa Pengerjaan (Hari)",
]

JUMLAH_PAKAIAN = (12, 18, 24, 30, 36, 48, 50, 60, 72, 80, 96, 100, 120, 144, 150, 180, 200)
JUMLAH_AKSESORI = (30, 50, 75, 100, 120, 150, 200, 250, 300, 400, 500)

MESIN_BORDIR = 6
PCS_PER_MESIN = 12
JAM_PER_SIKLUS_BORDIR = 2  # Parameter simulasi
JAM_KERJA_PER_HARI = 8  # Parameter simulasi


@dataclass(frozen=True)
class AturanProduk:
    harga_min: int
    harga_maks: int
    pilihan_jumlah: tuple[int, ...] | range
    hari_dasar: int
    unit_per_hari: int
    perlu_bordir: bool
    bobot: int


# Bobot produk dan progres mengikuti sebaran workbook sintetis untuk EDA.
PRODUK = {
    "Kemeja PDH Organisasi": AturanProduk(95000, 175000, JUMLAH_PAKAIAN, 5, 36, True, 633),
    "Jaket Angkatan": AturanProduk(150000, 275000, JUMLAH_PAKAIAN, 7, 24, True, 523),
    "Kaos": AturanProduk(45000, 85000, JUMLAH_PAKAIAN, 3, 72, False, 469),
    "Lanyard": AturanProduk(8000, 20000, JUMLAH_AKSESORI, 2, 150, False, 309),
    "ID Card": AturanProduk(5000, 15000, JUMLAH_AKSESORI, 1, 200, False, 294),
    "Vest": AturanProduk(95000, 155000, JUMLAH_PAKAIAN, 4, 48, True, 293),
    "Plakat": AturanProduk(75000, 300000, range(1, 13), 3, 8, False, 263),
    "Pin": AturanProduk(3000, 10000, (24, *JUMLAH_AKSESORI), 1, 250, False, 216),
}
BOBOT_PROGRES = {
    "Pengajuan": 473,
    "Diterima": 790,
    "Produksi": 898,
    "Selesai": 839,
}

PEMESAN = {
    "Organisasi Mahasiswa": ("BEM ARUNIKA", "HIMA KARYA", "UKM MUSIK SEMESTA"),
    "Sekolah": ("OSIS SMA WIYATA", "PANITIA PENSI SMA SEMBADA", "EKSKUL SMA LENTERA"),
    "Perusahaan": ("PT NIRMALA", "PANITIA GATHERING PT PRADIPTA", "CV SAMUDRA"),
}


def pilih_berbobot(acak, bobot_per_opsi):
    return acak.choices(list(bobot_per_opsi), weights=list(bobot_per_opsi.values()), k=1)[0]


def hitung_durasi(acak, aturan, jumlah):
    hari_bordir = 0
    if aturan.perlu_bordir:
        kapasitas_siklus = MESIN_BORDIR * PCS_PER_MESIN
        jumlah_siklus = ceil(jumlah / kapasitas_siklus)
        hari_bordir = ceil(jumlah_siklus * JAM_PER_SIKLUS_BORDIR / JAM_KERJA_PER_HARI)

    hari_antre = acak.randint(0, 5)
    hari_proses = ceil(jumlah / aturan.unit_per_hari)
    return aturan.hari_dasar + hari_proses + hari_bordir + hari_antre


def simulasi_penilaian(acak, tanggal_masuk, durasi, progres):
    if progres == "Selesai":
        hari_berlalu = max(1, durasi + acak.randint(-2, 3))
        sisa_pengerjaan = 0
    elif progres == "Produksi":
        sisa_pengerjaan = max(1, min(durasi - 1, round(durasi * acak.uniform(0.15, 0.85))))
        hari_berlalu = durasi - sisa_pengerjaan + acak.randint(0, 2)
    else:
        hari_berlalu = acak.randint(0, 3)
        sisa_pengerjaan = durasi

    waktu_penilaian = tanggal_masuk + timedelta(days=hari_berlalu)
    return waktu_penilaian, sisa_pengerjaan


def hitung_skor(progres, sisa_pengerjaan, hari_ke_deadline):
    if progres == "Selesai":
        return 0

    skor = 50 + 50 * (sisa_pengerjaan - hari_ke_deadline) / sisa_pengerjaan
    skor_dibatasi = max(0, min(100, skor))
    return int(skor_dibatasi + 0.5)


def kategori_risiko(skor):
    if skor <= 33:
        return "Rendah"
    if skor <= 66:
        return "Sedang"
    return "Tinggi"


def buat_pesanan(jumlah_baris, seed, tahun):
    acak = Random(seed)
    awal_tahun = date(tahun, 1, 1)
    akhir_tahun = date(tahun, 12, 31)
    bobot_produk = {nama: aturan.bobot for nama, aturan in PRODUK.items()}

    for nomor in range(1, jumlah_baris + 1):
        segmen = pilih_berbobot(
            acak, {"Organisasi Mahasiswa": 80, "Sekolah": 12, "Perusahaan": 8}
        )
        tugas = f"{acak.choice(PEMESAN[segmen])} {nomor:04d}"
        barang = pilih_berbobot(acak, bobot_produk)
        aturan = PRODUK[barang]
        jumlah = acak.choice(aturan.pilihan_jumlah)
        harga = acak.randrange(aturan.harga_min, aturan.harga_maks + 1, 1000)
        progres = pilih_berbobot(acak, BOBOT_PROGRES)
        pembayaran = pilih_berbobot(acak, {"Lunas": 1537, "DP": 1463})

        estimasi_durasi = hitung_durasi(acak, aturan, jumlah)
        deadline = awal_tahun + timedelta(days=acak.randint(0, (akhir_tahun - awal_tahun).days))
        jarak_tenggat = acak.randint(0, ceil(2.5 * estimasi_durasi))
        tanggal_masuk = deadline - timedelta(days=jarak_tenggat)
        waktu_penilaian, estimasi_sisa = simulasi_penilaian(
            acak, tanggal_masuk, estimasi_durasi, progres
        )
        hari_ke_deadline = (deadline - waktu_penilaian).days
        skor = hitung_skor(progres, estimasi_sisa, hari_ke_deadline)

        yield (
            tugas, progres, barang, harga, jumlah, deadline, pembayaran,
            tanggal_masuk, estimasi_durasi, skor, kategori_risiko(skor),
            waktu_penilaian, estimasi_sisa,
        )


def simpan_excel(output, jumlah_baris, seed, tahun):
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Data Dummy"
    sheet.append(KOLOM)
    for pesanan in buat_pesanan(jumlah_baris, seed, tahun):
        sheet.append(pesanan)
        for kolom_tanggal in ("F", "H", "L"):
            sheet[f"{kolom_tanggal}{sheet.max_row}"].number_format = "yyyy-mm-dd"

    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions
    for kolom, lebar in zip("ABCDEFGHIJKLM", (34, 16, 26, 14, 12, 15, 17, 16, 24, 14, 17, 17, 36)):
        sheet.column_dimensions[kolom].width = lebar

    output.parent.mkdir(parents=True, exist_ok=True)
    workbook.save(output)


def main():
    parser = argparse.ArgumentParser(description="Buat workbook pesanan sintetis GSP Apparel.")
    parser.add_argument("--jumlah", type=int, default=3000, help="Jumlah baris pesanan.")
    parser.add_argument("--seed", type=int, default=42, help="Seed untuk mengulang hasil yang sama.")
    parser.add_argument("--tahun", type=int, default=2026, help="Tahun deadline simulasi.")
    parser.add_argument(
        "--output", type=Path, default=Path("Data_Dummy_GSP_Generator.xlsx"),
        help="Nama atau lokasi file Excel keluaran.",
    )
    args = parser.parse_args()

    if args.jumlah < 1:
        parser.error("--jumlah harus lebih besar dari 0.")
    if not 1901 <= args.tahun <= 9998:
        parser.error("--tahun harus antara 1901 dan 9998 agar tanggal Excel valid.")
    if args.output.suffix.lower() != ".xlsx":
        parser.error("--output harus memakai ekstensi .xlsx.")

    simpan_excel(args.output, args.jumlah, args.seed, args.tahun)
    print(f"File dibuat: {args.output}")
    print(f"Isi: {args.jumlah} baris, {len(KOLOM)} kolom. Seed: {args.seed}.")


if __name__ == "__main__":
    main()
