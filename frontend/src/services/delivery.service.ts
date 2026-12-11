import api from './api';
import type {
  ApiResponse,
  DeliveryChannel,
  ExternalDelivery,
  ExternalDeliveryStatus,
  PaginatedResult,
} from '../types';

export async function fetchAdminDeliveries(params?: {
  status?: string;
  channel?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<ExternalDelivery>> {
  const res = await api.get<ApiResponse<PaginatedResult<ExternalDelivery>>>(
    '/admin/deliveries',
    { params }
  );
  return res.data.data!;
}

export async function upsertAdminBookingDelivery(
  bookingId: string,
  payload: {
    channel: DeliveryChannel;
    status: ExternalDeliveryStatus;
    deliveredAt?: string | null;
    deliveryNotes?: string | null;
    failureReason?: string | null;
  }
): Promise<ExternalDelivery> {
  const res = await api.put<ApiResponse<{ delivery: ExternalDelivery }>>(
    `/admin/bookings/${bookingId}/delivery`,
    payload
  );
  return res.data.data!.delivery;
}

export async function fetchMyDeliveries(params?: {
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<ExternalDelivery>> {
  const res = await api.get<ApiResponse<{ deliveries: ExternalDelivery[] }>>('/deliveries', {
    params,
  });
  const items = res.data.data?.deliveries ?? [];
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

export async function confirmMyDeliveryReceipt(
  deliveryId: string,
  note?: string
): Promise<ExternalDelivery> {
  const res = await api.post<ApiResponse<{ delivery: ExternalDelivery }>>(
    `/deliveries/${deliveryId}/confirm`,
    { notes: note }
  );
  return res.data.data!.delivery;
}

export async function reportMyDeliveryIssue(
  deliveryId: string,
  reason: string
): Promise<ExternalDelivery> {
  const res = await api.post<ApiResponse<{ delivery: ExternalDelivery }>>(
    `/deliveries/${deliveryId}/report-issue`,
    { notes: reason }
  );
  return res.data.data!.delivery;
}

export async function deleteAdminDelivery(id: string): Promise<void> {
  await api.delete(`/admin/deliveries/${id}`);
}

export async function markBookingDeliveredByAdmin(
  bookingId: string,
  payload?: { channel?: DeliveryChannel; deliveryNotes?: string | null }
): Promise<ExternalDelivery> {
  const res = await api.post<ApiResponse<{ delivery: ExternalDelivery }>>(
    `/admin/bookings/${bookingId}/mark-delivered`,
    payload ?? { channel: 'TELEGRAM' }
  );
  return res.data.data!.delivery;
}
