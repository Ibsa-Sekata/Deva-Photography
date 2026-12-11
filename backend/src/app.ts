import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiRateLimiter } from './middleware/rateLimiter';
import adminBookingRouter from './routes/adminBooking.routes';
import adminLandingRouter from './routes/adminLanding.routes';
import adminServiceRouter from './routes/adminService.routes';
import adminStudioRouter from './routes/adminStudio.routes';
import adminUserRouter from './routes/adminUser.routes';
import auditLogRouter from './routes/auditLog.routes';
import authRouter from './routes/auth.routes';
import bankAccountRouter from './routes/bankAccount.routes';
import {
  adminBillingPaymentRouter,
  billingPaymentRouter,
} from './routes/billingPayment.routes';
import bookingRouter from './routes/booking.routes';
import expenseRouter from './routes/expense.routes';
import {
  adminExternalDeliveryRouter,
  externalDeliveryRouter,
} from './routes/externalDelivery.routes';
import { adminFeedbackRouter, feedbackRouter } from './routes/feedback.routes';
import healthRouter from './routes/health';
import notificationRouter from './routes/notification.routes';
import profileRouter from './routes/profile.routes';
import publicRouter from './routes/public.routes';
import {
  adminQuotationContractRouter,
  quotationContractRouter,
} from './routes/quotationContract.routes';
import reportRouter from './routes/report.routes';
import {
  adminRetiredFeaturesRouter,
  retiredFeaturesRouter,
} from './routes/retiredFeatures.routes';
import serviceRouter from './routes/service.routes';
import {
  adminStatementRouter,
  statementRouter,
} from './routes/statement.routes';
import { jsonReplacer } from './utils/serializer';

const app: Application = express();

// Trust reverse proxy headers (X-Forwarded-For) when deployed behind Nginx / load balancer
if (env.TRUST_PROXY > 0) {
  app.set('trust proxy', env.TRUST_PROXY);
}

// Ensure any BigInt or Prisma.Decimal values in JSON payloads serialize safely
app.set('json replacer', jsonReplacer);

// Security headers
app.use(helmet());

// CORS (supports single origin or comma-separated list from CORS_ORIGIN)
app.use(
  cors({
    origin: env.CORS_ORIGINS.length === 1 ? env.CORS_ORIGINS[0] : env.CORS_ORIGINS,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  })
);

// Request logging
if (env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Global rate limiter
app.use('/api', apiRateLimiter);

// Routes
app.use('/api', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/users', profileRouter);
app.use('/api/public', publicRouter);
app.use('/api/services', serviceRouter);
app.use('/api/bank-accounts', bankAccountRouter);
app.use('/api/bookings', bookingRouter);
app.use('/api', retiredFeaturesRouter);
app.use('/api', statementRouter);
app.use('/api', externalDeliveryRouter);
app.use('/api', quotationContractRouter);
app.use('/api', billingPaymentRouter);
app.use('/api/feedback', feedbackRouter);
app.use('/api/notifications', notificationRouter);

// Admin routes
app.use('/api/admin/users', adminUserRouter);
app.use('/api/admin/bookings', adminBookingRouter);
app.use('/api/admin', adminServiceRouter);
app.use('/api/admin', adminLandingRouter);
app.use('/api/admin', adminStudioRouter);
app.use('/api/admin', adminQuotationContractRouter);
app.use('/api/admin', adminBillingPaymentRouter);
app.use('/api/admin', adminStatementRouter);
app.use('/api/admin', adminExternalDeliveryRouter);
app.use('/api/admin', adminRetiredFeaturesRouter);
app.use('/api/admin', adminFeedbackRouter);
app.use('/api/admin/expenses', expenseRouter);
app.use('/api/admin/reports', reportRouter);
app.use('/api/admin/audit-logs', auditLogRouter);

// 404 & centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
