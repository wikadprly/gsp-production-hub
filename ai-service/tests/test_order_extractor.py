"""Unit tests for the rule-based order extractor & normalizers."""

from __future__ import annotations

from datetime import date

import pytest

from app.utils.order_extractor import (
    canonical_product,
    extract_order,
    find_payment_status,
    find_unit_prices,
    find_dates,
    normalize_deadline,
    normalize_unit,
    parse_price,
    to_int,
    words_to_int,
)

REF = date(2026, 3, 2)  # Senin


@pytest.mark.parametrize(
    ("phrase", "expected"),
    [
        ("sembilan", 9),
        ("sebelas", 11),
        ("delapan belas", 18),
        ("dua puluh empat", 24),
        ("seratus", 100),
        ("seratus empat puluh empat", 144),
        ("dua ratus lima puluh", 250),
        ("seribu", 1000),
        ("dua ribu lima ratus", 2500),
        ("bukan angka", None),
    ],
)
def test_words_to_int(phrase, expected):
    assert words_to_int(phrase) == expected


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("kaus", "Kaos"),
        ("T-Shirt", "Kaos"),
        ("kemeja PDH", "Kemeja PDH Organisasi"),
        ("rompi (vest)", "Vest"),
        ("kartu ID", "ID Card"),
        ("tali lanyard", "Lanyard"),
        ("jaket untuk angkatan", "Jaket Angkatan"),
        ("Plakat", "Plakat"),
        ("Topi", "Topi"),  # bukan kategori resmi → teks asli dipertahankan
        (None, None),
        ("null", None),
    ],
)
def test_canonical_product(raw, expected):
    assert canonical_product(raw) == expected


@pytest.mark.parametrize(
    ("value", "expected"),
    [(180, 180), ("180", 180), ("180 pcs", 180), ("seratus", 100), (0, None), (None, None), (True, None)],
)
def test_to_int(value, expected):
    assert to_int(value) == expected


@pytest.mark.parametrize(
    ("value", "expected"),
    [("PCS", "pcs"), ("biji", "buah"), ("unit", "unit"), ("lusin", "pcs"), ("", None), (None, None)],
)
def test_normalize_unit(value, expected):
    assert normalize_unit(value) == expected


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Target selesainya tanggal 18/04/2026.", "2026-04-18"),
        ("Kami butuh paling lambat 14-03-2026.", "2026-03-14"),
        ("Deadline-nya 2026-11-16 ya, Kak.", "2026-11-16"),
        ("Deadline-nya 5 Oktober 2026 ya, Kak.", "2026-10-05"),
        ("tgl 12 Agt 2026", "2026-08-12"),
        ("due April 3rd 2026", "2026-04-03"),
        ("deadline 25 Maret ya", "2026-03-25"),
        ("untuk tanggal 10 Januari", "2027-01-10"),  # sudah lewat → tahun depan
    ],
)
def test_explicit_dates(text, expected):
    assert normalize_deadline(text, REF) == expected


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("bisa jadi besok?", "2026-03-03"),
        ("buat lusa", "2026-03-04"),
        ("butuhnya 2 minggu lagi", "2026-03-16"),
        ("bisa jadi akhir bulan ini?", "2026-03-31"),
        ("selesai akhir April", "2026-04-30"),
        ("secepatnya", None),
    ],
)
def test_relative_dates(text, expected):
    assert normalize_deadline(text, REF) == expected


def test_find_dates_ignores_invalid_date():
    assert find_dates("tanggal 31/02/2026", REF) == []


def test_extract_full_order_from_dataset_sentence():
    order = extract_order(
        "Selamat sore, Kak.\nsaya mau pesan kaus sebanyak 180 buah. Target selesainya "
        "tanggal 20 September 2026. Tolong dicatat atas nama BEM NIRMALA. Boleh dibantu ya, Kak?",
        REF,
    )
    assert order.nama_pelanggan == "BEM NIRMALA"
    assert order.deadline == "2026-09-20"
    assert len(order.daftar_barang) == 1
    item = order.daftar_barang[0]
    assert (item.produk, item.jumlah, item.satuan) == ("Kaos", 180, "buah")


def test_extract_number_words_and_no_name():
    order = extract_order(
        "Halo Kak, saya mau bikin sembilan puluh enam unit rompi (vest).\n"
        "Paling lambat tanggal 23 Januari 2026 sudah selesai ya.",
        REF,
    )
    item = order.daftar_barang[0]
    assert (item.produk, item.jumlah, item.satuan) == ("Vest", 96, "unit")
    assert order.nama_pelanggan is None
    assert order.deadline == "2026-01-23"


def test_extract_day_of_date_is_not_quantity():
    order = extract_order("mau pesan pin untuk acara. Deadline 10 Desember 2026.", REF)
    assert order.daftar_barang[0].jumlah is None


def test_extract_lusin_and_price_distractor():
    order = extract_order("Kak harga kaos 45rb kan? ambil 2 lusin ya, a.n hima sipil", REF)
    item = order.daftar_barang[0]
    assert (item.produk, item.jumlah, item.satuan) == ("Kaos", 24, "pcs")
    assert order.nama_pelanggan == "hima sipil"


def test_extract_multi_item():
    order = extract_order(
        "Kak saya mau pesan 50 kaos dan 30 lanyard untuk HIMA ELEKTRO, deadline 10/04/2026",
        REF,
    )
    assert [(i.produk, i.jumlah) for i in order.daftar_barang] == [("Kaos", 50), ("Lanyard", 30)]
    assert order.nama_pelanggan == "HIMA ELEKTRO"


def test_extract_size_breakdown_uses_total():
    order = extract_order("Order jaket angkatan: S 10, M 25, L 15. Total 50 pcs. Nama: HIMA KIMIA.", REF)
    assert order.daftar_barang[0].jumlah == 50
    assert order.nama_pelanggan == "HIMA KIMIA"


def test_extract_quantity_without_product():
    order = extract_order("Halo, saya ingin pesan sejumlah 400 pcs. Pesanannya untuk PT LENTERA.", REF)
    item = order.daftar_barang[0]
    assert (item.produk, item.jumlah, item.satuan) == (None, 400, "pcs")
    assert order.nama_pelanggan == "PT LENTERA"


# ── Harga satuan & status pembayaran ──────────────────────────────────────────
@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("45rb", 45000),
        ("Rp45.000", 45000),
        ("Rp 250.000,00", 250000),
        ("150k", 150000),
        ("1,5jt", 1500000),
        ("160 ewu", 160000),
        (45000, 45000),
        ("4.500", 4500),
        ("null", None),
        (None, None),
    ],
)
def test_parse_price(value, expected):
    assert parse_price(value) == expected


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("harga 45rb per pcs ya", [45000]),
        ("2500 per biji", [2500]),
        ("Total 4 juta, saya DP 2 juta dulu", []),
        ("budget kami 1,2 juta", []),
        ("Harga satuan 175rb, total 8,75jt", [175000]),
    ],
)
def test_find_unit_prices(text, expected):
    assert [v for _, _, v in find_unit_prices(text)] == expected


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("DP dulu 50% ya kak", "DP"),
        ("uang muka sudah saya transfer", "DP"),
        ("Sampun kulo DP.", "DP"),
        ("langsung lunas kak", "Lunas"),
        ("tak bayar full sekalian", "Lunas"),
        ("DP dulu, sisanya dilunasi pas ambil", "DP"),
        ("belum bisa DP kak, bayar pas ambil aja", None),
        ("belum lunas ya", None),
        ("atas nama DPM FT", None),
        ("pembayaran nanti setelah barang jadi", None),
    ],
)
def test_find_payment_status(text, expected):
    assert find_payment_status(text) == expected


def test_extract_order_price_does_not_become_quantity():
    order = extract_order("pesan pin seribu pcs atas nama PANITIA WISUDA, 2500 per biji, lunas", REF)
    item = order.daftar_barang[0]
    assert (item.produk, item.jumlah, item.harga_satuan) == ("Pin", 1000, 2500)
    assert order.status_pembayaran == "Lunas"


def test_extract_order_multi_item_prices():
    order = extract_order(
        "mau pesan kaos 50 pcs + lanyard 50 pcs. Kaos 50rb, lanyard 10rb. DP 50% ya", REF
    )
    assert [(i.produk, i.harga_satuan) for i in order.daftar_barang] == [
        ("Kaos", 50000),
        ("Lanyard", 10000),
    ]
    assert order.status_pembayaran == "DP"


def test_extract_order_ignores_past_order_sentence():
    order = extract_order(
        "Kak, kemarin pesan kaos harga 40rb. Sekarang mau tambah order lanyard 30 pcs ya, "
        "atas nama HIMA FISIKA, deadline 15/03/2026",
        REF,
    )
    assert [(i.produk, i.jumlah, i.harga_satuan) for i in order.daftar_barang] == [
        ("Lanyard", 30, None)
    ]


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Kak pesanan jaket atas nama HIMA GEOLOGI kok belum jadi ya? Sudah telat seminggu.", "keluhan"),
        ("Kak kaos pesanan HIMA TEKNIK kemarin sablonnya luntur", "keluhan"),
        ("Kak maaf pesanan kaos atas nama HIMA MESIN dibatalkan dulu ya", "lainnya"),
        ("Kak sudah saya transfer pelunasan untuk pesanan HIMA MESIN ya", "lainnya"),
        ("mau pesan kaos 50 pcs, paling lambat 20 Maret", None),
    ],
)
def test_detect_non_order_intent(text, expected):
    from app.utils.order_extractor import detect_non_order_intent

    assert detect_non_order_intent(text) == expected


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("kak mw psn vest 25 pcs, 85rb an kan? dp dlu ya, a.n ukm pecinta alam, bwt tgl 18 maret", "ukm pecinta alam"),
        ("Pesan kemeja pdh 35 bji, tgl 12 Agt 2026, an. DPM FT", "DPM FT"),
        ("Kak kaos pesanan HIMA TEKNIK kemarin sablonnya luntur", "HIMA TEKNIK"),
    ],
)
def test_customer_name_edge_cases(text, expected):
    assert extract_order(text, REF).nama_pelanggan == expected
