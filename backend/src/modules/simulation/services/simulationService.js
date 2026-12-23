import mongoose from "mongoose";
import Organization from "../../auth/models/Organization.js";
import User from "../../auth/models/User.js";
import ActivityLog from "../../logs/models/ActivityLog.js";
import { createAlert } from "../../alerts/services/alertService.js";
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

function withLabState(member, org) {
  const locked =
    member.role === "test"
      ? org.labLocked
      : org.labLockedMemberIds?.some((id) => id.equals(member._id));
  return {
    ...member,
    status: locked ? "locked" : "active",
    failedLoginAttempts: locked ? 5 : 0,
  };
}

const labFields = "labLocked labLockedMemberIds";
const memberFields = "name email role";

export async function loadLab(organizationId) {
  const [org, members, history] = await Promise.all([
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
  ]);
  return {
    users: [demo(organizationId), ...members].map((member) =>
      withLabState(member, org),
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

  const reset = scenario === null;
  const lock = scenario?.id === "bruteforce";
  const filter = { _id: organizationId };
  let org;
  if (lock || reset) {
    // Only the organization lab state changes. The conditional write admits
    // one winner if two analysts try to lock the same target simultaneously.
    if (lock) {
      if (isDemo) filter.labLocked = { $ne: true };
      else filter.labLockedMemberIds = { $ne: member._id };
    }
    const change = isDemo
      ? { $set: { labLocked: lock } }
      : { [lock ? "$addToSet" : "$pull"]: { labLockedMemberIds: member._id } };
    org = await Organization.findOneAndUpdate(filter, change, {
      returnDocument: "after",
    })
      .select(labFields)
      .lean();
    if (!org) return { conflict: true };
  } else {
    org = await Organization.findOne(filter).select(labFields).lean();
  }

  const { _id, ...state } = withLabState(member, org);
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
  const alert = await createAlert({
    ...observation,
    alertType: scenario.alertType,
  });
  const incident = await createIncident({
    ...observation,
    incidentType: scenario.incidentType,
    responseAction: scenario.action,
  });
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
