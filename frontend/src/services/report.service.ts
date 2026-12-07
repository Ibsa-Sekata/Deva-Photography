import api from './api';
import type {
  ApiResponse,
  BookingsReportData,
  CustomerHistoryReportData,
  CustomersReportData,
  DeliveriesReportData,
  ExpensesReportData,
  FinancialReportData,
  OverviewReportData,
  ReportDatePreset,
  ServicesPopularityReportData,
} from '../types';

export interface ReportFilterParams {
  preset: ReportDatePreset;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
}

function buildFilterQuery(params: ReportFilterParams) {
  return {
    preset: params.preset,
    ...(params.preset === 'custom' && params.fromDate && { fromDate: params.fromDate }),
    ...(params.preset === 'custom' && params.toDate && { toDate: params.toDate }),
    ...(params.page && { page: params.page }),
    ...(params.pageSize && { pageSize: params.pageSize }),
  };
}

export async function fetchOverviewReport(
  params: ReportFilterParams
): Promise<OverviewReportData> {
  const res = await api.get<ApiResponse<OverviewReportData>>('/admin/reports/overview', {
    params: buildFilterQuery(params),
  });
  return res.data.data!;
}

export async function fetchFinancialReport(
  params: ReportFilterParams
): Promise<FinancialReportData> {
  const res = await api.get<ApiResponse<FinancialReportData>>('/admin/reports/financial', {
    params: buildFilterQuery(params),
  });
  return res.data.data!;
}

export async function fetchBookingsReport(
  params: ReportFilterParams
): Promise<BookingsReportData> {
  const res = await api.get<ApiResponse<BookingsReportData>>('/admin/reports/bookings', {
    params: buildFilterQuery(params),
  });
  return res.data.data!;
}

export async function fetchExpensesReport(
  params: ReportFilterParams
): Promise<ExpensesReportData> {
  const res = await api.get<ApiResponse<ExpensesReportData>>('/admin/reports/expenses', {
    params: buildFilterQuery(params),
  });
  return res.data.data!;
}

export async function fetchDeliveriesReport(
  params: ReportFilterParams
): Promise<DeliveriesReportData> {
  const res = await api.get<ApiResponse<DeliveriesReportData>>('/admin/reports/deliveries', {
    params: buildFilterQuery(params),
  });
  return res.data.data!;
}

export async function fetchServicesPopularityReport(
  params: ReportFilterParams
): Promise<ServicesPopularityReportData> {
  const res = await api.get<ApiResponse<ServicesPopularityReportData>>(
    '/admin/reports/services',
    { params: buildFilterQuery(params) }
  );
  return res.data.data!;
}

export async function fetchCustomerHistoryReport(
  params: ReportFilterParams
): Promise<CustomerHistoryReportData> {
  const res = await api.get<ApiResponse<CustomerHistoryReportData>>(
    '/admin/reports/customer-history',
    { params: buildFilterQuery(params) }
  );
  return res.data.data!;
}

export async function fetchCustomersReport(
  params: ReportFilterParams
): Promise<CustomersReportData> {
  const res = await api.get<ApiResponse<CustomersReportData>>('/admin/reports/customers', {
    params: buildFilterQuery(params),
  });
  return res.data.data!;
}

function triggerBrowserDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function downloadReportCsv(
  section:
    | 'financial'
    | 'bookings'
    | 'expenses'
    | 'deliveries'
    | 'services'
    | 'customer-history',
  params: ReportFilterParams
): Promise<void> {
  const res = await api.get<Blob>('/admin/reports/export/csv', {
    params: {
      section,
      ...buildFilterQuery(params),
    },
    responseType: 'blob',
  });

  const stamp =
    params.preset === 'custom' && params.fromDate && params.toDate
      ? `${params.fromDate}_to_${params.toDate}`
      : params.preset;
  triggerBrowserDownload(res.data, `deva-${section}-report-${stamp}.csv`);
}

export async function downloadReportPdf(params: ReportFilterParams): Promise<void> {
  const res = await api.get<Blob>('/admin/reports/export/pdf', {
    params: buildFilterQuery(params),
    responseType: 'blob',
  });

  const stamp =
    params.preset === 'custom' && params.fromDate && params.toDate
      ? `${params.fromDate}_to_${params.toDate}`
      : params.preset;
  triggerBrowserDownload(res.data, `deva-studio-report-${stamp}.pdf`);
}
