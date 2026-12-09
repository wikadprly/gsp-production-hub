"""ML-based order delay risk prediction service.

Memuat artefak bundle ``models/risk_model.joblib`` (Pipeline preprocessing + model,
daftar fitur, versi model, dan ambang level) sekali saat startup, lalu menyediakan
``predict(order)`` yang mengembalikan probabilitas risiko (0-1), level, dan alasan.
"""

from __future__ import annotations

import logging
from datetime import date
from pathlib import Path
from typing import Any

import joblib
import pandas as pd

from app.schemas.risk_score import (
    LevelRisikoType,
    RiskScoreRequest,
    RiskScoreResponse,
)

logger = logging.getLogger(__name__)

MODEL_PATH = (
    Path(__file__).resolve().parent.parent.parent / "models" / "risk_model.joblib"
)

DEFAULT_FEATURES = [
    "Barang",
    "Jumlah",
    "Progres",
    "Estimasi Sisa Pengerjaan (Hari)",
    "Sisa Hari Deadline",
    "Selisih Waktu Pengerjaan",
]

DEFAULT_THRESHOLDS = {"sedang": 0.40, "tinggi": 0.70}


class RiskService:
    """Singleton service — loads models/risk_model.joblib once at startup."""

    def __init__(self, model_path: Path = MODEL_PATH) -> None:
        self._model_path = model_path
        self._pipeline: Any | None = None
        self._features: list[str] = list(DEFAULT_FEATURES)
        self._thresholds: dict[str, float] = dict(DEFAULT_THRESHOLDS)
        self._model_version: str = "rule-based-fallback"
        self._model_name: str = "Baseline Rule-Based"
        self._loaded: bool = False

    @property
    def is_model_loaded(self) -> bool:
        return self._pipeline is not None

    @property
    def model_version(self) -> str:
        return self._model_version

    def load_model(self) -> None:
        """Muat bundle Pipeline + metadata dari disk sekali saat API menyala."""
        self._loaded = True
        if not self._model_path.exists():
            self._pipeline = None
            self._model_version = "rule-based-fallback"
            self._model_name = "Baseline Rule-Based"
            logger.warning(
                "Model not found at %s — using rule-based fallback.",
                self._model_path,
            )
            return

        artifact = joblib.load(self._model_path)
        if isinstance(artifact, dict) and "pipeline" in artifact:
            self._pipeline = artifact["pipeline"]
            self._features = list(artifact.get("features", DEFAULT_FEATURES))
            self._thresholds = {
                "sedang": float(
                    artifact.get("thresholds", {}).get(
                        "sedang", DEFAULT_THRESHOLDS["sedang"]
                    )
                ),
                "tinggi": float(
                    artifact.get("thresholds", {}).get(
                        "tinggi", DEFAULT_THRESHOLDS["tinggi"]
                    )
                ),
            }
            self._model_version = str(artifact.get("model_version", "1.0.0"))
            self._model_name = str(artifact.get("model_name", "ML Pipeline"))
        else:
            self._pipeline = artifact
            self._features = list(DEFAULT_FEATURES)
            self._thresholds = dict(DEFAULT_THRESHOLDS)
            self._model_version = "1.0.0"
            self._model_name = type(artifact).__name__

        logger.info(
            "Risk model '%s' (v%s) loaded from %s",
            self._model_name,
            self._model_version,
            self._model_path,
        )

    def predict(self, order: RiskScoreRequest) -> RiskScoreResponse:
        """Prediksi probabilitas risiko keterlambatan (0-1), level, dan alasan."""
        if not self._loaded:
            self.load_model()

        features = self._build_features(order)

        if order.progres == "Selesai":
            risk_score = 0.0
            level: LevelRisikoType = "Rendah"
            alasan = (
                f"Pesanan {order.jumlah} {order.barang} sudah berstatus Selesai "
                "sehingga tidak memiliki risiko keterlambatan."
            )
            return RiskScoreResponse(
                risk_score=risk_score,
                level=level,
                alasan=alasan,
                model_version=self._model_version,
                thresholds=dict(self._thresholds),
                features_used=features,
            )

        if self._pipeline is not None:
            df = pd.DataFrame([features])[self._features]
            raw_prob = float(self._pipeline.predict_proba(df)[0][1])
            risk_score = max(0.0, min(1.0, raw_prob))
        else:
            risk_score = self._rule_based_score(features)

        rounded_score = round(risk_score, 4)
        level = self._level(rounded_score)
        alasan = self._build_reason(order, features, level)

        return RiskScoreResponse(
            risk_score=rounded_score,
            level=level,
            alasan=alasan,
            model_version=self._model_version,
            thresholds=dict(self._thresholds),
            features_used=features,
        )

    @staticmethod
    def _build_features(order: RiskScoreRequest) -> dict[str, Any]:
        """Bangun 6 fitur persis seperti `fitur_model` di Model_Risiko.ipynb."""
        if order.sisa_hari_deadline is not None:
            sisa_hari = order.sisa_hari_deadline
        else:
            penilaian = order.waktu_penilaian or date.today()
            assert order.deadline is not None
            sisa_hari = (order.deadline - penilaian).days

        estimasi_sisa = (
            0 if order.progres == "Selesai" else order.estimasi_sisa_pengerjaan
        )
        selisih_waktu = sisa_hari - estimasi_sisa

        return {
            "Barang": order.barang,
            "Jumlah": order.jumlah,
            "Progres": order.progres,
            "Estimasi Sisa Pengerjaan (Hari)": estimasi_sisa,
            "Sisa Hari Deadline": sisa_hari,
            "Selisih Waktu Pengerjaan": selisih_waktu,
        }

    @staticmethod
    def _rule_based_score(f: dict[str, Any]) -> float:
        """Fallback heuristik (0.0-1.0) jika risk_model.joblib belum tersedia."""
        selisih = f["Selisih Waktu Pengerjaan"]
        jumlah = f["Jumlah"]

        if selisih >= 5:
            score = 10.0
        elif selisih >= 0:
            score = 35.0 - selisih * 5.0
        else:
            score = 60.0 + min(abs(selisih) * 5.0, 35.0)

        if jumlah >= 150:
            score += 5.0
        if f["Progres"] == "Pengajuan":
            score += 5.0

        return max(0.0, min(100.0, score)) / 100.0

    def _level(self, score: float) -> LevelRisikoType:
        """Petakan probabilitas (0-1) ke level risiko berdasarkan ambang metadata."""
        if score >= self._thresholds["tinggi"]:
            return "Tinggi"
        if score >= self._thresholds["sedang"]:
            return "Sedang"
        return "Rendah"

    @staticmethod
    def _build_reason(
        order: RiskScoreRequest,
        f: dict[str, Any],
        level: LevelRisikoType,
    ) -> str:
        """Susun penjelasan faktor utama risiko yang mudah dipahami admin."""
        sisa_hari = f["Sisa Hari Deadline"]
        estimasi_sisa = f["Estimasi Sisa Pengerjaan (Hari)"]
        selisih = f["Selisih Waktu Pengerjaan"]
        item_label = f"{order.jumlah} {order.barang}"

        if sisa_hari < 0:
            reason = (
                f"Deadline sudah terlewat {abs(sisa_hari)} hari untuk {item_label}, "
                f"dengan estimasi sisa pengerjaan {estimasi_sisa} hari "
                f"(status: {order.progres})."
            )
        elif sisa_hari == 0:
            reason = (
                f"Deadline jatuh hari ini untuk {item_label}, sementara estimasi "
                f"sisa pengerjaan masih {estimasi_sisa} hari (status: {order.progres})."
            )
        elif selisih < 0:
            reason = (
                f"Deadline tinggal {sisa_hari} hari untuk {item_label}, sedangkan "
                f"estimasi sisa pengerjaan {estimasi_sisa} hari "
                f"(kekurangan {abs(selisih)} hari; status: {order.progres})."
            )
        elif selisih <= 2:
            reason = (
                f"Waktu pengerjaan mepet: deadline tinggal {sisa_hari} hari untuk "
                f"{item_label} dengan estimasi sisa pengerjaan {estimasi_sisa} hari "
                f"(buffer {selisih} hari; status: {order.progres})."
            )
        else:
            reason = (
                f"Waktu pengerjaan cukup longgar: deadline masih {sisa_hari} hari "
                f"untuk {item_label} dengan estimasi sisa pengerjaan {estimasi_sisa} "
                f"hari (buffer {selisih} hari; status: {order.progres})."
            )

        notes: list[str] = []
        if level in ("Sedang", "Tinggi") and order.jumlah >= 150:
            notes.append("kuantitas besar")
        if level in ("Sedang", "Tinggi") and order.progres == "Pengajuan":
            notes.append("belum masuk tahap produksi")

        if notes:
            reason = f"{reason} Faktor tambahan: {', '.join(notes)}."
        return reason


risk_service = RiskService()
