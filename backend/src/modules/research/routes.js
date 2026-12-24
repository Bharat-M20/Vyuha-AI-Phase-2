import express from "express";
import mongoose from "mongoose";
import { isIP } from "node:net";

import auth from "../../middleware/authMiddleware.js";
import roles from "../../middleware/roleMiddleware.js";
import { Event } from "../events/events.js";
import { explainFlow } from "../events/scoring.js";
import { createLog } from "../logs/services/logService.js";
import { artifact, forecast, graph, policy, decide, enrich } from "./graph.js";
import {
  Indicator,
  parseBundle,
  bundleFor,
  priorities,
  context,
} from "./intel.js";

const schema = new mongoose.Schema({
  organizationId: mongoose.ObjectId,
  isolated: Boolean,
  at: Number,
  source: String,
  target: String,
  sourceType: String,
  targetType: String,
  kind: String,
  risk: Number,
});
schema.index({ organizationId: 1, isolated: 1, at: -1 });
const Observation = mongoose.model("ResearchObservation", schema);
const router = express.Router();
router.use(auth, roles("admin", "analyst"));

export function parseObservation(row) {
  if (!row || typeof row !== "object") return null;
  if (
    [
      "cowrie.session.connect",
      "cowrie.login.failed",
      "cowrie.login.success",
      "cowrie.session.closed",
    ].includes(row.eventid)
  ) {
    if (!isIP(row.src_ip) || typeof row.timestamp !== "string") return null;
    row = {
      source: row.src_ip,
      target: "Cowrie lab",
      sourceType: "ip",
      targetType: "service",
      kind: "decoy",
      risk: row.eventid === "cowrie.login.success" ? 1 : 0.6,
      at: Date.parse(row.timestamp) / 1000,
    };
  }
  const { source, target, sourceType, targetType, kind, risk, at } = row;
  if (
    ![source, target].every(
      (id) => typeof id === "string" && id.trim() && id.length <= 80,
    ) ||
    ![sourceType, targetType].every((t) => graph.types.includes(t)) ||
    !graph.kinds.includes(kind) ||
    !Number.isFinite(at) ||
    at <= 0 ||
    at > Date.now() / 1000 + 300 ||
    !Number.isFinite(risk) ||
    risk < 0 ||
    risk > 1
  )
    return null;
  return { source, target, sourceType, targetType, kind, risk, at };
}

router.post("/observations", async (req, res) => {
  const rows = Array.isArray(req.body) ? req.body.map(parseObservation) : [];
  if (rows.length < 1 || rows.length > 200 || rows.includes(null))
    return res.status(400).json({
      message: "Expected 1–200 typed observations or supported Cowrie events.",
    });
  const { organizationId, userId } = req.user;
  const isolated = req.query.source === "isolated";
  if (!isolated && rows.some((row) => row.kind === "decoy"))
    return res
      .status(400)
      .json({ message: "Import decoy records in Isolated observations." });
  await Observation.insertMany(
    rows.map((row) => ({ ...row, organizationId, isolated })),
  );
  await createLog({
    organizationId,
    userId,
    action: "RESEARCH_IMPORT",
    details:
      rows.length +
      (isolated ? " isolated observations" : " team observations"),
  });
  res.status(201).json({ count: rows.length });
});

function makeGraph(events, extra, items) {
  const nodes = new Map(),
    edges = [];
  function node(id, type, at) {
    const key = type + "/" + id;
    const intel =
      type === "ip" ? Math.max(0, context(id, items, at * 1000).signal) : 0;
    nodes.set(key, { id: key, label: id, type, intel });
    return key;
  }
  const observations = events
    .flatMap((e) => {
      const at = e.observedAt.getTime() / 1000,
        risk = (e.assessment?.risk ?? 0) / 100;
      const list = [
        {
          at,
          risk,
          source: e.from,
          target: e.to,
          sourceType: "ip",
          targetType: "ip",
          kind: "connects",
        },
      ];
      if (e.port)
        list.push({
          at,
          risk,
          source: e.to,
          target: e.to + " · " + e.port,
          sourceType: "ip",
          targetType: "service",
          kind: "serves",
        });
      return list;
    })
    .concat(extra)
    .sort((a, b) => a.at - b.at)
    .slice(-60);
  for (const e of observations) {
    const { kind, risk, at } = e;
    edges.push({
      source: node(e.source, e.sourceType, at),
      target: node(e.target, e.targetType, at),
      kind,
      at,
      risk,
    });
  }
  return { nodes: [...nodes.values()], edges };
}

router.get("/graph", async (req, res) => {
  if (req.query.source === "lab") {
    const { example, explanation } = graph;
    const count =
      req.query.count === undefined
        ? example.edges.length
        : Number(req.query.count);
    if (!Number.isInteger(count) || count < 1 || count > example.edges.length)
      return res.sendStatus(400);
    return res.json({
      ...forecast(
        { nodes: example.nodes, edges: example.edges.slice(0, count) },
        true,
      ),
      total: example.edges.length,
      lab: true,
      ...(count === example.edges.length
        ? { explanation, actual: example.nextTarget }
        : {}),
    });
  }
  const { organizationId } = req.user;
  if (req.query.source === "isolated") {
    const rows = await Observation.find({
      organizationId,
      isolated: true,
      at: { $lte: Date.now() / 1000 },
    })
      .sort({ at: -1, _id: -1 })
      .limit(60)
      .lean();
    return res.json({
      ...(await enrich(forecast(makeGraph([], rows.reverse(), [])))),
      lab: false,
      isolated: true,
    });
  }
  const selected = req.query.event;
  if (selected && !mongoose.isObjectIdOrHexString(selected))
    return res.sendStatus(400);
  const anchor = selected
    ? await Event.findOne({ organizationId, _id: selected }).lean()
    : null;
  if (selected && !anchor)
    return res.status(404).json({ message: "No matching event" });
  const at = anchor?.observedAt ?? new Date();
  const filter = anchor
    ? {
        organizationId,
        $or: [
          { observedAt: { $lt: at } },
          { observedAt: at, _id: { $lte: anchor._id } },
        ],
      }
    : { organizationId, observedAt: { $lte: at } };
  const [events, extra, feed] = await Promise.all([
    Event.find(filter).sort({ observedAt: -1, _id: -1 }).limit(60).lean(),
    Observation.find({
      organizationId,
      isolated: false,
      at: { $lte: +at / 1000 },
    })
      .sort({ at: -1 })
      .limit(60)
      .lean(),
    Indicator.findOne({ organizationId }).lean(),
  ]);
  const focus = anchor || events[0];
  const result = forecast(
    makeGraph(events.reverse(), extra, feed?.items ?? []),
  );
  res.json({
    ...(await enrich(result)),
    lab: false,
    focus: focus
      ? {
          id: focus._id,
          description: focus.description,
          at: focus.observedAt,
          flow: explainFlow(focus.assessment),
          findings: focus.assessment?.findings ?? [],
        }
      : null,
  });
});

router.get("/results", (_req, res) => {
  res.json({
    models: { ...graph.models, "Temporal memory": artifact("memory") },
    split: graph.split,
    source: graph.source,
    detection: artifact("detection"),
    decoys: {
      actions: policy.actions,
      metrics: policy.metrics,
      weights: policy.weights,
      episodes: policy.episodes,
    },
  });
});
router.post("/decoy", (req, res) => {
  const result = decide(req.body ?? {});
  return result
    ? res.json(result)
    : res.status(400).json({ message: "Invalid simulated state" });
});
router.get("/intelligence", async (req, res) => {
  const { organizationId } = req.user;
  const [intel, events] = await Promise.all([
    Indicator.findOne({ organizationId }).lean(),
    Event.find({ organizationId }).sort({ observedAt: -1 }).limit(500).lean(),
  ]);
  const items = intel?.items ?? [];
  res.json({ items, ...priorities(events, items) });
});
router.get("/bundle", async (req, res) => {
  const row = await Indicator.findOne({
    organizationId: req.user.organizationId,
  }).lean();
  res.attachment("indicators.json").json(bundleFor(row?.items ?? []));
});
router.put("/intelligence", roles("admin"), async (req, res) => {
  const items = parseBundle(req.body);
  if (!items?.length)
    return res.status(400).json({
      message: "No supported IP indicators. Check format and verdict labels.",
    });
  const { organizationId, userId } = req.user;
  await Indicator.updateOne(
    { organizationId },
    { $set: { items } },
    { upsert: true },
  );
  await createLog({
    organizationId,
    userId,
    action: "INDICATORS_UPDATED",
    details: items.length + " IP indicators",
  });
  res.json({
    count: items.length,
    skipped: req.body.objects.length - items.length,
  });
});
export default router;
