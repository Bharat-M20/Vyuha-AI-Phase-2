"""Train portable flow trees for the Node sensor importer on labeled TCP/UDP flows."""
import argparse
import hashlib
import json
from pathlib import Path
import re

import numpy as np
import pandas as pd
import sklearn
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.tree import DecisionTreeClassifier

FEATURES = ["dur", "spkts", "dpkts", "sbytes", "dbytes", "udp"]
REVIEW = 0.95
SEED = 42


def prepare(frame):
    frame = frame.loc[frame.proto.isin(["tcp", "udp"])].copy()
    frame["udp"] = (frame.proto == "udp").astype(int)
    x = frame[FEATURES].astype(float)
    y = frame.attack_cat.astype("string").str.strip()
    if (x.empty or not np.isfinite(x).all().all() or (x < 0).any().any()
            or (x.spkts < 1).any() or (x.iloc[:, 1:] % 1 != 0).any().any()
            or y.isna().any() or (y == "").any()):
        raise ValueError("Invalid flow measurements or labels")
    # Tree traversal in sklearn compares float32 inputs against double thresholds.
    return x.astype(np.float32).to_numpy() + np.float32(0), y.to_numpy(dtype=str)


def train_tree(x, y, weighted=False):
    weights = None
    if weighted:
        names, counts = np.unique(y, return_counts=True)
        weights = {name: float(np.sqrt(counts.max() / count)) for name, count in zip(names, counts)}
    return DecisionTreeClassifier(max_depth=12, min_samples_leaf=20, random_state=SEED,
                                  class_weight=weights).fit(x, y)


def export_tree(model):
    tree = model.tree_
    nodes = []
    for i, left in enumerate(tree.children_left):
        if left < 0:
            values = tree.value[i, 0]
            nodes.append({"scores": (values / values.sum()).tolist()})
        else:
            nodes.append({"feature": int(tree.feature[i]), "threshold": float(tree.threshold[i]),
                          "left": int(left), "right": int(tree.children_right[i])})
    return {"labels": model.classes_.tolist(), "nodes": nodes}


def evaluate_families(truth, predicted):
    report = classification_report(truth, predicted, output_dict=True, zero_division=0)
    return {"macroF1": report["macro avg"]["f1-score"],
            "recall": {k: report[k]["recall"] for k in sorted(set(truth))}}


def train(train_frame, test_frame, feedback=None):
    x, y = prepare(train_frame)
    h, truth = prepare(test_frame)
    # Compare the actual model inputs, including protocol, after float32 conversion.
    seen = set(map(bytes, x))
    keep = np.array([bytes(row) not in seen for row in h])
    h, truth = h[keep], truth[keep]
    for labels in (y, truth):
        if "Normal" not in labels or len(set(labels)) < 3:
            raise ValueError("Need Normal and at least two attack families in both splits after filtering")
    if feedback is not None:
        extra, reviewed = prepare(feedback)
        if len(extra) != len(feedback) or not set(reviewed).issubset(set(y)):
            raise ValueError("Invalid feedback protocol or unknown attack family")
        if not set(map(bytes, extra)).isdisjoint(map(bytes, h)):
            raise ValueError("Feedback overlaps evaluation flows. Use an independent holdout")
        x = np.concatenate([x, extra])
        y = np.concatenate([y, reviewed])
    attack = y != "Normal"
    detection = train_tree(x, attack.astype(int))
    scores = detection.predict_proba(h)[:, 1]
    tn, fp, fn, tp = confusion_matrix(truth != "Normal", scores >= REVIEW).ravel().tolist()
    # Keep detection independent of rare-family weighting.
    families = train_tree(x[attack], y[attack], weighted=True)
    baseline = train_tree(x[attack], y[attack])

    def family_metrics(model):
        predicted = model.predict(h).astype(object)
        predicted[scores < 0.5] = "Normal"
        return evaluate_families(truth, predicted)

    return {
        "format": 1, "features": FEATURES, "reviewThreshold": REVIEW,
        "sklearn": sklearn.__version__, "seed": SEED,
        "metrics": {
            "trainRows": len(x), "testRows": len(h), "excludedOverlap": int((~keep).sum()),
            "review": {"tp": tp, "fp": fp, "tn": tn, "fn": fn},
            "weighted": family_metrics(families), "baseline": family_metrics(baseline),
        },
        "detector": export_tree(detection), "families": export_tree(families),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("training_csv", type=Path)
    parser.add_argument("evaluation_csv", type=Path)
    parser.add_argument("--version", required=True)
    parser.add_argument("--feedback", type=Path, help="Reviewed flow CSV for training only")
    parser.add_argument("--dataset", required=True, help="Public display name for this training source")
    parser.add_argument("--directory", type=Path, default=Path(__file__).resolve().parents[3]
                        / "backend/src/modules/events/models")
    args = parser.parse_args()
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,47}", args.version):
        parser.error("Use a short lowercase version with letters, digits and hyphens")
    paths = [args.training_csv, args.evaluation_csv]
    feedback = pd.read_csv(args.feedback) if args.feedback else None
    model = train(*(pd.read_csv(path) for path in paths), feedback=feedback)
    if args.feedback:
        model["feedbackRows"] = len(feedback)
        paths.append(args.feedback)
    model.update(version=args.version, dataset=args.dataset,
                 sha256=[hashlib.sha256(path.read_bytes()).hexdigest() for path in paths])
    args.directory.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(model, allow_nan=False, separators=(",", ":"))
    with (args.directory / (args.version + ".json")).open("x", encoding="utf8") as output:
        output.write(payload + "\n")
    print(json.dumps(model["metrics"], indent=2))


if __name__ == "__main__":
    main()
