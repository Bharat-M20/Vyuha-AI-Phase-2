import Incident from "../models/Incident.js";
import { Event } from "../../events/events.js";
import User from "../../auth/models/User.js";
import ActivityLog from "../../logs/models/ActivityLog.js";

const clean = (value) =>
  String(value).replace(
    /[\u0000-\u001F\u007F\u2028\u2029\u202A-\u202E\u2066-\u2069]/g,
    " ",
  );
const when = (value) => new Date(value).toISOString();

export async function investigationReport(req, res) {
  const { organizationId, organization } = req.user;
  const item = await Incident.findOne({
    organizationId,
    _id: req.params.id,
  }).lean();
  if (!item) return res.status(404).json({ message: "Incident unavailable" });
  const event =
    item.sensorEventId &&
    (await Event.findOne({ organizationId, _id: item.sensorEventId }).lean());
  const owner =
    item.assigneeId &&
    (await User.findOne({ organizationId, _id: item.assigneeId })
      .select("name")
      .lean());
  const trail = await ActivityLog.find({
    organizationId,
    details: String(item._id),
  })
    .sort({ createdAt: 1 })
    .limit(500)
    .lean();
  const a = item.assessment;
  const findings = a?.findings ?? [];
  const related = await Event.find({
    organizationId,
    _id: { $in: findings.flatMap((f) => f.related ?? []) },
  })
    .sort({ observedAt: 1 })
    .lean();
  const lines = [
    "VYUHA AI  /  INCIDENT INVESTIGATION",
    clean(organization) + " · " + when(Date.now()),
    "Incident " +
      item._id +
      " · " +
      (item.isSimulated ? "SIMULATION" : "OPERATIONAL"),
    "",
    "SUMMARY",
    clean(item.incidentType) +
      " · " +
      item.status +
      " · " +
      item.severity +
      " severity",
    "Assigned to " + (owner ? clean(owner.name) : "unassigned"),
    "Opened " + when(item.createdAt),
    clean(item.description),
    "Recorded response · " + clean(item.responseAction || "None recorded"),
    "",
    "EVIDENCE",
  ];
  if (item.exercise) {
    const x = item.exercise,
      p = x.plan;
    const elapsed = (at) =>
      at == null ? "Not reached" : at - x.startedAt + " ms";
    lines.push(
      "LAB EXERCISE · " + clean(p.title) + " · " + x.phase,
      "Target · " + clean(x.email),
      "Training assumptions · " +
        p.risk +
        "/100 · Possible ATT&CK " +
        p.technique,
      "Before · " + p.baseline,
      "Impact · " + p.effect + " · " + p.impact,
      "Current state · " + (x.active ? p.effect : p.baseline),
      "Control · " + (x.control ?? "Not applied"),
      "Time to detection · " + elapsed(x.detectedAt),
      "Time to containment · " + elapsed(x.containedAt),
      "Time to restoration · " +
        elapsed(x.phase === "Restored" ? x.endedAt : null),
      "Recovery check · " + p.recovery,
      "Simulated timings only. No live traffic or access changes.",
      ...x.timeline.map(
        (row) =>
          when(row.at) + " · " + clean(row.actor) + " · " + clean(row.text),
      ),
      "",
    );
    if (x.policy) {
      const { policy: r, analysis: a } = x;
      lines.push(
        "CONTROL EVIDENCE · SIMULATED",
        r.signal +
          " · " +
          r.observed +
          " ≥ " +
          r.threshold +
          " " +
          r.unit +
          " · rule selected the playbook",
        ...x.checks.map((c) =>
          [
            when(c.at),
            c.phase,
            c.control || "Initial policy",
            c.state,
            c.offered + " offered",
            c.blocked + " blocked",
            c.allowed + " allowed",
            c.note,
          ].join(" · "),
        ),
      );
      if (a)
        lines.push(
          "CICIDS2017 · held-out flow replay · " + a.version,
          "Expected " +
            a.labels[a.expected] +
            " · predicted " +
            a.labels[a.winner] +
            " · reference " +
            (a.index + 1),
          "Class order · " + a.labels.join(", "),
          ...a.features.map(
            (f, i) =>
              f +
              " = " +
              a.raw[i] +
              " · z = " +
              a.z[i] +
              " · median substitution delta = " +
              a.effects[i],
          ),
          ...a.outputs.map(
            (m) => m.name + " · " + m.scores.join(", ") + " · " + m.detail,
          ),
          "Uncalibrated mean · " + a.scores.join(", "),
          "Separate isolation score · " + a.anomaly.score,
        );
      else lines.push("Rule only · no compatible flow model.");
    }
  }
  if (event)
    lines.push(
      when(event.observedAt) +
        " · " +
        event.source +
        " · " +
        event.from +
        " → " +
        event.to +
        (event.port ? " port " + event.port : "") +
        " · " +
        (event.streamed ? "stream" : "upload"),
    );
  if (a?.risk != null) lines.push("Review priority " + a.risk + "/100");
  if (a?.version) {
    const [duration, sp, dp, sb, db, udp] = a.values;
    lines.push(
      a.version +
        " · " +
        (100 * a.score).toFixed(2) +
        "% attack score · Suggested " +
        clean(a.label),
      (udp ? "UDP" : "TCP") +
        " · " +
        duration +
        " s · " +
        sp +
        "/" +
        dp +
        " packets · " +
        sb +
        "/" +
        db +
        " bytes",
    );
  } else
    lines.push(
      "No classifier score · " + clean(a?.reason || "No flow measurements"),
    );
  for (const f of findings) {
    lines.push(f.kind + " · " + f.detail);
    if (f.technique)
      lines.push(
        "Possible MITRE ATT&CK " +
          f.technique +
          " · " +
          f.techniqueName +
          " · https://attack.mitre.org/techniques/" +
          f.technique +
          "/",
      );
  }
  if (event?.feedback)
    lines.push(
      "Latest analyst label · " +
        clean(event.feedback.label) +
        " by " +
        clean(event.feedback.by) +
        " · " +
        when(event.feedback.at),
    );
  if (related.length)
    lines.push(
      "",
      "RELATED OBSERVATIONS (sample)",
      ...related.map(
        (row) =>
          when(row.observedAt) +
          " · " +
          row.from +
          " → " +
          row.to +
          (row.port ? " port " + row.port : "") +
          " · " +
          clean(row.description),
      ),
    );
  lines.push(
    "",
    "ACTIVITY (up to 500 entries)",
    ...trail.map((log) => when(log.createdAt) + " · " + log.action),
  );
  lines.push(
    "",
    "INVESTIGATOR NOTES",
    ...(item.notes.length
      ? item.notes.map(
          (n) =>
            when(n.createdAt) + " · " + clean(n.author) + " · " + clean(n.body),
        )
      : ["No notes recorded"]),
  );
  lines.push(
    "",
    "REVIEW GUIDANCE",
    "Scores and technique mappings are hypotheses. Verify against the originating logs.",
  );
  if (findings.some((f) => f.kind === "Behavior"))
    lines.push(
      "Compare outbound volume with scheduled transfers and the host owner's expected activity.",
    );
  if (findings.some((f) => f.kind === "Correlation"))
    lines.push(
      "Check whether the related connections match authorized monitoring or maintenance.",
    );
  lines.push(
    item.status === "OPEN"
      ? "Document the investigation and decision before resolution."
      : "Review the recorded resolution and any outstanding follow-up.",
  );
  res
    .set("Cache-Control", "no-store")
    .attachment("investigation-" + item._id + ".txt")
    .type("text/plain")
    .send(lines.join("\n") + "\n");
}
