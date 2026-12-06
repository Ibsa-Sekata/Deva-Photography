// ─────────────────────────────────────────────────────────────────────────────
//  Shared TypeScript types aligned with PSMS backend DTOs
// ─────────────────────────────────────────────────────────────────────────────

export type UserRole = 'ADMIN' | 'PHOTOGRAPHER' | 'CUSTOMER';

export interface CustomerProfile {
  id: string;
  address: string | null;
  preferredContactMethod: string | null;
  profileNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PhotographerProfile {
  id: string;
  specialization: string | null;
  bio: string | null;
  availabilityNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  customerProfile?: CustomerProfile | null;
  photographerProfile?: PhotographerProfile | null;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  code?: string;
  message?: string;
  data?: T;
  errors?: Record<string, string[]>;
}

export interface PaginationMeta {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface ServicePackage {
  id: string;
  serviceId: string;
  name: string;
  description: string | null;
  price: string;
  includedPhotos: number | null;
  durationMinutes: number | null;
  isActive: boolean;
}

export interface ServiceItem {
  id: string;
  name: string;
  description: string | null;
  basePrice: string | null;
  durationMinutes: number | null;
  isActive: boolean;
  packages: ServicePackage[];
}

export interface StudioSettings {
  id: string;
  studioName: string;
  depositPercentage: string;
  currencyCode: string;
  maxReceiptSizeMb: number;
  acceptedReceiptFormats: string[];
  includedRevisionRounds: number;
  paymentReviewTargetHours: number;
  updatedAt: string;
}

export interface StudioBankAccount {
  id: string;
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  branchName: string | null;
  instructions: string | null;
  isActive?: boolean;
}

export interface QuotationItem {
  id: string;
  quotationId: string;
  description: string;
  quantity: string;
  unitPrice: string;
  lineTotal: string;
}

export interface Quotation {
  id: string;
  bookingId: string;
  quotationNumber: string;
  versionNumber: number;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  totalAmount: string;
  currencyCode: string;
  terms: string | null;
  status: string;
  validUntil: string | null;
  respondedAt: string | null;
  createdAt: string;
  items: QuotationItem[];
  booking?: {
    id: string;
    bookingNumber: string;
    bookingType: 'STANDARD' | 'CUSTOM';
    status: string;
    requestedDate?: string;
    service?: { id: string; name: string };
    customer?: {
      id: string;
      user?: { id: string; fullName: string; email: string };
    };
    contract?: { id: string; contractNumber: string; status: string } | null;
    invoices?: Array<{ id: string; invoiceNumber: string; status: string; totalAmount: string }>;
  };
}

export interface Contract {
  id: string;
  bookingId: string;
  contractNumber: string;
  contractText: string;
  status: string;
  acceptedByCustomerAt: string | null;
  createdAt: string;
}

export interface PaymentReceipt {
  id: string;
  paymentId: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: string;
  fileHash: string | null;
  uploadedAt: string;
  isCurrent: boolean;
}

export interface PaymentVerificationEvent {
  id: string;
  paymentId: string;
  adminUserId: string;
  decision: 'APPROVED' | 'REJECTED' | 'REQUEST_RESUBMISSION';
  notes: string | null;
  bankChecked: boolean;
  eventAt: string;
}

export interface PaymentSummary {
  id: string;
  invoiceId: string;
  amount: string;
  currencyCode: string;
  paymentMethod: string;
  bankName: string;
  transactionReference: string;
  transferDate: string;
  status: string;
  submittedAt: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  receipts?: PaymentReceipt[];
  verificationEvents?: PaymentVerificationEvent[];
  invoice?: {
    id: string;
    invoiceNumber: string;
    totalAmount: string;
    amountPaid: string;
    balanceDue: string;
    status: string;
    bookingId: string;
  };
  customer?: {
    id: string;
    user?: { id: string; fullName: string; email: string; phone: string | null };
  };
}

export interface InvoiceSummary {
  id: string;
  bookingId: string;
  invoiceNumber: string;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  totalAmount: string;
  amountPaid: string;
  balanceDue: string;
  depositPercentage?: string;
  requiredDepositAmount?: string;
  currencyCode: string;
  dueDate: string | null;
  status: string;
  createdAt: string;
  booking?: {
    id: string;
    bookingNumber: string;
    status: string;
    bookingType: string;
    requestedDate?: string;
    service?: { id: string; name: string };
    package?: { id: string; name: string; price: string } | null;
    customer?: {
      id: string;
      user?: { id: string; fullName: string; email: string };
    };
  };
  payments?: PaymentSummary[];
}

export interface PhotoSelection {
  id: string;
  photoAssetId: string;
  customerId: string;
  selectionType: 'FAVORITE' | 'FINAL_APPROVAL';
  createdAt: string;
}

export interface RevisionRequest {
  id: string;
  photoAssetId: string;
  customerId: string;
  roundNumber: number;
  description: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'DECLINED';
  handledBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface PhotoAsset {
  id: string;
  jobId: string;
  galleryId: string | null;
  assetType: 'ORIGINAL' | 'PREVIEW' | 'FINAL' | 'VIDEO';
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: string;
  caption: string | null;
  isPublished: boolean;
  uploadedAt: string;
  selections?: PhotoSelection[];
  revisionRequests?: RevisionRequest[];
}

export interface PhotographyJobSummary {
  id: string;
  bookingId: string;
  jobNumber: string;
  scheduledAt: string | null;
  status: string;
  shootNotes: string | null;
  createdAt?: string;
  booking?: {
    id?: string;
    bookingNumber: string;
    requestedDate: string;
    location: string | null;
    customerRequirements?: string | null;
    status?: string;
    service?: { id: string; name: string };
    package?: { id: string; name: string; includedPhotos: number | null } | null;
    customer?: {
      id: string;
      user?: { id: string; fullName: string; phone: string | null };
    };
  };
  assignments?: Array<{
    id: string;
    photographerId: string;
    assignmentStatus: string;
    assignedAt: string;
    photographer?: {
      id: string;
      specialization: string | null;
      user?: { id: string; fullName: string; email: string; phone?: string | null };
    };
  }>;
  gallery?: GallerySummary | null;
  photoAssets?: PhotoAsset[];
}

export interface GallerySummary {
  id: string;
  jobId: string;
  customerId?: string;
  title: string;
  status: string;
  publishedAt: string | null;
  job?: { id: string; jobNumber: string; status: string };
  photoAssets?: PhotoAsset[];
}

export interface BookingSummary {
  id: string;
  bookingNumber: string;
  bookingType: 'STANDARD' | 'CUSTOM';
  status: string;
  requestedDate: string;
  requestedStartTime: string | null;
  location: string | null;
  customerRequirements: string | null;
  rejectionReason: string | null;
  rescheduleCancelNotes: string | null;
  createdAt: string;
  service?: ServiceItem;
  package?: ServicePackage | null;
  customer?: {
    id: string;
    user?: { id: string; fullName: string; email: string; phone: string | null };
  };
  quotations?: Quotation[];
  contract?: Contract | null;
  invoices?: InvoiceSummary[];
  photographyJob?: PhotographyJobSummary | null;
}

export interface FeedbackItem {
  id: string;
  bookingId: string;
  customerId: string;
  rating: number;
  comment: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  adminResponse: string | null;
  respondedAt: string | null;
  isHidden: boolean;
  moderationReason: string | null;
  moderatedBy: string | null;
  moderatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  canEdit?: boolean;
  booking?: {
    id: string;
    bookingNumber: string;
    requestedDate: string;
    location: string | null;
    service?: { id: string; name: string };
    package?: { id: string; name: string } | null;
  };
  customer?: {
    id: string;
    user?: { id: string; fullName: string; email: string; phone: string | null };
  };
  reviewedByUser?: { id: string; fullName: string } | null;
  moderatedByUser?: { id: string; fullName: string } | null;
}

export interface EligibleFeedbackBooking {
  id: string;
  bookingNumber: string;
  requestedDate: string;
  location: string | null;
  status: string;
  service: { id: string; name: string };
  package: { id: string; name: string } | null;
  hasFeedback: boolean;
  feedback: FeedbackItem | null;
}

export interface FeedbackStats {
  totalCount: number;
  visibleCount: number;
  reviewedCount: number;
  pendingReviewCount: number;
  hiddenCount: number;
  averageRating: number | null;
  ratingBreakdown: Record<number, number>;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: string;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  eventKey: string | null;
  readAt: string | null;
  createdAt: string;
}

export type ExpenseStatus = 'ACTIVE' | 'VOIDED';

export interface ExpenseItem {
  id: string;
  title: string;
  description: string | null;
  category: string;
  amount: string;
  currencyCode: string;
  expenseDate: string;
  paymentMethod: string;
  referenceNumber: string | null;
  vendor: string | null;
  status: ExpenseStatus;
  voidReason: string | null;
  voidedBy: string | null;
  voidedAt: string | null;
  recordedBy: string;
  receiptFilePath: string | null;
  receiptOriginalFilename: string | null;
  receiptMimeType: string | null;
  createdAt: string;
  updatedAt: string;
  recordedByUser?: { id: string; fullName: string; email: string };
  voidedByUser?: { id: string; fullName: string; email: string } | null;
}

export interface ExpenseCategoryBreakdown {
  category: string;
  totalAmount: string;
  count: number;
}

export interface ExpenseStats {
  currencyCode: string;
  totalActiveAmount: string;
  totalActiveCount: number;
  currentMonthAmount: string;
  currentMonthCount: number;
  voidedCount: number;
  categoryBreakdown: ExpenseCategoryBreakdown[];
  recentExpenses: ExpenseItem[];
}

export type ReportDatePreset =
  | 'today'
  | 'this_week'
  | 'this_month'
  | 'last_month'
  | 'last_3_months'
  | 'this_year'
  | 'all_time'
  | 'custom';

export interface ReportDateRange {
  preset: ReportDatePreset;
  timezone: string;
  fromDate: string | null;
  toDate: string | null;
  label: string;
}

export interface FinancialMonthlyPoint {
  month: string;
  label: string;
  revenue: number;
  expenses: number;
  netCashFlow: number;
  invoiced: number;
  revenueDecimal: string;
  expensesDecimal: string;
  netCashFlowDecimal: string;
}

export interface FinancialReportData {
  dateRange: ReportDateRange;
  currencyCode: string;
  summary: {
    totalApprovedPayments: string;
    approvedPaymentsCount: number;
    totalActiveExpenses: string;
    activeExpensesCount: number;
    netCashFlow: string;
    totalInvoicedAmount: string;
    invoicesCount: number;
    outstandingBalance: string;
    partialPaymentsCount: number;
    partiallyPaidInvoicesCount: number;
    fullyPaidInvoicesCount: number;
    unverifiedPendingCount: number;
    unverifiedPendingAmount: string;
  };
  monthlyTrends: FinancialMonthlyPoint[];
}

export interface BookingsReportData {
  dateRange: ReportDateRange;
  summary: {
    totalBookings: number;
    standardCount: number;
    customCount: number;
    approvedCount: number;
    rejectedCount: number;
    completedCount: number;
    cancelledCount: number;
  };
  byStatus: Array<{ status: string; count: number }>;
  standardVsCustom: Array<{ type: string; count: number }>;
  monthlyTrends: Array<{
    month: string;
    label: string;
    total: number;
    standard: number;
    custom: number;
    completed: number;
    cancelled: number;
  }>;
  items: BookingSummary[];
  pagination: PaginationMeta;
}

export interface ExpensesReportData {
  dateRange: ReportDateRange;
  currencyCode: string;
  summary: {
    totalActiveAmount: string;
    activeCount: number;
    voidedCount: number;
    voidedAmount: string;
  };
  byCategory: Array<{
    category: string;
    totalAmount: number;
    totalAmountDecimal: string;
    count: number;
  }>;
  byPaymentMethod: Array<{
    paymentMethod: string;
    totalAmount: number;
    totalAmountDecimal: string;
    count: number;
  }>;
  monthlyTrends: Array<{
    month: string;
    label: string;
    amount: number;
    amountDecimal: string;
    count: number;
  }>;
  items: ExpenseItem[];
  pagination: PaginationMeta;
}

export interface PhotographerPerformanceRow {
  photographerProfileId: string;
  fullName: string;
  isActive: boolean;
  specialization: string | null;
  assignedJobs: number;
  completedJobs: number;
  activeJobs: number;
  jobsRequiringRevisions: number;
  totalRevisionRequests: number;
  completionRate: number;
}

export interface PhotographersReportData {
  dateRange: ReportDateRange;
  summary: {
    totalPhotographers: number;
    assignedJobs: number;
    completedJobs: number;
    activeJobs: number;
    jobsRequiringRevisions: number;
    overallCompletionRate: number;
  };
  photographers: PhotographerPerformanceRow[];
}

export interface CustomersReportData {
  dateRange: ReportDateRange;
  summary: {
    totalRegisteredCustomers: number;
    newCustomersInRange: number;
    customersWithCompletedBookings: number;
    repeatCustomers: number;
  };
  newCustomersByMonth: Array<{ month: string; label: string; count: number }>;
  feedback: {
    averageRating: number | null;
    visibleCount: number;
    hiddenCount: number;
    totalCount: number;
    ratingBreakdown: Record<number, number>;
  };
}

export interface OverviewReportData {
  dateRange: ReportDateRange;
  currencyCode: string;
  financial: Pick<FinancialReportData, 'summary' | 'monthlyTrends'>;
  bookings: Omit<BookingsReportData, 'dateRange' | 'items' | 'pagination'>;
  expenses: Omit<ExpensesReportData, 'dateRange' | 'currencyCode' | 'items' | 'pagination'>;
  photographers: Omit<PhotographersReportData, 'dateRange'>;
  customers: CustomersReportData;
}

export interface AuditLogActor {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
}

export interface AuditLogItem {
  id: string;
  userId: string | null;
  actor: AuditLogActor | null;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuditLogsResponse extends PaginatedResult<AuditLogItem> {
  facets: {
    actions: string[];
    entityTypes: string[];
    users: AuditLogActor[];
  };
}

export interface PublicStudioSummary {
  studioName: string;
  currencyCode: string;
  depositPercentage: number;
  includedRevisionRounds: number;
}

export interface PublicTestimonial {
  id: string;
  rating: number;
  comment: string | null;
  adminResponse: string | null;
  isReviewed: boolean;
  createdAt: string;
  serviceName: string | null;
  packageName: string | null;
  clientName: string;
}

export interface PublicLandingMetrics {
  activeServicesCount: number;
  activePackagesCount: number;
  completedBookingsCount: number;
  visibleTestimonialsCount: number;
  averageRating: number | null;
}

export interface PublicLandingData {
  studio: PublicStudioSummary;
  services: ServiceItem[];
  testimonials: PublicTestimonial[];
  metrics: PublicLandingMetrics;
}
