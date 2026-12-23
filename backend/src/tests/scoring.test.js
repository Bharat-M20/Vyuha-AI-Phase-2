import { test } from "node:test";
import assert from "node:assert/strict";
import { assess, loadModel } from "../modules/events/scoring.js";

const model = loadModel("flow-v1");
const zeek = { source: "Zeek" };
const flow = {
  proto: "tcp",
  duration: 1,
  orig_pkts: 6,
  resp_pkts: 4,
  orig_ip_bytes: 258,
  resp_ip_bytes: 172,
};

test("the same counters yield the same tree prediction in both sensor formats", () => {
  const result = assess(flow, zeek, model);
  assert.equal(result.label, "Exploits");
  assert.equal(result.score, 16 / 21);
  assert.equal(result.risk, 76);
  const alert = assess(
    {
      proto: "TCP",
      timestamp: "2026-01-01T00:00:01Z",
      flow: {
        start: "2026-01-01T00:00:00Z",
        pkts_toserver: 6,
        pkts_toclient: 4,
        bytes_toserver: 258,
        bytes_toclient: 172,
      },
    },
    { source: "Suricata", severity: "HIGH" },
    model,
  );
  assert.equal(alert.risk, 90);
  assert.equal(alert.score, result.score);
  assert.deepEqual(alert.values, result.values);
});

test("invalid measurements and missing versions never produce predictions", () => {
  for (const change of [
    { proto: "icmp" },
    { orig_pkts: 0 },
    { resp_pkts: 1.1 },
    { orig_ip_bytes: null },
    { duration: -1 },
    { duration: Infinity },
    { resp_ip_bytes: "0" },
  ]) {
    const assessment = assess({ ...flow, ...change }, zeek, model);
    assert.ok(assessment.reason);
    assert.equal(assessment.score, undefined);
    assert.equal(assessment.review, false);
    assert.equal(assessment.risk, null);
  }
  assert.throws(() => loadModel("../unknown"));
  assert.throws(() => loadModel("unknown"));
  assert.equal(assess(flow, zeek, null).reason, "Flow model unavailable");
});
