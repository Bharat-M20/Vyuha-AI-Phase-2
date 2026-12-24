import { isIP } from "node:net";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
const day = 86400000;
export const Indicator = mongoose.model(
  "ResearchIndicator",
  new mongoose.Schema({
    organizationId: { type: mongoose.ObjectId, required: true, unique: true },
    items: { type: [mongoose.Schema.Types.Mixed], default: [] },
  }),
);

export function parseBundle(bundle) {
  if (
    bundle?.type !== "bundle" ||
    !Array.isArray(bundle.objects) ||
    bundle.objects.length > 200
  )
    return null;
  const items = [];
  for (const o of bundle.objects) {
    if (
      o?.type !== "indicator" ||
      o.pattern_type !== "stix" ||
      o.revoked ||
      !Array.isArray(o.labels)
    )
      continue;
    const match =
      typeof o.pattern === "string" &&
      o.pattern.match(/^\[ipv([46])-addr:value\s*=\s*'([0-9a-fA-F.:]+)'\]$/);
    const start = Date.parse(o.valid_from),
      end = o.valid_until ? Date.parse(o.valid_until) : null;
    const verdict = o.labels.filter((x) => x === "benign" || x === "malicious");
    const confidence = o.confidence ?? 50;
    if (
      !match ||
      isIP(match[2]) !== Number(match[1]) ||
      verdict.length !== 1 ||
      !Number.isFinite(start) ||
      (end !== null && (!Number.isFinite(end) || end <= start)) ||
      !Number.isInteger(confidence) ||
      confidence < 0 ||
      confidence > 100
    )
      continue;
    items.push({
      address: match[2],
      source: String(o.name || "Imported").slice(0, 80),
      confidence,
      verdict: verdict[0],
      start,
      end,
    });
  }
  return items;
}

export function bundleFor(items) {
  const now = new Date().toISOString();
  return {
    type: "bundle",
    id: "bundle--" + randomUUID(),
    objects: items.map((i) => ({
      type: "indicator",
      spec_version: "2.1",
      id: "indicator--" + randomUUID(),
      created: now,
      modified: now,
      name: i.source,
      valid_from: new Date(i.start).toISOString(),
      ...(i.end ? { valid_until: new Date(i.end).toISOString() } : {}),
      pattern_type: "stix",
      pattern: "[ipv" + isIP(i.address) + "-addr:value = '" + i.address + "']",
      labels: [i.verdict],
      confidence: i.confidence,
    })),
  };
}

export function context(address, items, at) {
  const found = items.filter((o) => o.address === address && o.start <= at);
  const current = found.filter(
    (o) => (!o.end || o.end > at) && at - o.start < 30 * day,
  );
  const votes = current.map(
    (o) =>
      (((o.verdict === "malicious" ? 1 : -1) * o.confidence) / 100) *
      Math.exp((o.start - at) / (14 * day)),
  );
  const conflict = votes.some((v) => v > 0) && votes.some((v) => v < 0);
  const state = conflict
    ? "conflicting"
    : current.length
      ? "current"
      : found.length
        ? "stale"
        : "missing";
  return {
    state,
    signal:
      conflict || !votes.length
        ? 0
        : votes.reduce((s, v) => s + v, 0) / votes.length,
    sources: current.map((o) => o.source),
  };
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const dot = (x, w) => x.reduce((sum, v, i) => sum + v * w[i], 0);
function fit(rows) {
  const w = rows[0].x.map(() => 0);
  for (let epoch = 0; epoch < 250; epoch++) {
    const g = w.map(() => 0);
    for (const { x, y } of rows) {
      const diff = sigmoid(dot(x, w)) - y;
      x.forEach((v, i) => {
        g[i] += diff * v;
      });
    }
    w.forEach((v, i) => {
      w[i] -= 0.5 * (g[i] / rows.length + 0.001 * v);
    });
  }
  return w;
}
function vector(event, items) {
  const c = context(event.from, items, new Date(event.observedAt).getTime());
  return [
    1,
    event.assessment?.score ?? 0,
    (event.assessment?.risk ?? 0) / 100,
    c.signal,
    Number(c.state === "conflicting"),
    Number(c.state === "stale"),
    Number(c.state === "missing"),
  ];
}

// Training labels are explicit analyst decisions. No look-ahead to later indicators.
export function priorities(events, items) {
  const rows = events
    .filter((e) => e.feedback?.label)
    .map((e) => ({
      x: vector(e, items),
      y: Number(e.feedback.label !== "Normal"),
      time: +e.observedAt,
    }))
    .sort((a, b) => a.time - b.time);
  const n = rows.length;
  const a = Math.floor(0.6 * n),
    b = Math.floor(0.8 * n);
  const groups = [rows.slice(0, a), rows.slice(a, b), rows.slice(b)];
  const ready =
    n >= 60 &&
    groups.every((g) => new Set(g.map((r) => r.y)).size === 2) &&
    rows[a - 1].time < rows[a].time &&
    rows[b - 1].time < rows[b].time;
  let predict,
    metrics = null;
  if (ready) {
    const weights = fit(groups[0]);
    const platt = fit(
      groups[1].map((r) => ({ ...r, x: [1, dot(r.x, weights)] })),
    );
    predict = (x) => sigmoid(dot([1, dot(x, weights)], platt));
    const test = groups[2];
    metrics = {
      test: test.length,
      brier:
        test.reduce((s, r) => s + (predict(r.x) - r.y) ** 2, 0) / test.length,
    };
  }
  const ranked = events
    .filter((e) => !e.feedback?.label)
    .map((e) => {
      const intel = context(e.from, items, +e.observedAt);
      const priority = predict ? predict(vector(e, items)) : null;
      return {
        id: e._id,
        from: e.from,
        to: e.to,
        observedAt: e.observedAt,
        risk: e.assessment?.risk,
        priority,
        intel,
      };
    })
    .sort((a, b) => (b.priority ?? b.risk ?? -1) - (a.priority ?? a.risk ?? -1))
    .slice(0, 20);
  return { reviewed: n, metrics, ranked };
}
