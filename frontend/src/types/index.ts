// ─────────────────────────────────────────────────────────────────────────────
//  Shared TypeScript types aligned with PSMS backend DTOs
// ─────────────────────────────────────────────────────────────────────────────

export type UserRole = 'ADMIN' | 'CUSTOMER';
export type DeliveryChannel =
  | 'TELEGRAM'
  | 'WHATSAPP'
  | 'INSTAGRAM'
  | 'FACEBOOK'
  | 'OTHER';
export type ExternalDeliveryStatus =
  | 'READY'
  | 'DELIVERED'
  | 'SENT'
  | 'CUSTOMER_CONFIRMED'
  | 'FAILED'
  | 'RETRYING';
export type StatementStatus = 'ISSUED' | 'SUPERSEDED';

export interface CustomerProfile {
  id: string;
  telegramUsername: string | null;
  telegramLink?: string | null;
  address: string | null;
  preferredContactMethod: string | null;
  profileNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  telegramUsername?: string | null;
  telegramLink?: string | null;
  needsContactSetup?: boolean;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  customerProfile?: CustomerProfile | null;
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

export interface ServiceItem {
  id: string;
  name: string;
  description: string | null;
  basePrice: string | null;
  durationMinutes: number | null;
  imageUrl?: string | null;
  imageAlt?: string | null;
  isActive: boolean;
}

export type PortfolioCategory =
  | 'Weddings'
  | 'Couples'
  | 'Portraits'
  | 'Family'
  | 'Graduation'
  | 'Events'
  | 'Studio'
  | 'Creative';

export interface PortfolioItem {
  id: string;
  title: string;
  subtitle: string | null;
  category: PortfolioCategory;
  imageUrl: string;
  altText: string | null;
  objectPosition: string;
  naturalOrientation: 'landscape' | 'portrait';
  displayOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface StudioSettings {
  id: string;
  studioName: string;
  studioPhone: string | null;
  studioEmail: string | null;
  studioAddress: string | null;
  depositPercentage: string;
  currencyCode: string;
  maxReceiptSizeMb: number;
  acceptedReceiptFormats: string[];
  workingDays: number[];
  workStartTime: string;
  workEndTime: string;
  defaultAppointmentDurationMinutes: number;
  maxConcurrentBookings: number;
  includedRevisionRounds: number;
  paymentReviewTargetHours: number;
  updatedAt: string;
}

export interface StudioBlockedDate {
  id: string;
  blockedDate: string;
  reason: string | null;
  createdAt: string;
}

export interface PublicAvailabilityData {
  workingDays: number[];
  workStartTime: string;
  workEndTime: string;
  defaultAppointmentDurationMinutes: number;
  maxConcurrentBookings: number;
  blockedDates: Array<{ date: string; reason: string | null }>;
  occupiedSlots: Array<{
    date: string;
    startTime: string | null;
    durationMinutes: number;
  }>;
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
      telegramUsername?: string | null;
      telegramLink?: string | null;
      user?: {
        id: string;
        fullName: string;
        email: string | null;
        phone?: string | null;
        telegramUsername?: string | null;
        telegramLink?: string | null;
      };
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
    booking?: {
      id: string;
      bookingNumber: string;
      requestedDate?: string;
      service?: { id: string; name: string };
    };
  };
  customer?: {
    id: string;
    telegramUsername?: string | null;
    telegramLink?: string | null;
    user?: {
      id: string;
      fullName: string;
      email: string | null;
      phone: string | null;
      telegramUsername?: string | null;
      telegramLink?: string | null;
    };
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
  itemQuantity?: number | null;
  pricePerItem?: string | null;
  calculatedTotal?: string | null;
  priceAdjustmentReason?: string | null;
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
      telegramUsername?: string | null;
      telegramLink?: string | null;
      user?: {
        id: string;
        fullName: string;
        email: string | null;
        phone?: string | null;
        telegramUsername?: string | null;
        telegramLink?: string | null;
      };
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

export type PhotoStage =
  | 'ORIGINAL_UPLOADED'
  | 'EDITING_IN_PROGRESS'
  | 'EDITED_UPLOADED'
  | 'ADMIN_REVIEW'
  | 'CUSTOMER_REVIEW'
  | 'REVISION_REQUESTED'
  | 'FINAL_APPROVED'
  | 'DELIVERED';

export type PhotoReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface PhotoVersion {
  id: string;
  photoAssetId: string;
  versionNumber: number;
  assetType: 'ORIGINAL' | 'PREVIEW' | 'FINAL' | 'VIDEO';
  stage: PhotoStage;
  reviewStatus: PhotoReviewStatus;
  filePath: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: string;
  width: number | null;
  height: number | null;
  editingNotes: string | null;
  reviewNotes: string | null;
  uploadedBy: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  revisionRequestId: string | null;
  isCurrent: boolean;
  createdAt: string;
  uploadedByUser?: { id: string; fullName: string };
  reviewedByUser?: { id: string; fullName: string } | null;
  revisionRequest?: {
    id: string;
    roundNumber: number;
    description: string;
    status: string;
  } | null;
}

export interface PhotoAsset {
  id: string;
  jobId: string;
  galleryId: string | null;
  assetType: 'ORIGINAL' | 'PREVIEW' | 'FINAL' | 'VIDEO';
  stage?: PhotoStage;
  reviewStatus?: PhotoReviewStatus;
  reviewNotes?: string | null;
  reviewedAt?: string | null;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: string;
  width?: number | null;
  height?: number | null;
  category?: string | null;
  caption: string | null;
  currentVersionNumber?: number;
  parentAssetId?: string | null;
  revisionRequestId?: string | null;
  isPublished: boolean;
  deliveredAt?: string | null;
  uploadedAt: string;
  uploadedByUser?: { id: string; fullName: string };
  reviewedByUser?: { id: string; fullName: string } | null;
  parentAsset?: {
    id: string;
    originalFilename: string;
    assetType: string;
    stage: PhotoStage;
  } | null;
  versions?: PhotoVersion[];
  selections?: PhotoSelection[];
  revisionRequests?: RevisionRequest[];
}

export interface BatchUploadResult {
  uploadedCount: number;
  failedCount: number;
  succeeded: PhotoAsset[];
  failed: Array<{
    filename: string;
    sizeBytes: number;
    code: string;
    message: string;
  }>;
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
    requestedStartTime?: string | null;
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
  deliveredAt?: string | null;
  deliveryNotes?: string | null;
  includedRevisionRounds?: number;
  publishedByUser?: { id: string; fullName: string } | null;
  deliveredByUser?: { id: string; fullName: string } | null;
  job?: {
    id: string;
    jobNumber: string;
    status: string;
    booking?: {
      bookingNumber: string;
      requestedDate: string;
      service?: { id: string; name: string };
      package?: { id: string; name: string; includedPhotos: number | null } | null;
    };
  };
  photoAssets?: PhotoAsset[];
}

export interface BookingStatement {
  id: string;
  bookingId: string;
  statementNumber: string;
  status: StatementStatus;
  agreedAmount: string;
  depositRequired: string;
  paidAmount: string;
  remainingBalance: string;
  currencyCode: string;
  terms: string | null;
  notes: string | null;
  issuedBy: string;
  issuedAt: string;
  createdAt: string;
  issuedByUser?: { id: string; fullName: string };
  booking?: {
    id: string;
    bookingNumber: string;
    bookingType: 'STANDARD' | 'CUSTOM';
    status: string;
    requestedDate: string;
    requestedStartTime?: string | null;
    durationMinutes?: number | null;
    location?: string | null;
    service?: { id: string; name: string };
    package?: { id: string; name: string; price?: string } | null;
    customer?: {
      id: string;
      telegramUsername?: string | null;
      telegramLink?: string | null;
      user?: {
        id: string;
        fullName: string;
        email: string | null;
        phone: string | null;
        telegramUsername?: string | null;
        telegramLink?: string | null;
      };
    };
  };
}

export interface ExternalDelivery {
  id: string;
  bookingId: string;
  channel: DeliveryChannel;
  status: ExternalDeliveryStatus;
  deliveredAt: string | null;
  deliveryNotes: string | null;
  failureReason: string | null;
  customerConfirmedAt: string | null;
  customerConfirmationNote: string | null;
  recordedBy: string;
  createdAt: string;
  updatedAt: string;
  recordedByUser?: { id: string; fullName: string };
  booking?: {
    id: string;
    bookingNumber: string;
    bookingType: 'STANDARD' | 'CUSTOM';
    status: string;
    requestedDate: string;
    requestedStartTime?: string | null;
    location?: string | null;
    service?: { id: string; name: string };
    package?: { id: string; name: string } | null;
    customer?: {
      id: string;
      telegramUsername?: string | null;
      telegramLink?: string | null;
      user?: {
        id: string;
        fullName: string;
        email: string | null;
        phone: string | null;
        telegramUsername?: string | null;
        telegramLink?: string | null;
      };
    };
  };
}

export interface BookingSummary {
  id: string;
  bookingNumber: string;
  bookingType: 'STANDARD' | 'CUSTOM';
  status: string;
  requestedDate: string;
  requestedStartTime: string | null;
  durationMinutes?: number | null;
  location: string | null;
  customerRequirements: string | null;
  internalNotes?: string | null;
  rejectionReason: string | null;
  rescheduleCancelNotes: string | null;
  proposedDate?: string | null;
  proposedStartTime?: string | null;
  proposalNotes?: string | null;
  proposedBy?: string | null;
  proposedAt?: string | null;
  createdAt: string;
  itemQuantity?: number | null;
  pricePerItem?: string | null;
  calculatedTotal?: string | null;
  agreedPrice?: string | null;
  priceAdjustmentReason?: string | null;
  priceConfirmedAt?: string | null;
  service?: ServiceItem;
  package?: { id: string; name: string; price?: string } | null;
  customer?: {
    id: string;
    telegramUsername?: string | null;
    telegramLink?: string | null;
    user?: {
      id: string;
      fullName: string;
      email: string | null;
      phone: string | null;
      telegramUsername?: string | null;
      telegramLink?: string | null;
    };
  };
  quotations?: Quotation[];
  statements?: BookingStatement[];
  contract?: Contract | null;
  invoices?: InvoiceSummary[];
  externalDelivery?: ExternalDelivery | null;
  financeSummary?: BookingFinanceSummary;
}

export interface BookingFinanceSummary {
  currencyCode: string;
  totalPrice: string | null;
  depositPercentage: string;
  depositRequired: string | null;
  totalPaid: string;
  remainingBalance: string | null;
  paymentStatus: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'VOID';
  canUpdatePrice: boolean;
  hasPendingPayments: boolean;
  itemQuantity?: number | null;
  pricePerItem?: string | null;
  calculatedTotal?: string | null;
  agreedPrice?: string | null;
  priceAdjustmentReason?: string | null;
  priceConfirmedAt?: string | null;
  isFinalPriceConfirmed?: boolean;
  hasActiveInvoice?: boolean;
  activeInvoiceId?: string | null;
  activeInvoiceStatus?: string | null;
  isPaymentSatisfied?: boolean;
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

export type NotificationCategory =
  | 'BOOKING'
  | 'PAYMENT'
  | 'INVOICE'
  | 'APPOINTMENT'
  | 'DELIVERY'
  | 'ACCOUNT'
  | 'SYSTEM';

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: string;
  category?: NotificationCategory;
  senderSource?: string;
  customerUserId?: string | null;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  eventKey: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationConversationCustomer {
  userId: string;
  customerProfileId: string | null;
  fullName: string;
  phone: string | null;
  email: string | null;
  telegramUsername: string | null;
  telegramLink: string | null;
  initials: string;
}

export interface NotificationConversationSummary {
  conversationKey: string;
  kind: 'CUSTOMER' | 'STUDIO' | 'SYSTEM';
  title: string;
  customer: NotificationConversationCustomer | null;
  latestNotification: NotificationItem | null;
  lastActivityAt: string | null;
  unreadCount: number;
  totalCount: number;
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

export interface DeliveriesReportData {
  dateRange: ReportDateRange;
  summary: {
    totalDeliveries: number;
    readyCount: number;
    sentCount: number;
    customerConfirmedCount: number;
    failedCount: number;
    retryingCount: number;
    pendingCustomerConfirmationCount: number;
    completionRate: number;
  };
  byChannel: Array<{ channel: string; count: number }>;
  byStatus: Array<{ status: string; count: number }>;
  items: ExternalDelivery[];
  pagination: PaginationMeta;
}

export interface ServicesPopularityReportData {
  dateRange: ReportDateRange;
  currencyCode: string;
  summary: {
    totalServices: number;
    totalBookings: number;
    totalRevenue: string;
  };
  services: Array<{
    serviceId: string;
    serviceName: string;
    isActive: boolean;
    totalBookings: number;
    completedBookings: number;
    revenue: number;
    revenueDecimal: string;
  }>;
}

export interface CustomerHistoryReportData {
  dateRange: ReportDateRange;
  currencyCode: string;
  summary: {
    totalCustomers: number;
    repeatCustomersCount: number;
    totalLifetimeSpend: string;
  };
  customers: Array<{
    customerId: string;
    userId: string;
    fullName: string;
    phone: string | null;
    email: string | null;
    telegramUsername: string | null;
    telegramLink: string | null;
    totalBookings: number;
    completedBookings: number;
    totalPaidDecimal: string;
    outstandingBalanceDecimal: string;
    lastBookingDate: string | null;
    joinedAt: string;
  }>;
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
  deliveries?: Omit<DeliveriesReportData, 'dateRange' | 'items' | 'pagination'>;
  customers: CustomersReportData;
}

export interface AuditLogActor {
  id: string;
  fullName: string;
  email: string | null;
  role: UserRole | 'PHOTOGRAPHER';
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
  studioPhone: string | null;
  studioEmail: string | null;
  studioAddress: string | null;
  currencyCode: string;
  depositPercentage: number;
  workingDays: number[];
  workStartTime: string;
  workEndTime: string;
  defaultAppointmentDurationMinutes: number;
  maxConcurrentBookings: number;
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
  clientName: string;
}

export interface PublicLandingMetrics {
  activeServicesCount: number;
  completedBookingsCount: number;
  visibleTestimonialsCount: number;
  averageRating: number | null;
}

export interface PublicLandingData {
  studio: PublicStudioSummary;
  services: ServiceItem[];
  portfolio?: PortfolioItem[];
  testimonials: PublicTestimonial[];
  metrics: PublicLandingMetrics;
}
