import roles from "../../middleware/roleMiddleware.js";
import { createLog } from "../logs/services/logService.js";

export const labels = [
  "Normal",
  "Analysis",
  "Backdoor",
  "DoS",
  "Exploits",
  "Fuzzers",
  "Generic",
  "Reconnaissance",
  "Shellcode",
  "Worms",
];
export function feedbackRoutes(router, Event) {
  router.put("/:id/feedback", roles("admin", "analyst"), async (req, res) => {
    const { organizationId, userId, name } = req.user;
    const { label, version } = req.body ?? {};
    if (
      !labels.includes(label) ||
      !Number.isSafeInteger(version) ||
      version < 0
    )
      return res
        .status(400)
        .json({ message: "Choose a valid class and revision." });
    const query = {
      organizationId,
      _id: req.params.id,
      __v: version,
      "assessment.values.5": { $exists: true },
    };
    const event = await Event.findOneAndUpdate(
      query,
      {
        $set: { feedback: { label, by: name, at: new Date() } },
        $inc: { __v: 1 },
      },
      { returnDocument: "after" },
    );
    if (!event)
      return res
        .status(409)
        .json({
          message:
            "Record unavailable, unscored or changed. Refresh and retry.",
        });
    await createLog({
      organizationId,
      userId,
      action: "FLOW_LABELED",
      details: event.id + " · " + label,
    });
    res.json({ feedback: event.feedback, version: event.__v });
  });
  router.get("/feedback.csv", roles("admin"), async (req, res) => {
    const { organizationId, userId } = req.user;
    const rows = await Event.find({
      organizationId,
      "feedback.label": { $in: labels },
      "assessment.values.5": { $exists: true },
    })
      .sort({ "feedback.at": -1 })
      .limit(10001)
      .select("assessment.values feedback.label")
      .lean();
    if (!rows.length)
      return res
        .status(404)
        .json({ message: "Label a scored flow before exporting." });
    if (rows.length > 10000)
      return res
        .status(413)
        .json({
          message: "More than 10,000 labels. Use an offline database export.",
        });
    const csv = rows.map((row) => {
      const [dur, spkts, dpkts, sbytes, dbytes, udp] = row.assessment.values;
      return [
        udp ? "udp" : "tcp",
        dur,
        spkts,
        dpkts,
        sbytes,
        dbytes,
        row.feedback.label,
      ].join(",");
    });
    await createLog({
      organizationId,
      userId,
      action: "FEEDBACK_EXPORTED",
      details: rows.length + " reviewed flows",
    });
    res
      .set("Cache-Control", "no-store")
      .attachment("reviewed-flows.csv")
      .send(
        ["proto,dur,spkts,dpkts,sbytes,dbytes,attack_cat", ...csv].join("\n") +
          "\n",
      );
  });
}
