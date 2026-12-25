import { classify, validationReport } from "../ml/predict.js";
import { listRuns, act, check } from "../controllers/runs.js";
import express from "express";
import authMiddleware from "../../../middleware/authMiddleware.js";
import roleMiddleware from "../../../middleware/roleMiddleware.js";
import {
  getTestUsers,
  runSimulation,
} from "../controllers/simulationController.js";

const router = express.Router();
router.use(authMiddleware);
router.get("/runs", listRuns);
router.get("/runs/:id/check", check);
router.post("/runs/:id", act);
router.use(roleMiddleware("admin", "analyst"));
router.get("/validation", validationReport);
router.post("/classify", classify);
router.get("/users", getTestUsers);
router.post("/:scenario", runSimulation);
export default router;
