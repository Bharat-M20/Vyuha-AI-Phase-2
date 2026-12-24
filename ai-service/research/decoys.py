"""Offline policy experiment. Actions only change synthetic counters in memory."""

import numpy as np
from gymnasium import Env, spaces
from stable_baselines3 import DQN

from .common import save

ACTIONS = [
    "SSH decoy",
    "Web decoy",
    "Database decoy",
    "Increase monitoring",
    "Session telemetry",
]
WEIGHTS = [1.0, 0.04, 0.6, 2.0]
FIELDS = ["intelligence", "engagementSeconds", "cost", "risk"]


class Decoys(Env):
    observation_space = spaces.Box(0.0, 1.0, (5,), dtype=np.float32)
    action_space = spaces.Discrete(len(ACTIONS))

    def reset(self, seed=None, options=None):
        super().reset(seed=seed)
        self.t = 0
        self.seen = set()
        self.context = int(self.np_random.integers(3))
        self.uncertainty = float(self.np_random.random())
        self.load = 0.1
        return self.state(), {}

    def state(self):
        return np.array(
            [*(np.arange(3) == self.context), self.uncertainty, self.load], np.float32
        )

    def step(self, action):
        a = int(action)
        # Identical exogenous draws for all policies at each trial seed.
        match = float(a == self.context)
        insight = (
            (0.4 + 1.1 * match) * (1 - self.uncertainty)
            if a < 3
            else [0.4 + 0.6 * self.uncertainty, 1.1][a - 3]
        )
        seconds = (5 + 24 * match if a < 3 else 7) * (1 - 0.5 * self.uncertainty)
        gain = self.np_random.uniform(0.65, 1.35)
        cost = [0.4, 0.5, 0.65, 0.08, 0.65][a]
        risk = (
            (0.25 * self.uncertainty + 0.35 * self.load)
            if a < 3
            else [0.01, 0.10][a - 3]
        )
        self.seen.add((a, self.context))
        self.t += 1
        self.load = min(1.0, 0.55 * self.load + 0.55 * cost)
        if self.np_random.random() < 0.3:
            self.context = int(self.np_random.integers(3))
        self.uncertainty = float(self.np_random.random())
        values = [gain * insight, gain * seconds, cost, risk]
        info = dict(
            zip(FIELDS, values),
            uniqueInteractions=len(self.seen),
            violations=int(risk > 0.42),
        )
        reward = (
            WEIGHTS[0] * values[0]
            + WEIGHTS[1] * values[1]
            - WEIGHTS[2] * cost
            - WEIGHTS[3] * risk
        )
        return self.state(), reward, self.t >= 12, False, info


def evaluate(policy):
    totals = []
    for seed in range(5000, 5100):
        env = Decoys()
        state, _ = env.reset(seed=seed)
        row = dict.fromkeys(FIELDS + ["violations", "reward"], 0.0)
        while True:
            state, reward, done, _, info = env.step(policy(state))
            row["reward"] += reward
            for k in FIELDS + ["violations"]:
                row[k] += info[k]
            if done:
                break
        row["uniqueInteractions"] = info["uniqueInteractions"]
        totals.append(row)
    return {k: float(np.mean([r[k] for r in totals])) for k in totals[0]}


if __name__ == "__main__":
    model = DQN(
        "MlpPolicy",
        Decoys(),
        seed=42,
        device="cpu",
        learning_starts=200,
        buffer_size=5000,
        learning_rate=0.001,
        train_freq=4,
        target_update_interval=400,
        exploration_fraction=0.5,
        policy_kwargs={"net_arch": [32, 32]},
    )
    model.learn(10000)
    results = {name: evaluate(lambda _, a=i: a) for i, name in enumerate(ACTIONS)}
    results["DQN"] = evaluate(lambda s: int(model.predict(s, deterministic=True)[0]))
    layers = [
        dict(w=m.weight.detach().tolist(), b=m.bias.detach().tolist())
        for m in model.q_net.q_net
        if hasattr(m, "weight")
    ]
    save(
        "policy",
        dict(
            actions=ACTIONS,
            layers=layers,
            weights=WEIGHTS,
            metrics=results,
            episodes=100,
            steps=10000,
        ),
    )
    print({k: round(v["reward"], 2) for k, v in results.items()})
