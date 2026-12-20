import { useEffect, useState } from "react";
import { useAuth } from "../../hooks/useAuth";
import { useSocket } from "../../hooks/useSocket";
import api from "../../services/api";
import Button from "../../components/common/Button";
import CommandCenterLayout from "../../layouts/CommandCenterLayout";

const field =
  "rounded-lg bg-slate-900 px-3 py-2 border border-slate-700 text-sm text-slate-100";
const panel = "rounded-xl border border-slate-800 bg-[#0e1322] p-5";

export default function TeamPage() {
  const { profile, role } = useAuth();
  const socket = useSocket();
  const [members, setMembers] = useState([]);
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sessions, setSessions] = useState([]);
  useEffect(() => {
    api
      .get("/auth/sessions")
      .then(({ data }) => setSessions(data.sessions))
      .catch(() => setError("Could not load sessions."));
  }, []);
  async function revoke(id) {
    try {
      await api.delete("/auth/sessions/" + id);
      setSessions((list) => list.filter((s) => s._id !== id));
    } catch {
      setError("Could not end session.");
    }
  }
  const admin = role === "admin";
  useEffect(() => {
    let revision = 0;
    const refresh = async () => {
      const current = ++revision;
      try {
        const { data } = await api.get("/auth/team");
        if (current === revision) setMembers(data.members);
      } catch {
        if (current === revision) setError("Could not load the team.");
      }
    };
    const events = ["connect", "presence:updated", "team:updated"];
    events.forEach((event) => socket.on(event, refresh));
    refresh();
    return () => {
      ++revision;
      events.forEach((event) => socket.off(event, refresh));
    };
  }, [socket]);
  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    setInvite(null);
    try {
      const { data } = await api.post("/auth/invite", fields);
      setInvite({ ...fields, ...data });
    } catch (err) {
      setError(err.response?.data.message || "Could not issue invitation.");
    } finally {
      setBusy(false);
    }
  }
  async function change(member, changes) {
    setBusy(true);
    setError("");
    try {
      await api.patch("/auth/team/" + member._id, {
        role: member.role,
        status: member.status,
        ...changes,
      });
      setMembers((await api.get("/auth/team")).data.members);
    } catch {
      setError("Could not update this member.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <CommandCenterLayout>
      <div className="space-y-6">
        <header>
          <p className="text-blue-400 uppercase tracking-widest text-xs font-semibold">
            {profile.organization}
          </p>
          <h1 className="text-2xl font-bold mt-2">Team</h1>
          <p className="text-sm mt-2 text-slate-400">
            {members.length} {members.length === 1 ? "member" : "members"} ·{" "}
            {members.filter((m) => m.online).length} online
          </p>
        </header>
        {admin && (
          <section className={panel}>
            <h2 className="font-semibold">Invite a teammate</h2>
            <p className="mt-1 mb-4 text-sm text-slate-400">
              Analysts can run simulations and resolve incidents. Viewers have
              read-only access to alerts and incidents.
            </p>
            <form onSubmit={submit} className="flex flex-wrap gap-3">
              <input
                className={field + " flex-1 min-w-0"}
                type="email"
                name="email"
                aria-label="Teammate email"
                placeholder="Email address"
                required
              />
              <select
                className={field}
                name="role"
                aria-label="Invitation role"
              >
                <option value="viewer">Viewer</option>
                <option value="analyst">Analyst</option>
              </select>
              <Button type="submit" disabled={busy}>
                Generate code
              </Button>
            </form>
            {invite && (
              <div
                role="status"
                className="mt-4 rounded-lg bg-blue-500/10 p-4 text-sm"
              >
                Share this single-use code privately with {invite.email}. Choose
                “Join with code” at registration within 24 hours. A new code
                replaces the previous one.
                <code className="block mt-3 break-all select-all text-sky-300">
                  {invite.code}
                </code>
              </div>
            )}
          </section>
        )}
        {error && (
          <p role="alert" className="text-rose-400">
            {error}
          </p>
        )}
        <section className={panel}>
          <h2 className="font-semibold">Members</h2>
          {admin && (
            <p className="text-sm mt-1 text-slate-400">
              Changing access ends that member’s current sessions.
            </p>
          )}
          <ul className="divide-y divide-slate-800 mt-3">
            {members.map((m) => (
              <li
                key={m._id}
                className="flex items-center flex-wrap gap-4 py-4"
              >
                <span
                  className={
                    "rounded-full size-2 " +
                    (m.online ? "bg-emerald-400" : "bg-slate-500")
                  }
                  title={m.online ? "Online" : "Offline"}
                />
                <div className="flex-1 min-w-36 break-all">
                  <strong>{m.name}</strong>
                  {m._id === profile.id && " (you)"}
                  <p className="text-sm text-slate-400">{m.email}</p>
                </div>
                <span className="text-xs text-slate-400 capitalize">
                  {m.status === "active"
                    ? m.online
                      ? "Online"
                      : "Offline"
                    : m.status}
                </span>
                {admin && m.role !== "admin" ? (
                  <>
                    <select
                      aria-label={"Role for " + m.name}
                      className={field}
                      disabled={busy || m.status === "locked"}
                      value={m.role}
                      onChange={(e) => change(m, { role: e.target.value })}
                    >
                      <option value="analyst">Analyst</option>
                      <option value="viewer">Viewer</option>
                    </select>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        change(m, {
                          status:
                            m.status === "active" ? "suspended" : "active",
                        })
                      }
                    >
                      {m.status === "active" ? "Suspend" : "Restore"}
                    </Button>
                  </>
                ) : (
                  <span className="text-sm capitalize">{m.role}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
        <section className={panel}>
          <h2 className="font-semibold">Your sessions</h2>
          {sessions.map((s) => (
            <div key={s._id} className="flex items-center gap-4 mt-3 text-sm">
              <div className="flex-1 min-w-0">
                <p className="truncate text-slate-400" title={s.device}>
                  {s.device}
                </p>
                <time>{new Date(s.createdAt).toLocaleString()}</time>
              </div>
              {s.current ? (
                "Current session"
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => revoke(s._id)}
                >
                  End session
                </Button>
              )}
            </div>
          ))}
        </section>
      </div>
    </CommandCenterLayout>
  );
}
