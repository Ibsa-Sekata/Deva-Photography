import api from './api';
import type { ApiResponse, User } from '../types';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface LoginResult {
  token: string;
  mustChangePassword: boolean;
  user: User;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  address?: string;
  preferredContactMethod?: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface UpdateProfilePayload {
  fullName?: string;
  phone?: string | null;
  address?: string | null;
  preferredContactMethod?: string | null;
  specialization?: string | null;
  bio?: string | null;
  availabilityNotes?: string | null;
}

export async function loginRequest(payload: LoginPayload): Promise<LoginResult> {
  const res = await api.post<ApiResponse<LoginResult>>('/auth/login', payload);
  return res.data.data!;
}

export async function registerRequest(
  payload: RegisterPayload
): Promise<{ token: string; user: User }> {
  const res = await api.post<ApiResponse<{ token: string; user: User }>>(
    '/auth/register',
    payload
  );
  return res.data.data!;
}

export async function logoutRequest(): Promise<void> {
  await api.post('/auth/logout');
}

export async function getMeRequest(): Promise<User> {
  const res = await api.get<ApiResponse<{ user: User }>>('/auth/me');
  return res.data.data!.user;
}

export async function changePasswordRequest(
  payload: ChangePasswordPayload
): Promise<{ token: string; user: User }> {
  const res = await api.post<ApiResponse<{ token: string; user: User }>>(
    '/auth/change-password',
    payload
  );
  return res.data.data!;
}

export async function forgotPasswordRequest(email: string): Promise<string> {
  const res = await api.post<ApiResponse>('/auth/forgot-password', { email });
  return (
    res.data.message ||
    'If an active account exists for that email, password reset instructions have been sent.'
  );
}

export async function resetPasswordRequest(payload: {
  token: string;
  newPassword: string;
}): Promise<string> {
  const res = await api.post<ApiResponse>('/auth/reset-password', payload);
  return res.data.message || 'Password has been reset successfully.';
}

export async function getMyProfileRequest(): Promise<User> {
  const res = await api.get<ApiResponse<{ user: User }>>('/users/me');
  return res.data.data!.user;
}

export async function updateMyProfileRequest(
  payload: UpdateProfilePayload
): Promise<User> {
  const res = await api.patch<ApiResponse<{ user: User }>>('/users/me', payload);
  return res.data.data!.user;
}
