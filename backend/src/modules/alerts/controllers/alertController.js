import Alert from "../models/Alert.js";
import { emitAlertResolved } from "../../../services/realtimeService.js";
import { createLog } from "../../logs/services/logService.js";

export async function getAllAlerts(req, res) {
  const alerts = await Alert.find({
    organizationId: req.user.organizationId,
  }).sort({ createdAt: -1 });
  res.json({ success: true, alerts });
}

export async function resolveAlert(req, res) {
  const { organizationId, userId } = req.user;
  const query = { organizationId, _id: req.params.id };
  const alert = await Alert.findOneAndUpdate(
    { ...query, status: "OPEN" },
    { $set: { status: "RESOLVED" } },
    { returnDocument: "after" },
  );
  if (!alert) {
    const exists = await Alert.exists(query);
    return res
      .status(exists ? 409 : 404)
      .json({
        success: false,
        message: exists ? "Already resolved" : "Not found",
      });
  }
  emitAlertResolved(alert);
  await createLog({
    organizationId,
    userId,
    action: "ALERT_RESOLVED",
    details: alert.id,
    isSimulated: alert.isSimulated,
  });
  res.json({ success: true, alert });
}
