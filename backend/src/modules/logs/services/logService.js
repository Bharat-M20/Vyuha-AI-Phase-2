import ActivityLog from "../models/ActivityLog.js";
import {
  emitActivityCreated,
  emitDashboardUpdated,
} from "../../../services/realtimeService.js";

export async function createLog(fields) {
  const record = await ActivityLog.create(fields);
  emitActivityCreated(record);
  emitDashboardUpdated({
    organizationId: record.organizationId,
    type: "ACTIVITY_CREATED",
  });
  return record;
}
