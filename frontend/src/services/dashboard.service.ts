import api from './api';
import type {
  ApiResponse,
  BookingStatement,
  BookingSummary,
  ExpenseStats,
  ExternalDelivery,
  FeedbackStats,
  InvoiceSummary,
  OverviewReportData,
  PaginatedResult,
  PaymentSummary,
  PublicLandingData,
  ServiceItem,
  StudioBankAccount,
  StudioSettings,
  User,
} from '../types';

export interface HealthStatus {
  status: string;
  message: string;
  database: 'connected' | 'unreachable';
  timestamp: string;
}

export async function fetchHealthStatus(): Promise<HealthStatus> {
  const res = await api.get<HealthStatus>('/health');
  return res.data;
}

export async function fetchPublicServices(): Promise<ServiceItem[]> {
  const res = await api.get<ApiResponse<{ services: ServiceItem[] }>>('/services');
  return res.data.data?.services ?? [];
}

export async function fetchPublicLandingData(): Promise<PublicLandingData> {
  const res = await api.get<ApiResponse<PublicLandingData>>('/public/landing');
  return (
    res.data.data ?? {
      studio: {
        studioName: 'Deva Photography Studio',
        studioPhone: null,
        studioEmail: null,
        studioAddress: null,
        currencyCode: 'ETB',
        depositPercentage: 30,
        workingDays: [1, 2, 3, 4, 5, 6],
        workStartTime: '09:00',
        workEndTime: '18:00',
        defaultAppointmentDurationMinutes: 60,
        maxConcurrentBookings: 1,
        includedRevisionRounds: 2,
      },
      services: [],
      testimonials: [],
      metrics: {
        activeServicesCount: 0,
        activePackagesCount: 0,
        completedBookingsCount: 0,
        visibleTestimonialsCount: 0,
        averageRating: null,
      },
    }
  );
}

export async function fetchAdminOverviewData() {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [
    usersRes,
    customersRes,
    servicesRes,
    bookingsRes,
    paymentsRes,
    deliveriesRes,
    appointmentsRes,
    overviewRes,
    settingsRes,
    banksRes,
    feedbackRes,
    expensesRes,
  ] = await Promise.all([
    api.get<ApiResponse<PaginatedResult<User>>>('/admin/users?pageSize=5'),
    api.get<ApiResponse<PaginatedResult<User>>>('/admin/users?role=CUSTOMER&pageSize=1'),
    api.get<ApiResponse<{ services: ServiceItem[] }>>('/admin/services'),
    api.get<ApiResponse<PaginatedResult<BookingSummary>>>('/admin/bookings?pageSize=6'),
    api.get<ApiResponse<PaginatedResult<PaymentSummary>>>(
      '/admin/payments?status=UNDER_VERIFICATION&pageSize=5'
    ),
    api.get<ApiResponse<PaginatedResult<ExternalDelivery>>>('/admin/deliveries?pageSize=5'),
    api.get<ApiResponse<{ appointments: BookingSummary[] }>>(
      `/admin/appointments?fromDate=${todayIso}&toDate=${todayIso}`
    ),
    api.get<ApiResponse<OverviewReportData>>('/admin/reports/overview?preset=all_time'),
    api.get<ApiResponse<{ settings: StudioSettings }>>('/admin/settings'),
    api.get<ApiResponse<{ bankAccounts: StudioBankAccount[] }>>('/admin/bank-accounts'),
    api.get<ApiResponse<{ stats: FeedbackStats }>>('/admin/feedback?pageSize=1'),
    api.get<ApiResponse<{ stats: ExpenseStats }>>('/admin/expenses?pageSize=1'),
  ]);

  return {
    totalUsers: usersRes.data.data?.pagination.total ?? 0,
    totalCustomers: customersRes.data.data?.pagination.total ?? 0,
    services: servicesRes.data.data?.services ?? [],
    bookings: bookingsRes.data.data?.items ?? [],
    totalBookings: bookingsRes.data.data?.pagination.total ?? 0,
    pendingPayments: paymentsRes.data.data?.items ?? [],
    totalPendingPayments: paymentsRes.data.data?.pagination.total ?? 0,
    recentDeliveries: deliveriesRes.data.data?.items ?? [],
    todayAppointments: appointmentsRes.data.data?.appointments ?? [],
    overview: overviewRes.data.data ?? null,
    settings: settingsRes.data.data?.settings ?? null,
    bankAccounts: banksRes.data.data?.bankAccounts ?? [],
    feedbackStats: feedbackRes.data.data?.stats ?? null,
    expenseStats: expensesRes.data.data?.stats ?? null,
  };
}

export async function fetchCustomerOverviewData() {
  const [bookingsRes, invoicesRes, deliveriesRes, statementsRes, banksRes, servicesRes] =
    await Promise.all([
      api.get<ApiResponse<PaginatedResult<BookingSummary>>>('/bookings?pageSize=5'),
      api.get<ApiResponse<PaginatedResult<InvoiceSummary>>>('/invoices?pageSize=5'),
      api.get<ApiResponse<{ deliveries: ExternalDelivery[] }>>('/deliveries'),
      api.get<ApiResponse<{ statements: BookingStatement[] }>>('/statements'),
      api.get<ApiResponse<{ bankAccounts: StudioBankAccount[] }>>('/bank-accounts'),
      api.get<ApiResponse<{ services: ServiceItem[] }>>('/services'),
    ]);

  const deliveries = deliveriesRes.data.data?.deliveries ?? [];
  const statements = statementsRes.data.data?.statements ?? [];

  return {
    bookings: bookingsRes.data.data?.items ?? [],
    totalBookings: bookingsRes.data.data?.pagination.total ?? 0,
    invoices: invoicesRes.data.data?.items ?? [],
    totalInvoices: invoicesRes.data.data?.pagination.total ?? 0,
    deliveries: deliveries.slice(0, 5),
    totalDeliveries: deliveries.length,
    statements: statements.slice(0, 5),
    totalStatements: statements.length,
    bankAccounts: banksRes.data.data?.bankAccounts ?? [],
    services: servicesRes.data.data?.services ?? [],
  };
}
