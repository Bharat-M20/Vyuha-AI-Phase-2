"""A recurrent heterogeneous graph baseline on the same fixed-size lab episodes."""

from time import perf_counter

import numpy as np
import torch
from torch import nn
from torch_geometric.nn.models.tgn import TimeEncoder

from .common import reliability, save
from .graph import KINDS, encode, sample


class TemporalMemory(nn.Module):
    """Per-node GRU memory, typed messages and continuous time encoding."""

    def __init__(self):
        super().__init__()
        self.entities = nn.Linear(8, 16)
        self.types = nn.Embedding(len(KINDS), 8)
        self.clock = TimeEncoder(4)
        self.update = nn.GRUCell(16 + 8 + 4 + 1, 16)
        self.readout = nn.Sequential(nn.Linear(32, 16), nn.ReLU(), nn.Linear(16, 1))

    def forward(self, nodes, edges):
        base = self.entities(nodes)
        state = base
        times = torch.zeros(nodes.shape[:2])
        batch = torch.arange(len(nodes))
        for block in edges.transpose(0, 1):
            src, dst, kind = block[:, :3].long().T
            risk, t = block[:, 3:].T
            delta = (t - times[batch, dst]) / 300
            msg = torch.cat(
                [state[batch, src], self.types(kind), self.clock(delta), risk[:, None]],
                1,
            )
            updated = self.update(msg, state[batch, dst])
            state = state.index_put((batch, dst), updated)
            times[batch, dst] = t
        return self.readout(torch.cat([base, state], -1)).squeeze(-1)


def dataset():
    nodes, edges, targets = [], [], []
    for i in range(500):
        case = sample(i)
        x, e, y = encode(case)
        nodes.append(x[:, :8])
        targets.append(y)
        start = case["edges"][0]["at"]
        edges.append(
            [
                [
                    *e[:, j].tolist(),
                    KINDS.index(row["kind"]),
                    row["risk"],
                    row["at"] - start,
                ]
                for j, row in enumerate(case["edges"])
            ]
        )
    return torch.stack(nodes), torch.tensor(edges), torch.tensor(targets)


def run():
    torch.manual_seed(42)
    x, e, y = dataset()
    net = TemporalMemory()
    opt = torch.optim.Adam(net.parameters(), lr=0.008)
    for _ in range(35):
        opt.zero_grad()
        loss = nn.functional.cross_entropy(net(x[:300], e[:300]), y[:300])
        loss.backward()
        opt.step()
    net.eval()
    with torch.no_grad():
        c = net(x[300:400], e[300:400])
        temp = min(
            [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4],
            key=lambda t: nn.functional.cross_entropy(c / t, y[300:400]).item(),
        )
        start = perf_counter()
        logits = torch.cat([net(x[i : i + 1], e[i : i + 1]) for i in range(400, 500)])
        latency = 10 * (perf_counter() - start)
        ranks = (logits.argsort(descending=True) == y[400:, None]).nonzero()[
            :, 1
        ].numpy() + 1
        return dict(
            mrr=float(np.mean(1 / ranks)),
            recall3=float(np.mean(ranks <= 3)),
            precision3=float(np.mean(ranks <= 3) / 3),
            top1=float(np.mean(ranks == 1)),
            ms=latency,
            temperature=temp,
            calibrated=reliability(
                ranks == 1, (logits / temp).softmax(1).amax(1).numpy()
            ),
            raw=reliability(ranks == 1, logits.softmax(1).amax(1).numpy()),
        )


if __name__ == "__main__":
    result = run()
    save("memory", result)
    print(result["mrr"])
