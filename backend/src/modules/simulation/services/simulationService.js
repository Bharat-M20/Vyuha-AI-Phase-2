import Organization from "../../auth/models/Organization.js";

import { createAlert } from "../../alerts/services/alertService.js";
import { createIncident } from "../../incidents/services/incidentService.js";
import { createLog } from "../../logs/services/logService.js";

/*
  ==========================================
  BRUTE FORCE SIMULATION
  ==========================================
*/

export const simulateBruteForceAttack = async ({
  organizationId,
  userId,
  ipAddress,
}) => {
  const user = await labUser(organizationId);

  if (
    !(await Organization.findOneAndUpdate(
      { _id: organizationId, labLocked: { $ne: true } },
      { $set: { labLocked: true } },
    ))
  ) {
    throw new Error("Target user account is already locked");
  }

  /*
    Simulate five failed attempts.
  */

  user.failedLoginAttempts = 5;
  user.status = "locked";

  /*
    Create HIGH security alert.
  */

  const alert = await createAlert({
    organizationId,
    userId,
    isSimulated: true,

    alertType: "BRUTE_FORCE_ATTEMPT",

    severity: "HIGH",

    description: `Simulated brute-force attack detected against ${user.email}`,
  });

  /*
    Create security incident.
  */

  const incident = await createIncident({
    organizationId,
    userId,
    isSimulated: true,

    incidentType: "ACCOUNT_LOCKED",

    severity: "HIGH",

    description: `Account ${user.email} automatically locked after simulated brute-force activity`,

    responseAction: "Account automatically locked by Vyuha AI",
  });

  /*
    Activity log.
  */

  await createLog({
    organizationId,
    userId,
    isSimulated: true,

    action: "BRUTE_FORCE_SIMULATION",

    ipAddress,

    status: "SUCCESS",

    details: `Operator simulated brute-force attack against ${user.email}`,
  });

  return {
    targetUser: {
      id: user._id,
      name: user.name,
      email: user.email,
      status: user.status,
    },

    attack: {
      type: "BRUTE_FORCE",
      simulatedAttempts: 5,
      detected: true,
    },

    response: {
      alertCreated: Boolean(alert),
      incidentCreated: Boolean(incident),
      accountLocked: true,
    },

    alert,
    incident,
  };
};

/*
  ==========================================
  PORT SCAN SIMULATION
  ==========================================
*/

export const simulatePortScan = async ({
  organizationId,
  userId,
  ipAddress,
}) => {
  const user = await labUser(organizationId);

  /*
    Synthetic ports used for the simulation.

    No real network traffic is generated.
  */

  const scannedPorts = [
    21, 22, 23, 25, 53, 80, 110, 139, 443, 445, 3306, 5432, 8080,
  ];

  /*
    Create HIGH security alert.
  */

  const alert = await createAlert({
    organizationId,
    userId,
    isSimulated: true,

    alertType: "PORT_SCAN_DETECTED",

    severity: "HIGH",

    description: `Simulated port scan detected against ${user.email}. ${scannedPorts.length} ports were probed: ${scannedPorts.join(", ")}`,
  });

  /*
    Create reconnaissance incident.

    We do NOT lock the account because
    port scanning is reconnaissance activity,
    not an authentication attack.
  */

  const incident = await createIncident({
    organizationId,
    userId,
    isSimulated: true,

    incidentType: "RECONNAISSANCE_ACTIVITY",

    severity: "HIGH",

    description: `Simulated port scanning activity detected against ${user.email}`,

    responseAction: "Suspicious source activity flagged for monitoring",
  });

  /*
    Activity log.
  */

  await createLog({
    organizationId,
    userId,
    isSimulated: true,

    action: "PORT_SCAN_SIMULATION",

    ipAddress,

    status: "SUCCESS",

    details: `Operator simulated port scan against ${user.email}. Ports: ${scannedPorts.join(", ")}`,
  });

  return {
    targetUser: {
      id: user._id,
      name: user.name,
      email: user.email,
      status: user.status,
    },

    attack: {
      type: "PORT_SCAN",
      detected: true,
      portsScanned: scannedPorts,
      totalPorts: scannedPorts.length,
    },

    response: {
      alertCreated: Boolean(alert),
      incidentCreated: Boolean(incident),
      accountLocked: false,
      action: "Suspicious source activity flagged for monitoring",
    },

    alert,
    incident,
  };
};
export const resetTestUser = async ({ organizationId, userId }) => {
  const user = await labUser(organizationId);

  user.status = "active";
  user.failedLoginAttempts = 0;

  await Organization.updateOne(
    { _id: organizationId },
    { $set: { labLocked: user.status === "locked" } },
  );

  await createLog({
    organizationId,
    userId,
    isSimulated: true,
    action: "TEST_ACCOUNT_RESET",
    status: "SUCCESS",
    details: `Operator reset simulation account ${user.email}`,
  });

  return {
    id: user._id,
    name: user.name,
    email: user.email,
    status: user.status,
    failedLoginAttempts: user.failedLoginAttempts,
  };
};
export async function labUser(organizationId) {
  const org = await Organization.findById(organizationId).select("labLocked");
  return {
    _id: org._id,
    name: "Simulation only",
    email: "lab@example.invalid",
    role: "test",
    status: org.labLocked ? "locked" : "active",
    failedLoginAttempts: org.labLocked ? 5 : 0,
  };
}
