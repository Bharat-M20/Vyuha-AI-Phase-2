"""Evaluate classifiers on separate labeled captures. No fitted models are exported."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
from time import perf_counter

import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import ExtraTreesClassifier, HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, average_precision_score, classification_report,
                             confusion_matrix, roc_auc_score)
from sklearn.naive_bayes import GaussianNB
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier
from threadpoolctl import threadpool_limits

SEED = 42


def prepare(frame, dataset):
    frame = frame.copy()
    frame.columns = frame.columns.str.strip()
    if dataset == "unsw-nb15":
        labels = frame.pop("attack_cat").astype("string").str.strip().replace("Normal", "BENIGN")
        frame = frame.drop(columns=["id", "label", "proto", "service", "state"])
    else:
        labels = frame.pop("Label").astype("string").str.strip()
        frame = frame.drop(columns=["SourceFile"], errors="ignore")
    features = frame.apply(pd.to_numeric).astype(float)
    if (features.empty or not features.columns.is_unique or labels.isna().any()
            or (labels == "").any() or not np.isfinite(features).all().all()):
        raise ValueError("Missing labels or invalid feature values")
    # Canonicalize signed zero before hashing numeric features.
    return features + 0.0, labels.to_numpy(dtype=str)


def classifiers():
    forest = dict(n_estimators=80, max_depth=14, random_state=SEED, n_jobs=2)
    return {
        "Logistic regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)),
        "Decision tree": DecisionTreeClassifier(random_state=SEED, max_depth=20),
        "Random forest": RandomForestClassifier(**forest),
        "Extra trees": ExtraTreesClassifier(**forest),
        "Gaussian naive Bayes": make_pipeline(StandardScaler(), GaussianNB()),
        "Gradient boosting": HistGradientBoostingClassifier(
            max_iter=60, max_leaf_nodes=20, early_stopping=False, random_state=SEED),
    }


def operating_points(attack, scores):
    points = []
    for percent in range(5, 100, 5):
        flagged = scores >= percent / 100
        points.append({
            "threshold": percent / 100,
            "truePositives": int(np.sum(flagged & attack)),
            "falsePositives": int(np.sum(flagged & ~attack)),
            "falseNegatives": int(np.sum(~flagged & attack)),
            "trueNegatives": int(np.sum(~flagged & ~attack)),
        })
    return points


def explain_tree(model, holdout, benign, scores):
    import shap

    indices = np.random.default_rng(SEED).choice(len(holdout), min(32, len(holdout)), replace=False)
    explanation = shap.TreeExplainer(model)(holdout.iloc[indices])
    # For the complement 1 - P(BENIGN), negate each benign contribution.
    effects = -explanation.values[:, :, benign]
    baseline = 1 - explanation.base_values[:, benign]
    if not np.allclose(baseline + effects.sum(axis=1), scores[indices], atol=1e-5):
        raise ValueError("Tree SHAP contributions do not reconstruct model scores")
    importance = np.abs(effects).mean(axis=0)
    return {
        "method": "Tree SHAP", "version": shap.__version__, "rows": len(indices),
        "features": [{"name": holdout.columns[i], "meanAbs": float(importance[i])}
                     for i in np.argsort(-importance)[:10]],
    }


def evaluate(model, name, x, y, holdout, truth, labels, explain):
    start = perf_counter()
    model.fit(x, y)
    fitted = perf_counter()
    probabilities = model.predict_proba(holdout)
    elapsed = perf_counter() - fitted
    if not np.isfinite(probabilities).all():
        raise ValueError(f"{name} produced invalid probabilities")
    pred = model.classes_[probabilities.argmax(axis=1)]
    report = classification_report(truth, pred, labels=labels, output_dict=True, zero_division=0)
    benign = list(model.classes_).index("BENIGN")
    scores = np.clip(1 - probabilities[:, benign], 0, 1)
    attack = truth != "BENIGN"
    result = {
        "name": name, "accuracy": accuracy_score(truth, pred),
        "macroF1": report["macro avg"]["f1-score"],
        "falsePositiveRate": float(np.mean(pred[~attack] != "BENIGN")),
        "falseNegativeRate": float(np.mean(pred[attack] == "BENIGN")),
        "rocAuc": float(roc_auc_score(attack, scores)),
        "averagePrecision": float(average_precision_score(attack, scores)),
        "operatingPoints": operating_points(attack, scores),
        "fitSeconds": fitted - start, "batchMsPerRow": 1000 * elapsed / len(truth),
        "perClass": {label: report[label] for label in labels},
        "confusion": confusion_matrix(truth, pred, labels=labels).tolist(),
    }
    if explain and isinstance(model, (RandomForestClassifier, ExtraTreesClassifier, DecisionTreeClassifier)):
        result["explanation"] = explain_tree(model, holdout, benign, scores)
    return result


def compare(train, test, dataset="custom", explain=False):
    x, y = prepare(train, dataset)
    holdout, truth = prepare(test, dataset)
    if set(x.columns) != set(holdout.columns):
        raise ValueError("Training and evaluation schemas differ")
    holdout = holdout[x.columns]
    overlaps = pd.util.hash_pandas_object(holdout, index=False).isin(
        pd.util.hash_pandas_object(x, index=False)).to_numpy()
    if overlaps.any():
        if dataset != "unsw-nb15":
            raise ValueError("Overlapping rows between captures")
        holdout, truth = holdout.iloc[~overlaps], truth[~overlaps]
    labels = sorted(set(y) | set(truth))
    if "BENIGN" not in y or "BENIGN" not in truth or len(set(y)) < 2 or len(set(truth)) < 2:
        raise ValueError("Both captures must contain BENIGN and attack traffic")
    with threadpool_limits(limits=2):
        results = [evaluate(model, name, x, y, holdout, truth, labels, explain)
                   for name, model in classifiers().items()]
    return {
        "evaluatedAt": datetime.now(timezone.utc).isoformat(), "dataset": dataset,
        "seed": SEED, "sklearn": sklearn.__version__, "featureCount": x.shape[1],
        "trainRows": len(y), "testRows": len(truth), "excludedOverlap": int(overlaps.sum()),
        "labels": labels, "models": results,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("training_csv", type=Path)
    parser.add_argument("evaluation_csv", type=Path)
    parser.add_argument("--dataset", choices=["custom", "unsw-nb15"], default="custom")
    parser.add_argument("--explain", action="store_true", help="Compute Tree SHAP for tree models")
    parser.add_argument("--output", type=Path, default=Path("saved_models/benchmark.json"))
    args = parser.parse_args()
    paths = [args.training_csv, args.evaluation_csv]
    report = compare(*(pd.read_csv(path) for path in paths), dataset=args.dataset, explain=args.explain)
    report["sha256"] = {key: hashlib.sha256(path.read_bytes()).hexdigest()
                        for key, path in zip(["training", "evaluation"], paths)}
    args.output.parent.mkdir(exist_ok=True, parents=True)
    temporary = args.output.with_suffix(".tmp")
    temporary.write_text(json.dumps(report, indent=2, allow_nan=False), encoding="utf-8")
    temporary.replace(args.output)


if __name__ == "__main__":
    main()
