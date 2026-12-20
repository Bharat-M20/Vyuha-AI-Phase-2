import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  MdNotificationsNone,
  MdAccessTime,
  MdMenu,
  MdSecurity,
  MdSearch,
  MdOpenInNew,
  MdLogout,
  MdKeyboardArrowDown,
} from "react-icons/md";
import Badge from "../../common/Badge";
import { useAuth } from "../../../hooks/useAuth";
import { useSocket } from "../../../hooks/useSocket";
import { getAlerts } from "../../../services/alertService";

function Navbar({ onToggleMobileSidebar }) {
  const { profile, logout } = useAuth();
  const socket = useSocket();
  const navigate = useNavigate();

  const [currentTime, setCurrentTime] = useState(new Date());
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [recentAlerts, setRecentAlerts] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const notifRef = useRef(null);
  const userMenuRef = useRef(null);

  // Live SOC Clock update
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch initial alerts for notification center
  useEffect(() => {
    const fetchRecent = async () => {
      try {
        const data = await getAlerts();
        const alertsList = data.alerts || [];
        setRecentAlerts(alertsList.slice(0, 5));
        setUnreadCount(alertsList.filter((a) => a.status === "OPEN").length);
      } catch (err) {
        console.error("Error fetching notification alerts:", err);
      }
    };

    fetchRecent();
    const events = ["connect","alert:created","alert:resolved"];
    events.forEach(event=>socket.on(event,fetchRecent));
    return ()=>events.forEach(event=>socket.off(event,fetchRecent));
  }, [socket]);

  // Click outside to close menus
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifications(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const localTimeString = currentTime.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const utcTimeString = currentTime.toUTCString().slice(17, 25);

  const displayName = profile?.name || "Operator";
  const displayEmail = profile?.email || "operator@vyuha.ai";
  const rawRole = (profile?.role || "analyst").toLowerCase();
  const initials = displayName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="h-16 shrink-0 bg-[#0e1322] border-b border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
      {/* Left: Mobile Toggle + Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleMobileSidebar}
          className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-750 transition"
          aria-label="Toggle navigation"
        >
          <MdMenu size={20} />
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-sm font-semibold text-slate-100 truncate">
            Vyuha Security
          </span>
          <span className="text-slate-600">/</span>
          <span className="text-xs font-medium text-slate-400 truncate hidden sm:inline">
            SOC Operations
          </span>
          <div className="hidden md:flex items-center gap-1.5 ml-2 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span>{socket.connected ? "Connected" : "Reconnecting"}</span>
          </div>
        </div>
      </div>

      {/* Middle: Quick Search Trigger */}
      <div className="hidden md:flex items-center flex-1 max-w-xs mx-4">
        <button
          type="button"
          onClick={() => navigate("/alerts")}
          className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-900/60 border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700 transition text-xs"
        >
          <div className="flex items-center gap-2">
            <MdSearch size={16} />
            <span>Search telemetry, IPs, alerts...</span>
          </div>
          <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-400 border border-slate-700">
            /
          </kbd>
        </button>
      </div>

      {/* Right Area: Posture, Clock, Notifications, User */}
      <div className="flex items-center gap-3 shrink-0">
        {/* Threat Level */}
        <div className="hidden lg:block">
          <Badge text={unreadCount+" open alerts"} color="yellow" size="sm" />
        </div>

        {/* Live Clock */}
        <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400 font-mono bg-slate-900/50 px-2.5 py-1 rounded-md border border-slate-800">
          <MdAccessTime size={14} className="text-slate-400" />
          <span className="text-slate-200 font-medium">{localTimeString}</span>
          <span className="text-slate-600">|</span>
          <span className="text-slate-400">{utcTimeString} UTC</span>
        </div>

        {/* Notification Center */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setShowNotifications((prev) => !prev)}
            className="relative p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800 transition"
            aria-label="Notifications"
          >
            <MdNotificationsNone size={19} />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-rose-500 text-[10px] font-semibold text-white shadow-sm">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {/* Notifications Dropdown Window */}
          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl bg-[#131929] border border-slate-750 shadow-2xl z-50 overflow-hidden">
              <div className="p-3.5 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    Security Alerts
                  </span>
                  <Badge text={`${recentAlerts.length}`} color="blue" size="xs" />
                </div>
                <Link
                  to="/alerts"
                  onClick={() => setShowNotifications(false)}
                  className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1 font-medium"
                >
                  <span>View All</span>
                  <MdOpenInNew size={12} />
                </Link>
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/60 p-1">
                {recentAlerts.length === 0 ? (
                  <div className="py-8 text-center text-slate-500 text-xs">
                    No active threat notifications.
                  </div>
                ) : (
                  recentAlerts.map((alert) => (
                    <div
                      key={alert._id}
                      className="p-3 rounded-lg hover:bg-slate-800/50 transition flex items-start gap-3 cursor-pointer"
                      onClick={() => {
                        setShowNotifications(false);
                        navigate("/alerts");
                      }}
                    >
                      <div className="p-1.5 rounded-md bg-rose-500/10 text-rose-400 mt-0.5 shrink-0 border border-rose-500/20">
                        <MdSecurity size={15} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-medium text-slate-200 truncate">
                            {alert.alertType?.replaceAll("_", " ")}
                          </p>
                          <Badge
                            text={alert.severity}
                            color={
                              alert.severity === "HIGH"
                                ? "red"
                                : alert.severity === "MEDIUM"
                                ? "yellow"
                                : "green"
                            }
                            size="xs"
                          />
                        </div>
                        <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                          {alert.description}
                        </p>
                        <p className="text-[10px] text-slate-500 font-mono mt-1">
                          {alert.createdAt
                            ? new Date(alert.createdAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : "Just now"}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Pill / Menu */}
        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setShowUserMenu((prev) => !prev)}
            className="flex items-center gap-2.5 p-1.5 pr-2 rounded-lg hover:bg-slate-800 border border-transparent hover:border-slate-750 transition"
          >
            <div className="w-7 h-7 rounded-md bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 text-xs font-semibold shrink-0">
              {initials || "OP"}
            </div>
            <div className="hidden xl:flex flex-col text-left">
              <span className="text-xs font-medium text-slate-200 leading-tight">
                {displayName}
              </span>
              <span className="text-[10px] text-slate-400 capitalize">
                {rawRole === "admin" ? "Security Admin" : profile?.role === "viewer" ? "Viewer" : "SOC Analyst"}
              </span>
            </div>
            <MdKeyboardArrowDown size={16} className="text-slate-400 hidden sm:block" />
          </button>

          {/* User Dropdown */}
          {showUserMenu && (
            <div className="absolute right-0 mt-2 w-56 rounded-xl bg-[#131929] border border-slate-750 shadow-2xl z-50 overflow-hidden py-1">
              <div className="px-4 py-3 border-b border-slate-800">
                <p className="text-xs font-semibold text-slate-200">{displayName}</p>
                <p className="text-[11px] text-slate-400 truncate">{displayEmail}</p>
                <div className="mt-2">
                  <Badge
                    text={rawRole === "admin" ? "Administrator" : profile?.role === "viewer" ? "Viewer" : "Analyst"}
                    color={rawRole === "admin" ? "purple" : "blue"}
                    size="xs"
                  />
                </div>
              </div>

              <div className="p-1">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-rose-400 hover:bg-rose-500/10 rounded-lg transition"
                >
                  <MdLogout size={16} />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export default Navbar;