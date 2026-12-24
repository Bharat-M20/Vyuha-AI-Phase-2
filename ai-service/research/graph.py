"""Temporal, typed next-observation experiments. The default corpus is entirely simulated."""

import argparse
import hashlib
import json
import math
from pathlib import Path
from time import perf_counter

import networkx as nx
import numpy as np
import torch
from torch import nn
from torch_geometric.explain import Explainer, GNNExplainer
from torch_geometric.nn import GATConv, SAGEConv

from .common import DEST, reliability, save

TYPES = ["user", "host", "server", "ip", "service", "process", "asset"]
KINDS = ["authenticates", "connects", "executes", "accesses", "serves", "decoy"]
FEATURES = (
    TYPES
    + [
        "intelligence",
        "incoming",
        "outgoing",
        "peak risk",
        "recent risk",
        "latest destination",
    ]
    + KINDS
)
NAMES = [
    "Analyst",
    "Workstation",
    "Gateway",
    "192.0.2.10",
    "Web service",
    "Client",
    "Archive",
    "Directory",
    "Payments",
    "Database",
    "Build host",
    "Collector",
]


def sample(i):
    rng = np.random.default_rng(414 + i)
    kinds = TYPES + ["server", "asset", "service", "host", "server"]
    nodes = [
        dict(id=name, type=typ, intel=float(rng.choice([0, 0, 0, 0.7])))
        for name, typ in zip(NAMES, kinds)
    ]
    candidates = [1, 2, 4, 6, 7, 8, 9, 10, 11]
    edges = []

    def add(u, v, kind, risk):
        edges.append(
            dict(
                source=NAMES[u],
                target=NAMES[v],
                kind=kind,
                at=1700000000 + i * 3600 + len(edges) * 60,
                risk=float(risk),
            )
        )

    add(0, 1, "authenticates", 0.1)
    add(5, 1, "executes", 0.1)
    add(2, 4, "serves", 0.1)
    add(3, 2, "connects", 0.1)
    for v in rng.permutation(candidates):
        u = int(rng.choice([h for h in [1, 2, 7, 10] if h != v]))
        add(
            u,
            v,
            "accesses" if kinds[v] == "asset" else "connects",
            rng.uniform(0.02, 0.6),
        )
    for _ in range(6):
        u, v = rng.choice(candidates, 2, replace=False)
        add(u, v, "connects", rng.uniform(0, 0.75))
    active = int(rng.choice([1, 2, 7, 10]))
    add(3, active, "connects", rng.uniform(0.75, 1))
    # Generator defines a stochastic future, never a label derived from the model output.
    options = [v for v in candidates if v != active]
    weights = np.array(
        [
            1
            + 3 * nodes[v]["intel"]
            + 2 * (kinds[v] == "asset")
            + sum(
                (6 + j / 3)
                for j, e in enumerate(edges)
                if e["source"] == NAMES[active] and e["target"] == NAMES[v]
            )
            for v in options
        ]
    )
    future = rng.choice(options, p=weights / weights.sum())
    return dict(
        nodes=nodes, edges=edges, nextTarget=NAMES[future], nextAt=edges[-1]["at"] + 45
    )


def encode(case, temporal=True, intelligence=True, labeled=True):
    nodes, edges = case["nodes"], case["edges"]
    ids = [n["id"] for n in nodes]
    if (
        not edges
        or len(set(ids)) != len(ids)
        or any(n["type"] not in TYPES for n in nodes)
    ):
        raise ValueError("Invalid graph entities")
    graph = nx.MultiDiGraph()
    graph.add_nodes_from((n["id"], n) for n in nodes)
    x = np.zeros((len(nodes), len(FEATURES)), np.float32)
    for j, n in enumerate(nodes):
        x[j, TYPES.index(n["type"])] = 1
        x[j, 7] = n.get("intel", 0) if intelligence else 0
    pairs = []
    now = edges[-1]["at"]
    if labeled and case["nextAt"] <= now:
        raise ValueError("Future label must follow the observed prefix")
    for j, e in enumerate(edges):
        if (j and e["at"] < edges[j - 1]["at"]) or not 0 <= e["risk"] <= 1:
            raise ValueError("Invalid evidence order or score")
        u, v = ids.index(e["source"]), ids.index(e["target"])
        graph.add_edge(ids[u], ids[v], **e)
        pairs.append([u, v])
        x[v, 8] += 0.1
        x[u, 9] += 0.1
        x[v, 10] = max(x[v, 10], e["risk"])
        if temporal:
            x[v, 11] = max(x[v, 11], e["risk"] * math.exp((e["at"] - now) / 300))
            x[v, 12] = int(j == len(edges) - 1)
        x[v, 13 + KINDS.index(e["kind"])] = 1
    if graph.number_of_edges() != len(edges) or not np.isfinite(x).all():
        raise ValueError("Invalid graph projection")
    return (
        torch.tensor(x),
        torch.tensor(pairs).t().contiguous(),
        ids.index(case["nextTarget"]) if labeled else None,
    )


class Ranker(nn.Module):
    def __init__(self, mode):
        super().__init__()
        self.mode = mode
        factory = GATConv if mode == "GAT" else SAGEConv
        self.conv = (
            nn.Linear(len(FEATURES), 24)
            if mode == "MLP"
            else factory(len(FEATURES), 24)
        )
        self.readout = nn.Linear(24, 1)

    def forward(self, x, edge_index):
        h = self.conv(x) if self.mode == "MLP" else self.conv(x, edge_index)
        return self.readout(torch.relu(h)).view(1, -1)


def batch(data):
    x = torch.cat([t[0] for t in data])
    offsets = np.cumsum([0] + [len(t[0]) for t in data])
    edges = torch.cat([t[1] + int(offsets[j]) for j, t in enumerate(data)], dim=1)
    return x, edges, [len(t[0]) for t in data], torch.tensor([t[2] for t in data])


def outputs(net, pack):
    x, e, sizes, _ = pack
    return nn.utils.rnn.pad_sequence(
        net(x, e).flatten().split(sizes), batch_first=True, padding_value=-1e6
    )


def fit(data, mode, split, tune=False):
    torch.manual_seed(42)
    model = Ranker(mode)
    opt = torch.optim.Adam(model.parameters(), lr=0.03, weight_decay=0.0002)
    a, b = split
    tr, cal, te = [batch(part) for part in [data[:a], data[a:b], data[b:]]]
    for _ in range(100):
        opt.zero_grad()
        loss = nn.functional.cross_entropy(outputs(model, tr), tr[-1])
        loss.backward()
        opt.step()
    model.eval()
    with torch.no_grad():
        c = outputs(model, cal)
        temp = min(
            [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4],
            key=lambda t: nn.functional.cross_entropy(c / t, cal[-1]).item(),
        )
        if tune:
            import optuna

            study = optuna.create_study(sampler=optuna.samplers.TPESampler(seed=42))
            study.enqueue_trial({"temperature": float(temp)})
            study.optimize(
                lambda trial: nn.functional.cross_entropy(
                    c / trial.suggest_float("temperature", 0.25, 6.0, log=True), cal[-1]
                ).item(),
                n_trials=32,
            )
            temp = study.best_params["temperature"]
        start = perf_counter()
        for x, e, _ in data[b:]:
            model(x, e)
        latency = 1000 * (perf_counter() - start) / (len(data) - b)
        logits = outputs(model, te)
        y = te[-1]
        ranks = (logits.argsort(descending=True) == y[:, None]).nonzero()[
            :, 1
        ].numpy() + 1
        conf = (logits / temp).softmax(1).max(1).values.numpy()
        metrics = dict(
            mrr=float(np.mean(1 / ranks)),
            recall3=float(np.mean(ranks <= 3)),
            precision3=float(np.mean(ranks <= 3) / 3),
            top1=float(np.mean(ranks == 1)),
            ms=latency,
            temperature=temp,
            calibrated=reliability(ranks == 1, conf),
            raw=reliability(ranks == 1, logits.softmax(1).amax(1).numpy()),
        )
    return model, metrics


def explanation(net, data, temp):
    x, e, _ = data
    target = int(net(x, e).argmax())

    def explain(seed):
        torch.manual_seed(seed)
        tool = Explainer(
            model=net,
            algorithm=GNNExplainer(epochs=80, lr=0.05),
            explanation_type="model",
            node_mask_type="attributes",
            edge_mask_type="object",
            model_config=dict(
                mode="multiclass_classification", task_level="graph", return_type="raw"
            ),
        )
        result = tool(x, e)
        order = result.edge_mask.argsort(descending=True)[:3]
        features = result.node_mask.sum(dim=0).argsort(descending=True)[:4]
        return order.tolist(), [FEATURES[j] for j in features]

    edges, features = explain(17)
    edges2, features2 = explain(19)

    def jaccard(a, b):
        return len(set(a) & set(b)) / len(set(a) | set(b))

    with torch.no_grad():
        keep = torch.ones(e.size(1), dtype=torch.bool)
        keep[edges] = False
        original = (net(x, e) / temp).softmax(1)[0]
        removed = (net(x, e[:, keep]) / temp).softmax(1)[0]
        return dict(
            edges=edges,
            features=features,
            fidelity=float(original[target] - removed[target]),
            stability=jaccard(edges, edges2),
            sparsity=1 - len(edges) / e.size(1),
            consistency=jaccard(features, features2),
            scores=original.tolist(),
        )


def run(cases, source, tune=False):
    cases = sorted(cases, key=lambda c: c["nextAt"])
    n = len(cases)
    a, b = int(n * 0.6), int(n * 0.8)
    if n < 30 or min(len(c["nodes"]) for c in cases) < 3:
        raise ValueError(
            "At least 30 labeled episodes with at least three entities required"
        )
    for k in [a, b]:
        if cases[k - 1]["nextAt"] >= min(c["edges"][0]["at"] for c in cases[k:]):
            raise ValueError("Temporal splits overlap")
    if len({json.dumps(c["edges"], sort_keys=True) for c in cases}) != n:
        raise ValueError("Duplicate event prefixes")
    models = {}
    for name, mode, time, intel in [
        ("No messages", "MLP", True, True),
        ("Static GraphSAGE", "SAGE", False, True),
        ("GAT", "GAT", True, True),
        ("Without intelligence", "SAGE", True, False),
        ("Temporal GraphSAGE", "SAGE", True, True),
    ]:
        data = [encode(c, time, intel) for c in cases]
        net, models[name] = fit(data, mode, (a, b), tune)
    report = explanation(net, data[b], models[name]["temperature"])
    return dict(
        source=source,
        split=[a, b - a, n - b],
        seed=42,
        features=FEATURES,
        types=TYPES,
        kinds=KINDS,
        sha256=hashlib.sha256(json.dumps(cases, sort_keys=True).encode()).hexdigest(),
        models=models,
        weights={k: v.tolist() for k, v in net.state_dict().items()},
        example=cases[b],
        explanation=report,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--episodes", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument(
        "--tune",
        action="store_true",
        help="Tune temperature on validation cases with Optuna",
    )
    args = parser.parse_args()
    if (args.episodes or args.tune) and not args.output:
        parser.error("Specify a private output directory for your own episodes")
    cases = (
        json.loads(args.episodes.read_text())
        if args.episodes
        else [sample(i) for i in range(500)]
    )
    result = run(
        cases, "User episodes" if args.episodes else "Synthetic lab", args.tune
    )
    save("graph", result, args.output or DEST)
    print({k: round(v["mrr"], 4) for k, v in result["models"].items()})
