import axios, { AxiosError, type AxiosRequestConfig, type AxiosResponse } from 'axios';
import { toast } from 'sonner';
import type { ApiResponse } from '../types';

export const TOKEN_STORAGE_KEY = 'psms_token';
export const UNAUTHORIZED_EVENT = 'psms:unauthorized';
export const RATE_LIMIT_EVENT = 'psms:rate-limit';
export const RATE_LIMIT_CLEAR_EVENT = 'psms:rate-limit-clear';

const READ_CACHE_TTL_MS = 3000;
const RATE_LIMIT_NOTICE_COOLDOWN_MS = 10000;

interface CachedGetEntry {
  expiresAt: number;
  response: AxiosResponse<unknown>;
}

const inFlightGets = new Map<string, Promise<AxiosResponse<unknown>>>();
const shortGetCache = new Map<string, CachedGetEntry>();
let rateLimitActive = false;
let lastRateLimitDispatchAt = 0;

export function clearApiReadCache(): void {
  inFlightGets.clear();
  shortGetCache.clear();
}

function serializeParams(params: unknown): string {
  if (!params || typeof params !== 'object') return '';
  const entries = Object.entries(params as Record<string, unknown>)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(entries);
}

function buildGetKey(url: string, config?: AxiosRequestConfig): string {
  const token = typeof window !== 'undefined' ? localStorage.getItem(TOKEN_STORAGE_KEY) ?? '' : '';
  const tokenSuffix = token.slice(-12);
  return `${tokenSuffix}::${url}::${serializeParams(config?.params)}`;
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: false,
});

const rawGet = api.get.bind(api);

api.get = (function deduplicatedGet<T = unknown, R = AxiosResponse<T>, D = unknown>(
  url: string,
  config?: AxiosRequestConfig<D>
): Promise<R> {
  const isCacheableJsonGet =
    !config?.signal && (!config?.responseType || config.responseType === 'json');

  if (!isCacheableJsonGet) {
    return rawGet<T, R, D>(url, config) as Promise<R>;
  }

  const key = buildGetKey(url, config);
  const now = Date.now();
  const cached = shortGetCache.get(key);
  if (cached && cached.expiresAt > now) {
    return Promise.resolve(cached.response as R);
  }
  if (cached) {
    shortGetCache.delete(key);
  }

  const existingInFlight = inFlightGets.get(key);
  if (existingInFlight) {
    return existingInFlight as Promise<R>;
  }

  const requestPromise = (rawGet<T, AxiosResponse<T>, D>(url, config) as Promise<AxiosResponse<T>>)
    .then((response) => {
      shortGetCache.set(key, {
        expiresAt: Date.now() + READ_CACHE_TTL_MS,
        response,
      });
      return response;
    })
    .finally(() => {
      inFlightGets.delete(key);
    });

  inFlightGets.set(key, requestPromise as Promise<AxiosResponse<unknown>>);
  return requestPromise as Promise<R>;
}) as typeof api.get;

api.interceptors.request.use((config) => {
  const method = (config.method ?? 'get').toLowerCase();
  if (method !== 'get' && method !== 'head' && method !== 'options') {
    clearApiReadCache();
  }

  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    if (rateLimitActive && typeof window !== 'undefined') {
      rateLimitActive = false;
      window.dispatchEvent(new CustomEvent(RATE_LIMIT_CLEAR_EVENT));
    }
    return response;
  },
  (error: AxiosError<ApiResponse>) => {
    const status = error.response?.status;
    const reqUrl = error.config?.url ?? '';
    const isAuthAttempt =
      reqUrl.includes('/auth/login') ||
      reqUrl.includes('/auth/register') ||
      reqUrl.includes('/auth/reset-password') ||
      reqUrl.includes('/auth/change-password');

    if (status === 401 && !isAuthAttempt) {
      clearApiReadCache();
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    }

    if (status === 429 && typeof window !== 'undefined') {
      rateLimitActive = true;
      const now = Date.now();
      if (now - lastRateLimitDispatchAt >= RATE_LIMIT_NOTICE_COOLDOWN_MS) {
        lastRateLimitDispatchAt = now;
        const retryAfterHeader = error.response?.headers?.['retry-after'];
        const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : undefined;
        window.dispatchEvent(
          new CustomEvent(RATE_LIMIT_EVENT, {
            detail: {
              retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
            },
          })
        );
      }
    }

    return Promise.reject(error);
  }
);

export function isRateLimitError(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 429;
}

export function getApiErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  if (axios.isAxiosError<ApiResponse>(error)) {
    if (error.response?.status === 429) {
      return 'Too many actions in a short period. Please wait a moment and try again.';
    }
    const data = error.response?.data;
    if (data?.errors) {
      const firstKey = Object.keys(data.errors)[0];
      const firstMsg = firstKey ? data.errors[firstKey]?.[0] : undefined;
      if (firstMsg) return firstMsg;
    }
    if (data?.message) {
      return data.message;
    }
    if (error.message === 'Network Error') {
      return 'Unable to reach the studio server. Please check your connection.';
    }
    if (/^Request failed with status code \d+$/i.test(error.message)) {
      return fallback;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

/**
 * Handles errors during page-load / navigation reads cleanly:
 * - Rate-limit (429) events are surfaced via the non-blocking inline banner instead of modal/toast spam.
 * - Other load errors are deduplicated by a stable toast ID to avoid stacked popups.
 */
export function notifyNavigationLoadError(
  error: unknown,
  fallback = 'Unable to load this view right now.'
): string {
  const message = getApiErrorMessage(error, fallback);
  if (!isRateLimitError(error)) {
    toast.error(message, { id: `load-error:${message}` });
  }
  return message;
}

export default api;
