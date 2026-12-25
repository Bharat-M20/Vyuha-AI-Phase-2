import Training from "./Training";
import { useEffect, useState } from "react";
import CommandCenterLayout from "../../layouts/CommandCenterLayout";
import SectionHeader from "../../components/common/SectionHeader";
import Overview from "./Overview";
import ThreatFeed from "../../components/dashboard/panels/ThreatFeed";
import ResponseFeed from "../../components/dashboard/panels/ResponseFeed";
import MissionTimeline from "../../components/dashboard/panels/MissionTimeline";
import AIAnalyst from "../../components/dashboard/panels/AIAnalyst";
import Button from "../../components/common/Button";
import { getDashboardStats } from "../../services/dashboardService";
import { useSocket } from "../../hooks/useSocket";
import { MdRefresh } from "react-icons/md";

function DashboardPage() {
  const socket = useSocket();
  const [stats, setStats] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState(false);
  const [updated, setUpdated] = useState(null);
  const fetchDashboard = async () => {
    try {
      setRefreshing(true);
      const data = await getDashboardStats();
      setStats({ ...data.statistics, ...data.metrics });
      setAnalytics(data.analytics);
      setUpdated(new Date());
      setError(false);
    } catch (error) {
      setError(true);
      console.error("Dashboard Error:", error);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
    const id = setInterval(fetchDashboard, 60000);
    return () => clearInterval(id);
  }, []);

  /* Real-time Socket sync */
  useEffect(() => {
    if (!socket) return;

    let timer;
    const refreshDashboard = () => {
      clearTimeout(timer);
      timer = setTimeout(fetchDashboard, 100);
    };
    socket.on("connect", refreshDashboard);
    socket.on("dashboard:updated", refreshDashboard);
    return () => {
      clearTimeout(timer);
      socket.off("connect", refreshDashboard);
      socket.off("dashboard:updated", refreshDashboard);
    };
  }, [socket]);

  return (
    <CommandCenterLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <SectionHeader
          title="Security Overview"
          subtitle={`Operational totals exclude simulations · ${updated ? "Updated " + updated.toLocaleTimeString() : "Waiting for data"}`}
          actions={
            <Button
              variant="outline"
              size="sm"
              icon={MdRefresh}
              loading={refreshing}
              onClick={fetchDashboard}
            >
              Refresh
            </Button>
          }
        />

        <Training/>
        {error && (
          <p role="alert" className="text-amber-300">
            Unable to update.{" "}
            {updated ? "Showing the last available data. " : ""}Select Refresh
            to retry.
          </p>
        )}
        {analytics ? (
          <Overview stats={stats} analytics={analytics} />
        ) : (
          !error && <p role="status">Loading workspace…</p>
        )}
        <details
          onToggle={(event) => setExpanded(event.currentTarget.open)}
          className="rounded-xl border border-slate-800 p-4"
        >
          <summary className="text-sm font-medium cursor-pointer">
            Activity feeds and analyst assistant{" "}
            <span className="text-slate-400">
              {" "}
              · Includes simulations
              {stats ? " (" + stats.labAlerts + " lab alerts)" : ""}
            </span>
          </summary>
          {expanded && (
            <div className="mt-5 space-y-5">
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <ThreatFeed />
                <ResponseFeed />
              </div>

              {/* 5. Activity Timeline */}
              <MissionTimeline />

              {/* 6. AI Security Analyst Interactive Assistant */}
              <AIAnalyst />
            </div>
          )}
        </details>
      </div>
    </CommandCenterLayout>
  );
}

export default DashboardPage;
