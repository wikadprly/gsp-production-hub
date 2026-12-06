"""Tes untuk skrip kunci jawaban dan perhitungan metrik evaluasi."""

import sys
from datetime import date
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

from build_ground_truth import cari_barang, cari_deadline, cari_jumlah  # noqa: E402
from evaluate_parsing import nilai  # noqa: E402


@pytest.mark.parametrize(
    "teks, harapan",
    [
        ("pesan kaus sebanyak 180 buah", 180),
        ("kebutuhannya 15 lusin", 180),
        ("sejumlah 1 lusin. Paling lambat 29 Desember 2026", 12),
        ("pesan sejumlah tiga puluh enam pcs vest", 36),
        ("seratus buah kaos", 100),
        ("dua ratus unit id card", 200),
        ("delapan belas pcs", 18),
        ("jumlahnya 24 unit", 24),
        ("mau bikin jaket. Deadline 22/01/2026", None),
    ],
)
def test_cari_jumlah(teks, harapan):
    assert cari_jumlah(teks) == harapan


@pytest.mark.parametrize(
    "teks, harapan",
    [
        ("target 20 September 2026", date(2026, 9, 20)),
        ("tanggal 18/04/2026", date(2026, 4, 18)),
        ("paling lambat 14-09-2026", date(2026, 9, 14)),
        ("deadline 2026-11-16 ya", date(2026, 11, 16)),
        ("secepatnya ya kak", None),
    ],
)
def test_cari_deadline(teks, harapan):
    assert cari_deadline(teks) == harapan


def test_cari_barang_sinonim():
    assert cari_barang("rompi vest untuk panitia") == ["Vest"]
    assert cari_barang("kartu ID panitia") == ["ID Card"]
    assert cari_barang("kemeja PDH organisasi") == ["Kemeja PDH Organisasi"]
    assert cari_barang("buat pesanan 8 unit") == []


def test_metrik_evaluasi():
    kosong = dict(harga=None, pembayaran=None)
    gt = pd.DataFrame([
        dict(id_chat=1, intent="pesanan_baru", tugas="BEM NIRMALA", barang="Kaos", jumlah=180,
             deadline="2026-09-20", **kosong),
        dict(id_chat=2, intent="pesanan_baru", tugas=None, barang=None, jumlah=50,
             deadline="2026-07-08", **kosong),
    ])
    pred = pd.DataFrame([
        # benar semua; nama beda huruf besar/kecil tetap dihitung benar
        dict(id_chat=1, berhasil=True, latency_ms=100, intent="pesanan_baru", tugas="Bem Nirmala",
             barang="Kaos", jumlah=180, deadline="2026-09-20", **kosong),
        # mengarang barang yang tidak disebut di chat -> halusinasi
        dict(id_chat=2, berhasil=True, latency_ms=300, intent="pesanan_baru", tugas=None,
             barang="Kaos", jumlah=50, deadline="2026-07-08", **kosong),
    ])
    m = nilai(gt, pred)
    assert m["tingkat_berhasil"] == 1.0
    assert m["akurasi_tugas"] == 1.0
    assert m["akurasi_barang"] == 0.5
    assert m["exact_match"] == 0.5
    # field kosong di kunci jawaban: baris1 harga,pembayaran (2) + baris2 tugas,barang,harga,pembayaran (4) = 6
    assert m["tingkat_halusinasi"] == pytest.approx(1 / 6)
    assert m["latency_rata_ms"] == 200
