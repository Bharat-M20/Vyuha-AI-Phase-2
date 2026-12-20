import { getIO } from "./socketService.js";

function emit(event, payload) {
  const io = getIO();

  if (!io) {
    console.warn(`Socket.IO not initialized for event: ${event}`);
    return;
  }

  if (!payload.organizationId) throw new Error("Missing organization");
  io.to("org:" + payload.organizationId).emit(event, payload);
}

export function emitAlertCreated(alert) {
  emit("alert:created", alert);
}

export function emitAlertResolved(alert) {
  emit("alert:resolved", alert);
}

export function emitIncidentCreated(incident) {
  emit("incident:created", incident);
}

export function emitIncidentResolved(incident) {
  emit("incident:resolved", incident);
}

export function emitActivityCreated(activity) {
  emit("activity:created", activity);
}

export function emitDashboardUpdated(data) {
  emit("dashboard:updated", data);
}

export function emitThreatDetected(threat) {
  emit("threat:detected", threat);
}
export function emitIncidentUpdated(incident) {
  emit("incident:updated", incident);
}
