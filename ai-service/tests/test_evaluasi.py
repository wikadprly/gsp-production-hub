"""Tests for ground-truth files & scripts/evaluate_parsing.py metrics."""

from __future__ import annotations

from pathlib import Path

import pandas as pd
import pytest

from app.schemas.parse_order import Barang, HasilParsing
from scripts.evaluate_parsing import (
    FIELDS,
    compute_metrics,
    norm,
    parse_args,
    prediction_to_row,
    run,
    score_row,
)

DATA_DIR = Path(__file__).resolve().parent.parent / "data" / "synthetic"


@pytest.mark.parametrize(
    ("name", "rows"),
    [
        ("ground_truth_parsing", 3000),
        ("sampel_evaluasi_150", 150),
        ("sampel_tantangan_30", 30),
        ("sampel_harga_pembayaran_20", 20),
    ],
)
def test_ground_truth_files(name, rows):
    df = pd.read_csv(DATA_DIR / f"{name}.csv", dtype=str, keep_default_na=False)
    assert len(df) == rows
    assert {"id_chat", "chat", "tanggal_referensi", *FIELDS} <= set(df.columns)
    assert df["id_chat"].is_unique


def test_norm():
    assert norm(" BEM  Nirmala ") == "bem nirmala"
    assert norm(180.0) == "180"
    assert norm(None) == norm(float("nan")) == norm("") == ""


def test_prediction_to_row_multi_item():
    res = HasilParsing(
        intent="pesanan_baru",
        nama_pelanggan="HIMA ELEKTRO",
        daftar_barang=[
            Barang(produk="Kaos", jumlah=50, harga_satuan=50000),
            Barang(produk="Lanyard", jumlah=50, harga_satuan=10000),
        ],
        deadline="2026-04-10",
        status_pembayaran="DP",
        raw_text="x",
        confidence=0.9,
    )
    row = prediction_to_row(res)
    assert row["produk"] == "Kaos|Lanyard"
    assert row["jumlah"] == "50|50"
    assert row["satuan"] == ""
    assert row["harga_satuan"] == "50000|10000"
    assert row["status_pembayaran"] == "DP"
    assert prediction_to_row(None)["intent"] == ""


def test_score_and_metrics():
    gt = {"intent": "pesanan_baru", "nama_pelanggan": "", "produk": "Kaos",
          "jumlah": "10", "satuan": "pcs", "deadline": "",
          "harga_satuan": "", "status_pembayaran": ""}
    pred = {**gt, "nama_pelanggan": "HALU"}
    ok = score_row(gt, pred)
    assert ok["nama_pelanggan"] is False and ok["produk"] is True

    df = pd.DataFrame([
        {**{f"gt_{f}": gt[f] for f in FIELDS}, **{f"pred_{f}": pred[f] for f in FIELDS},
         **{f"ok_{f}": ok[f] for f in FIELDS}, "error": ""},
        {**{f"gt_{f}": gt[f] for f in FIELDS}, **{f"pred_{f}": gt[f] for f in FIELDS},
         **{f"ok_{f}": True for f in FIELDS}, "error": ""},
    ])
    m = compute_metrics(df, [10.0, 20.0])
    assert m["acc_nama_pelanggan"] == 0.5
    assert m["halusinasi_nama_pelanggan"] == 1
    assert m["exact_match"] == 0.5
    assert m["error_rate"] == 0.0
    assert m["latency_p50_ms"] == 20.0


@pytest.mark.anyio
async def test_rule_based_baseline_regression():
    """Fallback rule-based harus tetap akurat pada sampel evaluasi (tanpa API key)."""
    _, metrics = await run(parse_args(["--provider", "rule"]))
    assert metrics["n"] == 150
    assert metrics["exact_match"] >= 0.95
    assert metrics["error_rate"] == 0.0
