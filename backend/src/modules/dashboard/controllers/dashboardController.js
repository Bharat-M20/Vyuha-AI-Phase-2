import User from "../../auth/models/User.js";
import Alert from "../../alerts/models/Alert.js";
import Incident from "../../incidents/models/Incident.js";
import ActivityLog from "../../logs/models/ActivityLog.js";

async function distribution(Model, scope, field, defaults) {
  const groups = await Model.aggregate([
    { $match: scope },
    { $group: { _id: "$" + field, count: { $sum: 1 } } },
  ]);
  for (const row of groups) {
    if (Object.hasOwn(defaults, row._id)) defaults[row._id] = row.count;
  }
  return defaults;
}

export async function getDashboard(req, res) {
  const org = { organizationId: req.user.organizationId };
  const live = { ...org, isSimulated: { $ne: true } };
  const [
    totalUsers,
    autoBlocked,
    totalLogs,
    eventsPerMinute,
    activeThreats,
    severityDistribution,
    incidentStatus,
    labAlerts,
  ] = await Promise.all([
    User.countDocuments(org),
    User.countDocuments({
      ...org,
      status: "locked",
      lockedUntil: { $gt: new Date() },
    }),
    ActivityLog.countDocuments(live),
    ActivityLog.countDocuments({
      ...live,
      createdAt: { $gte: new Date(Date.now() - 60000) },
    }),
    Alert.countDocuments({
      ...live,
      status: "OPEN",
      severity: { $in: ["HIGH", "MEDIUM"] },
    }),
    distribution(Alert, live, "severity", { LOW: 0, MEDIUM: 0, HIGH: 0 }),
    distribution(Incident, live, "status", { OPEN: 0, RESOLVED: 0 }),
    Alert.countDocuments({ ...org, isSimulated: true }),
  ]);
  res.json({
    success: true,
    role: req.user.role,
    statistics: {
      totalUsers,
      totalLogs,
      labAlerts,
      totalAlerts: Object.values(severityDistribution).reduce(
        (a, b) => a + b,
        0,
      ),
      totalIncidents: incidentStatus.OPEN + incidentStatus.RESOLVED,
    },
    metrics: { activeThreats, autoBlocked, eventsPerMinute },
    analytics: { severityDistribution, incidentStatus },
  });
}

export async function getRecentActivities(req, res) {
  const activities = await ActivityLog.find({
    organizationId: req.user.organizationId,
  })
    .sort({ createdAt: -1 })
    .limit(50);
  res.json({ success: true, activities });
}
