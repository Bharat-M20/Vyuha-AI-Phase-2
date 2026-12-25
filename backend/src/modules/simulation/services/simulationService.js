import mongoose from "mongoose";
import Organization from "../../auth/models/Organization.js";
import User from "../../auth/models/User.js";
import ActivityLog from "../../logs/models/ActivityLog.js";
import Incident from "../../incidents/models/Incident.js";
import { startExercise, notify, transition, ensureAlert } from "./exercises.js";
import { createIncident } from "../../incidents/services/incidentService.js";
import { createLog } from "../../logs/services/logService.js";

// Preserve the original demo target id and any existing demo lock.
function demo(organizationId) {
  return {
    _id: organizationId,
    name: "Demo account",
    email: "lab@example.invalid",
    role: "test",
  };
}

function withLabState(member, org, current = false) {
  const locked =
    member.role === "test"
      ? org.labLocked
      : org.labLockedMemberIds?.some((id) => id.equals(member._id));
  return {
    ...member,
    status: current || locked ? "locked" : "active",
    failedLoginAttempts: current || locked ? 5 : 0,
  };
}

const labFields = "labLocked labLockedMemberIds";
const memberFields = "name email role";

export async function loadLab(organizationId) {
  const [org, members, history, locks] = await Promise.all([
    Organization.findById(organizationId).select(labFields).lean(),
    User.find({ organizationId })
      .select(memberFields)
      .sort({ name: 1, email: 1 })
      .lean(),
    ActivityLog.find({
      organizationId,
      isSimulated: true,
      simulationTargetId: { $exists: true },
    })
      .select("createdAt action details simulationTargetId")
      .sort({ createdAt: -1, _id: -1 })
      .limit(15)
      .lean(),
    Incident.distinct("simulationTargetId", {
      organizationId,
      isSimulated: true,
      "exercise.active": true,
      "exercise.plan.id": "bruteforce",
    }),
  ]);
  const locked = new Set(locks.map(String));
  return {
    users: [demo(organizationId), ...members].map((member) =>
      withLabState(member, org, locked.has(String(member._id))),
    ),
    history,
  };
}

export async function runLab(
  { organizationId, userId, name },
  targetId,
  scenario,
  ipAddress,
) {
  if (typeof targetId !== "string" || !mongoose.isObjectIdOrHexString(targetId))
    return null;
  const isDemo = targetId === String(organizationId);
  const member = isDemo
    ? demo(organizationId)
    : await User.findOne({ _id: targetId, organizationId })
        .select(memberFields)
        .lean();
  if (!member) return null;

  const startedAt = Date.now();
  const reset = scenario === null;
  const lock = scenario?.id === "bruteforce";
  const lockFilter = {
    organizationId,
    isSimulated: true,
    simulationTargetId: member._id,
    "exercise.active": true,
    "exercise.plan.id": "bruteforce",
  };
  const activeLock = await Incident.findOne(lockFilter).lean();
  const org = reset
    ? await Organization.findByIdAndUpdate(
        organizationId,
        isDemo
          ? { $set: { labLocked: false } }
          : { $pull: { labLockedMemberIds: member._id } },
        { returnDocument: "after" },
      )
        .select(labFields)
        .lean()
    : await Organization.findById(organizationId).select(labFields).lean();
  if (reset && activeLock) {
    if (!(await transition(activeLock, "reset", { userId, name })))
      return { conflict: true };
  }
  if (lock && withLabState(member, org).status === "locked")
    return { conflict: true };
  const { _id, ...state } = withLabState(
    member,
    org,
    lock || (!reset && activeLock),
  );
  const targetUser = { id: _id, ...state };
  const scope = {
    organizationId,
    userId,
    isSimulated: true,
    simulationTargetId: _id,
  };
  const activity = {
    ...scope,
    ipAddress,
    action: reset ? "TEST_ACCOUNT_RESET" : scenario.type + "_SIMULATION",
    details:
      name +
      " · " +
      (reset ? "Reset lab state" : scenario.title) +
      " · " +
      member.email,
  };
  if (reset) {
    await createLog(activity);
    return targetUser;
  }

  const observation = {
    ...scope,
    severity: scenario.severity,
    description: "Simulation · " + member.email + " · " + scenario.description,
  };
  const alertId = new mongoose.Types.ObjectId();
  let incident;
  try {
    incident = await createIncident({
      ...observation,
      incidentType: scenario.incidentType,
      responseAction: scenario.action,
      exercise: startExercise(scenario, member.email, name, alertId, startedAt),
    });
  } catch (error) {
    if (error.code === 11000) return { conflict: true };
    throw error;
  }
  const alert = await ensureAlert(incident);
  notify(organizationId);
  await createLog(activity);
  return {
    targetUser,
    attack: { type: scenario.type, ...(lock && { simulatedAttempts: 5 }) },
    response: {
      alertCreated: true,
      incidentCreated: true,
      accountLocked: state.status === "locked",
      action: scenario.action,
    },
    alert,
    incident,
  };
}
