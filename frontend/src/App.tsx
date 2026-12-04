import { Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import GuestRoute from './components/auth/GuestRoute';
import ProtectedRoute from './components/auth/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import HomePage from './pages/HomePage';
import NotificationsPage from './pages/NotificationsPage';
import ProfilePage from './pages/ProfilePage';
import AdminBankAccountsPage from './pages/admin/AdminBankAccountsPage';
import AdminAuditLogsPage from './pages/admin/AdminAuditLogsPage';
import AdminBookingsPage from './pages/admin/AdminBookingsPage';
import AdminContractsPage from './pages/admin/AdminContractsPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminExpensesPage from './pages/admin/AdminExpensesPage';
import AdminFeedbackPage from './pages/admin/AdminFeedbackPage';
import AdminGalleriesPage from './pages/admin/AdminGalleriesPage';
import AdminInvoicesPage from './pages/admin/AdminInvoicesPage';
import AdminJobsPage from './pages/admin/AdminJobsPage';
import AdminPackagesPage from './pages/admin/AdminPackagesPage';
import AdminPaymentsPage from './pages/admin/AdminPaymentsPage';
import AdminQuotationsPage from './pages/admin/AdminQuotationsPage';
import AdminReportsPage from './pages/admin/AdminReportsPage';
import AdminServicesPage from './pages/admin/AdminServicesPage';
import AdminSettingsPage from './pages/admin/AdminSettingsPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import ChangePasswordPage from './pages/auth/ChangePasswordPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import ResetPasswordPage from './pages/auth/ResetPasswordPage';
import CustomerBookingsPage from './pages/customer/CustomerBookingsPage';
import CustomerDashboardPage from './pages/customer/CustomerDashboardPage';
import CustomerFeedbackPage from './pages/customer/CustomerFeedbackPage';
import CustomerGalleriesPage from './pages/customer/CustomerGalleriesPage';
import CustomerInvoicesPage from './pages/customer/CustomerInvoicesPage';
import CustomerServicesPage from './pages/customer/CustomerServicesPage';
import PhotographerDashboardPage from './pages/photographer/PhotographerDashboardPage';
import PhotographerJobsPage from './pages/photographer/PhotographerJobsPage';
import PhotographerUploadsPage from './pages/photographer/PhotographerUploadsPage';

function App() {
  return (
    <AuthProvider>
      <Toaster position="top-right" richColors />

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

        {/* Shared Authenticated Routes */}
        <Route element={<ProtectedRoute />}>
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
        </Route>

        {/* ADMIN Routes */}
        <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/admin/notifications" element={<NotificationsPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/services" element={<AdminServicesPage />} />
          <Route path="/admin/packages" element={<AdminPackagesPage />} />
          <Route path="/admin/bookings" element={<AdminBookingsPage />} />
          <Route path="/admin/quotations" element={<AdminQuotationsPage />} />
          <Route path="/admin/contracts" element={<AdminContractsPage />} />
          <Route path="/admin/invoices" element={<AdminInvoicesPage />} />
          <Route path="/admin/payments" element={<AdminPaymentsPage />} />
          <Route path="/admin/expenses" element={<AdminExpensesPage />} />
          <Route path="/admin/jobs" element={<AdminJobsPage />} />
          <Route path="/admin/galleries" element={<AdminGalleriesPage />} />
          <Route path="/admin/feedback" element={<AdminFeedbackPage />} />
          <Route path="/admin/reports" element={<AdminReportsPage />} />
          <Route path="/admin/audit-logs" element={<AdminAuditLogsPage />} />
          <Route path="/admin/settings" element={<AdminSettingsPage />} />
          <Route path="/admin/bank-accounts" element={<AdminBankAccountsPage />} />
        </Route>

        {/* PHOTOGRAPHER Routes */}
        <Route element={<ProtectedRoute allowedRoles={['PHOTOGRAPHER']} />}>
          <Route path="/photographer" element={<PhotographerDashboardPage />} />
          <Route path="/photographer/notifications" element={<NotificationsPage />} />
          <Route path="/photographer/jobs" element={<PhotographerJobsPage />} />
          <Route path="/photographer/uploads" element={<PhotographerUploadsPage />} />
        </Route>

        {/* CUSTOMER Routes */}
        <Route element={<ProtectedRoute allowedRoles={['CUSTOMER']} />}>
          <Route path="/customer" element={<CustomerDashboardPage />} />
          <Route path="/customer/notifications" element={<NotificationsPage />} />
          <Route path="/customer/services" element={<CustomerServicesPage />} />
          <Route path="/customer/bookings" element={<CustomerBookingsPage />} />
          <Route path="/customer/invoices" element={<CustomerInvoicesPage />} />
          <Route path="/customer/galleries" element={<CustomerGalleriesPage />} />
          <Route path="/customer/feedback" element={<CustomerFeedbackPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}

export default App;
