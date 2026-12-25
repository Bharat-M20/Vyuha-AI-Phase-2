import { Validation } from "./Analysis";
import { ExerciseMonitor } from "./Exercise";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  MdCheckCircle,
  MdCloudQueue,
  MdCode,
  MdFileUpload,
  MdHistory,
  MdLockOpen,
  MdLogin,
  MdPerson,
  MdPlayArrow,
  MdRefresh,
  MdSecurity,
  MdVpnKey,
  MdWifiTethering,
  MdScience,
} from "react-icons/md";
import CommandCenterLayout from "../../layouts/CommandCenterLayout";
import SectionHeader from "../../components/common/SectionHeader";
import Card from "../../components/common/Card";
import Badge from "../../components/common/Badge";
import Button from "../../components/common/Button";
import { useAuth } from "../../hooks/useAuth";
import { useSocket } from "../../hooks/useSocket";
import api from "../../services/api";

const scenarioIcons = {
  bruteforce: MdVpnKey,
  "port-scan": MdWifiTethering,
  ddos: MdCloudQueue,
  "suspicious-login": MdLogin,
  "sql-injection": MdCode,
  "insider-threat": MdPerson,
  "abnormal-transfer": MdFileUpload,
};

export default function SimulationPage() {
  const { profile } = useAuth();
  const socket = useSocket();
  const [lab, setLab] = useState(null);
  const [targetId, setTargetId] = useState("");
  const [demo, setDemo] = useState(false);
  const [scenarioId, setScenarioId] = useState("bruteforce");
  const [pending, setPending] = useState("");
  const [loadError, setLoadError] = useState("");
  const [feedback, setFeedback] = useState(null);
  const monitor = useRef(null);
  const revision = useRef(0);

  // Socket notifications and a completed POST can refresh the same list.
  // Ignore late responses and keep the operator's selection across updates.
  const refresh = useCallback(async () => {
    const current = ++revision.current;
    try {
      const { data } = await api.get("/simulation/users");
      if (revision.current !== current) return;
      setLab(data);
      setLoadError("");
      setTargetId((previous) => previous || data.users[0]?._id || "");
    } catch {
      if (revision.current === current)
        setLoadError("Could not refresh lab accounts. Try refreshing again.");
    }
  }, []);
  useEffect(() => {
    const onActivity = (event) => {
      if (event.isSimulated && event.simulationTargetId) refresh();
    };
    refresh();
    socket.on("connect", refresh);
    socket.on("team:updated", refresh);
    socket.on("exercise:changed", refresh);
    socket.on("activity:created", onActivity);
    return () => {
      revision.current += 1;
      socket.off("connect", refresh);
      socket.off("team:updated", refresh);
      socket.off("exercise:changed", refresh);
      socket.off("activity:created", onActivity);
    };
  }, [socket, refresh]);

  const target = lab?.users.find((user) => user._id === targetId);
  const scenario = lab?.scenarios.find((item) => item.id === scenarioId);
  const locked = target?.status === "locked";
  const needsReset = locked && scenarioId === "bruteforce";
  const busy = Boolean(pending);

  async function execute(action) {
    if (busy || !target) return;
    setFeedback(null);
    setPending(action);
    try {
      await api.post("/simulation/" + action, { targetUserId: targetId });
      if (action !== "reset-user")
        monitor.current?.scrollIntoView({ block: "start" });
      setFeedback({
        text:
          action === "reset-user"
            ? "Reset the simulated lock and failed attempts for " +
              target.email +
              "."
            : scenario.title +
              " · Created a lab alert and incident for " +
              target.email +
              ".",
      });
    } catch (error) {
      setFeedback({
        error: true,
        text:
          error.response?.data?.message ||
          "Could not confirm the result. Check recent activity before retrying.",
      });
    } finally {
      await refresh();
      setPending("");
    }
  }

  return (
    <CommandCenterLayout>
      <SectionHeader
        tag={profile.organization}
        title="Threat Simulation Lab"
        subtitle="Practice triage with synthetic alerts and incidents. Simulations never change real sign-ins or send network traffic to a target."
        actions={
          <Button
            size="sm"
            variant="outline"
            icon={MdRefresh}
            onClick={refresh}
            disabled={busy}
          >
            Refresh
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2 items-center justify-between">
        <h2 className="font-semibold">Response console</h2>
        <button
          aria-pressed={demo}
          className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium"
          onClick={() => setDemo(!demo)}
        >
          {demo ? "Exit evaluator mode" : "Evaluator mode"}
        </button>
      </div>
      {demo && (
        <p className="mb-3 text-sm text-sky-200">
          Launch a scenario below. Compare the rule with the flow prediction,
          test the control after 15 seconds, then open the case report in
          exercise history.
        </p>
      )}
      <Validation />
      <section className="mb-5 rounded-xl border border-violet-400/30 bg-violet-500/10 p-4">
        <h2 className="text-sm font-semibold text-violet-200">
          Automatic response schedule
        </h2>
        <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            "Viewer notified",
            "Containment",
            "Recovery starts",
            "Service restored",
          ].map((step, i) => (
            <div key={step} className="border-l-2 border-violet-400/60 pl-3">
              <b className="text-base">
                {["Launch", "15 sec", "60 sec", "120 sec"][i]}
              </b>
              <div className="text-xs text-slate-300">{step}</div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-300">
          Choose a signed-in teammate to see the warning in their browser. You
          can intervene at any stage.
        </p>
      </section>
      <div ref={monitor} className="scroll-mt-4">
        <ExerciseMonitor demo={demo} />
      </div>
      {loadError && (
        <p role="alert" className="text-sm text-rose-300 mb-4">
          {loadError}
        </p>
      )}
      {!lab && !loadError && (
        <p role="status" className="text-slate-400">
          Loading team members…
        </p>
      )}
      {lab && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2 items-start">
            <Card
              title="Simulation target"
              icon={MdPerson}
              actions={
                <Badge size="sm" color="cyan">
                  Lab only
                </Badge>
              }
            >
              <label
                htmlFor="target"
                className="text-xs text-slate-300 font-medium"
              >
                Team member or demo account
              </label>
              <select
                id="target"
                className="block w-full mt-2 mb-4 p-3 rounded-lg bg-slate-900 border border-slate-700 text-sm focus:border-blue-400"
                disabled={busy}
                value={target ? targetId : ""}
                onChange={(e) => {
                  setTargetId(e.target.value);
                  setFeedback(null);
                }}
              >
                {!target && (
                  <option disabled value="">
                    Select a target
                  </option>
                )}
                {lab.users.map((user) => (
                  <option key={user._id} value={user._id}>
                    {user.name} — {user.email} ·{" "}
                    {user.role === "test" ? "Demo" : user.role}{" "}
                    {user.status === "locked" ? "· Lab locked" : ""}
                  </option>
                ))}
              </select>
              {lab.users.length === 2 && (
                <p className="mb-4 text-xs text-slate-400">
                  Only members who joined this organization appear here. Check
                  Team for your roster.
                </p>
              )}
              {target && (
                <>
                  <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-4 space-y-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{target.name}</p>
                        <p className="text-xs break-all text-slate-400 mt-1">
                          {target.email}
                        </p>
                      </div>
                      <Badge color={locked ? "red" : "green"}>
                        {locked ? "Lab locked" : "Lab active"}
                      </Badge>
                    </div>
                    <div className="border-t border-slate-800 pt-3 flex items-center justify-between text-xs gap-2">
                      <span className="text-slate-400">
                        Simulated failed attempts
                      </span>
                      <strong>{target.failedLoginAttempts}</strong>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    className="w-full mt-3"
                    size="sm"
                    icon={MdLockOpen}
                    loading={pending === "reset-user"}
                    disabled={busy || !locked || Boolean(loadError)}
                    onClick={() => execute("reset-user")}
                  >
                    Reset lab state
                  </Button>
                </>
              )}
              {scenario && (
                <section className="mt-5 border-t border-slate-800 pt-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm">{scenario.title}</h3>
                    <Badge
                      size="sm"
                      color={scenario.severity === "HIGH" ? "red" : "yellow"}
                    >
                      {scenario.severity}
                    </Badge>
                  </div>
                  <p className="text-slate-400 text-sm mt-2">
                    {scenario.description}
                    <span className="block mt-2 text-sky-200">
                      {[
                        "ddos",
                        "bruteforce",
                        "port-scan",
                        "sql-injection",
                      ].includes(scenario.id)
                        ? "Rule + CICIDS2017 flow replay"
                        : "Rule-based exercise"}
                    </span>
                  </p>
                  <p className="text-xs mt-3 text-blue-300">
                    {scenario.effect} · Automatic recovery in 2 minutes
                  </p>
                  <p className="mt-2 text-xs text-slate-400">
                    {scenario.standard}.{" "}
                    {target?.role === "test"
                      ? "Demo targets have no signed-in viewer. Select a teammate to send an in-app notice."
                      : "The selected teammate receives a lab notice while signed in."}
                  </p>
                  {needsReset && (
                    <p className="text-xs text-amber-300 mt-3">
                      Reset this target’s lab state before repeating brute
                      force.
                    </p>
                  )}
                  <Button
                    className="mt-4 w-full"
                    icon={MdPlayArrow}
                    loading={pending === scenarioId}
                    disabled={
                      busy || !target || needsReset || Boolean(loadError)
                    }
                    onClick={() => execute(scenarioId)}
                  >
                    Launch Simulation
                  </Button>
                </section>
              )}
              {feedback && (
                <p
                  role={feedback.error ? "alert" : "status"}
                  className={
                    "mt-3 text-sm break-words " +
                    (feedback.error ? "text-rose-300" : "text-emerald-300")
                  }
                >
                  {feedback.text}
                </p>
              )}
            </Card>
            <Card title="Scenario" icon={MdScience} bodyClassName="p-3">
              <div className="grid gap-1.5">
                {lab.scenarios.map((item) => {
                  const Icon = scenarioIcons[item.id] || MdSecurity;
                  const selected = item.id === scenarioId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected}
                      disabled={busy}
                      onClick={() => {
                        setScenarioId(item.id);
                        setFeedback(null);
                      }}
                      className={
                        "flex items-center gap-3 p-3 text-left rounded-lg border transition-colors disabled:opacity-70 " +
                        (selected
                          ? "bg-blue-500/10 border-blue-500/60 text-blue-300"
                          : "text-slate-300 border-transparent hover:bg-slate-800/60")
                      }
                    >
                      <Icon size={19} className="shrink-0" />
                      <span className="text-sm font-medium">{item.title}</span>
                      {selected && (
                        <MdCheckCircle className="ml-auto shrink-0" size={18} />
                      )}
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>
          <Card
            title="Recent lab activity"
            icon={MdHistory}
            subtitle="Shared across your organization"
          >
            {!lab.history.length && (
              <p className="text-sm text-slate-400">
                New simulations and resets will appear here.
              </p>
            )}
            <ol className="divide-y divide-slate-800">
              {lab.history.map((entry) => (
                <li
                  key={entry._id}
                  className="flex flex-wrap items-center gap-x-5 gap-y-1 py-3 first:pt-0 last:pb-0 text-sm"
                >
                  <time
                    dateTime={entry.createdAt}
                    className="font-mono text-xs text-slate-400"
                  >
                    {new Date(entry.createdAt).toLocaleString()}
                  </time>
                  <span className="break-all text-slate-200">
                    {entry.details}
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}
    </CommandCenterLayout>
  );
}
