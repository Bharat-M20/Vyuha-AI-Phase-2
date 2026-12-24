import { NavLink, useNavigate } from "react-router-dom";
import {
  MdGroups,
  MdSensors,
  MdDashboard,
  MdSecurity,
  MdWarningAmber,
  MdHistory,
  MdAssessment,
  MdScience,
  MdInsights,
  MdHub,
  MdLogout,
  MdClose,
  MdSmartToy,
} from "react-icons/md";
import { FaShieldAlt } from "react-icons/fa";
import { useAuth } from "../../../hooks/useAuth";

function Sidebar({ onCloseMobile }) {
  const navigate = useNavigate();
  const { role, profile, logout } = useAuth();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const navSections = [
    {
      label: "Operations",
      items: [
        {
          name: "Sensor events", path: "/events", icon: MdSensors,
        },
        {
          name: "Dashboard",
          path: "/dashboard",
          icon: MdDashboard,
        },
        {
          name: "Alerts & Threats",
          path: "/alerts",
          icon: MdSecurity,
        },
        {
          name: "Incidents",
          path: "/incidents",
          icon: MdWarningAmber,
        },
      ],
    },
    {
      label: "Investigation",
      items: [
        {
          name: "AI Security Analyst",
          path: "/ai-analyst",
          icon: MdSmartToy,
          badge: "Copilot",
        },
        {
          name: "Team", path: "/team", icon: MdGroups,
        },
        {
          name: "Activity Timeline",
          path: "/timeline",
          icon: MdHistory,
        },
      ],
    },
    ...(["admin","analyst"].includes(role)
      ? [
          {
            label: "Management",
            items: [
              {
                name: "Security Reports",
                path: "/reports",
                icon: MdAssessment,
              },
              {
                name: "Research lab",
                path: "/research",
                icon: MdHub,
              },
              {
                name: "Model comparison",
                path: "/models",
                icon: MdInsights,
              },
              {
                name: "Threat Simulation",
                path: "/simulation",
                icon: MdScience,
                badge: "Lab",
              },
            ],
          },
        ]
      : []),
  ];

  return (
    <div className="flex h-full flex-col justify-between bg-[#0e1322] select-none">
      {/* Top Section */}
      <div className="min-h-0 flex-1 flex flex-col">
        {/* Brand Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shadow-sm">
              <FaShieldAlt size={18} />
            </div>

            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-base font-bold text-slate-100 tracking-tight">
                  Vyuha AI
                </h1>
                <span className="text-[10px] font-mono font-medium px-1.5 py-0.2 bg-slate-800 text-slate-400 rounded border border-slate-700">
                  SOC
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Threat Detection & Response
              </p>
            </div>
          </div>

          {/* Close button for mobile drawer */}
          {onCloseMobile && (
            <button
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              aria-label="Close menu"
            >
              <MdClose size={18} />
            </button>
          )}
        </div>

        <div className="mx-3 mt-3 p-2 rounded-lg bg-slate-900 border border-slate-800">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">Organization</p>
          <p className="truncate text-sm">{profile?.organization}</p>
        </div>

        {/* Navigation Groups */}
        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {navSections.map((section) => (
            <div key={section.label}>
              <p className="px-2 mb-1.5 text-[11px] font-medium text-slate-400">
                {section.label}
              </p>

              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.name}
                      to={item.path}
                      onClick={() => onCloseMobile && onCloseMobile()}
                      className={({ isActive }) => `
                        group flex items-center justify-between px-2.5 py-2 rounded-lg
                        text-xs font-medium transition-colors
                        ${
                          isActive
                            ? "bg-slate-800 text-white border border-slate-700/70 shadow-xs"
                            : "text-slate-400 hover:text-slate-200 hover:bg-slate-850 border border-transparent"
                        }
                      `}
                    >
                      {({ isActive }) => (
                        <>
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              size={17}
                              className={`transition-colors shrink-0 ${
                                isActive
                                  ? "text-blue-400"
                                  : "text-slate-400 group-hover:text-slate-300"
                              }`}
                            />
                            <span className="truncate">{item.name}</span>
                          </div>

                          {item.badge && (
                            <span
                              className={`
                                text-[10px] px-1.5 py-0.2 rounded font-medium
                                ${
                                  isActive
                                    ? "bg-blue-500/20 text-blue-300 border border-blue-500/30"
                                    : "bg-slate-800 text-slate-400 border border-slate-700/60"
                                }
                              `}
                            >
                              {item.badge}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Footer User Info & Logout */}
      <div className="p-3 border-t border-slate-800 bg-[#0e1322]">
        <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center justify-between mb-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded bg-blue-600/20 border border-blue-500/30 flex items-center justify-center font-semibold text-blue-400 text-xs shrink-0">
              {(profile?.name || "O")[0]?.toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-200 truncate">
                {profile?.name || "Operator"}
              </p>
              <p className="text-[10px] text-slate-400 capitalize">
                {role === "admin" ? "Administrator" : profile?.role === "viewer" ? "Viewer" : "SOC Analyst"}
              </p>
            </div>
          </div>

          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" title="Online" />
        </div>

        <button
          onClick={handleLogout}
          className="
            w-full flex items-center justify-center gap-2 px-2.5 py-1.5 rounded-lg
            text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20
            text-xs font-medium transition cursor-pointer
          "
        >
          <MdLogout size={15} />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
}

export default Sidebar;