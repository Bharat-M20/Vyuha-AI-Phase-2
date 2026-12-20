import {useAuth} from "../../../hooks/useAuth";
import { useCallback, useEffect, useState } from "react";
import Card from "../../common/Card";
import Badge from "../../common/Badge";
import Modal from "../../common/Modal";
import Button from "../../common/Button";
import { getAlerts, resolveAlert } from "../../../services/alertService";
import { useSocket } from "../../../hooks/useSocket";
import { MdSecurity, MdCheckCircle } from "react-icons/md";

function ThreatFeed() {
  const canResolve = useAuth().role !== "viewer";
  const socket = useSocket();
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [resolvingId, setResolvingId] = useState(null);

  const fetchAlerts = useCallback(async () => {
    try {
      const data = await getAlerts();
      setAlerts(data.alerts || []);
      setSelectedAlert(old => old ? data.alerts.find(row => row._id === old._id) || null : null);
    } catch (error) {
      console.error("Threat Feed Error:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAlerts();
  }, [fetchAlerts]);

  // Real-time socket updates
  useEffect(() => {
    if (!socket) return;

    const handleAlertCreated = (newAlert) => {
      setAlerts((currentAlerts) => {
        const alreadyExists = currentAlerts.some((a) => a._id === newAlert._id);
        if (alreadyExists) return currentAlerts;
        return [newAlert, ...currentAlerts].slice(0, 25);
      });
    };

    const handleAlertResolved = (resolvedAlert) => {
      setAlerts((currentAlerts) =>
        currentAlerts.map((a) => (a._id === resolvedAlert._id ? resolvedAlert : a))
      );
      if (selectedAlert?._id === resolvedAlert._id) {
        setSelectedAlert(resolvedAlert);
      }
    };

    socket.on("connect", fetchAlerts);
    socket.on("alert:created", handleAlertCreated);
    socket.on("alert:resolved", handleAlertResolved);

    return () => {
      socket.off("connect", fetchAlerts);
      socket.off("alert:created", handleAlertCreated);
      socket.off("alert:resolved", handleAlertResolved);
    };
  }, [socket, selectedAlert, fetchAlerts]);

  const handleResolveAlert = async (id) => {
    try {
      setResolvingId(id);
      await resolveAlert(id);
      await fetchAlerts();
      setSelectedAlert(null);
    } catch (err) {
      console.error("Error resolving alert:", err);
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

  const openCount = alerts.filter((a) => a.status === "OPEN").length;

  return (
    <>
      <Card
        title="Live Threat Feed"
        subtitle="Incoming intrusion alerts and anomaly detections"
        icon={MdSecurity}
        badge={
          <Badge
            text={`${openCount} Active`}
            color={openCount > 0 ? "red" : "green"}
            size="xs"
            pulse={openCount > 0}
          />
        }
      >
        <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
          {loading ? (
            <div className="text-slate-500 text-xs py-10 text-center">
              Loading security telemetry...
            </div>
          ) : alerts.length === 0 ? (
            <div className="text-slate-500 text-sm py-10 text-center flex flex-col items-center">
              <MdSecurity size={32} className="text-slate-600 mb-2" />
              <p className="font-medium text-slate-300">No active threat detections</p>
              <p className="text-xs text-slate-500 mt-0.5">
                All network and authentication flows are within normal parameters.
              </p>
            </div>
          ) : (
            alerts.map((alert) => {
              const isHigh = alert.severity === "HIGH";
              const isMed = alert.severity === "MEDIUM";
              const isOpen = alert.status === "OPEN";

              return (
                <div
                  key={alert._id}
                  onClick={() => setSelectedAlert(alert)}
                  className={`
                    group rounded-lg p-3.5 border transition-all duration-150 cursor-pointer
                    ${
                      isOpen
                        ? isHigh
                          ? "bg-rose-950/20 border-rose-500/30 hover:border-rose-500/50 hover:bg-rose-950/30"
                          : isMed
                          ? "bg-amber-950/15 border-amber-500/25 hover:border-amber-500/40 hover:bg-amber-950/25"
                          : "bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-850"
                        : "bg-slate-900/30 border-slate-800/50 opacity-70 hover:opacity-100"
                    }
                  `}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`
                          p-1.5 rounded-md mt-0.5 shrink-0 border
                          ${
                            isHigh
                              ? "bg-rose-500/10 border-rose-500/20 text-rose-400"
                              : isMed
                              ? "bg-amber-500/10 border-amber-500/20 text-amber-400"
                              : "bg-blue-500/10 border-blue-500/20 text-blue-400"
                          }
                        `}
                      >
                        <MdSecurity size={16} />
                      </div>

                      <div className="min-w-0">
                        <h4 className="text-xs sm:text-sm font-semibold text-slate-100 tracking-tight truncate">
                          {alert.isSimulated && "Lab · "}{alert.alertType?.replaceAll("_", " ")}
                        </h4>

                        <p className="text-xs text-slate-300 line-clamp-1 mt-0.5">
                          {alert.description}
                        </p>

                        <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-400 font-mono">
                          <span>{formatRelativeTime(alert.createdAt)}</span>
                          <span>•</span>
                          <span className="text-blue-400 hover:underline">Inspect details</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <Badge
                        text={alert.severity}
                        color={isHigh ? "red" : isMed ? "yellow" : "green"}
                        size="xs"
                      />
                      <Badge
                        text={alert.status}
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

      {/* Alert Inspection Modal */}
      {selectedAlert && (
        <Modal
          isOpen={Boolean(selectedAlert)}
          onClose={() => setSelectedAlert(null)}
          title={selectedAlert.alertType?.replaceAll("_", " ")}
          subtitle={`Alert ID: ${selectedAlert._id}`}
          icon={MdSecurity}
          badge={
            <Badge
              text={selectedAlert.severity}
              color={
                selectedAlert.severity === "HIGH"
                  ? "red"
                  : selectedAlert.severity === "MEDIUM"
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
                onClick={() => setSelectedAlert(null)}
              >
                Close
              </Button>
              {canResolve && selectedAlert.status === "OPEN" && (
                <Button
                  variant="primary"
                  size="sm"
                  loading={resolvingId === selectedAlert._id}
                  icon={MdCheckCircle}
                  onClick={() => handleResolveAlert(selectedAlert._id)}
                >
                  Resolve Alert
                </Button>
              )}
            </>
          }
        >
          <div className="space-y-3.5 text-xs sm:text-sm">
            <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800">
              <p className="text-[11px] font-medium text-slate-400 mb-1">
                Description &amp; Anomaly Details
              </p>
              <p className="text-slate-200 leading-relaxed">{selectedAlert.description}</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
                <span className="text-slate-400 block text-[10px]">Status</span>
                <span
                  className={`font-semibold ${
                    selectedAlert.status === "OPEN"
                      ? "text-amber-400"
                      : "text-emerald-400"
                  }`}
                >
                  {selectedAlert.status}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
                <span className="text-slate-400 block text-[10px]">Source</span>
                <span className="text-slate-200 font-medium">{selectedAlert.isSimulated ? "Simulation" : selectedAlert.alertType==="SURICATA_ALERT" ? "Suricata" : "Authentication"}</span>
              </div>

              <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 col-span-2 sm:col-span-1">
                <span className="text-slate-400 block text-[10px]">Timestamp</span>
                <span className="text-slate-300 font-mono text-[11px]">
                  {selectedAlert.createdAt
                    ? new Date(selectedAlert.createdAt).toLocaleString()
                    : "—"}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-blue-950/20 border border-blue-500/25">
              <p className="text-xs font-semibold text-blue-400 mb-1">
                Recommended Remediation
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                Review source IP address traffic patterns, verify authentication telemetry, and
                enforce IP blocklist or credential rotation if repeated attempts persist.
              </p>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

export default ThreatFeed;