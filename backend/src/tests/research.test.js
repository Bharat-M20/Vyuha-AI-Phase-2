import { test } from "node:test";
import assert from "node:assert/strict";
import { graph, forecast, scores, decide } from "../modules/research/graph.js";
import {
  parseBundle,
  bundleFor,
  context,
  priorities,
} from "../modules/research/intel.js";
import { parseObservation } from "../modules/research/routes.js";
import { assess, explainFlow } from "../modules/events/scoring.js";

test("exported temporal GraphSAGE matches PyG and abstains outside calibration", () => {
  const p = scores(graph.example.nodes, graph.example.edges);
  p.forEach((v, i) =>
    assert.ok(Math.abs(v - graph.explanation.scores[i]) < 1e-6),
  );
  const live = forecast(graph.example);
  assert.equal(live.abstain, true);
  assert.equal(live.effects.length, 3);
  assert.equal(forecast({ nodes: [], edges: [] }).ranked.length, 0);
  assert.equal(decide({ context: 0, uncertainty: 1.01, load: 0.2 }), null);
  assert.equal(
    decide({ context: 1, uncertainty: 0.4, load: 0.25 }).choice,
    "Web decoy",
  );
});

test("Shapley values reconstruct the exact deployed score", () => {
  const flow = {
    duration: 1,
    orig_pkts: 6,
    resp_pkts: 4,
    orig_ip_bytes: 258,
    resp_ip_bytes: 172,
    proto: "tcp",
  };
  const a = assess(flow, { source: "Zeek" });
  const result = explainFlow(a);
  assert.ok(
    Math.abs(
      result.effects.reduce((s, e) => s + e.delta, result.base) - a.score,
    ) < 1e-8,
  );
  assert.equal(explainFlow({ ...a, version: "missing" }), null);
});

test("no raw Cowrie credentials or commands are retained", () => {
  const row = {
    src_ip: "192.0.2.4",
    eventid: "cowrie.login.failed",
    timestamp: "2026-01-01T00:00:00Z",
    password: "should-not-persist",
    username: "user",
  };
  const edge = parseObservation(row);
  assert.equal(edge.kind, "decoy");
  assert.equal(edge.password, undefined);
  assert.equal(edge.username, undefined);
  assert.equal(
    parseObservation({ ...row, eventid: "cowrie.command.input" }),
    null,
  );
});

test("STIX context drops future, conflicting and expired signals", () => {
  const item = {
    address: "192.0.2.4",
    source: "Test",
    start: 1700000000000,
    end: null,
    confidence: 90,
    verdict: "malicious",
  };
  const [parsed] = parseBundle(bundleFor([item]));
  assert.deepEqual(parsed, item);
  assert.equal(context(item.address, [item], item.start - 1).state, "missing");
  assert.equal(
    context(item.address, [item], item.start + 31 * 86400000).state,
    "stale",
  );
  const contradictory = context(
    item.address,
    [item, { ...item, verdict: "benign" }],
    item.start,
  );
  assert.equal(contradictory.state, "conflicting");
  assert.equal(contradictory.signal, 0);
  const events = Array.from({ length: 61 }, (_, i) => ({
    from: item.address,
    observedAt: new Date(item.start + 1000 * i),
    assessment: { score: i % 2, risk: (i % 2) * 100 },
    feedback: i === 60 ? null : { label: i % 2 ? "DoS" : "Normal" },
  }));
  assert.equal(priorities(events.slice(0, 20), [item]).metrics, null);
  const result = priorities(events, [item]);
  assert.equal(result.metrics.test, 12);
  assert.ok(result.ranked[0].priority < 0.5);
});

test("local masks never include identities and mismatched or missing workers degrade safely", async (t) => {
  const { enrich } = await import("../modules/research/graph.js");
  const original = process.env.RESEARCH_EXPLAINER_URL;
  process.env.RESEARCH_EXPLAINER_URL = "http://local-worker.invalid";
  t.after(() => {
    if (original == null) delete process.env.RESEARCH_EXPLAINER_URL;
    else process.env.RESEARCH_EXPLAINER_URL = original;
  });
  let body;
  const request = t.mock.method(globalThis, "fetch", async (url, options) => {
    body = JSON.parse(options.body);
    return Response.json(graph.explanation);
  });
  const window = forecast(graph.example);
  const result = await enrich(window);
  assert.equal(body.edges[0].at, 0);
  assert.ok(body.nodes.every((n) => !n.id && !n.label));
  assert.ok(
    body.edges.every(
      (e) => Number.isInteger(e.source) && Number.isInteger(e.target),
    ),
  );
  assert.deepEqual(result.explanation, graph.explanation);
  request.mock.mockImplementation(async () =>
    Response.json({ ...graph.explanation, scores: [] }),
  );
  assert.equal((await enrich(window)).maskUnavailable, true);
  request.mock.mockImplementation(async () => {
    throw new Error("offline");
  });
  assert.deepEqual((await enrich(window)).effects, window.effects);
});
