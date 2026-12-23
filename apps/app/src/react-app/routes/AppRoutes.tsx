import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { AuthProvider } from "../features/auth/context/AuthContext.js";
import { ProtectedRoute } from "../features/auth/components/ProtectedRoute.js";
import { AccountPage } from "../pages/AccountPage.js";
import { HomePage } from "../pages/HomePage.js";
import { LoginPage } from "../pages/LoginPage.js";
import { UsersPage } from "../pages/UsersPage.js";
import { SettingsPage } from "../pages/SettingsPage.js";
import { RegionsPage } from "../pages/RegionsPage.js";
import { RequestsPage } from "../pages/RequestsPage.js";
import { BusinessesPage } from "../pages/BusinessesPage.js";
import { PlaceReportPage } from "../pages/PlaceReportPage.js";

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<Navigate to="/dash" replace />} />

      <Route
        element={
          <AuthProvider>
            <Outlet />
          </AuthProvider>
        }
      >
        <Route
          path="/profile"
          element={
            <ProtectedRoute profileRoute>
              <AccountPage />
            </ProtectedRoute>
          }
        />
        <Route path="/dash" element={<ProtectedRoute />}>
          <Route index element={<HomePage />} />
          <Route
            path="users"
            element={
              <ProtectedRoute adminOnly>
                <UsersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="settings"
            element={
              <ProtectedRoute adminOnly>
                <SettingsPage />
              </ProtectedRoute>
            }
          />
          <Route path="regions" element={<RegionsPage />} />
          <Route path="requests" element={<RequestsPage />} />
          <Route path="businesses" element={<BusinessesPage />} />
          <Route path="businesses/:id" element={<BusinessesPage />} />
          <Route path="businesses/:id/report" element={<PlaceReportPage />} />
          <Route path="*" element={<Navigate to="/dash" replace />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dash" replace />} />
    </Routes>
  );
}
