import api from './api';
import type {
  ApiResponse,
  EligibleFeedbackBooking,
  FeedbackItem,
  FeedbackStats,
  PaginatedResult,
} from '../types';

export interface MyFeedbackResponse {
  eligibleBookings: EligibleFeedbackBooking[];
  feedback: FeedbackItem[];
}

export interface AdminFeedbackResponse extends PaginatedResult<FeedbackItem> {
  stats: FeedbackStats;
}

export async function fetchMyFeedback(): Promise<MyFeedbackResponse> {
  const res = await api.get<ApiResponse<MyFeedbackResponse>>('/feedback/my');
  return res.data.data ?? { eligibleBookings: [], feedback: [] };
}

export async function submitCustomerFeedback(payload: {
  bookingId: string;
  rating: number;
  comment: string;
}): Promise<FeedbackItem> {
  const res = await api.post<ApiResponse<{ feedback: FeedbackItem }>>('/feedback', payload);
  return res.data.data!.feedback;
}

export async function updateCustomerFeedback(
  id: string,
  payload: { rating?: number; comment?: string }
): Promise<FeedbackItem> {
  const res = await api.patch<ApiResponse<{ feedback: FeedbackItem }>>(
    `/feedback/${id}`,
    payload
  );
  return res.data.data!.feedback;
}

export async function fetchAdminFeedback(params?: {
  rating?: number;
  bookingNumber?: string;
  fromDate?: string;
  toDate?: string;
  reviewed?: 'true' | 'false';
  hidden?: 'true' | 'false';
  page?: number;
  pageSize?: number;
}): Promise<AdminFeedbackResponse> {
  const res = await api.get<ApiResponse<AdminFeedbackResponse>>('/admin/feedback', {
    params,
  });
  return res.data.data!;
}

export async function reviewAdminFeedback(
  id: string,
  payload: { markReviewed?: boolean; adminResponse?: string | null }
): Promise<FeedbackItem> {
  const res = await api.patch<ApiResponse<{ feedback: FeedbackItem }>>(
    `/admin/feedback/${id}/review`,
    payload
  );
  return res.data.data!.feedback;
}

export async function moderateAdminFeedback(
  id: string,
  payload: { isHidden: boolean; moderationReason?: string | null }
): Promise<FeedbackItem> {
  const res = await api.patch<ApiResponse<{ feedback: FeedbackItem }>>(
    `/admin/feedback/${id}/moderate`,
    payload
  );
  return res.data.data!.feedback;
}

export async function deleteAdminFeedback(id: string): Promise<void> {
  await api.delete(`/admin/feedback/${id}`);
}
