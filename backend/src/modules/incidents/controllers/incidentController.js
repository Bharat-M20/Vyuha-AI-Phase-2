import { transition } from "../../simulation/services/exercises.js";
import User from "../../auth/models/User.js";
import { emitIncidentUpdated } from "../../../services/realtimeService.js";
import Incident from "../models/Incident.js";
import { emitIncidentResolved } from "../../../services/realtimeService.js";
import { createLog } from "../../logs/services/logService.js";

export async function getAllIncidents(req, res) {
  const incidents = await Incident.find({
    organizationId: req.user.organizationId,
  }).sort({ createdAt: -1 });
  res.json({ success: true, incidents });
}

export async function resolveIncident(req, res) {
  const { organizationId, userId } = req.user;
  const query = { organizationId, _id: req.params.id };
  const run = await Incident.findOne({
    ...query,
    isSimulated: true,
    "exercise.active": true,
  }).lean();
  if (run) {
    const incident = await transition(run, "resolve", req.user);
    if (!incident)
      return res
        .status(409)
        .json({ message: "Exercise changed. Refresh and retry." });
    return res.json({ success: true, incident });
  }
  const incident = await Incident.findOneAndUpdate(
    { ...query, status: "OPEN", "exercise.active": { $ne: true } },
    { $set: { status: "RESOLVED" } },
    { returnDocument: "after" },
  );
  if (!incident) {
    const exists = await Incident.exists(query);
    return res.status(exists ? 409 : 404).json({
      success: false,
      message: exists ? "Already resolved" : "Not found",
    });
  }
  emitIncidentResolved(incident);
  await createLog({
    organizationId,
    userId,
    action: "INCIDENT_RESOLVED",
    details: incident.id,
    isSimulated: incident.isSimulated,
  });
  res.json({ success: true, incident });
}

export async function collaborate(req, res) {
  const { organizationId, userId, name } = req.user;
  const query = { _id: req.params.id, organizationId, status: "OPEN" };
  const { assigneeId, note, version } = req.body || {};
  let change, action;
  if (typeof note === "string" && note.trim() && note.length <= 2000) {
    // Append atomically so simultaneous contributions are both kept.
    query["notes.99"] = { $exists: false };
    change = {
      $push: { notes: { author: name, authorId: userId, body: note.trim() } },
    };
    action = "NOTE_ADDED";
  } else if (
    Number.isInteger(version) &&
    (assigneeId === null || typeof assigneeId === "string")
  ) {
    if (
      assigneeId !== null &&
      !(await User.exists({
        _id: assigneeId,
        organizationId,
        status: "active",
        role: { $in: ["analyst", "admin"] },
      }))
    )
      return res.status(400).json({ message: "Choose an active investigator" });
    query.__v = version;
    change = { $set: { assigneeId } };
    action = "ASSIGNMENT_CHANGED";
  } else return res.status(400).json({ message: "Invalid assignment or note" });
  const incident = await Incident.findOneAndUpdate(
    query,
    { ...change, $inc: { __v: 1 } },
    { returnDocument: "after" },
  );
  if (!incident)
    return res.status(409).json({
      message:
        "Incident unavailable, changed or at the note limit. Refresh and retry.",
    });
  emitIncidentUpdated(incident);
  await createLog({
    organizationId,
    userId,
    action,
    details: incident.id,
    isSimulated: incident.isSimulated,
  });
  res.json({ incident });
}
