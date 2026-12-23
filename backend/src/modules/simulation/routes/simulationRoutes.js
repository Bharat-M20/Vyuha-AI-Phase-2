import express from "express";
import authMiddleware from "../../../middleware/authMiddleware.js";
import roleMiddleware from "../../../middleware/roleMiddleware.js";
import {
  getTestUsers,
  runSimulation,
} from "../controllers/simulationController.js";

const router = express.Router();
router.use(authMiddleware, roleMiddleware("admin", "analyst"));
router.get("/users", getTestUsers);
router.post("/:scenario", runSimulation);
export default router;
