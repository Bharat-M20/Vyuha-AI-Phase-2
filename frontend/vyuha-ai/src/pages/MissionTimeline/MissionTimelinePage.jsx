import {useSocket} from "../../hooks/useSocket";
import { useEffect, useMemo, useState } from "react";
import {
  MdTimeline,
  MdLogin,
  MdSecurity,
  MdWarning,
  MdCheckCircle,
  MdShield,
  MdSearch,
  MdRefresh,
} from "react-icons/md";
import CommandCenterLayout from "../../layouts/CommandCenterLayout";
import SectionHeader from "../../components/common/SectionHeader";
import Badge from "../../components/common/Badge";
import Button from "../../components/common/Button";

function MissionTimelinePage() {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterAction, setFilterAction] = useState("ALL");

  const fetchActivities = async () => {
    try {
      setLoading(true);
      const token = sessionStorage.getItem("token");
      const response = await fetch(
        "/api/dashboard/activities",
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();
      if (response.ok) {
        setActivities(data.activities || []);
      }
    } catch (error) {
      console.error("Timeline Error:", error);
    } finally {
      setLoading(false);
    }
  };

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

  const filteredActivities = useMemo(() => {
    return activities.filter((act) => {
      const q = search.toLowerCase();
      const matchesSearch =
        !search ||
        (act.action || "").toLowerCase().includes(q) ||
        (act.details || "").toLowerCase().includes(q) ||
        (act.ipAddress || "").toLowerCase().includes(q);

      const matchesFilter =
        filterAction === "ALL" || (act.action || "").includes(filterAction);

      return matchesSearch && matchesFilter;
    });
  }, [activities, search, filterAction]);

  const getIcon = (action = "") => {
    const act = action.toUpperCase();
    if (act.includes("LOGIN")) {
      return <MdLogin className="text-blue-400" size={16} />;
    }
    if (act.includes("ALERT")) {
      return <MdWarning className="text-rose-400" size={16} />;
    }
    if (act.includes("INCIDENT") || act.includes("SHIELD")) {
      return <MdShield className="text-amber-400" size={16} />;
    }
    if (act.includes("RESOLV") || act.includes("SUCCESS")) {
      return <MdCheckCircle className="text-emerald-400" size={16} />;
    }
    return <MdSecurity className="text-slate-400" size={16} />;
  };

  return (
    <CommandCenterLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <SectionHeader
          tag="Audit Trail"
          title="Activity & Audit Log"
          subtitle="Chronological log of authentications, detections, policy enforcement, and mitigation actions."
          actions={
            <Button
              variant="outline"
              size="sm"
              icon={MdRefresh}
              loading={loading}
              onClick={fetchActivities}
            >
              Refresh Log
            </Button>
          }
        />

        {/* Filter Toolbar */}
        <div className="bg-[#111625] rounded-xl p-4 border border-slate-800">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-8 relative">
              <MdSearch
                size={18}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Search audit actions, descriptions, IP addresses..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 rounded-lg bg-slate-900/80 border border-slate-755 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition"
              />
            </div>

            <div className="md:col-span-4">
              <select
                value={filterAction}
                onChange={(e) => setFilterAction(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-755 text-xs sm:text-sm text-slate-200 outline-none focus:border-blue-500 transition"
              >
                <option value="ALL">All Event Types</option>
                <option value="LOGIN">Authentication Events</option>
                <option value="ALERT">Alert Ingestions</option>
                <option value="INCIDENT">Incident Triggers</option>
                <option value="RESOLV">Resolutions &amp; Containments</option>
              </select>
            </div>
          </div>
        </div>

        {/* Timeline Container */}
        <div className="bg-[#111625] rounded-xl p-5 sm:p-6 border border-slate-800 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3.5 mb-5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-100">
                Audit Stream
              </span>
              <Badge
                text={`${filteredActivities.length} Entries`}
                color="blue"
                size="xs"
              />
            </div>

            <span className="text-xs text-slate-400 flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Live audit stream active
            </span>
          </div>

          {loading ? (
            <div className="py-16 text-center text-slate-400 text-xs">
              <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-slate-600 border-t-blue-500 mb-3" />
              <p>Loading activity audit records...</p>
            </div>
          ) : filteredActivities.length === 0 ? (
            <div className="py-16 text-center text-slate-500">
              <MdTimeline size={36} className="mx-auto text-slate-600 mb-2.5" />
              <p className="text-sm font-semibold text-slate-300">
                No activity records found
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                Activity events will automatically appear here as operations take place.
              </p>
            </div>
          ) : (
            <div className="relative pl-6 sm:pl-8 space-y-4">
              {/* Vertical Line */}
              <div className="absolute left-[11px] sm:left-[15px] top-3 bottom-3 w-px bg-slate-800" />

              {filteredActivities.map((activity, index) => (
                <div
                  key={activity._id || index}
                  className="relative flex items-start gap-3.5"
                >
                  {/* Event Node Icon */}
                  <div className="absolute -left-6 sm:-left-8 w-7 h-7 rounded-full border border-slate-800 bg-[#0e1322] flex items-center justify-center shadow-xs z-10">
                    {getIcon(activity.action)}
                  </div>

                  {/* Event Card */}
                  <div className="flex-1 p-3.5 sm:p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 hover:border-slate-700 transition">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs sm:text-sm font-semibold text-slate-100">
                          {activity.action?.replaceAll("_", " ") || "Security Event"}
                        </h4>
                        <Badge
                          text={activity.status || "LOGGED"}
                          color={activity.status === "SUCCESS" ? "green" : "slate"}
                          size="xs"
                        />
                      </div>

                      <span className="text-xs font-mono text-slate-400">
                        {activity.createdAt
                          ? new Date(activity.createdAt).toLocaleString([], {
                              dateStyle: "short",
                              timeStyle: "short",
                            })
                          : "—"}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      {activity.details || "Activity event recorded into security audit stream."}
                    </p>

                    {activity.ipAddress && (
                      <div className="mt-2.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-800/80 border border-slate-700/60 font-mono text-[11px] text-slate-300">
                        <span className="text-slate-500">IP:</span>
                        <span>{activity.ipAddress}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </CommandCenterLayout>
  );
}

export default MissionTimelinePage;