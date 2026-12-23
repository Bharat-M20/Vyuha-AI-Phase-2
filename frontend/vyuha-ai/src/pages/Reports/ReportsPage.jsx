import { Link } from "react-router-dom";
import api from "../../services/api";
import { useEffect, useMemo, useState } from "react";
import {
  MdAssessment,
  MdSecurity,
  MdWarningAmber,
  MdPsychology,
  MdPrint,
} from "react-icons/md";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import CommandCenterLayout from "../../layouts/CommandCenterLayout";
import SectionHeader from "../../components/common/SectionHeader";
import Badge from "../../components/common/Badge";
import Button from "../../components/common/Button";
import { getAlerts } from "../../services/alertService";
import { getIncidents } from "../../services/incidentService";

const REPORTS = [
  {
    id: "executive",
    title: "Executive Summary",
    description: "High-level security posture, defense readiness, and incident resolution rates.",
    icon: MdAssessment,
    tag: "Posture",
  },
  {
    id: "threats",
    title: "Threat Intelligence",
    description: "Attack categorization, severity distribution, and anomaly patterns.",
    icon: MdSecurity,
    tag: "Detections",
  },
  {
    id: "incidents",
    title: "Response & SOAR",
    description: "Review incident status, response actions and resolution rates.",
    icon: MdWarningAmber,
    tag: "Mitigation",
  },
  {
    id: "ai",
    title: "AI Model Performance",
    description: "Compare classifiers on separate labeled captures.",
    icon: MdPsychology,
    tag: "ML Metrics",
  },
];

function ReportsPage() {
  const [selectedReport, setSelectedReport] = useState("executive");
  const [alerts, setAlerts] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadReports = async () => {
      try {
        setLoading(true);
        const [alertData, incidentData] = await Promise.all([
          getAlerts(),
          getIncidents(),
        ]);
        setAlerts((alertData.alerts || []).filter(a=>!a.isSimulated));
        setIncidents((incidentData.incidents || []).filter(i=>!i.isSimulated));
      } catch (error) {
        console.error("Report loading error:", error);
      } finally {
        setLoading(false);
      }
    };

    loadReports();
  }, []);

  const handlePrint = () => {
    window.print();
  };

  return (
    <CommandCenterLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <SectionHeader
          tag="Security Reports"
          title="Security & Compliance Reports"
          subtitle="Generate automated compliance reports, threat evaluations, and AI classifier metrics."
          actions={
            <Button
              variant="outline"
              size="sm"
              icon={MdPrint}
              onClick={handlePrint}
            >
              Export Report / PDF
            </Button>
          }
        />

        {/* Report Category Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {REPORTS.map((report) => {
            const Icon = report.icon;
            const active = selectedReport === report.id;

            return (
              <button
                key={report.id}
                type="button"
                onClick={() => setSelectedReport(report.id)}
                className={`
                  text-left rounded-xl p-4.5 border transition-all duration-150 cursor-pointer shadow-sm
                  ${
                    active
                      ? "border-blue-500/60 bg-blue-600/10"
                      : "border-slate-800 bg-[#111625] hover:border-slate-750"
                  }
                `}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`
                      w-9 h-9 rounded-lg flex items-center justify-center border transition
                      ${
                        active
                          ? "bg-blue-600/20 text-blue-400 border-blue-500/30"
                          : "bg-slate-800/80 text-slate-400 border-slate-700/60"
                      }
                    `}
                  >
                    <Icon size={18} />
                  </div>

                  <Badge
                    text={report.tag}
                    color={active ? "blue" : "slate"}
                    size="xs"
                  />
                </div>

                <h3 className="text-sm font-semibold text-slate-100 mt-3.5">
                  {report.title}
                </h3>

                <p className="text-xs text-slate-400 mt-1 leading-relaxed line-clamp-2">
                  {report.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Report Content Panels */}
        {loading ? (
          <div className="bg-[#111625] rounded-xl p-16 text-center text-slate-400 text-xs border border-slate-800">
            <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-slate-600 border-t-blue-500 mb-3" />
            <p>Compiling security report data...</p>
          </div>
        ) : (
          <div>
            {selectedReport === "executive" && (
              <ExecutiveReport alerts={alerts} incidents={incidents} />
            )}
            {selectedReport === "threats" && <ThreatReport alerts={alerts} />}
            {selectedReport === "incidents" && (
              <IncidentReport incidents={incidents} />
            )}
            {selectedReport === "ai" && <AIReport />}
          </div>
        )}
      </div>
    </CommandCenterLayout>
  );
}

/* 1. EXECUTIVE OVERVIEW REPORT */
function ExecutiveReport({ alerts, incidents }) {
  const openAlerts = alerts.filter((item) => item.status === "OPEN").length;
  const resolvedAlerts = alerts.filter((item) => item.status === "RESOLVED").length;
  const openIncidents = incidents.filter((item) => item.status === "OPEN").length;

  const resolutionRate =
    alerts.length === 0
      ? 100
      : Math.round((resolvedAlerts / alerts.length) * 100);



  return (
    <ReportContainer
      title="Executive Security Briefing"
      subtitle="Operational readiness, vulnerability indices, and containment metrics"
      badge="Report Summary"
    >
      {/* Top Telemetry KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Ingested Threats" value={alerts.length} color="text-slate-100" />
        <StatCard label="Active Open Detections" value={openAlerts} color="text-amber-400" />
        <StatCard label="Mitigated & Contained" value={resolvedAlerts} color="text-emerald-400" />
        <StatCard label="Open Incidents" value={openIncidents} color="text-rose-400" />
      </div>

      <p className="text-sm text-slate-400">Resolved alerts · {alerts.length ? resolutionRate+"%" : "No data"}. Simulation records are excluded.</p>

      {/* Recent High Priority Threat Events */}
      <div>
        <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wide mb-3">
          Recent Security Ingestion Events
        </h4>
        <EventTable items={alerts.slice(0, 6)} />
      </div>
    </ReportContainer>
  );
}

/* 2. THREAT INTELLIGENCE REPORT */
function ThreatReport({ alerts }) {
  const severityData = useMemo(
    () => [
      {
        name: "HIGH",
        value: alerts.filter((a) => a.severity === "HIGH").length,
        color: "#f43f5e",
      },
      {
        name: "MEDIUM",
        value: alerts.filter((a) => a.severity === "MEDIUM").length,
        color: "#f59e0b",
      },
      {
        name: "LOW",
        value: alerts.filter((a) => a.severity === "LOW").length,
        color: "#10b981",
      },
    ],
    [alerts]
  );

  const threatData = useMemo(() => {
    const counts = {};
    alerts.forEach((alert) => {
      const type = alert.alertType?.replaceAll("_", " ") || "Generic Anomaly";
      counts[type] = (counts[type] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 7);
  }, [alerts]);

  return (
    <ReportContainer
      title="Threat Intelligence & Attack Taxonomy"
      subtitle="Severity distribution and multi-class threat classifications"
      badge="Telemetry Report"
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Detections" value={alerts.length} color="text-slate-100" />
        <StatCard
          label="High Severity Attacks"
          value={severityData[0].value}
          color="text-rose-400"
        />
        <StatCard
          label="Attack Signatures"
          value={threatData.length}
          color="text-amber-400"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <ChartCard title="Threat Classification Frequency">
          {threatData.length === 0 ? (
            <EmptyState text="No threat classification data recorded yet." />
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={threatData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "#94a3b8", fontSize: 10 }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#111625",
                    borderColor: "#334155",
                    borderRadius: "8px",
                    color: "#fff",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="value" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Severity Proportions">
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie
                data={severityData}
                dataKey="value"
                nameKey="name"
                innerRadius={55}
                outerRadius={85}
                paddingAngle={4}
              >
                {severityData.map((entry, index) => (
                  <Cell key={index} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: "#111625",
                  borderColor: "#334155",
                  borderRadius: "8px",
                  color: "#fff",
                  fontSize: "12px",
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div>
        <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wide mb-3">
          Detailed Incident Log
        </h4>
        <EventTable items={alerts.slice(0, 10)} />
      </div>
    </ReportContainer>
  );
}

/* 3. INCIDENT RESPONSE & SOAR REPORT */
function IncidentReport({ incidents }) {
  const openCount = incidents.filter((i) => i.status === "OPEN").length;
  const resolvedCount = incidents.filter((i) => i.status === "RESOLVED").length;
  const rate =
    incidents.length === 0
      ? 100
      : Math.round((resolvedCount / incidents.length) * 100);

  return (
    <ReportContainer
      title="Incident response"
      subtitle="Resolution status and recorded actions"
      badge="Response Audit"
    >
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <StatCard label="Total Incidents" value={incidents.length} color="text-slate-100" />
        <StatCard label="Pending Triage (Open)" value={openCount} color="text-amber-400" />
        <StatCard label="Resolved" value={resolvedCount} color="text-emerald-400" />
        <StatCard label="Resolution rate" value={incidents.length ? `${rate}%` : "—"} color="text-blue-400" />
      </div>

      <div className="space-y-2.5">
        {incidents.length === 0 ? (
          <EmptyState text="Zero incidents logged in current audit window." />
        ) : (
          incidents.slice(0, 8).map((incident) => (
            <div
              key={incident._id}
              className="p-3.5 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center justify-between gap-4 flex-wrap"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-100 text-xs sm:text-sm">
                    {incident.incidentType?.replaceAll("_", " ")}
                  </span>
                  <Badge
                    text={incident.severity}
                    color={
                      incident.severity === "HIGH"
                        ? "red"
                        : incident.severity === "MEDIUM"
                        ? "yellow"
                        : "green"
                    }
                    size="xs"
                  />
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Action:{" "}
                  <span className="text-emerald-400">
                    {incident.responseAction || "No response recorded"}
                  </span>
                </p>
              </div>

              <Badge
                text={incident.status}
                color={incident.status === "OPEN" ? "yellow" : "green"}
                size="xs"
              />
            </div>
          ))
        )}
      </div>
    </ReportContainer>
  );
}

/* 4. AI MODEL PERFORMANCE REPORT */
function AIReport() {
  const [report,setReport] = useState(null);
  const [message,setMessage] = useState("Loading benchmark…");
  useEffect(()=>{
    api.get("/dashboard/benchmark").then(({data})=>{
      setReport(data);
      if (!data) setMessage("No local report yet. Explore the public benchmark or run an evaluation on separate labeled captures.");
    }).catch(()=>setMessage("Could not load benchmark."));
  },[]);
  const pct=value=>(value*100).toFixed(2)+"%";
  return <ReportContainer title="Classifier comparison" badge="Offline evaluation"
    subtitle="Shared benchmark results. Live detection performance may differ.">
    <Link className="text-sm text-sky-300 hover:underline" to="/models">Explore model comparison and UNSW-NB15 results →</Link>
    {!report ? <p className="text-sm text-slate-400">{message}</p> : <>
      <p className="text-sm">{report.trainRows} training rows · {report.testRows} evaluation rows · {new Date(report.evaluatedAt).toLocaleString()}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left whitespace-nowrap">
          <thead className="text-slate-400"><tr>
            {["Model","Accuracy","Macro F1","False positives","False negatives","Training (s)","Batch ms / row"].map(label=><th key={label} className="p-3">{label}</th>)}
          </tr></thead>
          <tbody>{report.models.map(model=><tr key={model.name} className="border-t border-slate-800">
            <td className="p-3">{model.name}</td>
            {["accuracy","macroF1","falsePositiveRate","falseNegativeRate"].map(key=><td key={key} className="p-3">{pct(model[key])}</td>)}
            <td className="p-3">{model.fitSeconds.toFixed(2)}</td>
            <td className="p-3">{model.batchMsPerRow.toFixed(4)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {report.models.map(model=><details key={model.name} className="text-sm">
        <summary className="cursor-pointer text-sky-300">{model.name} · Recall by class</summary>
        {report.labels.map(label=><div className="flex justify-between p-2" key={label}>
          <span>{label}</span><span>{pct(model.perClass[label].recall)} · {model.perClass[label].support} samples</span>
        </div>)}
      </details>)}
    </>}
  </ReportContainer>;
}

function ReportContainer({ title, subtitle, badge, children }) {
  return (
    <div className="bg-[#111625] rounded-xl overflow-hidden border border-slate-800 shadow-sm">
      <div className="p-5 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-100 tracking-tight">
              {title}
            </h2>
            {badge && <Badge text={badge} color="blue" size="xs" />}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
        </div>

        <div className="text-right text-xs text-slate-400">
          <span>Generated: </span>
          <span className="text-slate-200 font-medium">{new Date().toLocaleDateString()}</span>
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-6">{children}</div>
    </div>
  );
}

function StatCard({ label, value, color }) {
  return (
    <div className="p-3.5 rounded-lg bg-slate-900/60 border border-slate-800">
      <p className="text-[11px] text-slate-400">{label}</p>
      <p className={`text-xl sm:text-2xl font-bold mt-1 ${color}`}>{value}</p>
    </div>
  );
}

function ChartCard({ title, children }) {
  return (
    <div className="p-4.5 rounded-xl bg-slate-900/60 border border-slate-800">
      <h4 className="text-xs sm:text-sm font-semibold text-slate-200 mb-3.5">{title}</h4>
      {children}
    </div>
  );
}

function EventTable({ items }) {
  if (!items || items.length === 0) {
    return <EmptyState text="No threat events recorded in this period." />;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-800">
      <table className="w-full text-left border-collapse text-xs">
        <thead className="bg-slate-900/80 border-b border-slate-800 text-slate-400">
          <tr>
            <th className="py-2.5 px-3.5">Threat Class</th>
            <th className="py-2.5 px-3">Severity</th>
            <th className="py-2.5 px-3">Status</th>
            <th className="py-2.5 px-3.5">Recorded Time</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/80 text-slate-300">
          {items.map((item) => (
            <tr key={item._id} className="hover:bg-slate-850/50">
              <td className="py-2.5 px-3.5 font-medium text-slate-100">
                {item.alertType?.replaceAll("_", " ")}
              </td>
              <td className="py-2.5 px-3">
                <Badge
                  text={item.severity}
                  color={
                    item.severity === "HIGH"
                      ? "red"
                      : item.severity === "MEDIUM"
                      ? "yellow"
                      : "green"
                  }
                  size="xs"
                />
              </td>
              <td className="py-2.5 px-3">{item.status}</td>
              <td className="py-2.5 px-3.5 text-slate-400 font-mono">
                {item.createdAt ? new Date(item.createdAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div className="p-8 rounded-lg border border-dashed border-slate-800 text-center text-slate-400 text-xs">
      {text}
    </div>
  );
}

export default ReportsPage;