"""Benchmark akurasi & latency AI Order Parsing per model / versi prompt.

Contoh:
    # Baseline rule-based (tanpa API key, gratis)
    python scripts/evaluate_parsing.py --provider rule

    # Dua kandidat model Gemini pada 150 sampel stratified, prompt v2 (few-shot)
    python scripts/evaluate_parsing.py --provider gemini --model gemini-3.5-flash-lite
    python scripts/evaluate_parsing.py --provider gemini --model gemini-2.5-flash

    # Bandingkan prompt v1 (zero-shot) vs v2 vs v3, dan uji 30 kasus sulit
    python scripts/evaluate_parsing.py --provider gemini --prompt v1
    python scripts/evaluate_parsing.py --provider gemini --sample sampel_tantangan_30

    # Uji khusus ekstraksi harga satuan & status pembayaran (DP/Lunas)
    python scripts/evaluate_parsing.py --provider gemini --sample sampel_harga_pembayaran_20

    # Uji coba murah dulu
    python scripts/evaluate_parsing.py --provider gemini --limit 10

Output:
    data/eval/prediksi_<label>_<sampel>.csv   — prediksi per chat + benar/salah per field
    data/eval/ringkasan_evaluasi.csv          — satu baris per (label, sampel); di-update tiap run
"""

from __future__ import annotations

import argparse
import asyncio
import re
import statistics
import sys
import time
from datetime import date
from pathlib import Path
from typing import Any

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.config import settings  # noqa: E402
from app.schemas.parse_order import HasilParsing  # noqa: E402
from app.services.parser_service import LLMError, parser_service  # noqa: E402

DATA_DIR = ROOT / "data" / "synthetic"
EVAL_DIR = ROOT / "data" / "eval"
SUMMARY_CSV = EVAL_DIR / "ringkasan_evaluasi.csv"

FIELDS = [
    "intent", "nama_pelanggan", "produk", "jumlah", "satuan", "deadline",
    "harga_satuan", "status_pembayaran",
]
# Field inti untuk exact match (satuan tidak wajib karena sering tidak disebut).
# Harga & status pembayaran dilaporkan terpisah (acc_*/halusinasi_*) agar exact_match
# tetap sebanding dengan hasil run prompt v1/v2.
CORE_FIELDS = ["intent", "nama_pelanggan", "produk", "jumlah", "deadline"]


# ── Normalisasi & metrik (dipakai juga oleh tests/test_evaluasi.py) ───────────
def norm(value: Any) -> str:
    """Bandingkan secara longgar: case-insensitive, spasi dirapikan, NaN → ''."""
    if value is None or (isinstance(value, float) and pd.isna(value)) or value is pd.NA:
        return ""
    text = str(value).strip()
    if text.endswith(".0") and text[:-2].isdigit():
        text = text[:-2]
    text = re.sub(r"\s+", " ", text).casefold()
    return "" if text in {"nan", "none", "null", "<na>"} else text


def _join(values: list[Any]) -> str:
    return "|".join("" if v is None else str(v) for v in values) if any(
        v is not None for v in values
    ) else ""


def prediction_to_row(result: HasilParsing | None) -> dict[str, str]:
    """Ratakan HasilParsing ke kolom yang sama dengan ground truth."""
    if result is None:
        return {f: "" for f in FIELDS}
    items = result.daftar_barang
    return {
        "intent": result.intent,
        "nama_pelanggan": result.nama_pelanggan or "",
        "produk": _join([i.produk for i in items]),
        "jumlah": _join([i.jumlah for i in items]),
        "satuan": _join([i.satuan for i in items]),
        "deadline": result.deadline or "",
        "harga_satuan": _join([i.harga_satuan for i in items]),
        "status_pembayaran": result.status_pembayaran or "",
    }


def score_row(gt: dict[str, Any], pred: dict[str, Any]) -> dict[str, bool]:
    return {f: norm(gt.get(f)) == norm(pred.get(f)) for f in FIELDS}


def compute_metrics(df: pd.DataFrame, latencies_ms: list[float]) -> dict[str, Any]:
    """df berisi kolom gt_<f>, pred_<f>, ok_<f>, error."""
    n = len(df)
    out: dict[str, Any] = {"n": n}
    for f in FIELDS:
        gt_empty = df[f"gt_{f}"].map(norm).eq("")
        pred_empty = df[f"pred_{f}"].map(norm).eq("")
        out[f"acc_{f}"] = round(df[f"ok_{f}"].mean(), 4) if n else 0.0
        # Halusinasi: field tidak ada di chat tetapi diisi parser
        out[f"halusinasi_{f}"] = int((gt_empty & ~pred_empty).sum())
    out["exact_match"] = (
        round(df[[f"ok_{f}" for f in CORE_FIELDS]].all(axis=1).mean(), 4) if n else 0.0
    )
    out["error_rate"] = round(df["error"].ne("").mean(), 4) if n else 0.0
    if latencies_ms:
        lat = sorted(latencies_ms)
        out["latency_mean_ms"] = round(statistics.fmean(lat), 1)
        out["latency_p50_ms"] = round(lat[len(lat) // 2], 1)
        out["latency_p95_ms"] = round(lat[min(len(lat) - 1, int(len(lat) * 0.95))], 1)
    return out


# ── Runner ────────────────────────────────────────────────────────────────────
async def _predict(
    chat: str, ref: date, args: argparse.Namespace
) -> tuple[HasilParsing | None, float, str]:
    start = time.perf_counter()
    try:
        if args.provider == "rule":
            result = parser_service.parse_rule_based(chat, ref=ref)
        elif args.pipeline:
            result = await parser_service.parse(chat, ref=ref)
        else:
            result = await parser_service.parse_llm(
                chat, model=args.model, prompt_version=args.prompt, ref=ref
            )
        return result, (time.perf_counter() - start) * 1000, ""
    except LLMError as exc:
        return None, (time.perf_counter() - start) * 1000, str(exc)[:300]


async def run(args: argparse.Namespace) -> tuple[pd.DataFrame, dict[str, Any]]:
    gt = pd.read_csv(DATA_DIR / f"{args.sample}.csv", dtype=str, keep_default_na=False)
    for f in FIELDS:  # ground truth lama tanpa kolom baru → anggap null
        if f not in gt.columns:
            gt[f] = ""
    if args.limit:
        gt = gt.head(args.limit)

    sem = asyncio.Semaphore(max(1, args.concurrency))

    async def one(row: dict[str, Any]) -> tuple[dict[str, Any], float]:
        async with sem:
            ref = date.fromisoformat(row["tanggal_referensi"]) if row.get("tanggal_referensi") else date.today()
            result, ms, err = await _predict(row["chat"], ref, args)
            if args.delay:
                await asyncio.sleep(args.delay)
        pred = prediction_to_row(result)
        ok = score_row(row, pred)
        rec: dict[str, Any] = {"id_chat": row["id_chat"], "chat": row["chat"]}
        if "kategori" in row:
            rec["kategori"] = row["kategori"]
        for f in FIELDS:
            rec[f"gt_{f}"] = row.get(f, "")
            rec[f"pred_{f}"] = pred[f]
            rec[f"ok_{f}"] = ok[f]
        rec["confidence"] = result.confidence if result else None
        rec["sumber"] = result.sumber if result else ""
        rec["latency_ms"] = round(ms, 1)
        rec["error"] = err
        return rec, ms

    results = []
    total = len(gt)
    for i, coro in enumerate(asyncio.as_completed([one(r) for r in gt.to_dict("records")]), 1):
        results.append(await coro)
        if i % 25 == 0 or i == total:
            print(f"  {i}/{total}", flush=True)

    df = pd.DataFrame([r for r, _ in results]).sort_values("id_chat", key=_id_sort_key)
    metrics = compute_metrics(df, [ms for _, ms in results])
    return df.reset_index(drop=True), metrics


def _id_sort_key(s: pd.Series) -> pd.Series:
    return s.map(lambda v: (0, int(v)) if str(v).isdigit() else (1, str(v)))


def _label(args: argparse.Namespace) -> str:
    if args.provider == "rule":
        return "rule-based"
    model = args.model or settings.GEMINI_MODEL
    prompt = args.prompt or settings.PARSER_PROMPT_VERSION
    suffix = "_pipeline" if args.pipeline else ""
    return f"{model}_{prompt}{suffix}"


def _update_summary(label: str, sample: str, metrics: dict[str, Any]) -> pd.DataFrame:
    row = {"label": label, "sampel": sample, "tanggal_run": date.today().isoformat(), **metrics}
    if SUMMARY_CSV.exists():
        summary = pd.read_csv(SUMMARY_CSV)
        summary = summary[~((summary["label"] == label) & (summary["sampel"] == sample))]
        summary = pd.concat([summary, pd.DataFrame([row])], ignore_index=True)
    else:
        summary = pd.DataFrame([row])
    summary.to_csv(SUMMARY_CSV, index=False)
    return summary


def _print_table(summary: pd.DataFrame) -> None:
    cols = ["label", "sampel", "n", "exact_match", "acc_intent", "acc_nama_pelanggan",
            "acc_produk", "acc_jumlah", "acc_deadline", "acc_harga_satuan",
            "acc_status_pembayaran", "error_rate", "latency_p50_ms"]
    cols = [c for c in cols if c in summary.columns]
    print("\n| " + " | ".join(cols) + " |")
    print("|" + "---|" * len(cols))
    for r in summary[cols].to_dict("records"):
        print("| " + " | ".join("" if pd.isna(v) else str(v) for v in r.values()) + " |")


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--provider", choices=["gemini", "rule"], default="gemini")
    p.add_argument("--model", help="Override nama model (default dari .env)")
    p.add_argument("--prompt", help="Versi prompt, mis. v1 / v2 (default dari .env)")
    p.add_argument("--sample", default="sampel_evaluasi_150",
                   help="Nama file CSV di data/synthetic tanpa .csv")
    p.add_argument("--limit", type=int, default=0, help="Batasi jumlah baris (uji coba)")
    p.add_argument("--concurrency", type=int, default=1, help="Panggilan paralel (hati-hati rate limit)")
    p.add_argument("--delay", type=float, default=0.0, help="Jeda (detik) setelah tiap panggilan")
    p.add_argument("--pipeline", action="store_true",
                   help="Evaluasi pipeline penuh (pre-filter + fallback), bukan LLM saja")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    args = parse_args(argv)
    label = _label(args)
    print(f"Evaluasi '{label}' pada {args.sample} ...")
    df, metrics = asyncio.run(run(args))

    EVAL_DIR.mkdir(parents=True, exist_ok=True)
    out = EVAL_DIR / f"prediksi_{label}_{args.sample}.csv"
    df.to_csv(out, index=False, encoding="utf-8")
    print(f"✓ Prediksi disimpan ke {out.relative_to(ROOT)}")

    for k, v in metrics.items():
        print(f"  {k:<26} {v}")
    if not args.limit:
        _print_table(_update_summary(label, args.sample, metrics))


if __name__ == "__main__":
    main()
