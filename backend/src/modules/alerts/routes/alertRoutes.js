import express from "express";
import roleMiddleware from "../../../middleware/roleMiddleware.js";
import authMiddleware from "../../../middleware/authMiddleware.js";

import { getAllAlerts, resolveAlert } from "../controllers/alertController.js";

const router = express.Router();

router.get("/", authMiddleware, getAllAlerts);

router.put(
  "/:id/resolve",
  authMiddleware,
  roleMiddleware("admin", "analyst"),
  resolveAlert,
);

export default router;
