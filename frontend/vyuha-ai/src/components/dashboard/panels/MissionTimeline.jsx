import {useSocket} from "../../../hooks/useSocket";
import { useEffect, useState } from "react";
import {
  MdLogin,
  MdWarningAmber,
  MdSecurity,
  MdCheckCircle,
  MdTimeline,
  MdShield,
} from "react-icons/md";
import Card from "../../common/Card";
import Badge from "../../common/Badge";
import { getRecentActivities } from "../../../services/dashboardService";

function MissionTimeline() {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);

  const socket = useSocket();
  useEffect(() => {
    fetchActivities();
    socket.on("connect",fetchActivities);
    socket.on("activity:created",fetchActivities);
    return ()=>{
      socket.off("connect",fetchActivities);
      socket.off("activity:created",fetchActivities);
    };
  }, [socket]);

  const fetchActivities = async () => {
    try {
      const data = await getRecentActivities();
      setActivities(data.activities || []);
    } catch (error) {
      console.error("Timeline error:", error);
    } finally {
      setLoading(false);
    }
  };

  const getEventMeta = (action = "") => {
    const act = action.toUpperCase();
    if (act.includes("LOGIN")) {
      return {
        icon: MdLogin,
        iconClass: "bg-blue-500/10 border-blue-500/20 text-blue-400",
      };
    }
    if (act.includes("ALERT")) {
      return {
        icon: MdWarningAmber,
        iconClass: "bg-rose-500/10 border-rose-500/20 text-rose-400",
      };
    }
    if (act.includes("INCIDENT")) {
      return {
        icon: MdShield,
        iconClass: "bg-amber-500/10 border-amber-500/20 text-amber-400",
      };
    }
    if (act.includes("RESOLVE") || act.includes("SUCCESS")) {
      return {
        icon: MdCheckCircle,
        iconClass: "bg-emerald-500/10 border-emerald-500/20 text-emerald-400",
      };
    }
    return {
      icon: MdSecurity,
      iconClass: "bg-slate-800 border-slate-700 text-slate-300",
    };
  };

  return (
    <Card
      title="Security Activity & Audit Log"
      subtitle="Chronological record of authentication attempts, policy alerts, and mitigations"
      icon={MdTimeline}
      badge={<Badge text="Audit Trail" color="slate" size="xs" />}
    >
      {loading ? (
        <div className="text-slate-500 text-xs py-8 text-center font-mono">
          Loading audit entries...
        </div>
      ) : activities.length === 0 ? (
        <div className="py-8 text-center text-slate-500 text-sm">
          No audit entries recorded yet.
        </div>
      ) : (
        <div className="relative pl-6 space-y-4">
          {/* Vertical Connecting Line */}
          <div className="absolute left-[11px] top-3 bottom-3 w-px bg-slate-800" />

          {activities.slice(0, 8).map((activity, index) => {
            const meta = getEventMeta(activity.action);
            const Icon = meta.icon;

            return (
              <div key={activity._id || index} className="relative flex items-start gap-3.5">
                {/* Node Icon */}
                <div
                  className={`
                    absolute -left-6 w-6 h-6 rounded-full border flex items-center justify-center
                    ${meta.iconClass} bg-[#111625] shadow-sm z-10
                  `}
                >
                  <Icon size={13} />
                </div>

                {/* Event Card */}
                <div className="flex-1 p-3 rounded-lg bg-slate-900/40 border border-slate-800/80 hover:border-slate-700 transition">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <h4 className="text-xs font-semibold text-slate-200">
                        {activity.action?.replaceAll("_", " ")}
                      </h4>
                      <Badge
                        text={activity.status || "LOGGED"}
                        color={activity.status === "SUCCESS" ? "green" : "slate"}
                        size="xs"
                      />
                    </div>

                    <span className="text-[11px] font-mono text-slate-500">
                      {activity.createdAt
                        ? new Date(activity.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })
                        : "Just now"}
                    </span>
                  </div>

                  <p className="text-xs text-slate-400 mt-1">
                    {activity.details || "Security event logged into audit stream."}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export default MissionTimeline;