import { Navigate, Route, Routes } from 'react-router-dom';
import { ROLES } from '@fleetsphere/shared/constants';
import { useAuth } from '../app/AuthContext.jsx';
import { AppShell } from '../layouts/AppShell.jsx';
import { LoginPage } from '../pages/auth/LoginPage.jsx';
import { ForgotPasswordPage } from '../pages/auth/ForgotPasswordPage.jsx';
import { ResetPasswordPage } from '../pages/auth/ResetPasswordPage.jsx';
import { DashboardPage } from '../pages/dashboard/DashboardPage.jsx';
import { OrganizationsPage } from '../pages/organizations/OrganizationsPage.jsx';
import { BranchesPage } from '../pages/branches/BranchesPage.jsx';
import { UsersPage } from '../pages/users/UsersPage.jsx';
import { VehiclesPage } from '../pages/vehicles/VehiclesPage.jsx';
import { VehicleDetailPage } from '../pages/vehicles/VehicleDetailPage.jsx';
import { DriversPage } from '../pages/drivers/DriversPage.jsx';
import { DriverDetailPage } from '../pages/drivers/DriverDetailPage.jsx';
import { AssignmentsPage } from '../pages/assignments/AssignmentsPage.jsx';
import { TripsPage } from '../pages/trips/TripsPage.jsx';
import { TripDetailPage } from '../pages/trips/TripDetailPage.jsx';
import { FleetMapPage } from '../pages/map/FleetMapPage.jsx';
import { FuelPage } from '../pages/fuel/FuelPage.jsx';
import { MaintenancePage } from '../pages/maintenance/MaintenancePage.jsx';
import { IncidentsPage } from '../pages/incidents/IncidentsPage.jsx';
import { ExpensesPage } from '../pages/expenses/ExpensesPage.jsx';
import { DocumentsPage } from '../pages/documents/DocumentsPage.jsx';
import { AnalyticsPage } from '../pages/analytics/AnalyticsPage.jsx';
import { ReportsPage } from '../pages/reports/ReportsPage.jsx';
import { NotificationsPage } from '../pages/notifications/NotificationsPage.jsx';
import { AuditLogsPage } from '../pages/audit/AuditLogsPage.jsx';
import { ProfileSettingsPage } from '../pages/settings/ProfileSettingsPage.jsx';

function ProtectedRoute({ children, allowedRoles = null }) {
  const { user, isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#151515] text-[#F6F0E7]">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-[#303030] border-t-[#B91F35]" />
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.24em] text-[#EDE4D9]/70">
            Initializing FleetSphere
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function PublicOnlyRoute({ children }) {
  const { isAuthenticated, isInitializing } = useAuth();
  if (isInitializing) return null;
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;
  return children;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<PublicOnlyRoute><LoginPage /></PublicOnlyRoute>} />
      <Route path="/forgot-password" element={<PublicOnlyRoute><ForgotPasswordPage /></PublicOnlyRoute>} />
      <Route path="/reset-password" element={<PublicOnlyRoute><ResetPasswordPage /></PublicOnlyRoute>} />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />

        <Route
          path="organizations"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
              <OrganizationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="branches"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER]}>
              <BranchesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="users"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER]}>
              <UsersPage />
            </ProtectedRoute>
          }
        />

        <Route path="vehicles" element={<VehiclesPage />} />
        <Route path="vehicles/:id" element={<VehicleDetailPage />} />
        <Route path="drivers" element={<DriversPage />} />
        <Route path="drivers/:id" element={<DriverDetailPage />} />
        <Route path="assignments" element={<AssignmentsPage />} />
        <Route path="trips" element={<TripsPage />} />
        <Route path="trips/:id" element={<TripDetailPage />} />
        <Route path="fleet-map" element={<FleetMapPage />} />
        <Route path="fuel" element={<FuelPage />} />
        <Route path="maintenance" element={<MaintenancePage />} />
        <Route path="incidents" element={<IncidentsPage />} />
        <Route path="expenses" element={<ExpensesPage />} />
        <Route path="documents" element={<DocumentsPage />} />

        <Route
          path="analytics"
          element={
            <ProtectedRoute
              allowedRoles={[ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.FINANCE_OFFICER]}
            >
              <AnalyticsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="reports"
          element={
            <ProtectedRoute
              allowedRoles={[ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.FINANCE_OFFICER]}
            >
              <ReportsPage />
            </ProtectedRoute>
          }
        />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route
          path="audit-logs"
          element={
            <ProtectedRoute
              allowedRoles={[ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.FINANCE_OFFICER]}
            >
              <AuditLogsPage />
            </ProtectedRoute>
          }
        />
        <Route path="settings" element={<ProfileSettingsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
