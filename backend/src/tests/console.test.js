import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { predict } from "../modules/simulation/ml/predict.js";
import bundle from "../modules/simulation/ml/bundle.json" with { type: "json" };
import reference from "../modules/simulation/ml/reference.json" with { type: "json" };
import { probe } from "../modules/simulation/services/sandbox.js";
import {
  startExercise,
  advance,
} from "../modules/simulation/services/exercises.js";
import { scenarios } from "../modules/simulation/services/scenarios.js";
test("portable scores agree with Python on held-out examples", () => {
  const hash = createHash("sha256")
    .update(
      readFileSync(
        new URL("../modules/simulation/ml/bundle.json", import.meta.url),
      ),
    )
    .digest("hex");
  bundle.examples.flat().forEach((row, i) => {
    const a = predict(row);
    assert.equal(a.version, hash);
    for (const m of a.outputs)
      m.scores.forEach((v, j) =>
        assert.ok(
          Math.abs(v - reference[m.name][i][j]) < 1e-5,
          m.name +
            " " +
            i +
            " " +
            j +
            " " +
            v +
            " vs " +
            reference[m.name][i][j],
        ),
      );
    assert.ok(Math.abs(a.anomaly.score - reference[a.anomaly.name][i]) < 1e-6);
  });
  assert.equal(predict([1]), null);
});
test("all controls enforce bounded lab actions and leave durable evidence", () => {
  for (const p of scenarios) {
    const x = startExercise(p, "viewer", "admin", "id", Date.now());
    const t = x.detectedAt;
    advance(x, t + 15000);
    const c = probe(x, t + 15000);
    assert.ok(c.blocked > 0);
    assert.equal(c.offered, c.allowed + c.blocked);
    if (p.id === "ddos") assert.equal(c.allowed, 900);
    advance(x, t + 120000);
    assert.equal(x.checks.length, 4);
    assert.equal(x.checks.at(-1).blocked, 0);
  }
});
