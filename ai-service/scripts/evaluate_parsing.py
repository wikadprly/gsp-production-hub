"""Evaluasi parser Gemini terhadap sampel kunci jawaban.

Memanggil `parser_service.parse_order` (jalur yang sama dengan endpoint /parse-order) untuk setiap
baris di sampel evaluasi, menyimpan prediksi per baris, lalu menghitung metrik:

- tingkat berhasil: persentase panggilan dengan berhasil=true
- akurasi intent dan akurasi per field (null yang diprediksi null dihitung benar)
- exact match: seluruh field satu baris benar
- halusinasi: field yang tidak disebut di chat tetapi diisi model
- latency rata-rata dan p95

Contoh (dari folder ai-service, GEMINI_API_KEY diisi di .env):
    python scripts/evaluate_parsing.py
    python scripts/evaluate_parsing.py --model gemini-3.5-flash-lite --prompt-version v1
    python scripts/evaluate_parsing.py --limit 10          # uji cepat
    python scripts/evaluate_parsing.py --ulang             # abaikan hasil lama, mulai dari awal
    python scripts/evaluate_parsing.py --sampel data/synthetic/sampel_tantangan_30.csv

Hasil disimpan di data/eval/prediksi_<model>_<prompt>.csv (sampel lain: ..._<nama sampel>.csv) dan bisa dilanjutkan jika terputus
(misalnya karena kuota habis): baris yang sudah berhasil tidak dipanggil ulang.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
import time
from datetime import date
from pathlib import Path

import pandas as pd

BASE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE))

from app.config import get_settings  # noqa: E402
from app.schemas.parse_order import ParseOrderRequest  # noqa: E402
from app.services import parser_service  # noqa: E402

FIELDS = ["tugas", "barang", "jumlah", "deadline", "harga", "pembayaran"]
SEMUA = ["intent", *FIELDS]
SAMPEL_DEFAULT = BASE / "data" / "synthetic" / "sampel_evaluasi_150.csv"


def normal(field: str, value) -> str | None:
    """Samakan representasi agar perbandingan adil (huruf besar/kecil, spasi, tipe angka)."""
    if value is None or (isinstance(value, float) and pd.isna(value)) or value is pd.NA:
        return None
    if field in ("jumlah", "harga"):
        return str(int(float(value)))
    text = " ".join(str(value).split())
    if not text:
        return None
    return text.casefold() if field == "tugas" else text


def nilai(gt: pd.DataFrame, pred: pd.DataFrame) -> dict:
    """Hitung metrik dari kunci jawaban dan prediksi (keduanya punya kolom id_chat + SEMUA)."""
    df = gt.merge(pred, on="id_chat", suffixes=("_gt", "_pred"))
    ok = df[df["berhasil"]]
    hasil: dict = {
        "n_sampel": len(df),
        "tingkat_berhasil": df["berhasil"].mean() if len(df) else 0.0,
    }
    benar_semua = pd.Series(True, index=ok.index)
    halu, kosong = 0, 0
    for f in SEMUA:
        e = ok[f"{f}_gt"].map(lambda v, f=f: normal(f, v))
        p = ok[f"{f}_pred"].map(lambda v, f=f: normal(f, v))
        cocok = (e == p) | (e.isna() & p.isna())
        hasil[f"akurasi_{f}"] = cocok.mean() if len(ok) else 0.0
        benar_semua &= cocok
        halu += int((e.isna() & p.notna()).sum())
        kosong += int(e.isna().sum())
    hasil["exact_match"] = benar_semua.mean() if len(ok) else 0.0
    hasil["tingkat_halusinasi"] = halu / kosong if kosong else 0.0
    hasil["latency_rata_ms"] = float(ok["latency_ms"].mean()) if len(ok) else 0.0
    hasil["latency_p95_ms"] = float(ok["latency_ms"].quantile(0.95)) if len(ok) else 0.0
    return hasil


def baris_markdown(model: str, prompt: str, m: dict) -> str:
    pct = lambda x: f"{x * 100:.1f}%"  # noqa: E731
    per_field = " / ".join(pct(m[f"akurasi_{f}"]) for f in ["tugas", "barang", "jumlah", "deadline"])
    return (
        f"| {model} | {prompt} | {pct(m['tingkat_berhasil'])} | {pct(m['akurasi_intent'])} | "
        f"{per_field} | {pct(m['exact_match'])} | {pct(m['tingkat_halusinasi'])} | "
        f"{m['latency_rata_ms']:.0f} ms |"
    )


async def jalankan(args: argparse.Namespace) -> None:
    settings = get_settings().model_copy(
        update={k: v for k, v in {"gemini_model": args.model, "prompt_version": args.prompt_version}.items() if v}
    )
    if not settings.gemini_api_key.strip():
        sys.exit("GEMINI_API_KEY belum diisi di ai-service/.env")

    gt = pd.read_csv(args.sampel, dtype={"jumlah": "Int64"})
    if args.limit:
        gt = gt.head(args.limit)

    out_dir = BASE / "data" / "eval"
    out_dir.mkdir(parents=True, exist_ok=True)
    nama_model = settings.gemini_model.replace("/", "_")
    akhiran = "" if args.sampel.resolve() == SAMPEL_DEFAULT.resolve() else f"_{args.sampel.stem}"
    out_file = out_dir / f"prediksi_{nama_model}_{settings.prompt_version}{akhiran}.csv"

    lama = pd.read_csv(out_file) if out_file.exists() and not args.ulang else pd.DataFrame()
    selesai = set(lama.loc[lama["berhasil"], "id_chat"]) if len(lama) else set()
    sisa = gt[~gt["id_chat"].isin(selesai)]
    print(f"Model {settings.gemini_model}, prompt {settings.prompt_version}: "
          f"{len(selesai)} sudah ada, {len(sisa)} akan dipanggil.")

    baru = []
    for i, row in enumerate(sisa.itertuples(index=False), 1):
        req = ParseOrderRequest(
            teks=row.chat, sumber=getattr(row, "sumber", "whatsapp"), tanggal_pesan=date.fromisoformat(row.tanggal_pesan)
        )
        for percobaan in range(args.retry + 1):
            res = await parser_service.parse_order(req, settings)
            if res.berhasil or "Kuota" not in (res.pesan_error or "") or percobaan == args.retry:
                break
            tunggu = 30 * (percobaan + 1)
            print(f"  kuota/rate limit, tunggu {tunggu} detik...")
            await asyncio.sleep(tunggu)

        data = res.data.model_dump(mode="json") if res.data else {}
        baru.append({
            "id_chat": row.id_chat,
            "berhasil": res.berhasil,
            "latency_ms": res.latency_ms,
            "pesan_error": res.pesan_error,
            **{f: data.get(f) for f in SEMUA},
            "field_tidak_yakin": ";".join(data.get("field_tidak_yakin", [])),
        })
        status = "ok" if res.berhasil else f"GAGAL: {res.pesan_error}"
        print(f"[{i}/{len(sisa)}] id_chat={row.id_chat} {res.latency_ms} ms {status}")
        if args.jeda:
            time.sleep(args.jeda)

    pred = pd.concat([lama[lama["id_chat"].isin(selesai)] if len(lama) else lama, pd.DataFrame(baru)])
    pred = pred.sort_values("id_chat").reset_index(drop=True)
    pred.to_csv(out_file, index=False, encoding="utf-8")

    m = nilai(gt, pred)
    print(f"\nPrediksi disimpan di {out_file}\n")
    for k, v in m.items():
        print(f"  {k:<22} {v:.3f}" if isinstance(v, float) else f"  {k:<22} {v}")
    print("\nBaris tabel README:")
    print(baris_markdown(settings.gemini_model, settings.prompt_version, m))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--sampel", type=Path, default=SAMPEL_DEFAULT)
    ap.add_argument("--model", help="Override GEMINI_MODEL")
    ap.add_argument("--prompt-version", help="Override PROMPT_VERSION")
    ap.add_argument("--limit", type=int, help="Hanya N baris pertama (uji cepat)")
    ap.add_argument("--jeda", type=float, default=4.0,
                    help="Jeda antar panggilan (detik). Default 4 detik agar aman untuk kuota gratis.")
    ap.add_argument("--retry", type=int, default=3, help="Percobaan ulang saat kena rate limit")
    ap.add_argument("--ulang", action="store_true", help="Abaikan prediksi lama")
    asyncio.run(jalankan(ap.parse_args()))


if __name__ == "__main__":
    main()
