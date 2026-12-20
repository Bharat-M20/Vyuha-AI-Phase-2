import { useEffect, useMemo, useState } from "react";
import Card from "../../common/Card";
import Badge from "../../common/Badge";
import { MdShowChart } from "react-icons/md";

function EventVolume() {
  const [points, setPoints] = useState(() => generateInitialPoints());
  const [timeWindow, setTimeWindow] = useState("60s");

  useEffect(() => {
    const interval = setInterval(() => {
      setPoints((current) => {
        const last = current[current.length - 1] || 35;
        const variation = Math.floor(Math.random() * 19) - 9;
        const next = Math.max(10, Math.min(95, last + variation));
        return [...current.slice(1), next];
      });
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  const chart = useMemo(() => {
    const width = 600;
    const height = 180;
    const max = 100;
    const min = 0;
    const step = width / (points.length - 1);

    const coordinates = points.map((value, index) => {
      const x = index * step;
      const y = height - ((value - min) / (max - min)) * (height - 20) - 10;
      return { x, y, value };
    });

    const line = coordinates
      .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
      .join(" ");

    const area = `${line} L ${width} ${height} L 0 ${height} Z`;

    const lastCoord = coordinates[coordinates.length - 1] || { x: width, y: height / 2 };

    return { width, height, line, area, coordinates, lastCoord };
  }, [points]);

  const currentVal = points[points.length - 1] || 0;
  const peakVal = Math.max(...points, 0);
  const avgVal = Math.round(points.reduce((a, b) => a + b, 0) / points.length);

  return (
    <Card
      title="Network Ingestion Velocity"
      subtitle="Packets analyzed per second across sensor endpoints"
      icon={MdShowChart}
      badge={<Badge text="Active" color="blue" size="xs" />}
      actions={
        <div className="flex items-center gap-1 bg-slate-900/60 p-1 rounded-lg border border-slate-800">
          {["60s", "5m", "15m"].map((w) => (
            <button
              key={w}
              onClick={() => setTimeWindow(w)}
              className={`
                px-2.5 py-1 rounded text-xs font-medium transition-colors
                ${
                  timeWindow === w
                    ? "bg-slate-800 text-slate-100 shadow-xs"
                    : "text-slate-400 hover:text-slate-200"
                }
              `}
            >
              {w}
            </button>
          ))}
        </div>
      }
    >
      {/* Telemetry Metrics Ribbon */}
      <div className="grid grid-cols-3 gap-3 mb-4 font-mono text-xs">
        <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
          <span className="text-[10px] uppercase text-slate-400 block mb-0.5">Current Rate</span>
          <span className="text-lg sm:text-xl font-bold text-slate-100">
            {currentVal} <span className="text-xs font-normal text-slate-400">eps</span>
          </span>
        </div>
        <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
          <span className="text-[10px] uppercase text-slate-400 block mb-0.5">Peak Burst</span>
          <span className="text-lg sm:text-xl font-bold text-amber-400">
            {peakVal} <span className="text-xs font-normal text-slate-400">eps</span>
          </span>
        </div>
        <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
          <span className="text-[10px] uppercase text-slate-400 block mb-0.5">Average</span>
          <span className="text-lg sm:text-xl font-bold text-emerald-400">
            {avgVal} <span className="text-xs font-normal text-slate-400">eps</span>
          </span>
        </div>
      </div>

      {/* SVG Chart */}
      <div className="relative h-44 w-full overflow-hidden rounded-lg bg-[#0d1220] border border-slate-800 p-2">
        {/* Horizontal Grid lines */}
        <div className="absolute inset-0 flex flex-col justify-between p-3 pointer-events-none opacity-20">
          {[100, 75, 50, 25, 0].map((val) => (
            <div key={val} className="w-full border-t border-slate-600 flex justify-end">
              <span className="text-[9px] font-mono text-slate-400 -mt-2.5">{val}</span>
            </div>
          ))}
        </div>

        <svg
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full p-2"
        >
          <defs>
            <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.25" />
              <stop offset="85%" stopColor="#3b82f6" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="lineGradient" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="100%" stopColor="#3b82f6" />
            </linearGradient>
          </defs>

          {/* Area Fill */}
          <path d={chart.area} fill="url(#areaGradient)" />

          {/* Clean Line */}
          <path
            d={chart.line}
            fill="none"
            stroke="url(#lineGradient)"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />

          {/* Head Node */}
          <circle
            cx={chart.lastCoord.x}
            cy={chart.lastCoord.y}
            r="3.5"
            fill="#3b82f6"
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      <div className="flex justify-between items-center text-[11px] font-mono text-slate-500 mt-2.5">
        <span>-60 seconds</span>
        <span className="text-slate-400 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          Sensor stream nominal
        </span>
        <span>Now</span>
      </div>
    </Card>
  );
}

function generateInitialPoints() {
  const points = [];
  let current = 35;
  for (let i = 0; i < 28; i++) {
    current += Math.floor(Math.random() * 15) - 7;
    current = Math.max(15, Math.min(85, current));
    points.push(current);
  }
  return points;
}

export default EventVolume;