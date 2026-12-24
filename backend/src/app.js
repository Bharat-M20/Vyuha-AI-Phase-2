import research from "./modules/research/routes.js";
import { authenticateCollector } from "./modules/events/collector.js";
import events, { ingest } from "./modules/events/events.js";
import helmet from "helmet";
import auth from "./middleware/authMiddleware.js";
import express from "express";
import cors from "cors";

import authRoutes from "./modules/auth/routes/authRoutes.js";
import dashboardRoutes from "./modules/dashboard/routes/dashboardRoutes.js";
import alertRoutes from "./modules/alerts/routes/alertRoutes.js";
import incidentRoutes from "./modules/incidents/routes/incidentRoutes.js";
import aiAnalystRoutes from "./modules/aiAnalyst/routes/aiAnalystRoutes.js";
import simulationRoutes from "./modules/simulation/routes/simulationRoutes.js";

const app = express();
app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
    credentials: true,
  }),
);
app.use(express.json());

app.get("/", (req, res, next) => {
  if (process.env.SERVE_UI === "true") return next();
  res.send("Vyuha AI Backend Running");
});


app.use("/api/auth", authRoutes);
app.post("/api/ingest", authenticateCollector, ingest);
app.use("/api/events", auth, events);
app.use("/api/research", research);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/incidents", incidentRoutes);
app.use("/api/ai-analyst", auth, aiAnalystRoutes);
app.use("/api/simulation", simulationRoutes);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status =
    err.code === 11000
      ? 409
      : err.name === "CastError" || err.name === "ValidationError"
        ? 400
        : err.status || 500;
  if (status >= 500) console.error(err.name, req.path);
  res
    .status(status)
    .json({
      success: false,
      message:
        status === 409
          ? "Already registered"
          : status === 400
            ? "Invalid request"
            : "Request failed",
    });
});
export default app;
