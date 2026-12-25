import { TargetNotice } from "../pages/Simulation/Exercise";
import { useLocation } from "react-router-dom";
import { useState } from "react";
import Sidebar from "../components/dashboard/layout/Sidebar";
import Navbar from "../components/dashboard/layout/Navbar";

function CommandCenterLayout({ children }) {
  const location = useLocation();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  return (
    <div
      onKeyDown={(event) => {
        if (event.key === "Escape") setMobileSidebarOpen(false);
      }}
      className="flex h-screen w-full overflow-hidden bg-[#0b0f19] text-slate-100"
    >
      {/* Mobile Drawer Overlay */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:block h-screen w-60 shrink-0 overflow-hidden border-r border-slate-800 bg-[#0e1322]">
        <Sidebar onCloseMobile={() => setMobileSidebarOpen(false)} />
      </aside>

      {/* Mobile Drawer Sidebar */}
      <aside
        inert={!mobileSidebarOpen}
        className={`
          fixed inset-y-0 left-0 z-50 w-60 transform bg-[#0e1322] border-r border-slate-800
          transition-transform duration-250 ease-in-out lg:hidden shadow-2xl
          ${mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        <Sidebar onCloseMobile={() => setMobileSidebarOpen(false)} />
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 min-h-0 flex-1 flex-col overflow-hidden bg-[#0b0f19]">
        {/* Navbar */}
        <header className="shrink-0 z-30">
          <Navbar
            onToggleMobileSidebar={() => setMobileSidebarOpen((prev) => !prev)}
          />
        </header>

        {location.pathname !== "/simulation" && <TargetNotice />}
        {/* Scrollable Page Content */}
        <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}

export default CommandCenterLayout;
