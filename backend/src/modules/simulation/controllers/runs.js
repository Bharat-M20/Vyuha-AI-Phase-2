import { probe } from "../services/sandbox.js";
import mongoose from "mongoose";
import Incident from "../../incidents/models/Incident.js";
import { transition } from "../services/exercises.js";

const operator = (user) => ["admin", "analyst"].includes(user.role);
export async function listRuns(req, res) {
  const { organizationId, userId } = req.user;
  const scope = { organizationId, isSimulated: true };
  if (!operator(req.user) || req.query.mine === "1")
    scope.simulationTargetId = userId;
  const fields = "exercise simulationTargetId status";
  const [active, history] = await Promise.all([
    Incident.find({ ...scope, "exercise.active": true })
      .select(fields)
      .sort({ createdAt: -1 })
      .lean(),
    Incident.find({ ...scope, "exercise.active": false })
      .select(fields)
      .sort({ "exercise.endedAt": -1 })
      .limit(30)
      .lean(),
  ]);
  // A run can finish between the two reads. Prefer its terminal state.
  const runs = new Map([...active, ...history].map((i) => [String(i._id), i]));
  res
    .set("Cache-Control", "no-store")
    .json({ now: Date.now(), runs: [...runs.values()] });
}

export async function act(req, res) {
  const { userId, organizationId } = req.user;
  const { action, revision } = req.body ?? {};
  const reply = ["acknowledge", "verify", "deny"].includes(action);
  if (!reply && !operator(req.user))
    return res
      .status(403)
      .json({ message: "You cannot perform this exercise action." });
  if (
    !mongoose.isObjectIdOrHexString(req.params.id) ||
    !Number.isSafeInteger(revision) ||
    (!reply &&
      !["standard", "alternate", "recover", "stop", "resolve"].includes(action))
  )
    return res.status(400).json({ message: "Invalid exercise action." });
  const run = await Incident.findOne({
    _id: req.params.id,
    organizationId,
    isSimulated: true,
    "exercise.plan.id": { $exists: true },
  }).lean();
  if (!run) return res.status(404).json({ message: "Exercise unavailable." });
  if (reply && !run.simulationTargetId.equals(userId))
    return res
      .status(403)
      .json({ message: "You cannot perform this exercise action." });
  if (
    run.exercise.revision !== revision ||
    !(await transition(run, action, req.user))
  )
    return res
      .status(409)
      .json({ message: "This exercise changed. Review its latest state." });
  res.sendStatus(204);
}

export async function check(req, res) {
  const { organizationId, userId } = req.user;
  if (!mongoose.isObjectIdOrHexString(req.params.id))
    return res.sendStatus(400);
  const scope = {
    _id: req.params.id,
    organizationId,
    isSimulated: true,
    "exercise.policy": { $exists: true },
  };
  if (!operator(req.user)) scope.simulationTargetId = userId;
  const run = await Incident.findOne(scope).select("exercise").lean();
  if (!run) return res.status(404).json({ message: "Exercise unavailable." });
  res.set("Cache-Control", "no-store").json(probe(run.exercise, Date.now()));
}
