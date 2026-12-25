import { randomInt } from "node:crypto";
import bundle from "./bundle.json" with { type: "json" };
import validation from "./validation.json" with { type: "json" };

const { features, labels, version } = validation;
const totals = () => labels.map(() => 0);
const sum = (a) => a.reduce((s, v) => s + v, 0);
function softmax(logits) {
  const max = Math.max(...logits);
  const e = logits.map((v) => Math.exp(v - max));
  const denom = sum(e);
  return e.map((v) => v / denom);
}
function dense(x, layer) {
  return layer.bias.map((b, i) =>
    x.reduce((s, v, j) => s + v * layer.weights[j][i], b),
  );
}
function pathLength(n) {
  return n <= 2
    ? n - 1
    : 2 * (Math.log(n - 1) + 0.5772156649015329) - (2 * (n - 1)) / n;
}
function traverse(node, x, path = []) {
  while (Array.isArray(node) && node.length === 4) {
    const [i, t, left, right] = node;
    const passed = Math.fround(x[i]) <= t;
    path.push(features[i] + " (z) " + (passed ? "≤ " : "> ") + t.toFixed(4));
    node = passed ? left : right;
  }
  return node;
}
const argmax = (a) => a.indexOf(Math.max(...a));
function infer(raw) {
  const x = raw.map(
    (v, i) => (Math.log1p(v) - bundle.mean[i]) / bundle.scale[i],
  );
  const outputs = [];
  let anomaly;
  for (const [name, m] of Object.entries(bundle.models)) {
    let scores, detail;
    if (name === "Decision tree") {
      const path = [];
      scores = traverse(m.root, x, path);
      detail = path.join(" → ");
    } else if (name === "Random forest") {
      const leaves = m.trees.map((tree) => traverse(tree, x));
      const votes = totals();
      for (const leaf of leaves) votes[argmax(leaf)]++;
      scores = totals().map(
        (_, i) => sum(leaves.map((v) => v[i])) / leaves.length,
      );
      detail =
        "Mean leaf scores across " +
        leaves.length +
        " trees · winning votes in class order: " +
        votes.join(" / ");
    } else if (name === "XGBoost") {
      const logits = totals();
      m.trees.forEach((tree, index) => {
        let i = 0;
        while (tree.left_children[i] >= 0) {
          i =
            Math.fround(x[tree.split_indices[i]]) <
            Math.fround(tree.split_conditions[i])
              ? tree.left_children[i]
              : tree.right_children[i];
        }
        logits[index % labels.length] += tree.split_conditions[i];
      });
      scores = softmax(logits);
      detail =
        "Softmax of summed tree margins · " +
        logits.map((v) => v.toFixed(3)).join(" / ");
    } else if (name === "Logistic regression") {
      const logits = dense(x, m);
      scores = softmax(logits);
      detail =
        "Softmax of bias + Σ(weight × z) · " +
        logits.map((v) => v.toFixed(3)).join(" / ");
    } else if (name === "Neural network") {
      const h = dense(x, m.layers[0]).map((v) => Math.max(0, v));
      scores = softmax(dense(h, m.layers[1]));
      detail =
        "12 inputs → " +
        h.filter(Boolean).length +
        " of 20 ReLU units active → softmax";
    } else if (name === "KNN") {
      const distances = m.points.map((row, i) => ({
        i,
        d: sum(row.map((v, j) => (x[j] - v) ** 2)),
      }));
      const near = distances.sort((a, b) => a.d - b.d).slice(0, 5);
      scores = totals();
      for (const v of near) scores[m.labels[v.i]] += 1 / 5;
      detail =
        "Five nearest flows · " +
        near
          .map(
            (v) =>
              labels[m.labels[v.i]] + " (" + Math.sqrt(v.d).toFixed(3) + ")",
          )
          .join(", ");
    } else if (name === "Isolation forest") {
      const lengths = m.trees.map((tree) => {
        const path = [];
        const count = traverse(tree, x, path);
        return path.length + pathLength(count);
      });
      const length = sum(lengths) / lengths.length;
      anomaly = {
        name,
        length,
        normalizer: pathLength(128),
        score: 2 ** (-length / pathLength(128)),
      };
      continue;
    } else throw new Error("Unsupported model");
    outputs.push({ name, scores, detail });
  }
  const scores = totals().map(
    (_, i) => sum(outputs.map((v) => v.scores[i])) / outputs.length,
  );
  return {
    version,
    features,
    labels,
    raw,
    z: x,
    outputs,
    anomaly,
    scores,
    winner: argmax(scores),
  };
}

export function predict(raw) {
  if (
    !Array.isArray(raw) ||
    raw.length !== features.length ||
    raw.some((v) => !Number.isFinite(v) || v < 0 || v > 1e15)
  )
    return null;
  const result = infer(raw);
  const k = result.winner;
  result.baseline = bundle.baseline;
  result.effects = raw.map((_, i) => {
    const copy = raw.slice();
    copy[i] = bundle.baseline[i];
    return result.scores[k] - infer(copy).scores[k];
  });
  return result;
}

export function replay(id) {
  // Select a held-out observation by ground truth, never by prediction success.
  const expected = {
    bruteforce: 1,
    ddos: 2,
    "port-scan": 3,
    "sql-injection": 4,
  }[id];
  if (expected === undefined) return null;
  const bank = bundle.examples[expected];
  const index = randomInt(bank.length);
  return { ...predict(bank[index]), expected, index };
}
export function validationReport(req, res) {
  res.json({
    ...validation,
    example: bundle.examples[0][0],
    mean: bundle.mean,
    scale: bundle.scale,
  });
}
export function classify(req, res) {
  const raw = req.body;
  if (
    !raw ||
    Object.keys(raw).length !== features.length ||
    !features.every((k) => Object.hasOwn(raw, k))
  )
    return res
      .status(400)
      .json({ message: "Provide exactly the 12 named numeric flow features." });
  const result = predict(features.map((k) => raw[k]));
  if (!result)
    return res
      .status(400)
      .json({ message: "Features must be numbers from 0 to 10¹⁵." });
  res.json(result);
}
