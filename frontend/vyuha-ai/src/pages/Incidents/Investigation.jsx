import { download } from "../../services/download";
import { useEffect, useState } from "react";
import api from "../../services/api";
import Button from "../../components/common/Button";

export default function Investigation({ incident, editable, refresh }) {
  const [team, setTeam] = useState([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api
      .get("/auth/team")
      .then(({ data }) => setTeam(data.members))
      .catch(() => setError("Could not load investigators."));
  }, []);
  const canEdit = editable && incident.status === "OPEN";
  async function save(payload) {
    setBusy(true);
    setError("");
    try {
      await api.patch("/incidents/" + incident._id, payload);
      if (payload.note) setNote("");
    } catch (err) {
      setError(err.response?.data?.message || "Could not save change.");
    } finally {
      await refresh();
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3">
      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          download(
            "/incidents/" + incident._id + "/report",
            "investigation-" + incident._id + ".txt",
          ).catch(() => setError("Report unavailable."))
        }
      >
        Download investigation report
      </Button>
      <label className="flex justify-between items-center">
        Assigned investigator
        <select
          className="bg-slate-900 border border-slate-700 rounded-lg p-2"
          disabled={!canEdit || busy}
          value={incident.assigneeId || ""}
          onChange={(e) =>
            save({ assigneeId: e.target.value || null, version: incident.__v })
          }
        >
          <option value="">Unassigned</option>
          {team
            .filter(
              (m) =>
                m._id === incident.assigneeId ||
                (m.status === "active" && m.role !== "viewer"),
            )
            .map((m) => (
              <option key={m._id} value={m._id}>
                {m.name}
              </option>
            ))}
        </select>
      </label>
      <h3>Investigation notes</h3>
      {!incident.notes?.length && (
        <p className="text-slate-400">No notes yet.</p>
      )}
      {incident.notes?.map((n) => (
        <article key={n._id} className="p-3 bg-slate-900 rounded-lg">
          <p className="text-slate-400 text-xs">
            {n.author} · {new Date(n.createdAt).toLocaleString()}
          </p>
          <p className="whitespace-pre-wrap break-words">{n.body}</p>
        </article>
      ))}
      {canEdit && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save({ note });
          }}
        >
          <textarea
            aria-label="Investigation note"
            maxLength={2000}
            className="w-full rounded-lg p-3 bg-slate-900 mb-2"
            placeholder="Add evidence or next steps"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button type="submit" disabled={busy || !note.trim()}>
            Add note
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-rose-400">
          {error}
        </p>
      )}
    </section>
  );
}
