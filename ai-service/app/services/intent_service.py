"""Local ML-based 4-class intent classification service.

Memuat artefak ``models/intent_model.joblib`` sekali saat startup, lalu menyediakan
``classify(raw_text)`` dengan latensi < 1 ms untuk menyaring pesan non-pesanan
sebelum memanggil LLM API (hemat kuota & biaya).
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

import joblib
import numpy as np

from app.schemas.intent import IntentResponse, IntentType

logger = logging.getLogger(__name__)

MODEL_PATH = (
    Path(__file__).resolve().parent.parent.parent / "models" / "intent_model.joblib"
)
DEFAULT_THRESHOLD = 0.60


class IntentService:
    """Singleton service — loads models/intent_model.joblib once at startup."""

    def __init__(self, model_path: Path = MODEL_PATH) -> None:
        self._model_path = model_path
        self._pipeline: Any | None = None
        self._threshold: float = DEFAULT_THRESHOLD
        self._fallback_intent: IntentType = "lainnya"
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
            self._threshold = DEFAULT_THRESHOLD
            self._model_version = "rule-based-fallback"
            self._model_name = "Baseline Rule-Based"
            logger.warning(
                "Intent model not found at %s — using rule-based fallback.",
                self._model_path,
            )
            return

        artifact = joblib.load(self._model_path)
        if isinstance(artifact, dict) and "pipeline" in artifact:
            self._pipeline = artifact["pipeline"]
            self._threshold = float(
                artifact.get("confidence_threshold", DEFAULT_THRESHOLD)
            )
            self._fallback_intent = artifact.get("fallback_intent", "lainnya")
            self._model_version = str(artifact.get("model_version", "1.1.0"))
            self._model_name = str(artifact.get("model_name", "ML Pipeline"))
        else:
            self._pipeline = artifact
            self._threshold = DEFAULT_THRESHOLD
            self._model_version = "1.0.0"
            self._model_name = type(artifact).__name__

        self._patch_sklearn_compat(self._pipeline)

        logger.info(
            "Intent model '%s' (v%s) loaded from %s",
            self._model_name,
            self._model_version,
            self._model_path,
        )

    @staticmethod
    def _patch_sklearn_compat(pipeline: Any) -> None:
        """Compat shim: sklearn 1.9 removed `LogisticRegression.multi_class`,
        while sklearn 1.7 still reads `self.multi_class` inside `predict_proba`."""
        steps = getattr(pipeline, "steps", None)
        estimators = [est for _, est in steps] if steps else [pipeline]
        for est in estimators:
            if type(est).__name__ == "LogisticRegression" and not hasattr(est, "multi_class"):
                est.multi_class = "multinomial"

    def classify(self, raw_text: str) -> IntentResponse:
        """Klasifikasikan intent pesan (4 kelas) + cek ambiguitas."""
        if not self._loaded:
            self.load_model()

        cleaned = raw_text.strip()
        if not cleaned:
            return IntentResponse(
                intent=self._fallback_intent,
                raw_intent=self._fallback_intent,
                confidence=1.0,
                is_ambiguous=False,
                should_parse_order=False,
                model_version=self._model_version,
                confidence_threshold=self._threshold,
            )

        if self._pipeline is not None:
            try:
                probs = self._pipeline.predict_proba([cleaned])[0]
                classes = self._pipeline.classes_
                idx = int(np.argmax(probs))
                raw_intent: IntentType = str(classes[idx])  # type: ignore[assignment]
                confidence = round(float(probs[idx]), 4)
            except Exception as exc:
                logger.warning("Intent model gagal inferensi (%s), fallback ke rule-based", exc)
                raw_intent, confidence = self._rule_based_classify(cleaned)
        else:
            raw_intent, confidence = self._rule_based_classify(cleaned)

        is_ambiguous = confidence < self._threshold
        final_intent: IntentType = (
            self._fallback_intent if is_ambiguous else raw_intent
        )
        should_parse_order = final_intent == "pesanan_baru" or is_ambiguous

        return IntentResponse(
            intent=final_intent,
            raw_intent=raw_intent,
            confidence=confidence,
            is_ambiguous=is_ambiguous,
            should_parse_order=should_parse_order,
            model_version=self._model_version,
            confidence_threshold=self._threshold,
        )

    @staticmethod
    def _rule_based_classify(text: str) -> tuple[IntentType, float]:
        """Fallback heuristik jika intent_model.joblib belum tersedia."""
        t = text.lower()
        if any(
            kw in t
            for kw in ("luntur", "sobek", "cacat", "rusak", "telat", "komplain", "revisi")
        ):
            return "keluhan", 0.70
        if any(
            kw in t
            for kw in ("mau pesan", "fix order", "mau bikin", "order", "pesan")
        ):
            return "pesanan_baru", 0.70
        if any(kw in t for kw in ("berapa", "harga", "minimal", "bahan", "katalog")):
            return "pertanyaan_produk", 0.70
        return "lainnya", 0.65


intent_service = IntentService()
