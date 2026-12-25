import { replay } from "../ml/predict.js";
import { policy, capture } from "./sandbox.js";
import Incident from "../../incidents/models/Incident.js";
import Alert from "../../alerts/models/Alert.js";
import { createLog } from "../../logs/services/logService.js";
import {
  emitAlertCreated,
  emitAlertResolved,
  emitIncidentResolved,
  emitIncidentUpdated,
} from "../../../services/realtimeService.js";
import { getIO } from "../../../services/socketService.js";

export function startExercise(plan, email, actor, alertId, startedAt) {
  const analysis = replay(plan.id);
  const rule = policy(plan.id);
  const at = Date.now();
  const x = {
    policy: rule,
    analysis,
    checks: [],
    plan,
    email,
    alertId,
    needsAlert: true,
    startedAt,
    detectedAt: at,
    active: true,
    phase: "Impact",
    revision: 0,
    nextAt: at + 15000,
    recoverAt: at + 60000,
    deadline: at + 120000,
    timeline: [
      { at: startedAt, actor, text: "Exercise launched" },
      {
        at,
        actor: "Lab",
        text: plan.effect + " · " + plan.severity + " severity",
      },
    ],
  };
  capture(x, at);
  return x;
}

function record(x, at, actor, text) {
  x.timeline.push({ at, actor, text });
}
function contain(x, at, actor, strategy) {
  x.containedAt = at;
  x.control = x.plan[strategy];
  x.phase = "Contained";
  x.nextAt = x.recoverAt;
  capture(x, at);
  record(x, at, actor, x.control);
}
function recover(x, at, actor) {
  x.phase = "Recovering";
  x.recoverAt = at;
  x.nextAt = x.deadline;
  capture(x, at);
  record(x, at, actor, "Recovery started");
}
function finish(x, at, actor, phase) {
  x.phase = phase;
  x.active = false;
  x.endedAt = at;
  delete x.nextAt;
  x.closeAlert = true;
  capture(x, at);
  record(x, at, actor, phase + " · " + x.plan.baseline);
}

// Scheduled timestamps survive restarts. Reconcile every elapsed stage in order.
export function advance(x, now) {
  while (x.active && x.nextAt <= now) {
    if (x.phase === "Impact") contain(x, x.nextAt, "Automatic", "standard");
    else if (x.phase === "Contained") recover(x, x.nextAt, "Automatic");
    else if (x.phase === "Recovering")
      finish(x, x.nextAt, "Automatic", "Restored");
    else throw new Error("Invalid exercise phase");
  }
}

export function apply(x, action, actor, now) {
  if (!x.active) return false;
  switch (action) {
    case "acknowledge":
    case "verify":
    case "deny": {
      const verification = ["bruteforce", "suspicious-login"].includes(
        x.plan.id,
      );
      if (x.reply || verification === (action === "acknowledge")) return false;
      x.reply = {
        acknowledge: "Warning acknowledged",
        verify: "Practice identity check confirmed",
        deny: "Unrecognized activity reported",
      }[action];
      record(x, now, actor, x.reply);
      break;
    }
    case "standard":
    case "alternate":
      if (x.phase !== "Impact" && x.phase !== "Contained") return false;
      if (x.manual) return false;
      x.manual = true;
      // More extensive isolation takes longer to restore in this exercise.
      x.recoverAt = Math.min(
        x.recoverAt,
        now + (action === "standard" ? 15000 : 20000),
      );
      x.deadline = Math.min(x.deadline, x.recoverAt + 30000);
      if (x.phase === "Impact") contain(x, now, actor, action);
      else {
        x.control = x.plan[action];
        x.nextAt = x.recoverAt;
        capture(x, now);
        record(x, now, actor, "Confirmed control · " + x.control);
      }
      break;
    case "recover":
      if (x.phase === "Recovering") return false;
      if (x.phase === "Impact") contain(x, now, actor, "standard");
      x.manual = true;
      x.deadline = Math.min(x.deadline, now + 15000);
      recover(x, now, actor);
      break;
    case "resolve":
      x.manual = true;
      if (x.phase === "Impact") contain(x, now, actor, "standard");
      if (x.phase !== "Recovering") recover(x, now, actor);
      finish(x, now, actor, "Restored");
      break;
    case "reset":
    case "stop":
      finish(x, now, actor, action === "stop" ? "Stopped" : "Reset");
      break;
    default:
      return false;
  }
  return true;
}

export function notify(org) {
  getIO()
    ?.to("org:" + org)
    .emit("exercise:changed");
}

// Idempotent repair if the process exits between the case and alert writes.
export async function ensureAlert(item) {
  const {
    organizationId,
    simulationTargetId,
    userId,
    description,
    severity,
    exercise: x,
  } = item;
  const alert = await Alert.findOneAndUpdate(
    { _id: x.alertId, organizationId, isSimulated: true, simulationTargetId },
    {
      $setOnInsert: {
        userId,
        description,
        severity,
        alertType: x.plan.alertType,
        status: "OPEN",
      },
    },
    { upsert: true, returnDocument: "after" },
  );
  const result = await Incident.updateOne(
    { _id: item._id, "exercise.needsAlert": true },
    { $unset: { "exercise.needsAlert": 1 } },
    { timestamps: false },
  );
  if (result.modifiedCount) emitAlertCreated(alert);
  return alert;
}

async function closeLinkedAlert(item) {
  if (item.exercise.needsAlert) await ensureAlert(item);
  const alert = await Alert.findOneAndUpdate(
    {
      _id: item.exercise.alertId,
      organizationId: item.organizationId,
      isSimulated: true,
      simulationTargetId: item.simulationTargetId,
      status: "OPEN",
    },
    { $set: { status: "RESOLVED" } },
    { returnDocument: "after" },
  );
  if (alert) emitAlertResolved(alert);
  await Incident.updateOne(
    { _id: item._id, "exercise.closeAlert": true },
    { $unset: { "exercise.closeAlert": 1 } },
    { timestamps: false },
  );
}

async function save(item, x, user, action) {
  const previous = x.revision++;
  // Reset clears the legacy lab lock but leaves the investigation open for notes.
  const resolved = !x.active && x.phase !== "Reset";
  const updated = await Incident.findOneAndUpdate(
    {
      _id: item._id,
      organizationId: item.organizationId,
      isSimulated: true,
      status: "OPEN",
      "exercise.revision": previous,
    },
    { $set: { exercise: x, ...(resolved ? { status: "RESOLVED" } : {}) } },
    { returnDocument: "after" },
  );
  if (!updated) return null;
  if (resolved) emitIncidentResolved(updated);
  else emitIncidentUpdated(updated);
  notify(item.organizationId);
  if (x.closeAlert) await closeLinkedAlert(updated);
  await createLog({
    organizationId: item.organizationId,
    userId: user?.userId,
    action: "LAB_" + action.toUpperCase(),
    details: String(item._id),
    isSimulated: true,
  });
  return updated;
}

export async function transition(item, action, user, now = Date.now()) {
  const x = item.exercise;
  if (!x?.active) return null;
  const before = x.timeline.length;
  advance(x, now);
  if (action === "timer" || !x.active) {
    if (before === x.timeline.length) return null;
    const saved = await save(item, x, null, x.phase);
    return action === "timer" ? saved : null;
  }
  if (!apply(x, action, user.name, now)) return null;
  return save(item, x, user, action);
}

export async function reconcile(now = Date.now()) {
  const missing = await Incident.find({
    isSimulated: true,
    "exercise.needsAlert": true,
  })
    .limit(100)
    .lean();
  for (const item of missing) await ensureAlert(item);
  const due = await Incident.find({
    isSimulated: true,
    "exercise.active": true,
    "exercise.nextAt": { $lte: now },
  })
    .sort({ "exercise.nextAt": 1 })
    .limit(100)
    .lean();
  for (const item of due) await transition(item, "timer", null, now);
  const pending = await Incident.find({
    isSimulated: true,
    "exercise.closeAlert": true,
  })
    .limit(100)
    .lean();
  for (const item of pending) await closeLinkedAlert(item);
}

export function startClock() {
  let busy = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      await reconcile();
    } catch (e) {
      console.error("Lab timer", e.name);
    } finally {
      busy = false;
    }
  }
  tick();
  setInterval(tick, 1000).unref();
}
