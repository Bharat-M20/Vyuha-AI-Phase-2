import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

function ThreatChart({ stats }) {
  const data = [
    {
      name: "Users",
      value: stats?.totalUsers || 0,
    },
    {
      name: "Alerts",
      value: stats?.totalAlerts || 0,
    },
    {
      name: "Incidents",
      value: stats?.totalIncidents || 0,
    },
    {
      name: "Logs",
      value: stats?.totalLogs || 0,
    },
  ];

  return (
    <div className="bg-[#111625] p-5 rounded-xl border border-slate-800 shadow-sm">
      <h2 className="text-sm sm:text-base font-semibold text-slate-100 mb-3.5">
        Threat &amp; Activity Overview
      </h2>

      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
          <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 11 }} />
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
    </div>
  );
}

export default ThreatChart;