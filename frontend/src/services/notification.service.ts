import api from './api';
import type {
  ApiResponse,
  NotificationCategory,
  NotificationConversationSummary,
  NotificationItem,
  PaginatedResult,
} from '../types';

export interface NotificationsListResponse extends PaginatedResult<NotificationItem> {
  unreadCount: number;
}

export type ConversationStatusFilter = 'all' | 'unread' | 'read' | 'recent';
export type ConversationCategoryFilter = 'ALL' | NotificationCategory;

export interface NotificationConversationsResponse {
  conversations: NotificationConversationSummary[];
  systemConversation: NotificationConversationSummary | null;
  unreadCount: number;
  pagination: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
}

export interface ConversationDetailResponse {
  conversation: NotificationConversationSummary;
  messages: NotificationItem[];
  unreadCount: number;
  pagination: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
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

export async function fetchNotificationConversations(params?: {
  search?: string;
  status?: ConversationStatusFilter;
  category?: ConversationCategoryFilter;
  page?: number;
  pageSize?: number;
}): Promise<NotificationConversationsResponse> {
  const res = await api.get<ApiResponse<NotificationConversationsResponse>>(
    '/notifications/conversations',
    {
      params: {
        ...(params?.search && { search: params.search }),
        ...(params?.status && { status: params.status }),
        ...(params?.category && { category: params.category }),
        ...(params?.page && { page: params.page }),
        ...(params?.pageSize && { pageSize: params.pageSize }),
      },
    }
  );
  return res.data.data!;
}

export async function fetchConversationDetail(
  conversationKey: string,
  params?: {
    search?: string;
    status?: 'all' | 'unread' | 'read';
    category?: ConversationCategoryFilter;
    page?: number;
    pageSize?: number;
  }
): Promise<ConversationDetailResponse> {
  const res = await api.get<ApiResponse<ConversationDetailResponse>>(
    `/notifications/conversations/${encodeURIComponent(conversationKey)}`,
    {
      params: {
        ...(params?.search && { search: params.search }),
        ...(params?.status && { status: params.status }),
        ...(params?.category && { category: params.category }),
        ...(params?.page && { page: params.page }),
        ...(params?.pageSize && { pageSize: params.pageSize }),
      },
    }
  );
  return res.data.data!;
}

export async function markConversationRead(
  conversationKey: string,
  notificationIds?: string[]
): Promise<{ updatedCount: number; unreadCount: number; conversationUnreadCount: number }> {
  const res = await api.patch<
    ApiResponse<{ updatedCount: number; unreadCount: number; conversationUnreadCount: number }>
  >(
    `/notifications/conversations/${encodeURIComponent(conversationKey)}/read`,
    notificationIds ? { notificationIds } : {}
  );
  const data = res.data.data!;
  emitUnreadCountChanged(data.unreadCount);
  return data;
}

export async function deleteConversationNotifications(
  conversationKey: string
): Promise<{ deletedCount: number; unreadCount: number }> {
  const res = await api.delete<ApiResponse<{ deletedCount: number; unreadCount: number }>>(
    `/notifications/conversations/${encodeURIComponent(conversationKey)}`
  );
  const data = res.data.data!;
  emitUnreadCountChanged(data.unreadCount);
  return data;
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

export async function markNotificationUnread(
  id: string
): Promise<{ notification: NotificationItem; unreadCount: number }> {
  const res = await api.patch<
    ApiResponse<{ notification: NotificationItem; unreadCount: number }>
  >(`/notifications/${id}/unread`);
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
