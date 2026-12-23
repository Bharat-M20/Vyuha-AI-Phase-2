import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze, sensorContext } from "../modules/events/detection.js";

test("volume spikes need a compatible prior baseline", () => {
  const record = () => ({
    source: "Zeek",
    observedAt: new Date(20000),
    ids: [],
    assessment: { values: [1, 1, 1, 120000, 0, 0] },
  });
  const history = Array.from({ length: 10 }, (_, i) => ({
    ...record(),
    _id: i,
    observedAt: new Date(i),
    assessment: { values: [1, 1, 1, 1000, 0, 0] },
  }));
  for (const rows of [
    history.slice(1),
    history.map((r) => ({ ...r, source: "Suricata" })),
    history.map((r) => ({ ...r, observedAt: new Date(30000) })),
  ]) {
    const event = record();
    analyze(event, rows);
    assert.equal(event.assessment.findings.length, 0);
  }
  const event = record();
  analyze(event, history);
  assert.equal(event.assessment.findings[0].kind, "Behavior");
  assert.equal(event.assessment.risk, 80);
  assert.equal(event.assessment.review, true);
});
test("port correlation requires five distinct ports in the same window and target", () => {
  const row = {
    observedAt: new Date(600000),
    to: "192.0.2.1",
    port: 5,
    assessment: {},
    ids: [],
  };
  const history = [1, 2, 3, 4].map((port) => ({ ...row, port, _id: port }));
  for (const change of [
    { port: 1 },
    { to: "192.0.2.2" },
    { observedAt: new Date(299999) },
  ]) {
    analyze(row, [...history.slice(0, 3), { ...history[3], ...change }]);
    assert.deepEqual(row.assessment.findings, []);
  }
  analyze(row, history);
  assert.equal(row.assessment.findings[0].technique, "T1046");
  assert.deepEqual(row.assessment.findings[0].related, [1, 2, 3, 4]);
});
test("rule metadata is allowlisted and distinct from alert correlation", () => {
  const context = sensorContext(
    {
      alert: {
        metadata: { mitre_technique_id: ["T1110", "unknown", "T1110"] },
      },
    },
    "Suricata",
  );
  assert.deepEqual(context.ids, ["T1110"]);
  const alert = {
    ...context,
    severity: "MEDIUM",
    to: "192.0.2.2",
    observedAt: new Date(),
    assessment: { risk: 60 },
  };
  analyze(alert, []);
  assert.equal(alert.assessment.risk, 60);
  assert.equal(alert.assessment.findings[0].kind, "Sensor metadata");
  analyze(alert, [
    { ...alert, _id: 1 },
    { ...alert, _id: 2 },
  ]);
  assert.equal(alert.assessment.findings[0].kind, "Correlation");
});
