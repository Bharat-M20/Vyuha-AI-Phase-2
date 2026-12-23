import { analyze, sensorContext } from "./detection.js";
import { collectorRoutes } from "./collector.js";
import { feedbackRoutes, labels } from "./feedback.js";
import { assess, modelInfo } from "./scoring.js";
import assessmentSchema from "./assessmentSchema.js";
import Incident from "../incidents/models/Incident.js";
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import express from "express";
import mongoose from "mongoose";
import roles from "../../middleware/roleMiddleware.js";
import { createLog } from "../logs/services/logService.js";
import { createAlert } from "../alerts/services/alertService.js";
import { createIncident } from "../incidents/services/incidentService.js";

const schema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.ObjectId, required: true },
    fingerprint: { type: String, required: true },
    source: String,
    observedAt: Date,
    from: String,
    to: String,
    description: String,
    severity: String,
    port: Number,
    streamed: Boolean,
    feedback: {
      type: new mongoose.Schema(
        { label: String, by: String, at: Date },
        { _id: false },
      ),
      default: undefined,
    },
    assessment: assessmentSchema,
  },
  { timestamps: true },
);
schema.index({ organizationId: 1, fingerprint: 1 }, { unique: true });
schema.index({ organizationId: 1, observedAt: -1 });
schema.index({ organizationId: 1, from: 1, observedAt: -1 });
export const Event = mongoose.model("SensorEvent", schema);

function normalize(raw) {
  if (!raw || typeof raw !== "object") return null;
  let record;
  if (
    raw.event_type === "alert" &&
    typeof raw.alert?.signature === "string" &&
    typeof raw.timestamp === "string" &&
    [1, 2, 3].includes(raw.alert.severity)
  ) {
    record = {
      source: "Suricata",
      observedAt: new Date(raw.timestamp),
      from: raw.src_ip,
      to: raw.dest_ip,
      description: raw.alert.signature.trim().slice(0, 256),
      severity: ["", "HIGH", "MEDIUM", "LOW"][raw.alert.severity],
    };
  } else if (
    typeof raw.ts === "number" &&
    typeof raw.uid === "string" &&
    raw.uid.length <= 100 &&
    raw.uid
  ) {
    record = {
      source: "Zeek",
      observedAt: new Date(raw.ts * 1000),
      from: raw["id.orig_h"],
      to: raw["id.resp_h"],
      description: "Connection " + raw.uid,
    };
  }
  if (
    !record ||
    !record.description ||
    !Number.isFinite(record.observedAt.getTime()) ||
    !isIP(record.from) ||
    !isIP(record.to)
  )
    return null;
  return {
    ...record,
    ...sensorContext(raw, record.source),
    assessment: assess(raw, record),
    fingerprint: createHash("sha256")
      .update(JSON.stringify(record))
      .digest("hex"),
  };
}

const router = express.Router();
collectorRoutes(router);
feedbackRoutes(router, Event);
router.get("/", async (req, res) => {
  const events = await Event.find({ organizationId: req.user.organizationId })
    .sort({ observedAt: -1 })
    .limit(100)
    .lean();
  const linked = await Incident.find({
    organizationId: req.user.organizationId,
    sensorEventId: { $in: events.map((event) => event._id) },
  })
    .select("sensorEventId status")
    .lean();
  const statuses = new Map(
    linked.map((item) => [String(item.sensorEventId), item.status]),
  );
  res.json({
    events: events.map((event) => ({
      ...event,
      incidentStatus: statuses.get(String(event._id)),
    })),
    model: modelInfo,
    labels,
  });
});

router.post("/:id/incident", roles("admin", "analyst"), async (req, res) => {
  const { organizationId, userId } = req.user;
  const event = await Event.findOne({ organizationId, _id: req.params.id });
  if (!event)
    return res.status(404).json({ message: "Sensor event not found" });
  if (
    !event.assessment?.review ||
    event.feedback?.label === "Normal" ||
    event.severity === "HIGH"
  )
    return res
      .status(409)
      .json({ message: "This event is not awaiting review" });
  let incident;
  try {
    incident = await createIncident({
      organizationId,
      userId,
      sensorEventId: event._id,
      assessment: event.assessment.toObject(),
      incidentType: "FLOW_REVIEW",
      severity: "HIGH",
      description: event.description + " · " + event.from + " → " + event.to,
      responseAction: "Investigator requested review",
    });
  } catch (error) {
    if (error.code === 11000)
      return res.status(409).json({ message: "Incident already created" });
    throw error;
  }
  await createLog({
    organizationId,
    userId,
    action: "FLOW_REVIEW",
    details: incident.id,
  });
  res.status(201).json({ incident });
});
export async function ingest(req, res) {
  const { organizationId, userId } = req.user;
  const rows = Array.isArray(req.body) ? req.body : [req.body];
  if (!rows.length || rows.length > 100)
    return res.status(400).json({ message: "Send 1 to 100 records" });
  const records = rows.map(normalize);
  if (records.includes(null))
    return res
      .status(400)
      .json({ message: "Invalid Zeek connection or Suricata EVE alert" });
  let imported = 0;
  let scored = 0;
  let flagged = 0;
  records.sort((a, b) => a.observedAt - b.observedAt);
  for (const record of records) {
    const previous = await Event.find({
      organizationId,
      from: record.from,
      observedAt: {
        $gte: new Date(record.observedAt.getTime() - 7 * 86400000),
        $lte: record.observedAt,
      },
    })
      .sort({ observedAt: -1, _id: -1 })
      .limit(200)
      .select("observedAt source to port severity assessment.values")
      .lean();
    analyze(record, previous);
    let event;
    try {
      event = await Event.create({
        ...record,
        organizationId,
        streamed: !!req.collector,
      });
    } catch (error) {
      if (error.code === 11000) continue;
      throw error;
    }
    imported++;
    if (record.assessment.version) scored++;
    if (record.assessment.review) flagged++;
    const scope = { organizationId, userId };
    if (record.severity) {
      const description =
        record.description + " · " + record.from + " → " + record.to;
      await createAlert({
        ...scope,
        alertType: "SURICATA_ALERT",
        severity: record.severity,
        description,
      });
      if (record.severity === "HIGH")
        await createIncident({
          ...scope,
          sensorEventId: event._id,
          assessment: record.assessment,
          incidentType: "SENSOR_ALERT",
          severity: record.severity,
          description,
          responseAction: "Manual review required",
        });
    }
    await createLog({
      ...scope,
      action: "SENSOR_IMPORT",
      details:
        (req.collector ? "Stream · " : "") +
        record.source +
        " · " +
        record.description,
    });
  }
  res.json({ imported, scored, flagged, duplicates: rows.length - imported });
}
router.post("/", roles("admin", "analyst"), ingest);
export default router;
