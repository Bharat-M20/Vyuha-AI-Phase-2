import { test } from "node:test";
import assert from "node:assert/strict";
import { scenarios } from "../modules/simulation/services/scenarios.js";
import {
  startExercise,
  advance,
  apply,
} from "../modules/simulation/services/exercises.js";

for (const plan of scenarios) {
  test(
    plan.id + " has a recoverable, bounded sequence after clock catch-up",
    () => {
      const x = startExercise(
        plan,
        "lab@example.invalid",
        "Tester",
        "id",
        Date.now(),
      );
      const t = x.detectedAt;
      assert.ok(
        plan.effect && plan.risk > 0 && plan.technique && plan.recovery,
      );
      advance(x, t + 14999);
      assert.equal(x.phase, "Impact");
      advance(x, t + 15000);
      assert.equal(x.control, plan.standard);
      assert.equal(x.phase, "Contained");
      const recovered = JSON.parse(JSON.stringify(x));
      advance(recovered, t + 300000);
      assert.equal(recovered.endedAt, t + 120000);
      assert.equal(recovered.phase, "Restored");
      assert.equal(recovered.active, false);
      assert.equal(recovered.timeline.length, 5);
      assert.equal(apply(recovered, "stop", "Tester", t + 300001), false);
      const verify = ["bruteforce", "suspicious-login"].includes(plan.id);
      assert.equal(
        apply(x, verify ? "acknowledge" : "verify", "Tester", t + 17000),
        false,
      );
      assert.ok(apply(x, verify ? "deny" : "acknowledge", "Tester", t + 18000));
      assert.equal(
        apply(x, verify ? "verify" : "acknowledge", "Tester", t + 19000),
        false,
      );
      assert.ok(apply(x, "alternate", "Tester", t + 20000));
      assert.equal(x.control, plan.alternate);
      advance(x, t + 40000);
      assert.equal(x.phase, "Recovering");
      assert.ok(apply(x, "stop", "Tester", t + 41000));
      advance(x, t + 200000);
      assert.equal(x.phase, "Stopped");
      assert.equal(x.endedAt, t + 41000);
    },
  );
}
