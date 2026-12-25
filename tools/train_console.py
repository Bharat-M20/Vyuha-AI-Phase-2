"""Train the portable CICIDS2017 lab bundle. See docs/EVALUATION.md."""
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from time import perf_counter

import numpy as np
import pandas as pd
import sklearn
import xgboost as xgb
from sklearn.ensemble import IsolationForest, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, average_precision_score, confusion_matrix,
                             precision_recall_curve, precision_recall_fscore_support,
                             roc_auc_score, roc_curve)
from sklearn.model_selection import StratifiedKFold, train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier
from threadpoolctl import threadpool_limits

OUT = Path(__file__).resolve().parents[1] / "backend/src/modules/simulation/ml"
FEATURES = ["Flow Duration", "Total Fwd Packets", "Total Backward Packets",
            "Total Length of Fwd Packets", "Total Length of Bwd Packets",
            "Fwd Packet Length Max", "Bwd Packet Length Max", "Flow IAT Max",
            "Fwd Header Length", "Bwd Header Length", "Packet Length Std", "Idle Max"]
LABELS = ["Benign", "Brute force", "DDoS", "Port scan", "SQL injection"]
SEED = 42


def dataset(folder):
    files, frames = [], []
    for name, size in [("Friday-WorkingHours-Afternoon-DDos", 225745),
                       ("Friday-WorkingHours-Afternoon-PortScan", 286467),
                       ("Tuesday-WorkingHours", 445909),
                       ("Thursday-WorkingHours-Morning-WebAttacks", 170366)]:
        path = folder / (name + ".csv")
        df = pd.read_csv(path, encoding="latin1", skipinitialspace=True,
                         usecols=FEATURES + ["Label"])
        if len(df) != size:
            raise ValueError(f"Check {path}: expected {size} rows, read {len(df)}")
        files.append(dict(name=name, rows=len(df), sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
        df.Label = df.Label.str.strip().replace(
            {"BENIGN": "Benign", "PortScan": "Port scan", "FTP-Patator": "Brute force",
             "SSH-Patator": "Brute force"}).replace(
            {"^Web Attack .* Sql Injection$": "SQL injection"}, regex=True)
        frames.append(df[df.Label.isin(LABELS)])
    df = pd.concat(frames, ignore_index=True)
    df = df[np.isfinite(df[FEATURES]).all(axis=1) & (df[FEATURES] >= 0).all(axis=1)]
    # Remove conflicting labels and duplicates before splitting on observations.
    df = df.drop_duplicates()
    df = df[~df.duplicated(FEATURES, keep=False)]
    print(df.Label.value_counts())
    rows = pd.concat([df[df.Label == label].sample(min(1000, (df.Label == label).sum()),
                                                   random_state=SEED) for label in LABELS])
    return files, rows[FEATURES].to_numpy(float), np.array([LABELS.index(v) for v in rows.Label])


def models():
    return {
        "Decision tree": DecisionTreeClassifier(max_depth=9, random_state=SEED),
        "Random forest": RandomForestClassifier(n_estimators=24, max_depth=9, random_state=SEED),
        "XGBoost": xgb.XGBClassifier(n_estimators=20, max_depth=4, base_score=.5,
                                      n_jobs=1, random_state=SEED),
        "Logistic regression": LogisticRegression(max_iter=600),
        "KNN": KNeighborsClassifier(n_neighbors=5, algorithm="brute"),
        "Neural network": MLPClassifier(hidden_layer_sizes=(20,), max_iter=2000, random_state=SEED),
        "Isolation forest": IsolationForest(n_estimators=24, max_samples=128, random_state=SEED),
    }


def tree(t, node=0, isolation=False):
    if t.children_left[node] < 0:
        return int(t.n_node_samples[node]) if isolation else t.value[node, 0].tolist()
    return [int(t.feature[node]), float(t.threshold[node]),
            tree(t, t.children_left[node], isolation), tree(t, t.children_right[node], isolation)]


def export(m, train, y):
    if isinstance(m, DecisionTreeClassifier):
        return dict(root=tree(m.tree_))
    if isinstance(m, (RandomForestClassifier, IsolationForest)):
        return dict(trees=[tree(t.tree_, isolation=isinstance(m, IsolationForest)) for t in m.estimators_])
    if isinstance(m, xgb.XGBClassifier):
        raw = json.loads(m.get_booster().save_raw(raw_format="json"))
        return dict(trees=[{k: t[k] for k in ("left_children", "right_children", "split_indices",
                                              "split_conditions")}
                           for t in raw["learner"]["gradient_booster"]["model"]["trees"]])
    if isinstance(m, LogisticRegression):
        return dict(weights=m.coef_.T.tolist(), bias=m.intercept_.tolist())
    if isinstance(m, MLPClassifier):
        return dict(layers=[dict(weights=w.tolist(), bias=b.tolist())
                            for w, b in zip(m.coefs_, m.intercepts_)])
    return dict(points=train.tolist(), labels=y.tolist())


def curve(a, b):
    return np.stack([a, b], axis=1)[np.linspace(0, len(a)-1, min(len(a), 61), dtype=int)].tolist()


def evaluate(name, model, train, y, test, truth):
    anomaly = name == "Isolation forest"
    start = perf_counter()
    if anomaly:
        model.fit(train[y == 0])
    else:
        model.fit(train, y)
    elapsed = perf_counter() - start
    prob = -model.score_samples(test) if anomaly else model.predict_proba(test)
    pred = (prob > .5).astype(int) if anomaly else prob.argmax(axis=1)
    score = prob if anomaly else 1 - prob[:, 0]
    attack = truth != 0
    actual = attack.astype(int) if anomaly else truth
    p, r, f, _ = precision_recall_fscore_support(actual, pred, average="macro", zero_division=0)
    fpr, tpr, _ = roc_curve(attack, score)
    precision, recall, _ = precision_recall_curve(attack, score)
    return dict(accuracy=accuracy_score(actual, pred), precision=p, recall=r, f1=f,
                fitSeconds=elapsed, matrix=confusion_matrix(actual, pred).tolist(),
                roc=curve(fpr, tpr), pr=curve(recall, precision), auc=roc_auc_score(attack, score),
                ap=average_precision_score(attack, score)), prob


def main(folder):
    files, x, y = dataset(folder)
    x, test, y, truth = train_test_split(x, y, stratify=y, test_size=.25, random_state=SEED)
    cv = {name: [] for name in models()}
    for a, b in StratifiedKFold(3, shuffle=True, random_state=SEED).split(x, y):
        scaler = StandardScaler().fit(np.log1p(x[a]))
        for name, model in models().items():
            result, _ = evaluate(name, model, scaler.transform(np.log1p(x[a])), y[a],
                                 scaler.transform(np.log1p(x[b])), y[b])
            cv[name].append(result["f1"])
    scaler = StandardScaler().fit(np.log1p(x))
    train = scaler.transform(np.log1p(x))
    summary = dict(source="CICIDS2017", files=files, features=FEATURES, labels=LABELS,
                   trained=datetime.now(timezone.utc).isoformat(), sklearn=sklearn.__version__,
                   xgboost=xgb.__version__, seed=SEED, train=np.bincount(y).tolist(),
                   test=np.bincount(truth).tolist(), metrics={})
    bundle = dict(mean=scaler.mean_.tolist(), scale=scaler.scale_.tolist(),
                  baseline=np.median(x[y == 0], axis=0).tolist(), models={})
    samples = [[int(i) for i in np.where(truth == k)[0][:8]] for k in range(len(LABELS))]
    bundle["examples"] = [test[ids].tolist() for ids in samples]
    reference = {}
    for name, model in models().items():
        result, prob = evaluate(name, model, train, y, scaler.transform(np.log1p(test)), truth)
        result["cv"] = cv[name]
        if hasattr(model, "loss_curve_"):
            result["loss"] = model.loss_curve_
        summary["metrics"][name] = result
        bundle["models"][name] = export(model, train, y)
        reference[name] = prob[np.concatenate(samples)].tolist()
        print(name, result["accuracy"], result["f1"])
    body = json.dumps(bundle, separators=(",", ":"), allow_nan=False)
    summary["version"] = hashlib.sha256(body.encode()).hexdigest()
    (OUT / "bundle.json").write_text(body)
    (OUT / "validation.json").write_text(json.dumps(summary, allow_nan=False))
    (OUT / "reference.json").write_text(json.dumps(reference, allow_nan=False))


if __name__ == "__main__":
    with threadpool_limits(1):
        main(Path(sys.argv[1]))
