import { ControlPanel } from "./Analysis";
import { useState } from "react";
import { Link } from "react-router-dom";
import { MdScience, MdOutlineTimer, MdClose } from "react-icons/md";
import { useAuth } from "../../hooks/useAuth";
import { useExercises } from "./useExercises";
import api from "../../services/api";
import Button from "../../components/common/Button";
import { download } from "../../services/download";
import "./exercise.css";

function clock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(s / 60), s % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

const resources = {
  phishing: ["Check lab inbox", "Message under review.", "Inbox clear."],
  malware: ["Check lab endpoint", "File under review.", "Endpoint clean."],
  bruteforce: [
    "Lab sign-in",
    "Five unsuccessful attempts. The practice account is locked.",
    "Practice sign-in accepted.",
  ],
  "suspicious-login": [
    "Open lab session",
    "Session on an unfamiliar device is restricted.",
    "Session check passed.",
  ],
  "abnormal-transfer": [
    "Resume sample transfer",
    "Transfer held for a destination check.",
    "Sample transfer resumed.",
  ],
  "insider-threat": [
    "Open sample project",
    "Permission temporarily restricted.",
    "Sample project available.",
  ],
  "sql-injection": [
    "Check sample form",
    "Flagged input rejected by the lab firewall.",
    "Validated sample accepted.",
  ],
  "port-scan": [
    "Check connection history",
    "13 ports in one minute. Review the source.",
    "Connection pattern returned to baseline.",
  ],
  ddos: [
    "Check lab service",
    "Example service is handling fewer requests.",
    "Example service restored at 100% availability.",
  ],
};

// This interaction has no access to production services, credentials or network controls.
function Practice({ x }) {
  const [checked, setChecked] = useState(false);
  const [label, blocked, available] = resources[x.plan.id];
  return (
    <div className="flex flex-wrap gap-2 items-center text-xs">
      <Button
        size="sm"
        variant="secondary"
        onClick={() => setChecked((v) => !v)}
        aria-expanded={checked}
      >
        {label}
      </Button>
      {checked && (
        <span
          role="status"
          className={x.active ? "text-amber-200" : "text-teal-200"}
        >
          {x.active ? (x.policy ? x.checks.at(-1).note : blocked) : available}
        </span>
      )}
    </div>
  );
}

export function ExerciseRecord({ exercise: x }) {
  return (
    <section className="exercise" data-phase={x.phase}>
      <h3 className="font-semibold">Simulation · {x.phase}</h3>
      <p>
        {x.plan.baseline} → {x.plan.effect}
        {!x.active ? " → " + x.plan.baseline : ""}
      </p>
      <p>{x.control || "No containment applied yet."}</p>
      {x.policy && (
        <p>
          {x.policy.resource} · {x.checks.at(-1).state} ·{" "}
          {Math.max(...x.checks.map((c) => c.blocked))} {x.policy.unit} blocked
          at peak
        </p>
      )}
      {x.reply && <p>{x.reply}</p>}
      {x.active ? (
        <p className="text-xs text-slate-400">
          Resolving this case restores the lab state and closes its linked
          alert.
        </p>
      ) : (
        <Replay x={x} />
      )}
    </section>
  );
}

function Progress({ x, now }) {
  const progress =
    x.phase === "Recovering"
      ? Math.min(
          0.99,
          Math.max(
            0,
            (now - x.recoverAt) / Math.max(1, x.deadline - x.recoverAt),
          ),
        )
      : 0;
  const pending = x.phase === "Impact";
  const pct = pending
    ? Math.max(
        0,
        Math.min(
          99,
          Math.floor(
            (100 * (now - x.detectedAt)) / Math.max(1, x.nextAt - x.detectedAt),
          ),
        ),
      )
    : Math.floor(progress * 100);

  return (
    <>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <strong>
          {x.policy && x.control
            ? x.policy.resource + " · " + x.checks.at(-1).state
            : x.plan.effect}
        </strong>
        <span className="flex items-center gap-1 tabular-nums">
          <MdOutlineTimer />
          {now >= x.deadline
            ? "Syncing status…"
            : "Recovery in " + clock(x.deadline - now)}
        </span>
      </div>
      <div className="flex items-center gap-3 text-xs text-slate-300">
        {x.phase === "Contained" ? (
          <span>Contained · Recovery starts in {clock(x.recoverAt - now)}</span>
        ) : (
          <>
            <span>
              {pending ? "Containment" : "Recovery"} · {pct}%
            </span>
            <progress
              max="100"
              value={pct}
              aria-label={pending ? "Containment" : "Recovery"}
            />
          </>
        )}
      </div>
      <p className="text-xs text-slate-300">
        {x.control
          ? "Applied · " + x.control
          : "Automatic response · " + x.plan.standard}
      </p>
    </>
  );
}

function Evidence({ x }) {
  const [reply, setReply] = useState("");
  const [waiting, setWaiting] = useState(false);
  const p = x.plan;
  async function request() {
    setWaiting(true);
    try {
      const { data } = await api.post("/ai-analyst/chat", {
        message:
          "Training scenario. " +
          p.title +
          ". " +
          p.description +
          " Give three short defensive checks to validate containment and safe recovery. Do not infer real activity.",
      });
      setReply(data.reply);
    } catch {
      setReply("AI analyst unavailable. Use the scenario guidance above.");
    } finally {
      setWaiting(false);
    }
  }
  return (
    <details>
      <summary>
        Investigation guide · {p.technique} · Training risk {p.risk}/100
      </summary>
      <div className="text-xs text-slate-300 space-y-2 pt-3 leading-relaxed">
        <p>
          {p.description} {p.impact}
        </p>
        <p>
          <b>Review</b> · {p.action}
        </p>
        <p>
          <b>Recovery check</b> · {p.recovery}
        </p>
        <p>
          Suggested ATT&amp;CK mapping {p.technique}. The risk score is preset
          for this exercise.
        </p>
        <Button variant="outline" size="sm" onClick={request} loading={waiting}>
          Ask AI for recovery checks
        </Button>
        <p>
          Optional · Sends the generic scenario title and description to Gemini.
          No account details are included.
        </p>
        {reply && (
          <p className="whitespace-pre-wrap" role="status">
            {reply}
          </p>
        )}
      </div>
    </details>
  );
}

function Replay({ x }) {
  const [step, setStep] = useState(x.timeline.length - 1);
  const record = x.timeline[step];
  return (
    <div className="space-y-2 pt-3">
      <p className="text-slate-300">
        Before · {x.plan.baseline} → {x.plan.effect} → {x.plan.baseline}
      </p>
      <label className="block">
        Replay step {step + 1} of {x.timeline.length}
        <input
          className="block w-full mt-2"
          type="range"
          min="0"
          max={x.timeline.length - 1}
          value={step}
          onChange={(e) => setStep(+e.target.value)}
        />
      </label>
      <div className="p-3 rounded-lg bg-slate-950/50" aria-live="polite">
        +{clock(record.at - x.startedAt)} · {record.actor} · {record.text}
      </div>
    </div>
  );
}

function Run({ item, now, reload, operator = false, demo = false, dismiss }) {
  const { profile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [strategy, setStrategy] = useState("standard");
  const x = item.exercise,
    p = x.plan;
  const addressed = profile.id === item.simulationTargetId;
  const verify = ["bruteforce", "suspicious-login"].includes(p.id);
  async function act(action) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api.post("/simulation/runs/" + item._id, {
        action,
        revision: x.revision,
      });
    } catch (e) {
      setError(
        e.response?.data?.message ||
          "Could not confirm this change. Check the current status.",
      );
    } finally {
      await reload();
      setBusy(false);
    }
  }
  const button = (action, text, variant = "outline") => (
    <Button
      size="sm"
      variant={variant}
      disabled={busy}
      onClick={() => act(action)}
    >
      {text}
    </Button>
  );
  return (
    <article
      className="exercise"
      data-phase={x.phase}
      aria-label={p.title + " simulation"}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="lab-mark">
          <MdScience size={16} />
          Simulation
        </span>
        <h3 className="font-semibold text-sm" role="status">
          {p.title} · {x.phase}
        </h3>
        <span className="text-xs text-slate-300">
          {p.severity} · {operator ? x.email : "Your lab account"}
        </span>
        {!operator && !x.active && (
          <button
            className="ml-auto p-1"
            aria-label="Dismiss notification"
            onClick={dismiss}
          >
            <MdClose />
          </button>
        )}
      </div>
      {x.active ? (
        <Progress x={x} now={now} />
      ) : (
        <p>
          {p.baseline}
          {p.id === "ddos" ? " · 100% availability" : ""} ·{" "}
          {item.status === "RESOLVED"
            ? "Incident resolved"
            : "Case open for review"}{" "}
          · {clock(x.endedAt - x.startedAt)} elapsed
        </p>
      )}
      {addressed && <Practice x={x} />}
      {x.reply && <p className="text-teal-200 text-xs">{x.reply}</p>}
      {addressed && x.active && !x.reply && (
        <div className="flex flex-wrap gap-2 items-center">
          {verify ? (
            <>
              <span>Practice check · Was this you?</span>
              {button("verify", "Yes, verify")}
              {button("deny", "No, report")}
            </>
          ) : (
            button("acknowledge", "Acknowledge exercise")
          )}
        </div>
      )}
      {operator && x.active && (
        <div className="flex flex-wrap gap-2 items-center">
          {!x.manual && x.phase !== "Recovering" && (
            <>
              <select
                className="min-w-0 max-w-full p-2 rounded bg-slate-900 border border-slate-600 text-xs"
                aria-label="Mitigation strategy"
                value={strategy}
                onChange={(e) => setStrategy(e.target.value)}
              >
                <option value="standard">{p.standard}</option>
                <option value="alternate">{p.alternate}</option>
              </select>
              {button(strategy, "Mitigate", "primary")}
            </>
          )}
          {x.phase !== "Recovering" && button("recover", "Start recovery")}
          {button("resolve", "Restore & resolve", "success")}
          {button("stop", "Emergency stop", "dangerOutline")}
        </div>
      )}
      {x.policy && <ControlPanel item={item} operator={operator} demo={demo} />}
      {operator && <Evidence x={x} />}
      {operator && !x.active && <Replay x={x} />}
      <div className="flex flex-wrap gap-3 items-center text-xs">
        <Link
          className="text-sky-300 hover:underline"
          to={"/incidents?case=" + item._id}
        >
          {operator ? "Investigate case" : "View incident"} →
        </Link>
        {operator && (
          <button
            className="text-sky-300 hover:underline"
            onClick={() =>
              download(
                "/incidents/" + item._id + "/report",
                "exercise-" + item._id + ".txt",
              ).catch(() => setError("Report unavailable."))
            }
          >
            Download report
          </button>
        )}
        {!operator && (
          <span className="text-slate-400">
            Training only · Real access is unchanged.
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className="text-rose-300">
          {error}
        </p>
      )}
    </article>
  );
}

export function TargetNotice() {
  const { runs, now, reload, error } = useExercises(true);
  const [hidden, setHidden] = useState([]);
  const visible = runs.filter(
    (r) =>
      r.exercise.active ||
      (now - r.exercise.endedAt < 60000 && !hidden.includes(r._id)),
  );
  if (!visible.length) return null;
  return (
    <div className="px-3 py-2 space-y-2 max-h-[45dvh] overflow-y-auto bg-slate-950/50">
      {error && <p role="alert">Lab status may be out of date.</p>}
      {visible.map((item) => (
        <Run
          key={item._id}
          item={item}
          now={now}
          reload={reload}
          dismiss={() => setHidden((old) => [...old, item._id])}
        />
      ))}
    </div>
  );
}

function Metrics({ history }) {
  const completed = history.filter((x) => x.phase === "Restored");
  function average(rows, key) {
    if (!rows.length) return "—";
    const ms =
      rows.reduce((sum, x) => sum + x[key] - x.startedAt, 0) / rows.length;
    return ms < 1000 ? Math.round(ms) + " ms" : (ms / 1000).toFixed(1) + " s";
  }
  const interventions = completed.filter((x) => x.manual);
  const saved = interventions.map((x) => 120000 - (x.endedAt - x.detectedAt));
  const stats = [
    ["Detection · MTTD", average(history, "detectedAt")],
    [
      "Containment · MTTC",
      average(
        history.filter((x) => x.containedAt),
        "containedAt",
      ),
    ],
    ["Recovery · MTTR", average(completed, "endedAt")],
    ["Completion", Math.round((100 * completed.length) / history.length) + "%"],
    [
      "Time saved",
      saved.length
        ? Math.round(saved.reduce((n, v) => n + v, 0) / saved.length / 1000) +
          " s"
        : "—",
    ],
  ];
  return (
    <section className="my-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
        {stats.map(([name, value]) => (
          <div key={name} className="rounded-xl bg-slate-900 p-3">
            <p className="text-xs text-slate-400">{name}</p>
            <strong className="text-xl">{value}</strong>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-400 mt-3 leading-relaxed">
        Last {history.length} ended exercises · {completed.length} restored.
        Times start at launch and include only reached milestones. Time saved
        compares manually mitigated completions with the 120-second automatic
        schedule. These are simulated timings.
      </p>
    </section>
  );
}

export function ExerciseMonitor({ demo }) {
  const { runs, now, reload, error } = useExercises();
  const active = runs.filter((r) => r.exercise.active);
  const history = runs.filter((r) => !r.exercise.active);
  return (
    <>
      {error && (
        <button onClick={reload} className="text-amber-200">
          Exercise updates unavailable · Retry
        </button>
      )}
      {!!active.length && (
        <section className="space-y-3 mb-5">
          <h2 className="font-semibold">Live exercises · {active.length}</h2>
          {active.map((item) => (
            <Run
              key={item._id}
              operator
              demo={demo}
              item={item}
              now={now}
              reload={reload}
            />
          ))}
        </section>
      )}
      {!!history.length && (
        <details className="mb-5 border border-slate-700 rounded-xl p-4">
          <summary className="text-sm cursor-pointer">
            Exercise history and performance · Latest{" "}
            {history[0].exercise.plan.title} — {history[0].exercise.phase}
          </summary>
          <Metrics history={history.map((r) => r.exercise)} />
          {history.map((item) => (
            <details
              key={item._id}
              className="py-3 border-t border-slate-700 text-sm"
            >
              <summary className="cursor-pointer break-all">
                {item.exercise.plan.title} · {item.exercise.email} ·{" "}
                {item.exercise.phase} ·{" "}
                {new Date(item.exercise.endedAt).toLocaleString()}
              </summary>
              <Run operator demo={demo} item={item} now={now} reload={reload} />
            </details>
          ))}
        </details>
      )}
    </>
  );
}
