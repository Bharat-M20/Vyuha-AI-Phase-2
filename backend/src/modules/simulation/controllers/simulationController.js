import { loadLab, runLab } from "../services/simulationService.js";
import { scenarios } from "../services/scenarios.js";

export async function getTestUsers(req, res) {
  const lab = await loadLab(req.user.organizationId);
  res.json({ success: true, ...lab, scenarios });
}

export async function runSimulation(req, res) {
  const scenario =
    req.params.scenario === "reset-user"
      ? null
      : scenarios.find((item) => item.id === req.params.scenario);
  if (scenario === undefined)
    return res.status(404).json({ message: "Unknown scenario" });
  const result = await runLab(
    req.user,
    req.body?.targetUserId,
    scenario,
    req.ip,
  );
  if (!result)
    return res
      .status(404)
      .json({ message: "Target unavailable in this organization." });
  if (result.conflict)
    return res.status(409).json({
      message:
        "This scenario is already running or the lab state changed. Check the monitor before retrying.",
    });
  res.json({ success: true, result });
}
