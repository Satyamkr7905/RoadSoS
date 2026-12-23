"""TensorFlow/Keras CNN severity classifier (optional).

Matches the architecture in the spec (Conv2D → MaxPool → Flatten → Dense →
softmax over 3 classes). Because we don't ship a labelled crash dataset, the
model trains once on a *procedurally generated* image set where the amount of
synthetic "damage/debris" correlates with severity. The trained model is
cached to ``app/data/cnn_severity.keras``.

If TensorFlow isn't installed (it's a heavy optional dep), ``classify`` returns
``None`` and the caller falls back to the heuristic severity head.
"""

from __future__ import annotations

import io
import os
from pathlib import Path
from typing import Optional, Tuple

import numpy as np

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)
MODEL_PATH = DATA_DIR / "cnn_severity.keras"

IMG = 48
CLASSES = ["minor", "moderate", "severe"]  # CNN outputs these 3 (spec)

_model = None
_unavailable = False


def _tf():
    try:
        import tensorflow as tf  # type: ignore

        return tf
    except Exception:
        return None


def _synth_image(rng: np.random.Generator, damage: float) -> np.ndarray:
    """Create a 48x48x3 image whose 'debris' density scales with damage."""
    base = rng.normal(0.45, 0.08, size=(IMG, IMG, 3)).astype("float32")
    # Road-ish grey gradient.
    grad = np.linspace(0.3, 0.6, IMG).astype("float32")
    base += grad[:, None, None]
    # Damage = scattered dark/bright debris + reddish (blood/brake) spots.
    n_spots = int(damage * 60)
    for _ in range(n_spots):
        y, x = rng.integers(0, IMG, size=2)
        r = rng.integers(1, 4)
        color = rng.choice([0.0, 1.0, 0.7])
        y0, y1 = max(0, y - r), min(IMG, y + r)
        x0, x1 = max(0, x - r), min(IMG, x + r)
        base[y0:y1, x0:x1, :] = color
        if rng.random() < 0.4:  # reddish tint
            base[y0:y1, x0:x1, 0] = min(1.0, color + 0.4)
    return np.clip(base, 0, 1)


def _build_dataset(n_per_class: int = 220, seed: int = 11):
    rng = np.random.default_rng(seed)
    X, y = [], []
    damage_ranges = {0: (0.02, 0.25), 1: (0.3, 0.6), 2: (0.65, 1.0)}
    for cls, (lo, hi) in damage_ranges.items():
        for _ in range(n_per_class):
            d = float(rng.uniform(lo, hi))
            X.append(_synth_image(rng, d))
            y.append(cls)
    X = np.array(X, dtype="float32")
    y = np.array(y, dtype="int64")
    idx = rng.permutation(len(X))
    return X[idx], y[idx]


def _train():
    tf = _tf()
    if tf is None:
        return None
    from tensorflow.keras import layers, models  # type: ignore

    X, y = _build_dataset()
    model = models.Sequential([
        layers.Input(shape=(IMG, IMG, 3)),
        layers.Conv2D(32, (3, 3), activation="relu"),
        layers.MaxPooling2D(),
        layers.Conv2D(64, (3, 3), activation="relu"),
        layers.MaxPooling2D(),
        layers.Flatten(),
        layers.Dense(128, activation="relu"),
        layers.Dropout(0.3),
        layers.Dense(len(CLASSES), activation="softmax"),
    ])
    model.compile(optimizer="adam", loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    model.fit(X, y, epochs=6, batch_size=32, verbose=0, validation_split=0.1)
    try:
        model.save(MODEL_PATH)
    except Exception:
        pass
    return model


def _load_or_train():
    global _model, _unavailable
    if _unavailable:
        return None
    if _model is not None:
        return _model
    tf = _tf()
    if tf is None:
        _unavailable = True
        return None
    try:
        if MODEL_PATH.exists():
            from tensorflow.keras import models  # type: ignore

            _model = models.load_model(MODEL_PATH)
        else:
            _model = _train()
        return _model
    except Exception:
        try:
            if MODEL_PATH.exists():
                os.remove(MODEL_PATH)
        except Exception:
            pass
        _model = _train()
        return _model


def _preprocess(image_bytes: bytes) -> Optional[np.ndarray]:
    try:
        from PIL import Image  # type: ignore

        img = Image.open(io.BytesIO(image_bytes)).convert("RGB").resize((IMG, IMG))
        arr = np.asarray(img, dtype="float32") / 255.0
        return arr[None, ...]
    except Exception:
        return None


def classify(image_bytes: bytes) -> Optional[Tuple[str, float]]:
    """Return (severity_label, confidence) from the CNN, or None if unavailable."""
    model = _load_or_train()
    if model is None:
        return None
    x = _preprocess(image_bytes)
    if x is None:
        return None
    try:
        probs = model.predict(x, verbose=0)[0]
        cls = int(np.argmax(probs))
        return CLASSES[cls], float(probs[cls])
    except Exception:
        return None


def is_available() -> bool:
    return _tf() is not None
