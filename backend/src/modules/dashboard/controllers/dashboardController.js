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
  const hour = 3600000;
  const start = Math.floor(Date.now() / hour) * hour - 167 * hour;
  const [
    history,
    queue,
    totalUsers,
    autoBlocked,
    totalLogs,
    eventsPerMinute,
    activeThreats,
    severityDistribution,
    incidentStatus,
    labAlerts,
  ] = await Promise.all([
    ActivityLog.aggregate([
      { $match: { ...live, createdAt: { $gte: new Date(start) } } },
      {
        $group: {
          _id: {
            $floor: {
              $divide: [{ $subtract: ["$createdAt", new Date(start)] }, hour],
            },
          },
          total: { $sum: 1 },
          failed: { $sum: { $cond: [{ $eq: ["$status", "FAILED"] }, 1, 0] } },
        },
      },
    ]),
    Incident.aggregate([
      { $match: { ...live, status: "OPEN" } },
      {
        $project: {
          incidentType: 1,
          severity: 1,
          createdAt: 1,
          assigneeId: 1,
          priority: { $indexOfArray: [["HIGH", "MEDIUM", "LOW"], "$severity"] },
        },
      },
      { $sort: { priority: 1, createdAt: -1 } },
      { $limit: 5 },
    ]),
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
    analytics: { severityDistribution, incidentStatus, history, start, queue },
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
