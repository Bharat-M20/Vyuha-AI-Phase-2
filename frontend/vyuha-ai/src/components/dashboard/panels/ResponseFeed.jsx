import {useAuth} from "../../../hooks/useAuth";
import { useCallback, useEffect, useState } from "react";
import Card from "../../common/Card";
import Badge from "../../common/Badge";
import Modal from "../../common/Modal";
import Button from "../../common/Button";
import { getIncidents, resolveIncident } from "../../../services/incidentService";
import { useSocket } from "../../../hooks/useSocket";
import { MdShield, MdCheckCircle } from "react-icons/md";

function ResponseFeed() {
  const canResolve = useAuth().role !== "viewer";
  const socket = useSocket();
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIncident, setSelectedIncident] = useState(null);
  const [resolvingId, setResolvingId] = useState(null);

  const fetchIncidents = useCallback(async () => {
    try {
      const data = await getIncidents();
      setIncidents(data.incidents || []);
    } catch (error) {
      console.error("Response Feed Error:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchIncidents();
  }, [fetchIncidents]);

  // Real-time socket updates
  useEffect(() => {
    if (!socket) return;

    const handleIncidentCreated = (newIncident) => {
      setIncidents((current) => {
        const alreadyExists = current.some((i) => i._id === newIncident._id);
        if (alreadyExists) return current;
        return [newIncident, ...current].slice(0, 25);
      });
    };

    const handleIncidentResolved = (resolvedIncident) => {
      setIncidents((current) =>
        current.map((i) =>
          i._id === resolvedIncident._id ? resolvedIncident : i
        )
      );
      if (selectedIncident?._id === resolvedIncident._id) {
        setSelectedIncident(resolvedIncident);
      }
    };

    socket.on("connect", fetchIncidents);
    socket.on("incident:created", handleIncidentCreated);
    socket.on("incident:resolved", handleIncidentResolved);

    return () => {
      socket.off("connect", fetchIncidents);
      socket.off("incident:created", handleIncidentCreated);
      socket.off("incident:resolved", handleIncidentResolved);
    };
  }, [socket, selectedIncident, fetchIncidents]);

  const handleResolveIncident = async (id) => {
    try {
      setResolvingId(id);
      await resolveIncident(id);
      await fetchIncidents();
      setSelectedIncident(null);
    } catch (err) {
      console.error("Error resolving incident:", err);
    } finally {
      setResolvingId(null);
    }
  };

  const formatRelativeTime = (timestamp) => {
    if (!timestamp) return "Just now";
    const diff = Math.floor((new Date() - new Date(timestamp)) / 1000);
    if (diff < 60) return "Just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return new Date(timestamp).toLocaleDateString();
  };

  const openCount = incidents.filter((i) => i.status === "OPEN").length;

  return (
    <>
      <Card
        title="Mitigation & Response"
        subtitle="Automated containment and active incident mitigation"
        icon={MdShield}
        badge={
          <Badge
            text={`${openCount} Active`}
            color={openCount > 0 ? "yellow" : "green"}
            size="xs"
            pulse={openCount > 0}
          />
        }
      >
        <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
          {loading ? (
            <div className="text-slate-500 text-xs py-10 text-center">
              Loading incident responses...
            </div>
          ) : incidents.length === 0 ? (
            <div className="text-slate-500 text-sm py-10 text-center flex flex-col items-center">
              <MdShield size={32} className="text-slate-600 mb-2" />
              <p className="font-medium text-slate-300">
                No active mitigation operations
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Zero incidents currently require containment or isolation.
              </p>
            </div>
          ) : (
            incidents.map((incident) => {
              const isHigh = incident.severity === "HIGH";
              const isMed = incident.severity === "MEDIUM";
              const isOpen = incident.status === "OPEN";

              return (
                <div
                  key={incident._id}
                  onClick={() => setSelectedIncident(incident)}
                  className={`
                    group rounded-lg p-3.5 border transition-all duration-150 cursor-pointer
                    ${
                      isOpen
                        ? "bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-850"
                        : "bg-slate-900/30 border-slate-800/50 opacity-70 hover:opacity-100"
                    }
                  `}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="p-1.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 mt-0.5 shrink-0">
                        <MdShield size={16} />
                      </div>

                      <div className="min-w-0">
                        <h4 className="text-xs sm:text-sm font-semibold text-slate-100 tracking-tight truncate">
                          {incident.isSimulated && "Lab · "}{incident.incidentType?.replaceAll("_", " ")}
                        </h4>

                        <p className="text-xs text-slate-300 line-clamp-1 mt-0.5">
                          {incident.description}
                        </p>

                        <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-400 font-mono">
                          <span>{formatRelativeTime(incident.createdAt)}</span>
                          {incident.responseAction && (
                            <>
                              <span>•</span>
                              <span className="text-emerald-400 truncate">
                                Action: {incident.responseAction}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <Badge
                        text={incident.severity}
                        color={isHigh ? "red" : isMed ? "yellow" : "green"}
                        size="xs"
                      />
                      <Badge
                        text={incident.status}
                        color={isOpen ? "yellow" : "green"}
                        size="xs"
                      />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Card>

      {/* Incident Inspection Modal */}
      {selectedIncident && (
        <Modal
          isOpen={Boolean(selectedIncident)}
          onClose={() => setSelectedIncident(null)}
          title={selectedIncident.incidentType?.replaceAll("_", " ")}
          subtitle={`Incident ID: ${selectedIncident._id}`}
          icon={MdShield}
          badge={
            <Badge
              text={selectedIncident.severity}
              color={
                selectedIncident.severity === "HIGH"
                  ? "red"
                  : selectedIncident.severity === "MEDIUM"
                  ? "yellow"
                  : "green"
              }
              size="xs"
            />
          }
          footer={
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedIncident(null)}
              >
                Close
              </Button>
              {canResolve && selectedIncident.status === "OPEN" && (
                <Button
                  variant="primary"
                  size="sm"
                  loading={resolvingId === selectedIncident._id}
                  icon={MdCheckCircle}
                  onClick={() => handleResolveIncident(selectedIncident._id)}
                >
                  Mark as Resolved
                </Button>
              )}
            </>
          }
        >
          <div className="space-y-3.5 text-xs sm:text-sm">
            <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800">
              <p className="text-[11px] font-medium text-slate-400 mb-1">
                Incident Summary
              </p>
              <p className="text-slate-200 leading-relaxed">{selectedIncident.description}</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
                <span className="text-slate-400 block text-[10px]">Status</span>
                <span
                  className={`font-semibold ${
                    selectedIncident.status === "OPEN"
                      ? "text-amber-400"
                      : "text-emerald-400"
                  }`}
                >
                  {selectedIncident.status}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
                <span className="text-slate-400 block text-[10px]">Containment Action</span>
                <span className="text-emerald-400 font-medium">
                  {selectedIncident.responseAction || "Auto-Mitigated"}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 col-span-2 sm:col-span-1">
                <span className="text-slate-400 block text-[10px]">Timestamp</span>
                <span className="text-slate-300 font-mono text-[11px]">
                  {selectedIncident.createdAt
                    ? new Date(selectedIncident.createdAt).toLocaleString()
                    : "—"}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-900/80 border border-slate-800">
              <p className="text-xs font-semibold text-slate-300 mb-1">
                Containment Runbook
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                Automated containment applied firewall rules, revoked active session tokens for the affected account, and logged the incident signature for policy regression testing.
              </p>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

export default ResponseFeed;