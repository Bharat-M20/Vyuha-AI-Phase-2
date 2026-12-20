import {
  labUser,
  simulateBruteForceAttack,
  simulatePortScan,
  resetTestUser,
} from "../services/simulationService.js";

export async function getTestUsers(req, res) {
  res.json({ success: true, users: [await labUser(req.user.organizationId)] });
}

function run(simulate) {
  return async (req, res) => {
    const { organizationId, userId } = req.user;
    if (req.body?.targetUserId !== String(organizationId))
      return res.status(404).json({ message: "Unknown lab account" });
    try {
      const result = await simulate({
        organizationId,
        userId,
        ipAddress: req.ip,
      });
      res.json({ success: true, result });
    } catch (error) {
      if (error.message.includes("already locked"))
        return res.status(409).json({ message: error.message });
      throw error;
    }
  };
}
export const runBruteForceSimulation = run(simulateBruteForceAttack);
export const runPortScanSimulation = run(simulatePortScan);
export const runResetTestUser = run(resetTestUser);
