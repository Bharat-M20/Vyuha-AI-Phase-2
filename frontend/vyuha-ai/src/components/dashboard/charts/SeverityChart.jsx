import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

function SeverityChart() {
  const data = [
    { name: "Low", value: 1, color: "#10b981" },
    { name: "Medium", value: 2, color: "#f59e0b" },
    { name: "High", value: 3, color: "#f43f5e" },
  ];

  return (
    <div className="bg-[#111625] p-5 rounded-xl border border-slate-800 shadow-sm">
      <h2 className="text-sm sm:text-base font-semibold text-slate-100 mb-3.5">
        Alert Severity Breakdown
      </h2>

      <ResponsiveContainer width="100%" height={240}>
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius={50}
            outerRadius={80}
            paddingAngle={4}
          >
            {data.map((entry, index) => (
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
    </div>
  );
}

export default SeverityChart;