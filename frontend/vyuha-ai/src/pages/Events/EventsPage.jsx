import { useEffect, useState } from "react";
import api from "../../services/api";
import CommandCenterLayout from "../../layouts/CommandCenterLayout";
import Button from "../../components/common/Button";
import { useAuth } from "../../hooks/useAuth";
import { useSocket } from "../../hooks/useSocket";

export default function EventsPage() {
  const { role } = useAuth();
  const socket = useSocket();
  const [events, setEvents] = useState([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let timer;
    const refresh = () =>
      api
        .get("/events")
        .then(({ data }) => setEvents(data.events))
        .catch(() => setMessage("Unable to load records."));
    const changed = (activity) => {
      if (activity.action === "SENSOR_IMPORT") {
        clearTimeout(timer);
        timer = setTimeout(refresh, 250);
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
  }, [socket]);

  async function submit(e) {
    e.preventDefault();
    const file = e.currentTarget.elements.source.files[0];
    if (file.size > 95000) return setMessage("Choose a file under 95 KB.");
    setBusy(true);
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
        data.imported +
          " imported · " +
          data.duplicates +
          " duplicates skipped",
      );
      setEvents((await api.get("/events")).data.events);
    } catch (err) {
      setMessage(
        err.response?.data?.message || "Check the JSON format and connection.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <CommandCenterLayout>
      <h1 className="text-2xl font-bold">Sensor events</h1>
      <p className="text-sm text-slate-400 mt-2">
        Latest 100 records by observation time · {events.length} shown
      </p>
      {role !== "viewer" && (
        <form
          onSubmit={submit}
          className="my-5 p-5 bg-slate-900 rounded-xl border border-slate-800 space-y-3"
        >
          <h2 className="font-semibold">Import sensor logs</h2>
          <p className="text-slate-400 text-sm">
            Use authorized Zeek connection records or Suricata EVE alerts.
            Upload up to 100 records as a JSON array or one JSON object per
            line. Imported alerts count toward operational metrics.
          </p>
          <div className="flex flex-wrap gap-3 items-center">
            <input
              aria-label="Sensor logs"
              type="file"
              name="source"
              required
              className="file:bg-slate-700 file:p-2 file:rounded-lg file:mr-3 text-sm max-w-full"
            />
            <Button type="submit" loading={busy}>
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
      <ul className="divide-y divide-slate-800 mt-4">
        {events.map((item) => (
          <li key={item._id} className="py-4 space-y-1 break-words">
            <div className="text-xs text-slate-400">
              {item.source} · {new Date(item.observedAt).toLocaleString()}{" "}
              {item.severity}
            </div>
            <p>{item.description}</p>
            <code className="text-blue-300 text-sm">
              {item.from} → {item.to}
            </code>
          </li>
        ))}
      </ul>
      {!events.length && (
        <p className="text-slate-400 text-sm">No sensor records to display.</p>
      )}
    </CommandCenterLayout>
  );
}
