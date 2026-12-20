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
  },
  { timestamps: true },
);
schema.index({ organizationId: 1, fingerprint: 1 }, { unique: true });
schema.index({ organizationId: 1, observedAt: -1 });
const Event = mongoose.model("SensorEvent", schema);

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
    fingerprint: createHash("sha256")
      .update(JSON.stringify(record))
      .digest("hex"),
  };
}

const router = express.Router();
router.get("/", async (req, res) => {
  const events = await Event.find({ organizationId: req.user.organizationId })
    .sort({ observedAt: -1 })
    .limit(100);
  res.json({ events });
});
router.post("/", roles("admin", "analyst"), async (req, res) => {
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
  for (const record of records) {
    try {
      await Event.create({ ...record, organizationId });
    } catch (error) {
      if (error.code === 11000) continue;
      throw error;
    }
    imported++;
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
          incidentType: "SENSOR_ALERT",
          severity: record.severity,
          description,
          responseAction: "Manual review required",
        });
    }
    await createLog({
      ...scope,
      action: "SENSOR_IMPORT",
      details: record.source + " · " + record.description,
    });
  }
  res.json({ imported, duplicates: rows.length - imported });
});
export default router;
