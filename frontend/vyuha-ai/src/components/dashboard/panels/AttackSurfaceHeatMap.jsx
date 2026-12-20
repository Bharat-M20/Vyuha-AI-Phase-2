import { useState } from "react";
import Card from "../../common/Card";
import {
  MdLanguage,
  MdStorage,
  MdMail,
  MdDns,
  MdVpnKey,
  MdCloud,
  MdDevices,
  MdSecurity,
} from "react-icons/md";

const attackSurface = [
  {
    name: "Web Portal",
    port: "HTTPS : 443",
    level: "critical",
    category: "External",
    icon: MdLanguage,
    riskScore: 92,
  },
  {
    name: "API Gateway",
    port: "REST / GraphQL",
    level: "high",
    category: "External",
    icon: MdSecurity,
    riskScore: 78,
  },
  {
    name: "DB Cluster",
    port: "PostgreSQL : 5432",
    level: "high",
    category: "Internal",
    icon: MdStorage,
    riskScore: 75,
  },
  {
    name: "Mail Relay",
    port: "SMTP : 587",
    level: "medium",
    category: "External",
    icon: MdMail,
    riskScore: 48,
  },
  {
    name: "DNS Core",
    port: "UDP : 53",
    level: "high",
    category: "Network",
    icon: MdDns,
    riskScore: 72,
  },
  {
    name: "SSH Bastion",
    port: "TCP : 22",
    level: "critical",
    category: "Internal",
    icon: MdSecurity,
    riskScore: 89,
  },
  {
    name: "VPN Gateway",
    port: "IPSec / SSL",
    level: "medium",
    category: "Network",
    icon: MdVpnKey,
    riskScore: 54,
  },
  {
    name: "AD / LDAP",
    port: "LDAPS : 636",
    level: "high",
    category: "Identity",
    icon: MdSecurity,
    riskScore: 81,
  },
  {
    name: "Object Store (S3)",
    port: "TLS / IAM",
    level: "medium",
    category: "Cloud",
    icon: MdCloud,
    riskScore: 45,
  },
  {
    name: "Fleet Workstations",
    port: "EDR Mesh",
    level: "high",
    category: "Endpoints",
    icon: MdDevices,
    riskScore: 68,
  },
  {
    name: "IdP (SSO)",
    port: "SAML / OIDC",
    level: "high",
    category: "Identity",
    icon: MdSecurity,
    riskScore: 76,
  },
  {
    name: "Edge Firewall",
    port: "Stateful BGP",
    level: "clean",
    category: "Network",
    icon: MdSecurity,
    riskScore: 12,
  },
  {
    name: "SIEM Ingestion",
    port: "Syslog : 514",
    level: "clean",
    category: "Security",
    icon: MdSecurity,
    riskScore: 10,
  },
  {
    name: "NTP Server",
    port: "UDP : 123",
    level: "clean",
    category: "Network",
    icon: MdSecurity,
    riskScore: 8,
  },
  {
    name: "IoT Sensor Hub",
    port: "MQTT : 8883",
    level: "medium",
    category: "IoT",
    icon: MdDevices,
    riskScore: 52,
  },
  {
    name: "CI/CD Staging",
    port: "Pipeline Agent",
    level: "high",
    category: "Dev",
    icon: MdSecurity,
    riskScore: 74,
  },
  {
    name: "Cold Vault",
    port: "Air-gapped",
    level: "clean",
    category: "Storage",
    icon: MdStorage,
    riskScore: 5,
  },
  {
    name: "Core Fiber Mesh",
    port: "Layer 3",
    level: "clean",
    category: "Network",
    icon: MdSecurity,
    riskScore: 14,
  },
];

function AttackSurfaceHeatMap() {
  const [filter, setFilter] = useState("ALL");

  const filteredAssets = attackSurface.filter((asset) => {
    if (filter === "ALL") return true;
    if (filter === "CRITICAL") return asset.level === "critical";
    if (filter === "VULNERABLE") return asset.level === "high" || asset.level === "medium";
    if (filter === "CLEAN") return asset.level === "clean";
    return true;
  });

  return (
    <Card
      title="Attack Surface Exposure"
      subtitle="Monitored endpoint inventory and risk assessment"
      icon={MdSecurity}
      actions={
        <div className="flex items-center gap-1 bg-slate-900/60 p-1 rounded-lg border border-slate-800">
          {[
            { id: "ALL", label: "All" },
            { id: "CRITICAL", label: "Critical" },
            { id: "VULNERABLE", label: "Elevated" },
            { id: "CLEAN", label: "Nominal" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`
                px-2.5 py-1 rounded text-xs font-medium transition-colors
                ${
                  filter === tab.id
                    ? "bg-slate-800 text-slate-100 shadow-xs"
                    : "text-slate-400 hover:text-slate-200"
                }
              `}
            >
              {tab.label}
            </button>
          ))}
        </div>
      }
    >
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
        {filteredAssets.map((asset) => {
          const Icon = asset.icon;
          const styles = getLevelStyle(asset.level);

          return (
            <div
              key={asset.name}
              className={`
                group rounded-lg p-3 border transition-all duration-150
                flex flex-col items-center justify-between text-center select-none
                ${styles.card} hover:border-slate-700
              `}
            >
              {/* Risk Score Pill */}
              <div className="w-full flex items-center justify-between gap-1 mb-1 text-[11px] font-mono">
                <span className={`w-1.5 h-1.5 rounded-full ${styles.dot}`} />
                <span className={styles.scoreText}>{asset.riskScore}</span>
              </div>

              <div className={`p-2 rounded-md ${styles.iconBg} my-1`}>
                <Icon size={17} />
              </div>

              <div className="w-full mt-1">
                <p className="text-xs font-medium text-slate-200 truncate">{asset.name}</p>
                <p className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                  {asset.port}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Matrix Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 mt-5 pt-3.5 border-t border-slate-800 text-xs text-slate-400">
        <div className="flex items-center gap-4 flex-wrap">
          <LegendDot color="bg-rose-400" label="Critical (85+)" />
          <LegendDot color="bg-amber-400" label="High (60-84)" />
          <LegendDot color="bg-sky-400" label="Medium (30-59)" />
          <LegendDot color="bg-emerald-400" label="Nominal (<30)" />
        </div>
        <span className="text-[11px] text-slate-400 font-mono">
          {filteredAssets.length} of {attackSurface.length} assets
        </span>
      </div>
    </Card>
  );
}

function LegendDot({ color, label }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={`w-2 h-2 rounded-full ${color}`} />
      <span className="text-slate-300">{label}</span>
    </div>
  );
}

function getLevelStyle(level) {
  switch (level) {
    case "critical":
      return {
        card: "bg-rose-950/20 border-rose-500/30 text-rose-300",
        iconBg: "bg-rose-500/10 text-rose-400",
        dot: "bg-rose-400",
        scoreText: "text-rose-400 font-semibold",
      };
    case "high":
      return {
        card: "bg-amber-950/15 border-amber-500/25 text-amber-300",
        iconBg: "bg-amber-500/10 text-amber-400",
        dot: "bg-amber-400",
        scoreText: "text-amber-400 font-semibold",
      };
    case "medium":
      return {
        card: "bg-sky-950/15 border-sky-500/25 text-sky-300",
        iconBg: "bg-sky-500/10 text-sky-400",
        dot: "bg-sky-400",
        scoreText: "text-sky-400 font-semibold",
      };
    default:
      return {
        card: "bg-slate-900/40 border-slate-800/80 text-slate-300",
        iconBg: "bg-slate-800/80 text-slate-400",
        dot: "bg-emerald-400",
        scoreText: "text-emerald-400 font-medium",
      };
  }
}

export default AttackSurfaceHeatMap;
