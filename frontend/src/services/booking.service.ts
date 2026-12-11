import api from './api';
import type {
  ApiResponse,
  BookingSummary,
  Contract,
  PaginatedResult,
  PublicAvailabilityData,
  Quotation,
  StudioBlockedDate,
  StudioSettings,
} from '../types';

export async function createCustomerBooking(payload: {
  serviceId: string;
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
  search?: string;
  date?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<BookingSummary>> {
  const res = await api.get<ApiResponse<PaginatedResult<BookingSummary>>>(
    '/admin/bookings',
    { params }
  );
  return res.data.data!;
}

export async function proposeAdminBookingDate(
  id: string,
  payload: {
    proposedDate: string;
    proposedStartTime?: string | null;
    durationMinutes?: number;
    proposalNotes?: string | null;
  }
): Promise<BookingSummary> {
  const res = await api.post<ApiResponse<{ booking: BookingSummary }>>(
    `/admin/bookings/${id}/propose-date`,
    payload
  );
  return res.data.data!.booking;
}

export async function respondToBookingProposal(
  id: string,
  payload: { decision: 'ACCEPT' | 'DECLINE'; notes?: string }
): Promise<BookingSummary> {
  const res = await api.post<ApiResponse<{ booking: BookingSummary }>>(
    `/bookings/${id}/proposal/respond`,
    payload
  );
  return res.data.data!.booking;
}

export async function rescheduleAdminBooking(
  id: string,
  payload: {
    requestedDate: string;
    requestedStartTime?: string | null;
    durationMinutes?: number;
    notes?: string | null;
  }
): Promise<BookingSummary> {
  const res = await api.patch<ApiResponse<{ booking: BookingSummary }>>(
    `/admin/bookings/${id}/reschedule`,
    payload
  );
  return res.data.data!.booking;
}

export async function updateAdminBookingNotes(
  id: string,
  internalNotes: string | null
): Promise<BookingSummary> {
  const res = await api.patch<ApiResponse<{ booking: BookingSummary }>>(
    `/admin/bookings/${id}/notes`,
    { internalNotes }
  );
  return res.data.data!.booking;
}

export async function updateAdminBookingAgreedPrice(
  id: string,
  payload: { agreedPrice: number; notes?: string }
): Promise<BookingSummary> {
  const res = await api.patch<ApiResponse<{ booking: BookingSummary }>>(
    `/admin/bookings/${id}/agreed-price`,
    payload
  );
  return res.data.data!.booking;
}

export async function setAdminBookingFinalPrice(
  id: string,
  payload: {
    quantity: number;
    pricePerItem: number;
    finalAgreedPrice?: number;
    adjustmentReason?: string | null;
    confirm: true;
  }
): Promise<BookingSummary> {
  const res = await api.post<ApiResponse<{ booking: BookingSummary }>>(
    `/admin/bookings/${id}/final-price`,
    payload
  );
  return res.data.data!.booking;
}

export async function fetchPublicAvailability(params?: {
  fromDate?: string;
  toDate?: string;
}): Promise<PublicAvailabilityData> {
  const res = await api.get<ApiResponse<PublicAvailabilityData>>('/public/availability', {
    params,
  });
  return res.data.data!;
}

export async function fetchAdminAppointments(params?: {
  fromDate?: string;
  toDate?: string;
}): Promise<{
  settings: Pick<
    StudioSettings,
    | 'workingDays'
    | 'workStartTime'
    | 'workEndTime'
    | 'defaultAppointmentDurationMinutes'
    | 'maxConcurrentBookings'
  >;
  blockedDates: StudioBlockedDate[];
  appointments: BookingSummary[];
}> {
  const res = await api.get<
    ApiResponse<{
      settings: Pick<
        StudioSettings,
        | 'workingDays'
        | 'workStartTime'
        | 'workEndTime'
        | 'defaultAppointmentDurationMinutes'
        | 'maxConcurrentBookings'
      >;
      blockedDates: StudioBlockedDate[];
      appointments: BookingSummary[];
    }>
  >('/admin/appointments', { params });
  return res.data.data!;
}

export async function fetchAdminBlockedDates(): Promise<StudioBlockedDate[]> {
  const res = await api.get<ApiResponse<{ blockedDates: StudioBlockedDate[] }>>(
    '/admin/availability/blocked-dates'
  );
  return res.data.data?.blockedDates ?? [];
}

export async function addAdminBlockedDate(payload: {
  blockedDate: string;
  reason?: string | null;
}): Promise<StudioBlockedDate> {
  const res = await api.post<ApiResponse<{ blockedDate: StudioBlockedDate }>>(
    '/admin/availability/blocked-dates',
    payload
  );
  return res.data.data!.blockedDate;
}

export async function removeAdminBlockedDate(id: string): Promise<void> {
  await api.delete(`/admin/availability/blocked-dates/${id}`);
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

export interface BookingDeleteSummary {
  bookingId: string;
  bookingNumber: string;
  status: string;
  customerName: string;
  customerPhone: string | null;
  counts: {
    appointments: number;
    invoices: number;
    payments: number;
    receipts: number;
    paymentVerificationEvents: number;
    statements: number;
    quotations: number;
    contracts: number;
    externalDeliveries: number;
    feedback: number;
  };
}

export async function fetchAdminBookingDeleteSummary(id: string): Promise<BookingDeleteSummary> {
  const res = await api.get<ApiResponse<BookingDeleteSummary>>(
    `/admin/bookings/${id}/delete-summary`
  );
  return res.data.data!;
}

export async function deleteAdminBooking(id: string): Promise<void> {
  await api.delete(`/admin/bookings/${id}`);
}

export async function deleteAdminAppointment(bookingId: string): Promise<BookingSummary> {
  const res = await api.delete<ApiResponse<{ booking: BookingSummary }>>(
    `/admin/appointments/${bookingId}`
  );
  return res.data.data!.booking;
}

export async function updateAdminBookingStatus(
  id: string,
  payload: { status: string; notes?: string }
): Promise<BookingSummary> {
  const res = await api.patch<ApiResponse<{ booking: BookingSummary }>>(
    `/admin/bookings/${id}/status`,
    payload
  );
  return res.data.data!.booking;
}

export async function cancelAdminBooking(id: string, reason?: string): Promise<BookingSummary> {
  const res = await api.patch<ApiResponse<{ booking: BookingSummary }>>(
    `/admin/bookings/${id}/status`,
    { status: 'CANCELLED', notes: reason || 'Cancelled by Admin.' }
  );
  return res.data.data!.booking;
}

export async function deleteAdminQuotation(id: string): Promise<void> {
  await api.delete(`/admin/quotations/${id}`);
}

export async function deleteAdminContract(id: string): Promise<void> {
  await api.delete(`/admin/contracts/${id}`);
}
