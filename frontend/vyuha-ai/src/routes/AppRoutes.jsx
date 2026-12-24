import { lazy, Suspense } from "react";
import EventsPage from "../pages/Events/EventsPage";
import { Routes, Route } from "react-router-dom";

import TeamPage from "../pages/Team/TeamPage";
import LoginPage from "../pages/Login/LoginPage";
import RegisterPage from "../pages/Register/RegisterPage";

import DashboardPage from "../pages/Dashboard/DashboardPage";
import AlertsPage from "../pages/Alerts/AlertsPage";
import IncidentsPage from "../pages/Incidents/IncidentsPage";
const ResearchPage = lazy(() => import("../pages/Research/ResearchPage"));
const ModelsPage = lazy(() => import("../pages/Models/ModelsPage"));
const ReportsPage = lazy(() => import("../pages/Reports/ReportsPage"));
import AIAnalystPage from "../pages/AIAnalyst/AIAnalystPage";
import MissionTimelinePage from "../pages/MissionTimeline/MissionTimelinePage";
import SimulationPage from "../pages/Simulation/SimulationPage";

import ProtectedRoute from "./ProtectedRoute";

function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/events"
        element={
          <ProtectedRoute>
            <EventsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/team"
        element={
          <ProtectedRoute>
            <TeamPage />
          </ProtectedRoute>
        }
      />

      {/* ============================= */}
      {/* Public Routes                 */}
      {/* ============================= */}

      <Route path="/" element={<LoginPage />} />

      <Route path="/login" element={<LoginPage />} />

      <Route path="/register" element={<RegisterPage />} />

      {/* ============================= */}
      {/* Protected Routes              */}
      {/* ============================= */}

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/alerts"
        element={
          <ProtectedRoute>
            <AlertsPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/incidents"
        element={
          <ProtectedRoute>
            <IncidentsPage />
          </ProtectedRoute>
        }
      />

      <Route path="/research" element={
        <ProtectedRoute allowedRoles={["admin", "analyst"]}>
          <Suspense fallback="Loading research…"><ResearchPage /></Suspense>
        </ProtectedRoute>
      } />
      <Route
        path="/models"
        element={
          <ProtectedRoute allowedRoles={["admin", "analyst"]}>
            <Suspense fallback="Loading models…">
              <ModelsPage />
            </Suspense>
          </ProtectedRoute>
        }
      />

      <Route
        path="/reports"
        element={
          <ProtectedRoute allowedRoles={["admin", "analyst"]}>
            <Suspense fallback="Loading reports…">
              <ReportsPage />
            </Suspense>
          </ProtectedRoute>
        }
      />

      <Route
        path="/timeline"
        element={
          <ProtectedRoute>
            <MissionTimelinePage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/ai-analyst"
        element={
          <ProtectedRoute>
            <AIAnalystPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/simulation"
        element={
          <ProtectedRoute allowedRoles={["admin", "analyst"]}>
            <SimulationPage />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

export default AppRoutes;
