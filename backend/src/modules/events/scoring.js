import { readFileSync } from "node:fs";

const features = ["dur", "spkts", "dpkts", "sbytes", "dbytes", "udp"];
const severityFloor = { HIGH: 90, MEDIUM: 60, LOW: 30 };

function validTree(tree) {
  if (!tree?.nodes?.length || !tree.labels?.length) return false;
  return tree.nodes.every((node, i) => {
    if (node.scores) {
      return (
        node.scores.length === tree.labels.length &&
        node.scores.every((value) => Number.isFinite(value) && value >= 0) &&
        Math.abs(node.scores.reduce((a, b) => a + b, 0) - 1) < 1e-6
      );
    }
    return (
      Number.isInteger(node.feature) &&
      node.feature >= 0 &&
      node.feature < features.length &&
      Number.isFinite(node.threshold) &&
      [node.left, node.right].every(
        (index) =>
          Number.isInteger(index) && index > i && index < tree.nodes.length,
      )
    );
  });
}

function validMetrics(metrics) {
  const { tp, fp, tn, fn } = metrics?.review ?? {};
  if (
    ![tp, fp, tn, fn].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    tp + fn === 0 ||
    tn + fp === 0 ||
    tp + fp + tn + fn !== metrics.testRows
  )
    return false;
  const labels = Object.keys(metrics.weighted?.recall ?? {});
  const rate = (value) => Number.isFinite(value) && value >= 0 && value <= 1;
  return (
    labels.length > 0 &&
    [metrics.weighted, metrics.baseline].every(
      (report) =>
        rate(report?.macroF1) &&
        labels.every((label) => rate(report.recall?.[label])),
    )
  );
}

export function loadModel(version) {
  if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(version))
    throw new Error("Invalid flow model version");
  const model = JSON.parse(
    readFileSync(
      new URL("./models/" + version + ".json", import.meta.url),
      "utf8",
    ),
  );
  if (
    model.format !== 1 ||
    typeof model.dataset !== "string" ||
    !validMetrics(model.metrics) ||
    !model.families?.labels?.every((label) => typeof label === "string") ||
    model.version !== version ||
    JSON.stringify(model.features) !== JSON.stringify(features) ||
    JSON.stringify(model.detector?.labels) !== "[0,1]" ||
    !validTree(model.detector) ||
    !validTree(model.families) ||
    !Number.isFinite(model.reviewThreshold) ||
    model.reviewThreshold < 0.5 ||
    model.reviewThreshold > 1
  )
    throw new Error("Unsupported flow model");
  return model;
}

const requested = process.env.FLOW_MODEL_VERSION || "flow-v1";
let active;
try {
  active = loadModel(requested);
} catch {
  console.error(
    "Cannot load selected flow model. Sensor imports will continue without ML scores.",
  );
}

export const modelInfo = active
  ? {
      version: active.version,
      dataset: active.dataset,
      reviewThreshold: active.reviewThreshold,
      metrics: active.metrics,
    }
  : null;

function predict(tree, values) {
  let node = tree.nodes[0];
  while (!node.scores) {
    node =
      tree.nodes[
        Math.fround(values[node.feature]) <= node.threshold
          ? node.left
          : node.right
      ];
  }
  return node.scores;
}

function measuredFlow(raw, source) {
  const zeek = source === "Zeek";
  const protocol = typeof raw.proto === "string" && raw.proto.toLowerCase();
  if (!["tcp", "udp"].includes(protocol))
    return { reason: "TCP or UDP protocol required" };
  const flow = raw.flow;
  const seconds = zeek
    ? raw.duration
    : typeof flow?.start === "string"
      ? (Date.parse(raw.timestamp) - Date.parse(flow.start)) / 1000
      : flow?.age;
  const counts = zeek
    ? [raw.orig_pkts, raw.resp_pkts, raw.orig_ip_bytes, raw.resp_ip_bytes]
    : [
        flow?.pkts_toserver,
        flow?.pkts_toclient,
        flow?.bytes_toserver,
        flow?.bytes_toclient,
      ];
  if (
    !Number.isFinite(seconds) ||
    seconds < 0 ||
    !Number.isFinite(Math.fround(seconds))
  )
    return { reason: "Missing or invalid flow duration" };
  if (
    !counts.every((n) => Number.isSafeInteger(n) && n >= 0) ||
    counts[0] === 0
  )
    return { reason: "Missing or invalid directional packet or byte counts" };
  return { values: [seconds, ...counts, Number(protocol === "udp")] };
}

export function assess(raw, record, model = active) {
  const floor = severityFloor[record.severity] ?? 0;
  const { values, reason } = measuredFlow(raw, record.source);
  if (!model || reason)
    return {
      reason: model ? reason : "Flow model unavailable",
      risk: floor || null,
      review: false,
    };
  const score = predict(model.detector, values)[1];
  const family = predict(model.families, values);
  const label =
    score >= 0.5
      ? model.families.labels[family.indexOf(Math.max(...family))]
      : "Normal";
  return {
    version: model.version,
    score,
    label,
    review: score >= model.reviewThreshold,
    risk: Math.max(floor, Math.round(100 * score)),
    values,
  };
}

// Exact six-player interventional Shapley values, averaged over fixed synthetic
// reference flows. Only the historical model that actually scored this event is used.
export function explainFlow(assessment) {
  if (!assessment?.values || !assessment.version) return null;
  let model;
  try {
    model =
      assessment.version === active?.version
        ? active
        : loadModel(assessment.version);
  } catch {
    return null;
  }
  const x = assessment.values;
  const references = [
    [0.2, 4, 4, 360, 800, 0],
    [1, 8, 6, 680, 1200, 0],
    [0.03, 1, 1, 80, 160, 1],
    [2, 16, 15, 2000, 6000, 0],
  ];
  const coalition = Array.from({ length: 64 }, (_, mask) =>
    references.reduce((sum, r) => {
      const row = x.map((v, i) => (mask & (1 << i) ? v : r[i]));
      return sum + predict(model.detector, row)[1] / references.length;
    }, 0),
  );
  const effects = features
    .map((name, i) => {
      let delta = 0;
      for (let mask = 0; mask < 64; mask++) {
        const bit = 1 << i;
        if (mask & bit) continue;
        const size = mask.toString(2).split("1").length - 1;
        delta +=
          (coalition[mask | bit] - coalition[mask]) /
          (6 * [1, 5, 10, 10, 5, 1][size]);
      }
      return { name, delta };
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  if (Math.abs(coalition[63] - assessment.score) > 1e-6) return null;
  return { base: coalition[0], score: coalition[63], effects };
}
