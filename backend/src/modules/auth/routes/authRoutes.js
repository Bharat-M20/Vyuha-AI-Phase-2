import express from "express";
import { rateLimit } from "express-rate-limit";
import * as auth from "../controllers/authController.js";
import authenticate from "../../../middleware/authMiddleware.js";
import roles from "../../../middleware/roleMiddleware.js";

const router = express.Router();
const limit = rateLimit({
  windowMs: 60000,
  limit: 60,
  message: { message: "Please retry in one minute" },
});
router.post("/register", limit, auth.registerUser);
router.post("/login", limit, auth.loginUser);
router.use(authenticate);
router.get("/profile", auth.getProfile);
router.post("/logout", auth.logout);
router.get("/sessions", auth.sessions);
router.delete("/sessions/:id", auth.endSession);
router.get("/team", auth.team);
router.post("/invite", roles("admin"), auth.invite);
router.patch("/team/:id", roles("admin"), auth.updateMember);
export default router;
