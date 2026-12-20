import Incident from "../models/Incident.js";
import {
  emitIncidentCreated,
  emitDashboardUpdated,
} from "../../../services/realtimeService.js";

export async function createIncident(fields) {
  const record = await Incident.create(fields);
  emitIncidentCreated(record);
  emitDashboardUpdated({
    organizationId: record.organizationId,
    type: "INCIDENT_CREATED",
  });
  return record;
}
