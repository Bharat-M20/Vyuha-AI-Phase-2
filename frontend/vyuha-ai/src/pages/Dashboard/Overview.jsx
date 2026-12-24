import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import {
  MdOutlineShield,
  MdArrowForward,
  MdWarningAmber,
  MdGroups,
  MdTimeline,
  MdDoneAll,
  MdChevronRight,
} from "react-icons/md";
import { availableFeatures } from "../../components/dashboard/layout/features";
import { useAuth } from "../../hooks/useAuth";
import "./overview.css";

const levels = [
  ["HIGH", "High", "#fb7185"],
  ["MEDIUM", "Medium", "#fbbf24"],
  ["LOW", "Low", "#38bdf8"],
];
const clock = (t) =>
  new Date(t).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
function Trend({ analytics }) {
  const [days, setDays] = useState(1);
  const width = days === 1 ? 1 : 24;
  const length = days === 1 ? 24 : 7;
  const rows = Array.from({ length }, (_, i) => {
    const index = 168 - (length - i) * width;
    const time = analytics.start + index * 3600000;
    const bucket = analytics.history.filter(
      (h) => h._id >= index && h._id < index + width,
    );
    const date = new Date(time).toLocaleDateString([], {
      month: "short",
      day: "numeric",
    });
    return {
      label: days === 1 ? clock(time) : date,
      from: "From " + date + " · " + clock(time),
      Actions: bucket.reduce((n, h) => n + h.total, 0),
      Failed: bucket.reduce((n, h) => n + h.failed, 0),
    };
  });
  const total = rows.reduce((n, row) => n + row.Actions, 0);
  return (
    <section className="surface">
      <header>
        <h2>Workspace activity</h2>
        <div className="period">
          {[1, 7].map((n) => (
            <button
              key={n}
              aria-pressed={days === n}
              onClick={() => setDays(n)}
            >
              {n === 1 ? "24 hours" : "7 days"}
            </button>
          ))}
        </div>
      </header>
      <div className="legend">
        <span>
          <i style={{ background: "#60a5fa" }} />
          All actions <b>{total.toLocaleString()}</b>
        </span>
        <span>
          <i style={{ background: "#fb7185" }} />
          Failed{" "}
          <b>{rows.reduce((n, r) => n + r.Failed, 0).toLocaleString()}</b>
        </span>
      </div>
      {total ? (
        <div className="h-48 mt-5">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={rows}
              margin={{ top: 6, right: 16, left: -19, bottom: 0 }}
            >
              <defs>
                <linearGradient id="actionFill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#398bff" stopOpacity=".48" />
                  <stop offset="100%" stopColor="#398bff" stopOpacity=".02" />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke="#28344a"
                vertical={false}
                strokeDasharray="4 4"
              />
              <XAxis
                dataKey="label"
                tick={{ fill: "#9aabc1", fontSize: 11 }}
                tickMargin={10}
                axisLine={false}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                tick={{ fill: "#9aabc1", fontSize: 11 }}
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                labelFormatter={(_, p) => p?.[0]?.payload.from}
                contentStyle={{
                  background: "#0b1322",
                  border: "1px solid #34415a",
                  borderRadius: 10,
                }}
              />
              <Area
                dataKey="Actions"
                stroke="#60a5fa"
                strokeWidth={2.5}
                fill="url(#actionFill)"
                isAnimationActive={false}
              />
              <Area
                dataKey="Failed"
                stroke="#fb7185"
                strokeWidth={2}
                fill="none"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="py-14 text-center">No recorded actions in this period.</p>
      )}
      <footer>
        {days === 1 ? "Hourly" : "Rolling 24-hour"} totals · Local time ·
        Current interval in progress
      </footer>
    </section>
  );
}
function Severity({ counts, total }) {
  let cursor = 0;
  const gradient = levels
    .map(([key, , color]) => {
      const last = cursor;
      cursor += (100 * counts[key]) / (total || 1);
      return color + " " + last + "% " + cursor + "%";
    })
    .join(",");
  return (
    <section className="surface">
      <header>
        <h2>Alert severity</h2>
        <Link to="/alerts">
          View alerts <MdArrowForward />
        </Link>
      </header>
      <div
        className="severity-ring"
        style={{
          background: total ? "conic-gradient(" + gradient + ")" : "#29374c",
        }}
      >
        <div>
          <strong>{total.toLocaleString()}</strong>All alerts
        </div>
      </div>
      {levels.map(([key, label, color]) => (
        <div className="severity" key={key}>
          <i style={{ background: color }} />
          {label}
          <b>{counts[key].toLocaleString()}</b>
          <span>
            {total ? Math.round((100 * counts[key]) / total) + "%" : "—"}
          </span>
        </div>
      ))}
    </section>
  );
}
export default function Overview({ stats, analytics }) {
  const { role } = useAuth();
  const tools = availableFeatures(role).filter((f) =>
    (role === "viewer"
      ? ["/events", "/team", "/ai-analyst"]
      : ["/events", "/research", "/reports"]
    ).includes(f.path),
  );
  const cards = [
    [
      "Open incidents",
      analytics.incidentStatus.OPEN,
      "/incidents",
      MdOutlineShield,
      "#60a5fa",
      analytics.incidentStatus.RESOLVED + " resolved",
    ],
    [
      "Priority alerts",
      stats.activeThreats,
      "/alerts",
      MdWarningAmber,
      "#fbbf24",
      "Open · Medium or high",
    ],
    [
      "Logged actions",
      stats.totalLogs,
      "/timeline",
      MdTimeline,
      "#2dd4bf",
      stats.eventsPerMinute + " in the last minute",
    ],
    [
      "Team members",
      stats.totalUsers,
      "/team",
      MdGroups,
      "#b49afa",
      stats.autoBlocked + " locked accounts",
    ],
  ];
  return (
    <div className="overview">
      <div className="numbers">
        {cards.map(([label, value, path, Icon, color, hint]) => (
          <Link className="surface" key={path} to={path}>
            <header>
              {label}
              <span style={{ color, background: color + "18" }}>
                <Icon size={19} />
              </span>
            </header>
            <strong>{value.toLocaleString()}</strong>
            <p>{hint}</p>
          </Link>
        ))}
      </div>
      <div className="panels">
        <Trend analytics={analytics} />
        <Severity
          counts={analytics.severityDistribution}
          total={stats.totalAlerts}
        />
        <section className="surface">
          <header>
            <h2>Open incidents</h2>
            <Link to="/incidents">
              View all <MdArrowForward />
            </Link>
          </header>
          {analytics.queue.length ? (
            <>
              <p>Highest severity first · Up to five cases</p>
              {analytics.queue.map((row) => (
                <Link
                  className="case"
                  key={row._id}
                  to={"/incidents?case=" + row._id}
                >
                  <span
                    style={{
                      color: levels.find((l) => l[0] === row.severity)?.[2],
                    }}
                  >
                    {row.severity}
                  </span>
                  <div className="min-w-0 flex-1">
                    <b className="block truncate capitalize">
                      {row.incidentType.replaceAll("_", " ").toLowerCase()}
                    </b>
                    <p>
                      {row.assigneeId ? "Assigned" : "Unassigned"} ·{" "}
                      {new Date(row.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <MdChevronRight />
                </Link>
              ))}
            </>
          ) : (
            <div className="text-center py-9">
              <MdDoneAll className="mx-auto text-teal-400 mb-3" size={30} />
              <b>No open incidents</b>
              <p>New cases will appear here in order of severity.</p>
            </div>
          )}
        </section>
        <section className="surface">
          <header>
            <h2>Quick access</h2>
          </header>
          {tools.map(({ path, icon: Icon, name, help }) => (
            <Link key={path} className="case" to={path}>
              <Icon size={20} className="text-blue-400 shrink-0" />
              <div className="flex-1">
                <b>{name}</b>
                <p>{help}</p>
              </div>
              <MdChevronRight />
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
}
