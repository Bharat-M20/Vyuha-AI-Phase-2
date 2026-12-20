"""Compare classifiers on separate, labeled training and evaluation captures."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
from time import perf_counter

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, confusion_matrix, accuracy_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier


def prepare(frame):
    frame = frame.copy()
    frame.columns = frame.columns.str.strip()
    labels = frame.pop("Label").astype("string").str.strip()
    features = frame.drop(columns=["SourceFile"], errors="ignore").apply(pd.to_numeric)
    if labels.isna().any() or (labels == "").any() or not np.isfinite(features).all().all():
        raise ValueError("Missing labels or invalid feature values")
    return features.astype(float), labels.to_numpy(dtype=str)


def compare(train, test):
    x, y = prepare(train)
    holdout, truth = prepare(test)
    if set(x.columns) != set(holdout.columns):
        raise ValueError("Training and evaluation schemas differ")
    holdout = holdout[x.columns]
    if pd.util.hash_pandas_object(x, index=False).isin(
            pd.util.hash_pandas_object(holdout, index=False)).any():
        raise ValueError("Overlapping rows between captures")
    labels = sorted(set(y) | set(truth))
    if "BENIGN" not in y or "BENIGN" not in truth or len(set(y)) < 2 or len(set(truth)) < 2:
        raise ValueError("Both captures must contain BENIGN and attack traffic")
    models = {
        "Logistic regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)),
        "Decision tree": DecisionTreeClassifier(random_state=42, max_depth=20),
        "Random forest": RandomForestClassifier(n_estimators=100, random_state=42, n_jobs=2),
    }
    results = []
    for name, model in models.items():
        start = perf_counter()
        model.fit(x, y)
        fitted = perf_counter()
        pred = model.predict(holdout)
        elapsed = perf_counter() - fitted
        report = classification_report(truth, pred, labels=labels, output_dict=True, zero_division=0)
        benign = truth == "BENIGN"
        results.append({
            "name": name, "accuracy": accuracy_score(truth, pred),
            "macroF1": report["macro avg"]["f1-score"],
            "falsePositiveRate": float(np.mean(pred[benign] != "BENIGN")),
            "falseNegativeRate": float(np.mean(pred[~benign] == "BENIGN")),
            "fitSeconds": fitted - start, "batchMsPerRow": 1000 * elapsed / len(truth),
            "perClass": {label: report[label] for label in labels},
            "confusion": confusion_matrix(truth, pred, labels=labels).tolist(),
        })
    return {"evaluatedAt": datetime.now(timezone.utc).isoformat(), "trainRows": len(y),
            "testRows": len(truth), "labels": labels, "models": results}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("training_csv", type=Path)
    parser.add_argument("evaluation_csv", type=Path)
    parser.add_argument("--output", type=Path, default=Path("saved_models/benchmark.json"))
    args = parser.parse_args()
    report = compare(pd.read_csv(args.training_csv), pd.read_csv(args.evaluation_csv))
    args.output.parent.mkdir(exist_ok=True, parents=True)
    temporary = args.output.with_suffix(".tmp")
    temporary.write_text(json.dumps(report, indent=2, allow_nan=False), encoding="utf-8")
    temporary.replace(args.output)
