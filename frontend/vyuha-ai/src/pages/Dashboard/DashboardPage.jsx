import { useEffect, useState } from "react";
import CommandCenterLayout from "../../layouts/CommandCenterLayout";
import SectionHeader from "../../components/common/SectionHeader";
import MetricsGrid from "../../components/dashboard/panels/MetricsGrid";
import ThreatAnalytics from "../../components/dashboard/panels/ThreatAnalytics";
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

  const fetchDashboard = async () => {
    try {
      setRefreshing(true);
      const data = await getDashboardStats();
      setStats({...data.statistics,...data.metrics});
      setAnalytics(data.analytics);
    } catch (error) {
      console.error("Dashboard Error:", error);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
    const id = setInterval(fetchDashboard,60000);
    return ()=>clearInterval(id);
  }, []);

  /* Real-time Socket sync */
  useEffect(() => {
    if (!socket) return;

    let timer;
    const refreshDashboard = () => {
      clearTimeout(timer);
      timer = setTimeout(fetchDashboard,100);
    };
    socket.on("connect",refreshDashboard);
    socket.on("dashboard:updated",refreshDashboard);
    return ()=>{
      clearTimeout(timer);
      socket.off("connect",refreshDashboard);
      socket.off("dashboard:updated",refreshDashboard);
    };
  }, [socket]);

  return (
    <CommandCenterLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <SectionHeader
          tag="Security Operations Center"
          title="Security Overview"
          subtitle={`Metrics exclude simulations. The feeds include ${stats?.labAlerts ?? 0} lab alerts.`}
          actions={
            <Button
              variant="outline"
              size="sm"
              icon={MdRefresh}
              loading={refreshing}
              onClick={fetchDashboard}
            >
              Refresh Telemetry
            </Button>
          }
        />

        {/* 1. KPI Telemetry Metrics */}
        <MetricsGrid stats={stats} />

        {/* 2. Threat Severity Analytics & Containment Status */}
        <ThreatAnalytics analytics={analytics} />

        {/* 3. Threat Intelligence Feed + Automated Response Feed */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <ThreatFeed />
          <ResponseFeed />
        </div>

        {/* 5. Activity Timeline */}
        <MissionTimeline />

        {/* 6. AI Security Analyst Interactive Assistant */}
        <AIAnalyst />
      </div>
    </CommandCenterLayout>
  );
}

export default DashboardPage;