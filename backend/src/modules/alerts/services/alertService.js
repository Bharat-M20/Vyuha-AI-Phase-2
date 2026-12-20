import Alert from "../models/Alert.js";
import {
  emitAlertCreated,
  emitDashboardUpdated,
} from "../../../services/realtimeService.js";

export async function createAlert(fields) {
  const record = await Alert.create(fields);
  emitAlertCreated(record);
  emitDashboardUpdated({
    organizationId: record.organizationId,
    type: "ALERT_CREATED",
  });
  return record;
}
