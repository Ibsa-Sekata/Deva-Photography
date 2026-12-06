import api from './api';
import type {
  ApiResponse,
  BookingSummary,
  ExpenseStats,
  FeedbackStats,
  GallerySummary,
  InvoiceSummary,
  PaginatedResult,
  PaymentSummary,
  PhotographyJobSummary,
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
        currencyCode: 'ETB',
        depositPercentage: 30,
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
  const [
    usersRes,
    customersRes,
    servicesRes,
    bookingsRes,
    paymentsRes,
    jobsRes,
    settingsRes,
    banksRes,
    feedbackRes,
    expensesRes,
  ] = await Promise.all([
    api.get<ApiResponse<PaginatedResult<User>>>('/admin/users?pageSize=5'),
    api.get<ApiResponse<PaginatedResult<User>>>('/admin/users?role=CUSTOMER&pageSize=1'),
    api.get<ApiResponse<{ services: ServiceItem[] }>>('/admin/services'),
    api.get<ApiResponse<PaginatedResult<BookingSummary>>>('/admin/bookings?pageSize=5'),
    api.get<ApiResponse<PaginatedResult<PaymentSummary>>>(
      '/admin/payments?status=UNDER_VERIFICATION&pageSize=5'
    ),
    api.get<ApiResponse<{ jobs: PhotographyJobSummary[] }>>('/admin/jobs'),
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
    jobs: jobsRes.data.data?.jobs ?? [],
    settings: settingsRes.data.data?.settings ?? null,
    bankAccounts: banksRes.data.data?.bankAccounts ?? [],
    feedbackStats: feedbackRes.data.data?.stats ?? null,
    expenseStats: expensesRes.data.data?.stats ?? null,
  };
}

export async function fetchPhotographerOverviewData(): Promise<PhotographyJobSummary[]> {
  const res = await api.get<ApiResponse<{ jobs: PhotographyJobSummary[] }>>(
    '/photographer/jobs'
  );
  return res.data.data?.jobs ?? [];
}

export async function fetchCustomerOverviewData() {
  const [bookingsRes, invoicesRes, galleriesRes, banksRes, servicesRes] =
    await Promise.all([
      api.get<ApiResponse<PaginatedResult<BookingSummary>>>('/bookings?pageSize=5'),
      api.get<ApiResponse<PaginatedResult<InvoiceSummary>>>('/invoices?pageSize=5'),
      api.get<ApiResponse<{ galleries: GallerySummary[] }>>('/galleries'),
      api.get<ApiResponse<{ bankAccounts: StudioBankAccount[] }>>('/bank-accounts'),
      api.get<ApiResponse<{ services: ServiceItem[] }>>('/services'),
    ]);

  return {
    bookings: bookingsRes.data.data?.items ?? [],
    totalBookings: bookingsRes.data.data?.pagination.total ?? 0,
    invoices: invoicesRes.data.data?.items ?? [],
    totalInvoices: invoicesRes.data.data?.pagination.total ?? 0,
    galleries: galleriesRes.data.data?.galleries ?? [],
    bankAccounts: banksRes.data.data?.bankAccounts ?? [],
    services: servicesRes.data.data?.services ?? [],
  };
}
