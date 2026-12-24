import { NavLink, useNavigate } from "react-router-dom";
import { MdLogout, MdClose } from "react-icons/md";
import { availableFeatures } from "./features";
import { FaShieldAlt } from "react-icons/fa";
import { useAuth } from "../../../hooks/useAuth";

function Sidebar({ onCloseMobile }) {
  const navigate = useNavigate();
  const { role, profile, logout } = useAuth();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const features = availableFeatures(role);
  const navSections = [...new Set(features.map((f) => f.group))].map(
    (label) => ({ label, items: features.filter((f) => f.group === label) }),
  );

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
              <p className="text-[11px] text-slate-400">Security operations</p>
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
          <p className="text-[10px] uppercase tracking-wider text-slate-400">
            Organization
          </p>
          <p className="truncate text-sm">{profile?.organization}</p>
        </div>

        {/* Navigation Groups */}
        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {navSections.map((section) => (
            <div key={section.label}>
              <p className="px-2 mb-1.5 text-[10px] uppercase tracking-[.15em] font-semibold text-slate-500">
                {section.label}
              </p>

              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.name}
                      to={item.path}
                      title={item.help}
                      onClick={() => onCloseMobile && onCloseMobile()}
                      className={({ isActive }) => `
                        group flex items-center justify-between px-2.5 py-2 rounded-lg
                        text-[13px] font-medium transition-colors
                        ${
                          isActive
                            ? "bg-blue-500/15 text-blue-200 border border-blue-500/20"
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
                {role === "admin"
                  ? "Administrator"
                  : profile?.role === "viewer"
                    ? "Viewer"
                    : "SOC Analyst"}
              </p>
            </div>
          </div>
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
