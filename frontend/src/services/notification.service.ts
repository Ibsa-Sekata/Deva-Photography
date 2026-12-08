import api from './api';
import type { ApiResponse, NotificationItem, PaginatedResult } from '../types';

export interface NotificationsListResponse extends PaginatedResult<NotificationItem> {
  unreadCount: number;
}

export const UNREAD_COUNT_UPDATED_EVENT = 'psms:unread-count-updated';

export function emitUnreadCountChanged(unreadCount?: number) {
  window.dispatchEvent(
    new CustomEvent(UNREAD_COUNT_UPDATED_EVENT, { detail: { unreadCount } })
  );
}

export async function fetchMyNotifications(params?: {
  unreadOnly?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<NotificationsListResponse> {
  const res = await api.get<ApiResponse<NotificationsListResponse>>('/notifications', {
    params: {
      unreadOnly: params?.unreadOnly ? 'true' : 'false',
      ...(params?.page && { page: params.page }),
      ...(params?.pageSize && { pageSize: params.pageSize }),
    },
  });
  return res.data.data!;
}

export async function fetchUnreadNotificationCount(): Promise<number> {
  const res = await api.get<ApiResponse<{ unreadCount: number }>>(
    '/notifications/unread-count'
  );
  return res.data.data?.unreadCount ?? 0;
}

export async function markNotificationRead(
  id: string
): Promise<{ notification: NotificationItem; unreadCount: number }> {
  const res = await api.patch<
    ApiResponse<{ notification: NotificationItem; unreadCount: number }>
  >(`/notifications/${id}/read`);
  const data = res.data.data!;
  emitUnreadCountChanged(data.unreadCount);
  return data;
}

export async function markAllNotificationsRead(): Promise<{
  updatedCount: number;
  unreadCount: number;
}> {
  const res = await api.patch<
    ApiResponse<{ updatedCount: number; unreadCount: number }>
  >('/notifications/read-all');
  const data = res.data.data!;
  emitUnreadCountChanged(data.unreadCount);
  return data;
}

export async function deleteMyNotification(id: string): Promise<{ unreadCount: number }> {
  const res = await api.delete<ApiResponse<{ unreadCount: number }>>(`/notifications/${id}`);
  const data = res.data.data!;
  emitUnreadCountChanged(data.unreadCount);
  return data;
}
