import rateLimit from 'express-rate-limit';
import { env } from '../config/env';

/**
 * Global API rate limiter:
 * - Allows high-frequency authenticated SPA read traffic (`GET`/`HEAD`/`OPTIONS`)
 *   across dashboards, tables, reports, and media thumbnails without spurious 429s.
 * - Keeps tighter limits on state-changing write requests (`POST`/`PUT`/`PATCH`/`DELETE`).
 */
export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: (req) => {
    if (env.NODE_ENV === 'test') return 5000;
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return 2000;
    }
    return 300;
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many requests, please try again later.',
  },
});

/**
 * Strict limiter for authentication & password-recovery endpoints to prevent brute-force abuse.
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'AUTH_RATE_LIMIT_EXCEEDED',
    message: 'Too many authentication attempts, please try again later.',
  },
});

/**
 * Dedicated limiter for sensitive payment submissions, receipt uploads, and payment verifications.
 */
export const sensitiveActionRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 80,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'SENSITIVE_RATE_LIMIT_EXCEEDED',
    message: 'Too many sensitive requests, please wait a moment and try again.',
  },
});

/**
 * Gallery/photo upload limiter: protects storage and upload endpoints from abuse while
 * accommodating large multi-photo wedding or event gallery deliveries in a 15-minute window.
 */
export const mediaUploadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 250,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'UPLOAD_RATE_LIMIT_EXCEEDED',
    message: 'Upload limit reached briefly. Please wait a few moments before continuing.',
  },
});
