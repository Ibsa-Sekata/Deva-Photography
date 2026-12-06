import api from './api';
import type {
  ApiResponse,
  BookingSummary,
  Contract,
  PaginatedResult,
  Quotation,
} from '../types';

export async function createCustomerBooking(payload: {
  serviceId: string;
  packageId?: string | null;
  requestedDate: string;
  requestedStartTime?: string | null;
  location?: string | null;
  customerRequirements?: string | null;
  bookingType: 'STANDARD' | 'CUSTOM';
  submitImmediately?: boolean;
}): Promise<BookingSummary> {
  const res = await api.post<ApiResponse<{ booking: BookingSummary }>>('/bookings', payload);
  return res.data.data!.booking;
}

export async function fetchMyBookings(params?: {
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<BookingSummary>> {
  const res = await api.get<ApiResponse<PaginatedResult<BookingSummary>>>('/bookings', {
    params,
  });
  return res.data.data!;
}

export async function fetchMyBookingDetail(id: string): Promise<BookingSummary> {
  const res = await api.get<ApiResponse<{ booking: BookingSummary }>>(`/bookings/${id}`);
  return res.data.data!.booking;
}

export async function submitMyBooking(id: string): Promise<BookingSummary> {
  const res = await api.patch<ApiResponse<{ booking: BookingSummary }>>(
    `/bookings/${id}/submit`
  );
  return res.data.data!.booking;
}

export async function cancelMyBooking(id: string, reason?: string): Promise<BookingSummary> {
  const res = await api.patch<ApiResponse<{ booking: BookingSummary }>>(
    `/bookings/${id}/cancel`,
    { reason }
  );
  return res.data.data!.booking;
}

export async function fetchAdminBookings(params?: {
  status?: string;
  bookingType?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<BookingSummary>> {
  const res = await api.get<ApiResponse<PaginatedResult<BookingSummary>>>(
    '/admin/bookings',
    { params }
  );
  return res.data.data!;
}

export async function fetchAdminBookingDetail(id: string): Promise<BookingSummary> {
  const res = await api.get<ApiResponse<{ booking: BookingSummary }>>(
    `/admin/bookings/${id}`
  );
  return res.data.data!.booking;
}

export async function decideAdminBooking(
  id: string,
  payload: {
    decision: 'APPROVE' | 'REQUIRE_QUOTATION' | 'REQUEST_CHANGES' | 'REJECT';
    rejectionReason?: string;
    notes?: string;
  }
): Promise<BookingSummary> {
  const res = await api.patch<ApiResponse<{ booking: BookingSummary }>>(
    `/admin/bookings/${id}/decision`,
    payload
  );
  return res.data.data!.booking;
}

export async function confirmAdminBooking(
  id: string,
  payload: { waiveDeposit?: boolean; waiveReason?: string }
): Promise<BookingSummary> {
  const res = await api.patch<ApiResponse<{ booking: BookingSummary }>>(
    `/admin/bookings/${id}/confirm`,
    payload
  );
  return res.data.data!.booking;
}

// ── Quotations & Contracts ────────────────────────────────────────────────────

export async function fetchAdminQuotations(params?: {
  status?: string;
  bookingId?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<Quotation>> {
  const res = await api.get<ApiResponse<PaginatedResult<Quotation>>>('/admin/quotations', {
    params,
  });
  return res.data.data!;
}

export async function fetchBookingQuotations(bookingId: string): Promise<Quotation[]> {
  const res = await api.get<ApiResponse<{ quotations: Quotation[] }>>(
    `/bookings/${bookingId}/quotations`
  );
  return res.data.data?.quotations ?? [];
}

export async function createAdminQuotation(
  bookingId: string,
  payload: {
    items: Array<{ description: string; quantity: number; unitPrice: number }>;
    discountAmount?: number;
    taxAmount?: number;
    terms?: string | null;
    validUntil?: string | null;
    sendImmediately?: boolean;
  }
): Promise<Quotation> {
  const res = await api.post<ApiResponse<{ quotation: Quotation }>>(
    `/admin/bookings/${bookingId}/quotations`,
    payload
  );
  return res.data.data!.quotation;
}

export async function sendAdminQuotation(id: string): Promise<Quotation> {
  const res = await api.patch<ApiResponse<{ quotation: Quotation }>>(
    `/admin/quotations/${id}/send`
  );
  return res.data.data!.quotation;
}

export async function respondToQuotation(
  id: string,
  decision: 'ACCEPT' | 'REJECT'
): Promise<Quotation> {
  const res = await api.post<ApiResponse<{ quotation: Quotation }>>(
    `/quotations/${id}/respond`,
    { decision }
  );
  return res.data.data!.quotation;
}

export async function fetchBookingContract(bookingId: string): Promise<Contract> {
  const res = await api.get<ApiResponse<{ contract: Contract }>>(
    `/bookings/${bookingId}/contract`
  );
  return res.data.data!.contract;
}

export async function upsertAdminContract(
  bookingId: string,
  payload: { contractText: string; sendImmediately?: boolean }
): Promise<Contract> {
  const res = await api.post<ApiResponse<{ contract: Contract }>>(
    `/admin/bookings/${bookingId}/contract`,
    payload
  );
  return res.data.data!.contract;
}

export async function sendAdminContract(id: string): Promise<Contract> {
  const res = await api.patch<ApiResponse<{ contract: Contract }>>(
    `/admin/contracts/${id}/send`
  );
  return res.data.data!.contract;
}

export async function respondToContract(
  id: string,
  decision: 'ACCEPT' | 'DECLINE'
): Promise<Contract> {
  const res = await api.post<ApiResponse<{ contract: Contract }>>(
    `/contracts/${id}/respond`,
    { decision }
  );
  return res.data.data!.contract;
}
