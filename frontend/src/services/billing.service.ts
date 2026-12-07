import api from './api';
import type {
  ApiResponse,
  BookingStatement,
  InvoiceSummary,
  PaginatedResult,
  PaymentSummary,
} from '../types';

export async function createAdminInvoice(
  bookingId: string,
  payload: {
    subtotal?: number;
    discountAmount?: number;
    taxAmount?: number;
    dueDate?: string | null;
    issueImmediately?: boolean;
  }
): Promise<InvoiceSummary> {
  const res = await api.post<ApiResponse<{ invoice: InvoiceSummary }>>(
    `/admin/bookings/${bookingId}/invoices`,
    payload
  );
  return res.data.data!.invoice;
}

export async function fetchAdminInvoices(params?: {
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<InvoiceSummary>> {
  const res = await api.get<ApiResponse<PaginatedResult<InvoiceSummary>>>(
    '/admin/invoices',
    { params }
  );
  return res.data.data!;
}

export async function fetchMyInvoices(params?: {
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<InvoiceSummary>> {
  const res = await api.get<ApiResponse<PaginatedResult<InvoiceSummary>>>('/invoices', {
    params,
  });
  return res.data.data!;
}

export async function fetchMyInvoiceDetail(id: string): Promise<InvoiceSummary> {
  const res = await api.get<ApiResponse<{ invoice: InvoiceSummary }>>(`/invoices/${id}`);
  return res.data.data!.invoice;
}

export async function submitPaymentClaim(
  invoiceId: string,
  formData: FormData
): Promise<{ payment: PaymentSummary; duplicateReceiptWarning: boolean }> {
  const res = await api.post<
    ApiResponse<{ payment: PaymentSummary; duplicateReceiptWarning: boolean }>
  >(`/invoices/${invoiceId}/payments`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data.data!;
}

export async function uploadPaymentReceipt(
  paymentId: string,
  formData: FormData
): Promise<{ payment: PaymentSummary; duplicateReceiptWarning: boolean }> {
  const res = await api.post<
    ApiResponse<{ payment: PaymentSummary; duplicateReceiptWarning: boolean }>
  >(`/payments/${paymentId}/receipt`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data.data!;
}

export async function fetchAdminPayments(params?: {
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<PaymentSummary>> {
  const res = await api.get<ApiResponse<PaginatedResult<PaymentSummary>>>(
    '/admin/payments',
    { params }
  );
  return res.data.data!;
}

export async function verifyAdminPayment(
  paymentId: string,
  payload: {
    decision: 'APPROVED' | 'REJECTED' | 'REQUEST_RESUBMISSION';
    bankChecked: boolean;
    notes?: string;
  }
): Promise<{ payment: PaymentSummary; invoice: InvoiceSummary }> {
  const res = await api.post<
    ApiResponse<{ payment: PaymentSummary; invoice: InvoiceSummary }>
  >(`/admin/payments/${paymentId}/verify`, payload);
  return res.data.data!;
}

export async function fetchProtectedBlob(
  url: string,
  onProgress?: (percent: number) => void
): Promise<Blob> {
  const res = await api.get<Blob>(url, {
    responseType: 'blob',
    onDownloadProgress: (evt) => {
      if (onProgress && evt.total && evt.total > 0) {
        onProgress(Math.min(100, Math.round((evt.loaded * 100) / evt.total)));
      }
    },
  });
  return res.data;
}

export async function fetchMyPayments(params?: {
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<PaymentSummary>> {
  const res = await api.get<ApiResponse<PaginatedResult<PaymentSummary>>>('/payments', {
    params,
  });
  return res.data.data!;
}

export async function createAdminStatement(
  bookingId: string,
  payload: {
    agreedAmount?: number;
    terms?: string | null;
    notes?: string | null;
  }
): Promise<BookingStatement> {
  const res = await api.post<ApiResponse<{ statement: BookingStatement }>>(
    `/admin/bookings/${bookingId}/statements`,
    payload
  );
  return res.data.data!.statement;
}

export async function fetchAdminStatements(params?: {
  bookingId?: string;
  status?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<BookingStatement>> {
  const res = await api.get<ApiResponse<{ statements: BookingStatement[] }>>(
    '/admin/statements',
    { params }
  );
  let items = res.data.data?.statements ?? [];
  if (params?.search) {
    const q = params.search.trim().toLowerCase();
    items = items.filter(
      (st) =>
        st.statementNumber.toLowerCase().includes(q) ||
        st.booking?.bookingNumber.toLowerCase().includes(q) ||
        st.booking?.customer?.user?.fullName.toLowerCase().includes(q)
    );
  }
  return {
    items,
    pagination: {
      total: items.length,
      page: 1,
      pageSize: items.length || 20,
      totalPages: 1,
    },
  };
}

export async function fetchMyStatements(params?: {
  bookingId?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<BookingStatement>> {
  const res = await api.get<ApiResponse<{ statements: BookingStatement[] }>>('/statements', {
    params,
  });
  const items = res.data.data?.statements ?? [];
  return {
    items,
    pagination: {
      total: items.length,
      page: 1,
      pageSize: items.length || 20,
      totalPages: 1,
    },
  };
}

export async function downloadDocumentPdf(
  kind: 'statement' | 'quotation' | 'invoice',
  id: string,
  filenameHint?: string
): Promise<void> {
  const pathMap = {
    statement: `/statements/${id}/pdf`,
    quotation: `/quotations/${id}/pdf`,
    invoice: `/invoices/${id}/pdf`,
  } as const;
  const blob = await fetchProtectedBlob(pathMap[kind]);
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filenameHint || `${kind}-${id}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}
