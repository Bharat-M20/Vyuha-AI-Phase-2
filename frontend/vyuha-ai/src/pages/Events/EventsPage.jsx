import { Collector, Findings, Feedback, ExportReviews } from "./Monitoring";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import CommandCenterLayout from "../../layouts/CommandCenterLayout";
import SectionHeader from "../../components/common/SectionHeader";
import Button from "../../components/common/Button";
import { useAuth } from "../../hooks/useAuth";
import { useSocket } from "../../hooks/useSocket";
import FlowAssessment, { ModelDetails } from "./FlowAssessment";

const pending = (event) =>
  event.assessment?.review &&
  event.feedback?.label !== "Normal" &&
  !event.incidentStatus &&
  event.severity !== "HIGH";
const filters = {
  "All records": () => true,
  "Awaiting review": pending,
  Patterns: (event) => event.assessment?.findings?.length,
  Reviewed: (event) => !!event.feedback,
  Scored: (event) => !!event.assessment?.version,
  Unscored: (event) => !event.assessment?.version,
};

export default function EventsPage() {
  const { role } = useAuth();
  const canEdit = ["admin", "analyst"].includes(role);
  const socket = useSocket();
  const [feed, setFeed] = useState({ events: [] });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [filter, setFilter] = useState("All records");
  const [priority, setPriority] = useState(false);
  const latest = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++latest.current;
    try {
      const { data } = await api.get("/events");
      if (id === latest.current) setFeed(data);
    } catch {
      if (id === latest.current) setMessage("Unable to load records.");
    }
  }, []);
  useEffect(() => {
    let timer;
    const changed = (activity) => {
      if (
        [
          "SENSOR_IMPORT",
          "FLOW_REVIEW",
          "INCIDENT_RESOLVED",
          "FLOW_LABELED",
        ].includes(activity.action)
      ) {
        if (!timer)
          timer = setTimeout(() => {
            timer = null;
            refresh();
          }, 350);
      }
    };
    refresh();
    socket.on("connect", refresh);
    socket.on("activity:created", changed);
    return () => {
      clearTimeout(timer);
      socket.off("connect", refresh);
      socket.off("activity:created", changed);
    };
  }, [socket, refresh]);

  async function submit(e) {
    e.preventDefault();
    const file = e.currentTarget.elements.source.files[0];
    if (file.size > 95000) return setMessage("Choose a file under 95 KB.");
    setBusy("upload");
    try {
      const text = (await file.text()).trim();
      const rows = text.startsWith("[")
        ? JSON.parse(text)
        : text
            .split(/\r?\n/)
            .filter(Boolean)
            .map((line) => JSON.parse(line));
      const { data } = await api.post("/events", rows);
      setMessage(
        [
          data.imported + " imported",
          data.scored + " scored",
          data.flagged + " flagged",
          data.duplicates + " duplicates skipped",
        ].join(" · "),
      );
      setFilter("All records");
      await refresh();
    } catch (err) {
      setMessage(
        err.response?.data?.message || "Check the JSON format and connection.",
      );
    } finally {
      setBusy("");
    }
  }

  async function escalate(id) {
    setBusy(id);
    try {
      await api.post("/events/" + id + "/incident", {});
      setMessage("Incident created for team review.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not open incident.");
    } finally {
      await refresh();
      setBusy("");
    }
  }

  const visible = feed.events.filter(filters[filter]);
  if (priority)
    visible.sort(
      (a, b) => (b.assessment?.risk ?? -1) - (a.assessment?.risk ?? -1),
    );
  return (
    <CommandCenterLayout>
      <SectionHeader
        actions={role === "admin" && <ExportReviews />}
        title="Sensor events"
        tag="Detection"
        subtitle="The latest 100 records by observation time. Model suggestions require human review."
      />
      <Collector admin={role === "admin"} />
      <ModelDetails model={feed.model} />
      {canEdit && (
        <form
          onSubmit={submit}
          className="my-5 p-5 bg-slate-900 rounded-xl border border-slate-800 space-y-3"
        >
          <h2 className="font-semibold">Import sensor logs</h2>
          <p className="text-slate-400 text-sm">
            Upload authorized Zeek connections or Suricata EVE alerts as a JSON
            array or one object per line. Include protocol, duration and
            directional counts for scoring. Up to 100 records and 95 KB. Alerts
            count toward operational metrics.
          </p>
          <div className="flex flex-wrap gap-3 items-center">
            <input
              aria-label="Sensor logs"
              type="file"
              name="source"
              required
              className="file:bg-slate-700 file:p-2 file:rounded-lg file:mr-3 text-sm max-w-full"
            />
            <Button type="submit" disabled={!!busy} loading={busy === "upload"}>
              Import records
            </Button>
          </div>
        </form>
      )}
      {message && (
        <p className="text-sky-300 text-sm my-4" role="status">
          {message}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 my-5">
        <div className="flex gap-2 flex-wrap">
          {Object.entries(filters).map(([name, test]) => (
            <button
              key={name}
              aria-pressed={filter === name}
              onClick={() => setFilter(name)}
              className={
                "text-xs px-3 py-2 cursor-pointer rounded-lg " +
                (filter === name
                  ? "bg-blue-600 text-white"
                  : "bg-slate-800 text-slate-300")
              }
            >
              {name} · {feed.events.filter(test).length}
            </button>
          ))}
        </div>
        <select
          aria-label="Sort sensor events"
          className="rounded-lg bg-slate-900 text-xs p-2 border border-slate-700"
          onChange={(e) => setPriority(e.target.value === "risk")}
        >
          <option value="time">Newest first</option>
          <option value="risk">Highest risk first</option>
        </select>
      </div>
      <ul className="divide-y divide-slate-800">
        {visible.map((item) => (
          <li
            key={item._id}
            className="flex flex-wrap gap-4 justify-between py-5 items-center"
          >
            <div className="space-y-1 break-words min-w-0">
              <div className="text-xs text-slate-400">
                {item.streamed && "Stream · "}
                {item.source} · {new Date(item.observedAt).toLocaleString()}{" "}
                {item.severity}
              </div>
              <p className="font-medium">{item.description}</p>
              <code className="text-slate-300 text-xs">
                {item.from} → {item.to}
                {item.port ? " · Port " + item.port : ""}
              </code>
              <FlowAssessment assessment={item.assessment} />
              <Findings assessment={item.assessment} />
              {canEdit && <Link to={"/research?event="+item._id} className="text-xs text-sky-300 hover:underline">Inspect graph evidence →</Link>}
              <Feedback
                item={item}
                labels={feed.labels}
                editable={canEdit}
                refresh={refresh}
              />
            </div>
            <div className="flex items-center gap-4 flex-wrap">
              {item.assessment?.risk != null && (
                <div className="text-xs">
                  <span className="text-slate-400">Risk </span>
                  <strong
                    className={
                      item.assessment.risk >= 90
                        ? "text-amber-300"
                        : "text-slate-200"
                    }
                  >
                    {item.assessment.risk}/100
                  </strong>
                </div>
              )}
              {item.incidentStatus ? (
                <Link
                  to={"/incidents?sensor=" + item._id}
                  className="text-xs text-sky-300 hover:underline"
                >
                  Incident {item.incidentStatus.toLowerCase()} →
                </Link>
              ) : (
                pending(item) && (
                  <>
                    <span className="text-xs text-amber-300">
                      Awaiting review
                    </span>
                    {canEdit && (
                      <Button
                        size="sm"
                        loading={busy === item._id}
                        disabled={!!busy}
                        onClick={() => escalate(item._id)}
                      >
                        Open incident
                      </Button>
                    )}
                  </>
                )
              )}
            </div>
          </li>
        ))}
      </ul>
      {!visible.length && (
        <p className="text-slate-400 text-sm py-4">
          No matching sensor records.
        </p>
      )}
    </CommandCenterLayout>
  );
}
