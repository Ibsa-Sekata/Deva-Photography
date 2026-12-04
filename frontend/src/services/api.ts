import axios, { AxiosError } from 'axios';
import type { ApiResponse } from '../types';

export const TOKEN_STORAGE_KEY = 'psms_token';
export const UNAUTHORIZED_EVENT = 'psms:unauthorized';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: false,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiResponse>) => {
    const status = error.response?.status;
    const reqUrl = error.config?.url ?? '';
    const isAuthAttempt =
      reqUrl.includes('/auth/login') ||
      reqUrl.includes('/auth/register') ||
      reqUrl.includes('/auth/reset-password') ||
      reqUrl.includes('/auth/change-password');

    if (status === 401 && !isAuthAttempt) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    }
    return Promise.reject(error);
  }
);

export function getApiErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  if (axios.isAxiosError<ApiResponse>(error)) {
    const data = error.response?.data;
    if (data?.errors) {
      const firstKey = Object.keys(data.errors)[0];
      const firstMsg = firstKey ? data.errors[firstKey]?.[0] : undefined;
      if (firstMsg) return firstMsg;
    }
    if (data?.message) {
      return data.message;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export default api;
