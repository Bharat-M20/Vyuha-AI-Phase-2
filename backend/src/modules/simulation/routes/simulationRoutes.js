import express from "express";

import authMiddleware from "../../../middleware/authMiddleware.js";
import roleMiddleware from "../../../middleware/roleMiddleware.js";

import {
  getTestUsers,
  runBruteForceSimulation,
  runPortScanSimulation,
  runResetTestUser,
} from "../controllers/simulationController.js";

const router = express.Router();

/*
  ==========================================
  ADMIN AND ANALYST SIMULATION LAB
  ==========================================
*/

/*
  Get available test users.
*/

router.get(
  "/users",
  authMiddleware,
  roleMiddleware("admin", "analyst"),
  getTestUsers,
);

/*
  Simulate brute force.
*/

router.post(
  "/bruteforce",
  authMiddleware,
  roleMiddleware("admin", "analyst"),
  runBruteForceSimulation,
);

/*
  Simulate port scan.
*/

router.post(
  "/port-scan",
  authMiddleware,
  roleMiddleware("admin", "analyst"),
  runPortScanSimulation,
);

/*
  Reset test user account.
*/

router.post(
  "/reset-user",
  authMiddleware,
  roleMiddleware("admin", "analyst"),
  runResetTestUser,
);

export default router;
