import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Toaster } from 'sonner';
import GuestRoute from './components/auth/GuestRoute';
import ProtectedRoute from './components/auth/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { PersistentDashboardShell } from './layouts/DashboardLayout';
import HomePage from './pages/HomePage';

// Lazy-load secondary & role-scoped routes so the public landing page stays ultra-lightweight
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));

const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'));
const ChangePasswordPage = lazy(() => import('./pages/auth/ChangePasswordPage'));

const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));
const AdminServicesPage = lazy(() => import('./pages/admin/AdminServicesPage'));
const AdminWebsiteContentPage = lazy(() => import('./pages/admin/AdminWebsiteContentPage'));
const AdminBookingsPage = lazy(() => import('./pages/admin/AdminBookingsPage'));
const AdminAppointmentsPage = lazy(() => import('./pages/admin/AdminAppointmentsPage'));
const AdminQuotationsPage = lazy(() => import('./pages/admin/AdminQuotationsPage'));
const AdminStatementsPage = lazy(() => import('./pages/admin/AdminStatementsPage'));
const AdminContractsPage = lazy(() => import('./pages/admin/AdminContractsPage'));
const AdminInvoicesPage = lazy(() => import('./pages/admin/AdminInvoicesPage'));
const AdminPaymentsPage = lazy(() => import('./pages/admin/AdminPaymentsPage'));
const AdminExpensesPage = lazy(() => import('./pages/admin/AdminExpensesPage'));
const AdminDeliveriesPage = lazy(() => import('./pages/admin/AdminDeliveriesPage'));
const AdminFeedbackPage = lazy(() => import('./pages/admin/AdminFeedbackPage'));
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage'));
const AdminAuditLogsPage = lazy(() => import('./pages/admin/AdminAuditLogsPage'));
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'));
const AdminBankAccountsPage = lazy(() => import('./pages/admin/AdminBankAccountsPage'));

const CustomerDashboardPage = lazy(() => import('./pages/customer/CustomerDashboardPage'));
const CustomerServicesPage = lazy(() => import('./pages/customer/CustomerServicesPage'));
const CustomerBookingsPage = lazy(() => import('./pages/customer/CustomerBookingsPage'));
const CustomerStatementsPage = lazy(() => import('./pages/customer/CustomerStatementsPage'));
const CustomerInvoicesPage = lazy(() => import('./pages/customer/CustomerInvoicesPage'));
const CustomerPaymentsPage = lazy(() => import('./pages/customer/CustomerPaymentsPage'));
const CustomerDeliveriesPage = lazy(() => import('./pages/customer/CustomerDeliveriesPage'));
const CustomerFeedbackPage = lazy(() => import('./pages/customer/CustomerFeedbackPage'));

function RouteLoadingFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-studio-canvas">
      <div className="flex flex-col items-center gap-3 text-slate-600">
        <Loader2 className="h-7 w-7 animate-spin text-brand-500" />
        <p className="text-xs font-medium uppercase tracking-[0.18em]">Loading workspace…</p>
      </div>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <Toaster position="top-right" richColors />

      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          {/* Public Studio Landing */}
          <Route path="/" element={<HomePage />} />

          {/* Guest-only Auth Routes */}
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
          </Route>

          {/* Accessible even when mustChangePassword === true */}
          <Route element={<ProtectedRoute allowWhenMustChangePassword />}>
            <Route path="/change-password" element={<ChangePasswordPage />} />
          </Route>

          {/* Authenticated Workspace Routes inside PersistentDashboardShell so sidebar stays mounted & scrolled */}
          <Route element={<ProtectedRoute />}>
            <Route element={<PersistentDashboardShell />}>
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/notifications" element={<NotificationsPage />} />

              {/* ADMIN Routes */}
              <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
                <Route path="/admin" element={<AdminDashboardPage />} />
                <Route path="/admin/notifications" element={<NotificationsPage />} />
                <Route path="/admin/customers" element={<AdminUsersPage />} />
                <Route path="/admin/users" element={<AdminUsersPage />} />
                <Route path="/admin/services" element={<AdminServicesPage />} />
                <Route path="/admin/website-content" element={<AdminWebsiteContentPage />} />
                <Route path="/admin/bookings" element={<AdminBookingsPage />} />
                <Route path="/admin/appointments" element={<AdminAppointmentsPage />} />
                <Route path="/admin/quotations" element={<AdminQuotationsPage />} />
                <Route path="/admin/statements" element={<AdminStatementsPage />} />
                <Route path="/admin/contracts" element={<AdminContractsPage />} />
                <Route path="/admin/invoices" element={<AdminInvoicesPage />} />
                <Route path="/admin/payments" element={<AdminPaymentsPage />} />
                <Route path="/admin/expenses" element={<AdminExpensesPage />} />
                <Route path="/admin/deliveries" element={<AdminDeliveriesPage />} />
                <Route path="/admin/feedback" element={<AdminFeedbackPage />} />
                <Route path="/admin/reports" element={<AdminReportsPage />} />
                <Route path="/admin/audit-logs" element={<AdminAuditLogsPage />} />
                <Route path="/admin/settings" element={<AdminSettingsPage />} />
                <Route path="/admin/bank-accounts" element={<AdminBankAccountsPage />} />
              </Route>

              {/* CUSTOMER Routes */}
              <Route element={<ProtectedRoute allowedRoles={['CUSTOMER']} />}>
                <Route path="/customer" element={<CustomerDashboardPage />} />
                <Route path="/customer/notifications" element={<NotificationsPage />} />
                <Route path="/customer/services" element={<CustomerServicesPage />} />
                <Route path="/customer/bookings" element={<CustomerBookingsPage />} />
                <Route path="/customer/statements" element={<CustomerStatementsPage />} />
                <Route path="/customer/invoices" element={<CustomerInvoicesPage />} />
                <Route path="/customer/payments" element={<CustomerPaymentsPage />} />
                <Route path="/customer/deliveries" element={<CustomerDeliveriesPage />} />
                <Route path="/customer/feedback" element={<CustomerFeedbackPage />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}

export default App;
