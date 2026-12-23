"""Accident hotspot prediction using XGBoost on a synthetic dataset.

We generate a realistic dataset once at startup (or first call) and train an
XGBoost classifier. The model is cached on disk under ``app/data``.
"""

from __future__ import annotations

import math
import os
from dataclasses import dataclass
from pathlib import Path
from typing import List

import joblib
import numpy as np

from ..models.schemas import HotspotFeatures, HotspotPrediction

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)
MODEL_PATH = DATA_DIR / "hotspot_xgb.joblib"

_ROAD_TYPES = ["highway", "arterial", "residential", "intersection"]


@dataclass
class HotspotModel:
    booster: object
    feature_names: List[str]


_cached: HotspotModel | None = None


def _encode(features: HotspotFeatures) -> List[float]:
    one_hot = [1.0 if features.road_type == rt else 0.0 for rt in _ROAD_TYPES]
    hour_sin = math.sin(2 * math.pi * features.hour_of_day / 24)
    hour_cos = math.cos(2 * math.pi * features.hour_of_day / 24)
    return [
        features.traffic_density,
        features.rainfall_mm / 50.0,  # normalize
        features.visibility,
        hour_sin,
        hour_cos,
        *one_hot,
    ]


def _generate_dataset(n: int = 4000, seed: int = 7) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)
    X, y = [], []
    for _ in range(n):
        traffic = float(rng.beta(2, 2))
        rainfall = float(rng.gamma(1.2, 3.0))
        road = rng.choice(_ROAD_TYPES, p=[0.25, 0.35, 0.25, 0.15])
        visibility = float(rng.beta(5, 2))
        hour = int(rng.integers(0, 24))
        feats = HotspotFeatures(
            lat=0, lng=0,
            traffic_density=traffic,
            rainfall_mm=rainfall,
            road_type=str(road),
            visibility=visibility,
            hour_of_day=hour,
        )
        # Risk function judges intuitively understand.
        risk = (
            0.45 * traffic
            + 0.20 * min(rainfall / 30.0, 1.0)
            + 0.15 * (1 - visibility)
            + (0.15 if road == "intersection" else 0.05 if road == "highway" else 0.0)
            + (0.10 if hour in (7, 8, 9, 18, 19, 20, 22, 23) else 0.0)
        )
        risk = max(0.0, min(1.0, risk + float(rng.normal(0, 0.05))))
        label = 1 if risk > 0.55 else 0
        X.append(_encode(feats))
        y.append(label)
    return np.array(X, dtype=np.float32), np.array(y, dtype=np.int32)


def _train_model() -> HotspotModel:
    try:
        from xgboost import XGBClassifier  # type: ignore
    except Exception as exc:  # pragma: no cover
        raise RuntimeError(f"xgboost not installed: {exc}")

    X, y = _generate_dataset()
    clf = XGBClassifier(
        n_estimators=200,
        max_depth=4,
        learning_rate=0.1,
        subsample=0.9,
        colsample_bytree=0.9,
        eval_metric="logloss",
        n_jobs=2,
    )
    clf.fit(X, y)
    feature_names = [
        "traffic_density", "rainfall_norm", "visibility",
        "hour_sin", "hour_cos",
        *[f"road_{rt}" for rt in _ROAD_TYPES],
    ]
    model = HotspotModel(booster=clf, feature_names=feature_names)
    joblib.dump(model, MODEL_PATH)
    return model


def _load_or_train() -> HotspotModel:
    global _cached
    if _cached is not None:
        return _cached
    if MODEL_PATH.exists():
        try:
            _cached = joblib.load(MODEL_PATH)
            return _cached
        except Exception:
            os.remove(MODEL_PATH)
    _cached = _train_model()
    return _cached


def _label(risk: float) -> str:
    if risk >= 0.8:
        return "extreme"
    if risk >= 0.6:
        return "high"
    if risk >= 0.35:
        return "medium"
    return "low"


async def predict_one(features: HotspotFeatures) -> HotspotPrediction:
    model = _load_or_train()
    x = np.array([_encode(features)], dtype=np.float32)
    proba = float(model.booster.predict_proba(x)[0, 1])  # type: ignore[attr-defined]
    return HotspotPrediction(lat=features.lat, lng=features.lng, risk=round(proba, 3), label=_label(proba))  # type: ignore[arg-type]


async def predict_grid(
    center_lat: float,
    center_lng: float,
    radius_km: float = 5.0,
    step: int = 9,
    hour: int = 18,
) -> List[HotspotPrediction]:
    """Predict over a grid around a city center so the dashboard can heatmap it."""
    rng = np.random.default_rng(42)
    deg_per_km = 1 / 111
    half = radius_km * deg_per_km
    lats = np.linspace(center_lat - half, center_lat + half, step)
    lngs = np.linspace(center_lng - half, center_lng + half, step)

    out: List[HotspotPrediction] = []
    for lat in lats:
        for lng in lngs:
            features = HotspotFeatures(
                lat=float(lat),
                lng=float(lng),
                traffic_density=float(rng.beta(2.5, 2)),
                rainfall_mm=float(rng.gamma(1.2, 3.0)),
                road_type=str(rng.choice(_ROAD_TYPES, p=[0.25, 0.35, 0.25, 0.15])),
                visibility=float(rng.beta(5, 2)),
                hour_of_day=hour,
            )
            out.append(await predict_one(features))
    return out
