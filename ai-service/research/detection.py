"""Audit and transfer test on flow counts. Never join IPs, timestamps, identifiers or labels into X."""

import argparse
import hashlib
from pathlib import Path
from time import perf_counter

import numpy as np
import pandas as pd
import shap
import torch
from sklearn.ensemble import IsolationForest, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    auc,
    average_precision_score,
    classification_report,
    confusion_matrix,
    precision_recall_curve,
)
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from torch import nn
from xgboost import XGBClassifier

from .common import reliability, save

COLS = ["dur", "spkts", "dpkts", "sbytes", "dbytes"]
CIC17 = [
    "Flow Duration",
    "Total Fwd Packets",
    "Total Backward Packets",
    "Total Length of Fwd Packets",
    "Total Length of Bwd Packets",
]
CIC18 = [
    "Flow Duration",
    "Tot Fwd Pkts",
    "Tot Bwd Pkts",
    "TotLen Fwd Pkts",
    "TotLen Bwd Pkts",
]
SEED = 42


def audit(path, seen):
    df = pd.read_csv(path, encoding="latin1", low_memory=False)
    df.columns = df.columns.str.strip()
    if set(CIC17) <= set(df):
        df = df.rename(columns=dict(zip(CIC17, COLS)))
    if set(CIC18) <= set(df):
        df = df.rename(columns=dict(zip(CIC18, COLS)))
    values = df[COLS].apply(pd.to_numeric, errors="coerce")
    labels = df.Label.astype("string").str.strip()
    valid = (
        np.isfinite(values).all(axis=1)
        & (values >= 0).all(axis=1)
        & labels.notna()
        & labels.ne("")
    )
    frame = values.loc[valid].copy()
    frame["family"] = labels[valid].str.upper()
    frame["attack"] = (frame.family != "BENIGN").astype(int)
    conflicts = frame.groupby(COLS).attack.transform("nunique") > 1
    clean = frame.loc[~conflicts].drop_duplicates(COLS)
    hashes = pd.util.hash_pandas_object(clean[COLS].astype(float) + 0.0, index=False)
    overlap = hashes.isin(seen)
    keep = clean.loc[~overlap]
    if keep.attack.nunique() != 2:
        raise ValueError("Capture needs benign and attack rows after filtering")
    info = dict(
        rows=len(df),
        invalid=int((~valid).sum()),
        conflicts=int(conflicts.sum()),
        duplicates=int((~conflicts).sum() - len(clean)),
        overlap=int(overlap.sum()),
        usable=len(keep),
        classes=keep.family.value_counts().to_dict(),
        sha256=hashlib.sha256(
            pd.util.hash_pandas_object(frame, index=False).to_numpy().tobytes()
        ).hexdigest(),
    )
    return (
        keep[COLS].to_numpy(float),
        keep.attack.to_numpy(),
        keep.family.to_numpy(),
        info,
        set(hashes),
    )


def run(training, tests):
    torch.manual_seed(SEED)
    x, y, _, audit_train, seen = audit(training, set())
    x, v, y, vy = train_test_split(x, y, test_size=0.2, random_state=SEED, stratify=y)
    start = perf_counter()
    forest = RandomForestClassifier(
        n_estimators=60, max_depth=12, random_state=42, n_jobs=2
    ).fit(x, y)
    boost = XGBClassifier(n_estimators=60, max_depth=5, n_jobs=2, random_state=42).fit(
        x, y
    )
    iso = IsolationForest(n_estimators=60, random_state=42).fit(x[y == 0])
    norm = StandardScaler().fit(np.log1p(x[y == 0]))
    net = nn.Sequential(
        nn.Linear(5, 8),
        nn.ReLU(),
        nn.Linear(8, 2),
        nn.Linear(2, 8),
        nn.ReLU(),
        nn.Linear(8, 5),
    )
    opt = torch.optim.Adam(net.parameters(), lr=0.01)

    def tensor(data):
        return torch.tensor(norm.transform(np.log1p(data)), dtype=torch.float32)

    normal = tensor(x[y == 0])
    for _ in range(40):
        for batch in normal[torch.randperm(len(normal))[:8192]].split(512):
            opt.zero_grad()
            nn.functional.mse_loss(net(batch), batch).backward()
            opt.step()

    @torch.no_grad()
    def reconstruction(data):
        t = tensor(data)
        return ((net(t) - t) ** 2).mean(1).numpy()

    scorers = {
        "Random forest": lambda d: forest.predict_proba(d)[:, 1],
        "XGBoost": lambda d: boost.predict_proba(d)[:, 1],
        "Isolation forest": lambda d: -iso.score_samples(d),
        "Autoencoder": reconstruction,
    }
    calibrators = {
        name: LogisticRegression(C=10).fit(fn(v).reshape(-1, 1), vy)
        for name, fn in scorers.items()
    }
    result = dict(
        features=COLS,
        trainRows=len(x),
        calibrationRows=len(v),
        seed=SEED,
        trainAudit=audit_train,
        fitSeconds=perf_counter() - start,
        tests=[],
    )
    for name, path in tests:
        h, truth, families, info, _ = audit(path, seen)
        scores = {}
        for key, fn in scorers.items():
            start = perf_counter()
            p = calibrators[key].predict_proba(fn(h).reshape(-1, 1))[:, 1]
            ms = 1000 * (perf_counter() - start) / len(h)
            pred = p >= 0.5
            report = classification_report(
                truth, pred, output_dict=True, zero_division=0, labels=[0, 1]
            )
            tn, fp, _, _ = confusion_matrix(truth, pred).ravel()
            precision, recall, _ = precision_recall_curve(truth, p)
            scores[key] = dict(
                precision=report["1"]["precision"],
                recall=report["1"]["recall"],
                macroF1=report["macro avg"]["f1-score"],
                prAuc=auc(recall, precision),
                averagePrecision=average_precision_score(truth, p),
                falsePositiveRate=float(fp / (tn + fp)),
                ms=ms,
                uncertainty={
                    k: v
                    for k, v in reliability(truth, p).items()
                    if k in {"brier", "ece"}
                },
                familyDetection={
                    k: float(pred[families == k].mean()) for k in set(families)
                },
            )
        subset = h[
            np.random.default_rng(SEED).choice(len(h), min(64, len(h)), replace=False)
        ]
        exp = shap.TreeExplainer(boost)(subset)
        if not np.allclose(
            exp.values.sum(1) + exp.base_values,
            boost.predict(subset, output_margin=True),
            atol=1e-4,
        ):
            raise ValueError("SHAP reconstruction failed")
        result["tests"].append(
            dict(
                name=name,
                audit=info,
                models=scores,
                shapRows=len(subset),
                xgbMeanAbsLogOdds=np.abs(exp.values).mean(0).tolist(),
            )
        )
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("training", type=Path)
    parser.add_argument(
        "--test", action="append", nargs=2, required=True, metavar=("NAME", "CSV")
    )
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    result = run(args.training, args.test)
    save("detection", result, args.output)
    print([(t["name"], t["audit"]["usable"]) for t in result["tests"]])
