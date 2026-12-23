import { investigationReport } from "../controllers/investigationReport.js";
import express from "express";
import roleMiddleware from "../../../middleware/roleMiddleware.js";
import authMiddleware from "../../../middleware/authMiddleware.js";

import {
  getAllIncidents,
  collaborate,
  resolveIncident,
} from "../controllers/incidentController.js";

const router = express.Router();

router.get("/", authMiddleware, getAllIncidents);
router.get("/:id/report", authMiddleware, investigationReport);

router.put(
  "/:id/resolve",
  authMiddleware,
  roleMiddleware("admin", "analyst"),
  resolveIncident,
);

router.patch(
  "/:id",
  authMiddleware,
  roleMiddleware("admin", "analyst"),
  collaborate,
);
export default router;
