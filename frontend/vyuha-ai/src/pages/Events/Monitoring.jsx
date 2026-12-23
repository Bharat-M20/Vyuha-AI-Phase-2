import { useState, useEffect, useCallback } from "react";
import { MdSensors, MdDownload, MdOutlineTimeline } from "react-icons/md";
import Button from "../../components/common/Button";
import { download } from "../../services/download";
import api from "../../services/api";

export function Collector({ admin }) {
  const [collector, setCollector] = useState();
  const [secret, setSecret] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get("/events/collector");
      setCollector(data.collector);
      if (!data.collector) setSecret("");
    } catch {
      setCollector(undefined);
    }
  }, []);
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => clearInterval(timer);
  }, [refresh]);
  async function change(revoke) {
    setBusy(true);
    setMessage("");
    try {
      if (revoke) {
        await api.delete("/events/collector");
        setSecret("");
      } else {
        const { data } = await api.post("/events/collector", {});
        setSecret(data.key);
      }
    } catch (err) {
      setMessage(err.response?.data?.message || "Collector key update failed.");
    } finally {
      await refresh();
      setConfirm(false);
      setBusy(false);
    }
  }
  const active = collector?.active;
  const status =
    collector === undefined
      ? "Status unavailable"
      : !collector
        ? "Not configured"
        : active
          ? "Connected"
          : collector.lastSeen
            ? "Stale"
            : "Waiting for logs";
  return (
    <section className="rounded-xl bg-[#10192b] border border-slate-800 mb-3 p-4">
      <div className="flex items-center flex-wrap justify-between gap-3">
        <div className="flex items-center gap-3">
          <MdSensors className="text-sky-400" size={24} />
          <div>
            <h2 className="font-semibold text-sm">
              Log collector{" "}
              <span
                className={
                  "ml-2 text-xs " +
                  (active ? "text-emerald-300" : "text-slate-400")
                }
              >
                {status}
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {collector?.lastSeen
                ? "Last check-in · " +
                  new Date(collector.lastSeen).toLocaleString()
                : "Continuous Zeek and Suricata log forwarding"}
            </p>
          </div>
        </div>
        {admin &&
          collector !== undefined &&
          (collector ? (
            confirm ? (
              <div className="flex gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  disabled={busy}
                  onClick={() => change(true)}
                >
                  Stop collector and revoke
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirm(false)}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => setConfirm(true)}
              >
                Revoke key
              </Button>
            )
          ) : (
            <Button
              size="sm"
              variant="secondary"
              loading={busy}
              onClick={() => change(false)}
            >
              Create collector key
            </Button>
          ))}
      </div>
      {secret && (
        <div className="text-xs mt-4 space-y-2">
          <p className="text-amber-200">
            Copy this upload-only key now. It will disappear when you leave.
          </p>
          <input
            className="p-2 rounded bg-slate-950 w-full font-mono"
            aria-label="Collector key"
            readOnly
            value={secret}
            onFocus={(e) => e.target.select()}
          />
          <button
            className="text-sky-300 cursor-pointer"
            onClick={() => setSecret("")}
          >
            Hide key
          </button>
        </div>
      )}
      {message && (
        <p role="alert" className="text-rose-300 text-sm mt-2">
          {message}
        </p>
      )}
      {admin && (
        <details className="text-xs text-slate-400 mt-3 leading-5">
          <summary className="text-sky-300 cursor-pointer">
            Connect a sensor
          </summary>
          <p className="mt-2">
            On the sensor host, run the collector from the repository with
            Python 3. Replace the path with a newline-delimited JSON log and
            enter the key at the prompt.
          </p>
          <code className="block text-slate-200 bg-slate-950 my-2 p-2 rounded break-all">
            python tools/stream_logs.py "path/to/conn.log"
          </code>
          <p>
            By default the collector follows new lines and posts to the local
            app on port 8080. Add --from-start on first use to include existing
            lines. Use --server with a trusted HTTPS origin for a remote
            deployment. Keep the process running.
          </p>
        </details>
      )}
    </section>
  );
}

export function Findings({ assessment }) {
  if (!assessment?.findings?.length) return null;
  return (
    <ul className="text-xs leading-5 space-y-1 mt-2">
      {assessment.findings.map((finding, i) => (
        <li
          key={i}
          className="border-l-2 border-amber-400/60 bg-amber-400/5 rounded-r py-2 px-3"
        >
          <span className="text-amber-200 font-medium inline-flex gap-1 items-center">
            <MdOutlineTimeline />
            {finding.kind}
          </span>
          <span className="text-slate-300"> · {finding.detail}</span>
          {finding.technique && (
            <a
              rel="noreferrer"
              target="_blank"
              href={
                "https://attack.mitre.org/techniques/" + finding.technique + "/"
              }
              className="block hover:underline text-sky-300"
            >
              Possible ATT&amp;CK {finding.technique} · {finding.techniqueName}{" "}
              ↗
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

export function Feedback({ item, labels, editable, refresh }) {
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!item.assessment?.version) return null;
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.put("/events/" + item._id + "/feedback", {
        version: item.__v,
        label,
      });
      setLabel("");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save feedback.");
    } finally {
      await refresh();
      setBusy(false);
    }
  }
  return (
    <div className="text-xs">
      {item.feedback && (
        <p className="text-emerald-300">
          Reviewed · {item.feedback.label} · {item.feedback.by}
        </p>
      )}
      {editable && (
        <details className="mt-1">
          <summary className="text-slate-300 cursor-pointer hover:text-white">
            {item.feedback ? "Revise label" : "Label for retraining"}
          </summary>
          <form
            onSubmit={submit}
            className="mt-2 flex gap-2 items-center flex-wrap"
          >
            <select
              required
              aria-label="Verified class"
              className="bg-slate-950 p-2 border border-slate-700 rounded"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            >
              <option value="">Verified class</option>
              {labels.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <Button type="submit" size="sm" disabled={!label || busy}>
              Save label
            </Button>
            <p className="w-full text-slate-400">
              Use verified evidence. Normal removes a pending review. Existing
              incidents stay open.
            </p>
          </form>
          {error && (
            <p role="alert" className="text-rose-300">
              {error}
            </p>
          )}
        </details>
      )}
    </div>
  );
}

export function ExportReviews() {
  const [error, setError] = useState("");
  async function save() {
    setError("");
    try {
      await download("/events/feedback.csv", "reviewed-flows.csv");
    } catch (err) {
      setError(
        err.response?.status === 404
          ? "No verified labels yet."
          : err.response?.status === 413
            ? "Export exceeds 10,000 rows."
            : "Export failed.",
      );
    }
  }
  return (
    <div>
      <Button icon={MdDownload} size="sm" variant="outline" onClick={save}>
        Export labels
      </Button>
      {error && (
        <p role="alert" className="text-xs text-amber-300">
          {error}
        </p>
      )}
    </div>
  );
}
