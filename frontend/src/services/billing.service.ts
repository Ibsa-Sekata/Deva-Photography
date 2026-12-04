import api from './api';
import type {
  ApiResponse,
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

export async function fetchProtectedBlob(url: string): Promise<Blob> {
  const res = await api.get<Blob>(url, { responseType: 'blob' });
  return res.data;
}
