import { MdSecurity, MdSpeed, MdBlock, MdTimer } from "react-icons/md";
import MetricCard from "../cards/MetricCard";

function MetricsGrid({ stats }) {
  const activeThreats = stats?.activeThreats ?? 0;
  const eventsPerMinute = stats?.eventsPerMinute ?? 0;
  const autoBlocked = stats?.autoBlocked ?? 0;
  const teamSize = stats?.totalUsers ?? 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <MetricCard
        title="Active Threats"
        value={activeThreats}
        subtitle="Pending SOC triage"
        icon={<MdSecurity size={20} />}
        color="red"
        trend={activeThreats > 0 ? `${activeThreats} open` : "Nominal"}
        trendPositive={activeThreats === 0}
      />

      <MetricCard
        title="Ingestion Velocity"
        value={eventsPerMinute}
        subtitle="Activity events"
        unit="/min"
        icon={<MdSpeed size={20} />}
        color="blue"
        trend="Live stream"
        trendPositive={true}
      />

      <MetricCard
        title="Automated Mitigations"
        value={autoBlocked}
        subtitle="Locked accounts"
        icon={<MdBlock size={20} />}
        color="yellow"
        trend="Policy active"
        trendPositive={true}
      />

      <MetricCard
        title="Team members"
        value={teamSize}
        subtitle="Organization accounts"
        icon={<MdTimer size={20} />}
        color="green"
        trend="Shared workspace"
        trendPositive={true}
      />
    </div>
  );
}

export default MetricsGrid;