import Incident from "../../incidents/models/Incident.js";
import Alert from "../models/Alert.js";
import { emitAlertResolved } from "../../../services/realtimeService.js";
import { createLog } from "../../logs/services/logService.js";

export async function getAllAlerts(req, res) {
  const alerts = await Alert.find({
    organizationId: req.user.organizationId,
  })
    .sort({ createdAt: -1 })
    .lean();
  const ids = alerts.filter((a) => a.isSimulated).map((a) => a._id);
  if (ids.length) {
    const cases = await Incident.find({
      organizationId: req.user.organizationId,
      isSimulated: true,
      "exercise.alertId": { $in: ids },
    })
      .select(
        "exercise.alertId exercise.phase exercise.email exercise.control exercise.plan.title",
      )
      .lean();
    const byAlert = new Map(
      cases.map(({ _id, exercise: x }) => [
        String(x.alertId),
        {
          caseId: _id,
          title: x.plan.title,
          phase: x.phase,
          target: x.email,
          control: x.control,
        },
      ]),
    );
    for (const alert of alerts)
      if (alert.isSimulated) alert.exercise = byAlert.get(String(alert._id));
  }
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
    return res.status(exists ? 409 : 404).json({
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
