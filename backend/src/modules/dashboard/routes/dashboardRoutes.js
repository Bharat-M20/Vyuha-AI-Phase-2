import express from "express";
import { readFile } from "node:fs/promises";
import authMiddleware from "../../../middleware/authMiddleware.js";
import roles from "../../../middleware/roleMiddleware.js";
import {
  getDashboard,
  getRecentActivities,
} from "../controllers/dashboardController.js";

const router = express.Router();
router.use(authMiddleware);
router.get("/", getDashboard);
router.get("/activities", getRecentActivities);
// Shared deployment benchmark only. Never read tenant captures via this endpoint.
router.get("/benchmark", roles("admin", "analyst"), async (req, res) => {
  const file = new URL(
    "../../../../../ai-service/saved_models/benchmark.json",
    import.meta.url,
  );
  try {
    res.json(JSON.parse(await readFile(file, "utf8")));
  } catch (err) {
    if (err.code === "ENOENT") return res.json(null);
    throw err;
  }
});
export default router;
