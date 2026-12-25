import {useAuth} from "../../hooks/useAuth";
import { useEffect, useMemo, useState } from "react";
import { useSocket } from "../../hooks/useSocket";
import CommandCenterLayout from "../../layouts/CommandCenterLayout";
import SectionHeader from "../../components/common/SectionHeader";
import AlertTable from "../../components/dashboard/tables/AlertTable";
import Modal from "../../components/common/Modal";
import Badge from "../../components/common/Badge";
import Button from "../../components/common/Button";
import { getAlerts, resolveAlert } from "../../services/alertService";
import {
  MdSecurity,
  MdSearch,
  MdRefresh,
  MdCheckCircle,
} from "react-icons/md";

function AlertsPage() {
  const canResolve = useAuth().role !== "viewer";
  const socket = useSocket();
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [resolvingId, setResolvingId] = useState(null);

  const fetchAlerts = async () => {
    try {
      setLoading(true);
      const data = await getAlerts();
      setAlerts(data.alerts || []);
      setSelectedAlert(old => old ? data.alerts.find(row => row._id === old._id) || null : null);
    } catch (error) {
      console.error("Alerts error:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleResolve = async (id) => {
    try {
      setResolvingId(id);
      await resolveAlert(id);
      await fetchAlerts();
      setSelectedAlert(null);
    } catch (error) {
      console.error("Resolve error:", error);
    } finally {
      setResolvingId(null);
    }
  };

  useEffect(() => {
    fetchAlerts();
  }, []);

  // Real-time socket sync
  useEffect(() => {
    if (!socket) return;

    const refreshAlerts = () => {
      fetchAlerts();
    };

    socket.on("connect", fetchAlerts);
    socket.on("alert:created", refreshAlerts);
    socket.on("alert:resolved", refreshAlerts);
    socket.on("exercise:changed", refreshAlerts);

    return () => {
      socket.off("connect", fetchAlerts);
      socket.off("alert:created", refreshAlerts);
      socket.off("alert:resolved", refreshAlerts);
    socket.off("exercise:changed", refreshAlerts);
    };
  }, [socket]);

  const filteredAlerts = useMemo(() => {
    return alerts.filter((alert) => {
      const q = search.toLowerCase();
      const matchesSearch =
        !search ||
        (alert.alertType || "").toLowerCase().includes(q) ||
        (alert.description || "").toLowerCase().includes(q);

      const matchesSeverity =
        severityFilter === "ALL" || alert.severity === severityFilter;

      const matchesStatus =
        statusFilter === "ALL" || alert.status === statusFilter;

      return matchesSearch && matchesSeverity && matchesStatus;
    });
  }, [alerts, search, severityFilter, statusFilter]);

  const openAlerts = alerts.filter((a) => a.status === "OPEN").length;
  const highAlerts = alerts.filter((a) => a.severity === "HIGH" && a.status === "OPEN").length;
  const resolvedAlerts = alerts.filter((a) => a.status === "RESOLVED").length;

  return (
    <CommandCenterLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <SectionHeader
          tag="Detection Stream"
          title="Alerts"
          subtitle="Start with open, high-severity warnings. Inspect the details and check whether each alert came from a simulation."
          actions={
            <Button
              variant="outline"
              size="sm"
              icon={MdRefresh}
              loading={loading}
              onClick={fetchAlerts}
            >
              Refresh Feed
            </Button>
          }
        />

        {/* Telemetry Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SummaryCard
            title="Open Alerts"
            value={openAlerts}
            subtitle="Pending triage"
            valueColor="text-amber-400"
          />
          <SummaryCard
            title="Critical / High Active"
            value={highAlerts}
            subtitle="High severity target"
            valueColor="text-rose-400"
          />
          <SummaryCard
            title="Resolved Incidents"
            value={resolvedAlerts}
            subtitle="Successfully contained"
            valueColor="text-emerald-400"
          />
          <SummaryCard
            title="Total Ingested"
            value={alerts.length}
            subtitle="Logged detections"
            valueColor="text-slate-100"
          />
        </div>

        {/* Filter & Search Toolbar */}
        <div className="bg-[#111625] rounded-xl p-4 border border-slate-800">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            {/* Live Search */}
            <div className="md:col-span-6 relative">
              <MdSearch
                size={18}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Filter by threat type, description, or IP..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 rounded-lg bg-slate-900/80 border border-slate-750 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition"
              />
            </div>

            {/* Severity Filter */}
            <div className="md:col-span-3">
              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-750 text-xs sm:text-sm text-slate-200 outline-none focus:border-blue-500 transition"
              >
                <option value="ALL">All Severities</option>
                <option value="HIGH">High Severity</option>
                <option value="MEDIUM">Medium Severity</option>
                <option value="LOW">Low Severity</option>
              </select>
            </div>

            {/* Status Filter */}
            <div className="md:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-750 text-xs sm:text-sm text-slate-200 outline-none focus:border-blue-500 transition"
              >
                <option value="ALL">All Statuses</option>
                <option value="OPEN">Open Only</option>
                <option value="RESOLVED">Resolved Only</option>
              </select>
            </div>
          </div>
        </div>

        {/* Results Counter & Table */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1 text-xs text-slate-400">
            <span>
              Showing <strong className="text-slate-200 font-semibold">{filteredAlerts.length}</strong> of{" "}
              {alerts.length} total alerts
            </span>
            {(search || severityFilter !== "ALL" || statusFilter !== "ALL") && (
              <button
                onClick={() => {
                  setSearch("");
                  setSeverityFilter("ALL");
                  setStatusFilter("ALL");
                }}
                className="text-blue-400 hover:text-blue-300 underline cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>

          <AlertTable
            alerts={filteredAlerts}
            loading={loading}
            onResolve={canResolve ? handleResolve : null}
            onInspect={(alert) => setSelectedAlert(alert)}
          />
        </div>
      </div>

      {/* Alert Inspection Modal */}
      {selectedAlert && (
        <Modal
          isOpen={Boolean(selectedAlert)}
          onClose={() => setSelectedAlert(null)}
          title={selectedAlert.alertType?.replaceAll("_", " ")}
          subtitle={`Threat Alert ID: ${selectedAlert._id}`}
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
                  onClick={() => handleResolve(selectedAlert._id)}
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
                Description &amp; Payload Details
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
                Containment Recommendation
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                Verify the source record and review related incidents before taking action.
              </p>
            </div>
          </div>
        </Modal>
      )}
    </CommandCenterLayout>
  );
}

function SummaryCard({ title, value, subtitle, valueColor }) {
  return (
    <div className="bg-[#111625] rounded-xl p-4.5 border border-slate-800 shadow-sm hover:border-slate-750 transition-colors">
      <p className="text-xs font-medium text-slate-400">
        {title}
      </p>
      <h2 className={`text-2xl sm:text-3xl font-bold mt-1.5 tracking-tight ${valueColor}`}>
        {value}
      </h2>
      <p className="text-[11px] text-slate-500 mt-1">{subtitle}</p>
    </div>
  );
}

export default AlertsPage;