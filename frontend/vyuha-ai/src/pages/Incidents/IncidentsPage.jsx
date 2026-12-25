import {ExerciseRecord} from "../Simulation/Exercise";
import {Findings} from "../Events/Monitoring";
import { Link, useSearchParams } from "react-router-dom";
import FlowAssessment from "../Events/FlowAssessment";
import Investigation from "./Investigation";
import {useAuth} from "../../hooks/useAuth";
import { useEffect, useMemo, useState } from "react";
import CommandCenterLayout from "../../layouts/CommandCenterLayout";
import SectionHeader from "../../components/common/SectionHeader";
import IncidentTable from "../../components/dashboard/tables/IncidentTable";
import Modal from "../../components/common/Modal";
import Badge from "../../components/common/Badge";
import Button from "../../components/common/Button";
import { getIncidents, resolveIncident } from "../../services/incidentService";
import { useSocket } from "../../hooks/useSocket";
import {
  MdShield,
  MdSearch,
  MdCheckCircle,
  MdRefresh,
} from "react-icons/md";

function IncidentsPage() {
  const canResolve = useAuth().role !== "viewer";
  const socket = useSocket();
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useSearchParams();
  const caseId = params.get("case");
  const sensorId = params.get("sensor");
  const [priority, setPriority] = useState(false);
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedIncident, setSelectedIncident] = useState(null);
  const [resolvingId, setResolvingId] = useState(null);

  const fetchIncidents = async () => {
    try {
      setLoading(true);
      const data = await getIncidents();
      setIncidents(data.incidents || []);
      setSelectedIncident(old=>old ? data.incidents.find(i=>i._id===old._id) || null : null);
    } catch (error) {
      console.error("Incidents error:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleResolve = async (id) => {
    try {
      setResolvingId(id);
      await resolveIncident(id);
      await fetchIncidents();
      setSelectedIncident(null);
    } catch (error) {
      console.error("Resolve error:", error);
    } finally {
      setResolvingId(null);
    }
  };

  useEffect(() => {
    fetchIncidents();
  }, []);

  // Real-time socket sync
  useEffect(() => {
    if (!socket) return;

    const refreshIncidents = () => {
      fetchIncidents();
    };

    socket.on("connect", fetchIncidents);
    socket.on("incident:created", refreshIncidents);
    socket.on("incident:updated", refreshIncidents);
    socket.on("incident:resolved", refreshIncidents);

    return () => {
      socket.off("connect", fetchIncidents);
      socket.off("incident:created", refreshIncidents);
    socket.off("incident:updated", refreshIncidents);
      socket.off("incident:resolved", refreshIncidents);
    };
  }, [socket]);

  const filteredIncidents = useMemo(() => {
    const matches = incidents.filter((incident) => {
      if (caseId && incident._id !== caseId) return false;
      if (sensorId && incident.sensorEventId !== sensorId) return false;
      const q = search.toLowerCase();
      const matchesSearch =
        !search ||
        (incident.incidentType || "").toLowerCase().includes(q) ||
        (incident.description || "").toLowerCase().includes(q) ||
        (incident.responseAction || "").toLowerCase().includes(q);

      const matchesSeverity =
        severityFilter === "ALL" || incident.severity === severityFilter;

      const matchesStatus =
        statusFilter === "ALL" || incident.status === statusFilter;

      return matchesSearch && matchesSeverity && matchesStatus;
    });
    if (priority) {
      const risk = item => item.assessment?.risk ?? ({ HIGH: 90, MEDIUM: 60, LOW: 30 }[item.severity] || 0);
      matches.sort((a, b) => Number(b.status === "OPEN") - Number(a.status === "OPEN") || risk(b) - risk(a));
    }
    return matches;
  }, [incidents, search, severityFilter, statusFilter, priority, sensorId, caseId]);

  const openIncidents = incidents.filter((i) => i.status === "OPEN").length;
  const highIncidents = incidents.filter(
    (i) => i.severity === "HIGH" && i.status === "OPEN"
  ).length;
  const resolvedIncidents = incidents.filter((i) => i.status === "RESOLVED").length;

  return (
    <CommandCenterLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <SectionHeader
          tag="Incident Response"
          title="Incidents"
          subtitle="Open a case to check the evidence, see who owns it and review investigation notes."
          actions={
            <>
            <select aria-label="Incident order" value={priority ? "risk" : "time"}
              onChange={event => setPriority(event.target.value === "risk")}
              className="rounded-lg bg-slate-900 border border-slate-700 p-2 text-xs">
              <option value="time">Newest first</option>
              <option value="risk">Open by risk first</option>
            </select>
            <Button
              variant="outline"
              size="sm"
              icon={MdRefresh}
              loading={loading}
              onClick={fetchIncidents}
            >
              Refresh Incidents
            </Button>
            </>
          }
        />

        {/* Telemetry Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SummaryCard
            title="Open Incidents"
            value={openIncidents}
            subtitle="Requires containment"
            valueColor="text-amber-400"
          />
          <SummaryCard
            title="High Severity Active"
            value={highIncidents}
            subtitle="Critical containment target"
            valueColor="text-rose-400"
          />
          <SummaryCard
            title="Contained Incidents"
            value={resolvedIncidents}
            subtitle="Mitigated and logged"
            valueColor="text-emerald-400"
          />
          <SummaryCard
            title="Total Handled"
            value={incidents.length}
            subtitle="Historical record"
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
                placeholder="Filter by incident type, playbook, or description..."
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
              Showing <strong className="text-slate-200 font-semibold">{filteredIncidents.length}</strong> of{" "}
              {incidents.length} total incidents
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

          {(sensorId || caseId) && <button className="text-blue-300 text-sm hover:underline" onClick={()=>setParams({})}>Showing linked incident · Show all incidents</button>}
          <IncidentTable
            incidents={filteredIncidents}
            loading={loading}
            onResolve={canResolve ? handleResolve : null}
            onInspect={(incident) => setSelectedIncident(incident)}
          />
        </div>
      </div>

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
              text={selectedIncident.status}
              color={selectedIncident.status === "OPEN" ? "yellow" : "green"}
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
                  onClick={() => handleResolve(selectedIncident._id)}
                >
                  Resolve incident
                </Button>
              )}
            </>
          }
        >
          <div className="space-y-3.5 text-xs sm:text-sm">
            <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800">
              <p className="text-[11px] font-medium text-slate-400 mb-1">
                Incident Description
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
                <span className="text-slate-400 block text-[10px]">Response</span>
                <span className="text-emerald-400 font-medium">
                  {selectedIncident.responseAction || "Policy Triggered"}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 col-span-2 sm:col-span-1">
                <span className="text-slate-400 block text-[10px]">Logged At</span>
                <span className="text-slate-300 font-mono text-[11px]">
                  {selectedIncident.createdAt
                    ? new Date(selectedIncident.createdAt).toLocaleString()
                    : "—"}
                </span>
              </div>
            </div>

            {selectedIncident.exercise && <ExerciseRecord exercise={selectedIncident.exercise}/>}
            {selectedIncident.assessment && (
              <div className="rounded-lg p-3 bg-slate-900 border border-slate-800">
                <p className="text-sm mb-1">Sensor risk · {selectedIncident.assessment.risk}/100</p>
                <FlowAssessment assessment={selectedIncident.assessment}/>
                <Findings assessment={selectedIncident.assessment}/>
                {canResolve && selectedIncident.sensorEventId && <Link className="block mt-2 text-blue-300 hover:underline" to={"/research?event="+selectedIncident.sensorEventId}>Inspect graph and feature evidence →</Link>}
              </div>
            )}
            <Investigation key={selectedIncident._id} incident={selectedIncident} editable={canResolve} refresh={fetchIncidents}/>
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

export default IncidentsPage;