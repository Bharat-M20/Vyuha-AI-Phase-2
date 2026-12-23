import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import roles from "../../middleware/roleMiddleware.js";
import User from "../auth/models/User.js";
import Organization from "../auth/models/Organization.js";
import { createLog } from "../logs/services/logService.js";

const Collector = mongoose.model(
  "Collector",
  new mongoose.Schema({
    organizationId: { type: mongoose.ObjectId, required: true, unique: true },
    userId: { type: mongoose.ObjectId, required: true },
    digest: { type: String, required: true, unique: true },
    issuedAt: Date,
    lastSeen: Date,
  }),
);
const digest = (key) => createHash("sha256").update(key).digest("hex");

export function collectorRoutes(router) {
  router.get("/collector", async (req, res) => {
    const row = await Collector.findOne({
      organizationId: req.user.organizationId,
    })
      .select("issuedAt lastSeen -_id")
      .lean();
    if (row) row.active = !!row.lastSeen && Date.now() - row.lastSeen.getTime() < 90000;
    res.set("Cache-Control", "no-store").json({ collector: row });
  });
  router.post("/collector", roles("admin"), async (req, res) => {
    const { organizationId, userId } = req.user;
    const key = "vy_" + randomBytes(32).toString("hex");
    try {
      await Collector.create({
        organizationId,
        userId,
        digest: digest(key),
        issuedAt: new Date(),
      });
    } catch (err) {
      if (err.code === 11000)
        return res
          .status(409)
          .json({ message: "Revoke the existing collector key first." });
      throw err;
    }
    await createLog({
      organizationId,
      userId,
      action: "COLLECTOR_CREATED",
      details: "Upload-only key issued",
    });
    res.set("Cache-Control", "no-store").status(201).json({ key });
  });
  router.delete("/collector", roles("admin"), async (req, res) => {
    const { organizationId, userId } = req.user;
    await Collector.deleteOne({ organizationId });
    await createLog({
      organizationId,
      userId,
      action: "COLLECTOR_REVOKED",
      details: "Collector access revoked",
    });
    res.sendStatus(204);
  });
}

// This middleware is mounted solely on the ingestion endpoint, never as a session.
export async function authenticateCollector(req, res, next) {
  const key = req.headers.authorization?.match(
    /^Bearer (vy_[a-f0-9]{64})$/,
  )?.[1];
  const row = key && (await Collector.findOne({ digest: digest(key) }));
  const deny = () =>
    res.status(401).json({ message: "Collector access denied" });
  if (!row) return deny();
  const { organizationId, userId } = row;
  if (
    !(await Organization.exists({ _id: organizationId, status: "ACTIVE" })) ||
    !(await User.exists({
      _id: userId,
      organizationId,
      status: "active",
      role: "admin",
    }))
  )
    return deny();
  const updated = await Collector.updateOne(
    { _id: row._id },
    { $set: { lastSeen: new Date() } },
  );
  if (!updated.matchedCount) return deny();
  if (req.body?.heartbeat === true) return res.sendStatus(204);
  req.user = { organizationId, userId };
  req.collector = true;
  next();
}
