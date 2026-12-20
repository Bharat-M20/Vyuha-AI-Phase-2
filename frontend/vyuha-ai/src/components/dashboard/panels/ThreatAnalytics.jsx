import Card from "../../common/Card";
import Badge from "../../common/Badge";
import { MdPieChart, MdShield } from "react-icons/md";

function ThreatAnalytics({ analytics }) {
  const severity = analytics?.severityDistribution || {
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
  };

  const incidents = analytics?.incidentStatus || {
    OPEN: 0,
    RESOLVED: 0,
  };

  const totalSeverity =
    (severity.HIGH || 0) + (severity.MEDIUM || 0) + (severity.LOW || 0);

  const totalIncidents = (incidents.OPEN || 0) + (incidents.RESOLVED || 0);

  const getPercentage = (val, total) => {
    if (!total || total === 0) return 0;
    return Math.round((val / total) * 100);
  };

  const highPct = getPercentage(severity.HIGH || 0, totalSeverity);
  const medPct = getPercentage(severity.MEDIUM || 0, totalSeverity);
  const lowPct = getPercentage(severity.LOW || 0, totalSeverity);

  return (
    <Card
      title="Threat & Incident Telemetry"
      subtitle="Severity distribution and incident containment status"
      icon={MdPieChart}
      badge={<Badge text="Real-time" color="blue" size="xs" />}
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8 items-center">
        {/* LEFT: THREAT SEVERITY DONUT */}
        <div className="flex flex-col sm:flex-row items-center gap-6 justify-center">
          {/* Donut */}
          <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
            <div
              className="w-full h-full rounded-full transition-all duration-700 shadow-sm"
              style={{
                background:
                  totalSeverity === 0
                    ? "rgba(51, 65, 85, 0.3)"
                    : `conic-gradient(
                        #f43f5e 0% ${highPct}%,
                        #f59e0b ${highPct}% ${highPct + medPct}%,
                        #10b981 ${highPct + medPct}% 100%
                      )`,
              }}
            />

            {/* Inner Cutout */}
            <div className="absolute inset-4 rounded-full bg-[#111625] border border-slate-800 flex flex-col items-center justify-center shadow-inner">
              <span className="text-2xl font-bold font-mono text-slate-100 tracking-tight">
                {totalSeverity}
              </span>
              <span className="text-[10px] uppercase tracking-wider text-slate-400 mt-0.5">
                Total Alerts
              </span>
            </div>
          </div>

          {/* Severity Legend */}
          <div className="space-y-3 w-full sm:w-56">
            <SeverityRow
              label="High Severity"
              count={severity.HIGH || 0}
              percentage={highPct}
              color="red"
              bgBar="bg-rose-500"
            />
            <SeverityRow
              label="Medium Severity"
              count={severity.MEDIUM || 0}
              percentage={medPct}
              color="yellow"
              bgBar="bg-amber-500"
            />
            <SeverityRow
              label="Low Severity"
              count={severity.LOW || 0}
              percentage={lowPct}
              color="green"
              bgBar="bg-emerald-500"
            />
          </div>
        </div>

        {/* RIGHT: INCIDENT RESOLUTION STATUS */}
        <div className="p-4 sm:p-5 rounded-xl bg-slate-900/40 border border-slate-800/80 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MdShield className="text-blue-400" size={17} />
              <h4 className="text-xs sm:text-sm font-semibold text-slate-200">
                Containment Status
              </h4>
            </div>
            <span className="text-xs font-mono text-slate-400">
              {totalIncidents} Total Incidents
            </span>
          </div>

          <div className="space-y-3.5">
            <IncidentProgressBar
              label="Active Incidents (Pending Triage)"
              count={incidents.OPEN || 0}
              total={totalIncidents}
              percentage={getPercentage(incidents.OPEN || 0, totalIncidents)}
              color="text-amber-400"
              barColor="bg-amber-500"
            />

            <IncidentProgressBar
              label="Contained & Mitigated"
              count={incidents.RESOLVED || 0}
              total={totalIncidents}
              percentage={getPercentage(incidents.RESOLVED || 0, totalIncidents)}
              color="text-emerald-400"
              barColor="bg-emerald-500"
            />
          </div>
        </div>
      </div>
    </Card>
  );
}

function SeverityRow({ label, count, percentage, color, bgBar }) {
  const dotBg =
    color === "red"
      ? "bg-rose-400"
      : color === "yellow"
      ? "bg-amber-400"
      : "bg-emerald-400";

  return (
    <div>
      <div className="flex justify-between items-center text-xs mb-1.5">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${dotBg}`} />
          <span className="text-slate-300 font-medium">{label}</span>
        </div>
        <div className="flex items-center gap-1.5 font-mono">
          <span className="text-slate-100 font-semibold">{count}</span>
          <span className="text-slate-500 text-[11px]">({percentage}%)</span>
        </div>
      </div>

      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full ${bgBar} transition-all duration-500`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

function IncidentProgressBar({ label, count, total, percentage, color, barColor }) {
  return (
    <div>
      <div className="flex justify-between items-center text-xs mb-1.5">
        <span className="text-slate-300 font-medium">{label}</span>
        <div className="flex items-center gap-1.5 font-mono">
          <span className={`font-semibold ${color}`}>{count}</span>
          <span className="text-slate-500">/ {total}</span>
          <span className="text-slate-400 text-[11px]">
            ({percentage}%)
          </span>
        </div>
      </div>

      <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${barColor} transition-all duration-500`}
          style={{ width: `${Math.max(percentage, count > 0 ? 5 : 0)}%` }}
        />
      </div>
    </div>
  );
}

export default ThreatAnalytics;