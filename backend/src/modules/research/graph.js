import { readFileSync } from "node:fs";
export const artifact = (name) =>
  JSON.parse(
    readFileSync(new URL("./" + name + ".json", import.meta.url), "utf8"),
  );
export const graph = artifact("graph");
export const policy = artifact("policy");
const relu = (x) => Math.max(0, x);
const dot = (w, x) => w.reduce((sum, v, i) => sum + v * x[i], 0);
const dense = (rows, x, b) => rows.map((w, j) => dot(w, x) + (b?.[j] ?? 0));

export function decide({ context, uncertainty, load }) {
  if (
    ![0, 1, 2].includes(context) ||
    ![uncertainty, load].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
  )
    return null;
  let x = [0, 1, 2]
    .map((i) => Number(i === context))
    .concat([uncertainty, load]);
  policy.layers.forEach(({ w, b }, i) => {
    x = dense(w, x, b);
    if (i + 1 < policy.layers.length) x = x.map(relu);
  });
  return { choice: policy.actions[x.indexOf(Math.max(...x))], values: x };
}

// Reproduce the exported PyG SAGEConv mean, root projection and learned readout.
export function scores(nodes, edges) {
  const idx = new Map(nodes.map((n, i) => [n.id, i]));
  const incoming = nodes.map(() => []);
  const features = nodes.map((n) => {
    const row = Array(graph.features.length).fill(0);
    row[graph.types.indexOf(n.type)] = 1;
    row[7] = n.intel ?? 0;
    return row;
  });
  const now = edges.at(-1)?.at;
  edges.forEach((e, i) => {
    const u = idx.get(e.source),
      v = idx.get(e.target);
    const row = features[v];
    incoming[v].push(u);
    row[8] += 0.1;
    features[u][9] += 0.1;
    row[10] = Math.max(row[10], e.risk);
    row[11] = Math.max(row[11], e.risk * Math.exp((e.at - now) / 300));
    row[12] = Number(i === edges.length - 1);
    row[13 + graph.kinds.indexOf(e.kind)] = 1;
  });
  const w = graph.weights;
  const logits = features.map((row, v) => {
    const mean = row.map(
      (_, j) =>
        incoming[v].reduce((s, u) => s + features[u][j], 0) /
        (incoming[v].length || 1),
    );
    const left = dense(w["conv.lin_l.weight"], mean, w["conv.lin_l.bias"]);
    const right = dense(w["conv.lin_r.weight"], row);
    const hidden = left.map((z, j) => relu(z + right[j]));
    return (
      dense(w["readout.weight"], hidden, w["readout.bias"])[0] /
      graph.models["Temporal GraphSAGE"].temperature
    );
  });
  const exp = logits.map((z) => Math.exp(z - Math.max(...logits)));
  return exp.map((v) => v / exp.reduce((s, a) => s + a, 0));
}

// Only consider previously observed, time-ordered connections. No reachability assumption.
function chain(edges, id) {
  const path = [];
  for (let j = edges.length - 1; j >= 0 && path.length < 3; j--) {
    if (edges[j].target === id) {
      path.unshift(j);
      id = edges[j].source;
    }
  }
  return path;
}

export function forecast({ nodes, edges }, lab = false) {
  const enough = edges.length >= 5 && nodes.length >= 3;
  const p = enough ? scores(nodes, edges) : [];
  const ranked = p
    .map((score, index) => ({
      score,
      index,
      id: nodes[index].id,
      path: chain(edges, nodes[index].id),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const top = ranked[0];
  const entropy = enough
    ? -p.reduce((s, a) => s + a * Math.log(Math.max(a, 1e-20)), 0) /
      Math.log(p.length)
    : null;
  const reason = !enough
    ? "At least five observations and three entities are required."
    : !lab
      ? "Imported telemetry is outside the synthetic calibration set. Rankings are exploratory."
      : top.score < 0.4 || entropy > 0.8
        ? "Insufficient concentration in the model scores."
        : null;
  const effects = top
    ? edges
        .map((e, i) => {
          const without = scores(
            nodes,
            edges.filter((_, j) => j !== i),
          )[top.index];
          return { edge: i, delta: top.score - without, without };
        })
        .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
        .slice(0, 3)
    : [];
  return { nodes, edges, ranked, entropy, abstain: !!reason, reason, effects };
}

// Share only typed topology, relative time and numerical evidence with the optional local worker.
export async function enrich(result) {
  const url = process.env.RESEARCH_EXPLAINER_URL;
  if (!url || !result.ranked.length) return result;
  const { nodes, edges, ranked } = result;
  const ids = new Map(nodes.map((node, i) => [node.id, i]));
  const window = {
    nodes: nodes.map(({ type, intel }) => ({ type, intel: intel ?? 0 })),
    edges: edges.map(({ source, target, kind, at, risk }) => ({
      source: ids.get(source),
      target: ids.get(target),
      kind,
      at: at - edges[0].at,
      risk,
    })),
  };
  try {
    const response = await fetch(new URL("/explain", url), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(window),
      redirect: "error",
      signal: AbortSignal.timeout(3500),
    });
    if (response.ok) {
      const report = await response.json();
      const expected = scores(nodes, edges);
      if (
        report.scores.length === expected.length &&
        expected.every(
          (score, i) => Math.abs(score - report.scores[i]) < 1e-5,
        ) &&
        report.scores.indexOf(Math.max(...report.scores)) === ranked[0].index &&
        report.edges.length === 3 &&
        report.edges.every((i) => Number.isInteger(i) && edges[i]) &&
        report.features.every((f) => graph.features.includes(f)) &&
        ["fidelity", "consistency", "stability", "sparsity"].every((k) =>
          Number.isFinite(report[k]),
        )
      ) {
        return { ...result, explanation: report };
      }
    }
  } catch {
    // The independent sensitivity calculation remains available.
  }
  return { ...result, maskUnavailable: true };
}
