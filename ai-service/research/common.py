"""Shared evaluation helpers. Scores are calibrated on a separate validation slice."""

import json
from pathlib import Path

import numpy as np
from sklearn.metrics import roc_auc_score

DEST = Path(__file__).resolve().parents[2] / "backend/src/modules/research"


def save(name, result, directory=DEST):
    directory.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(result, allow_nan=False, separators=(",", ":"))
    (directory / (name + ".json")).write_text(payload + "\n", encoding="utf8")


def reliability(correct, confidence):
    y, p = np.asarray(correct, float), np.asarray(confidence)
    order = np.argsort(-p, kind="stable")
    bins = np.minimum((10 * p).astype(int), 9)
    ece = sum(abs(np.sum((y - p)[bins == i])) for i in range(10)) / len(p)
    return dict(
        brier=float(np.mean((y - p) ** 2)),
        ece=float(ece),
        errorAuc=float(roc_auc_score(1 - y, 1 - p)) if len(set(y)) == 2 else None,
        coverage=[
            dict(
                share=k / 10,
                risk=float(1 - y[order[: max(1, int(k * len(p) / 10))]].mean()),
            )
            for k in range(1, 11)
        ],
    )
