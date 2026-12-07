import {
  AssignmentStatus,
  BookingStatus,
  BookingType,
  ExpenseStatus,
  ExternalDeliveryStatus,
  InvoiceStatus,
  JobStatus,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { buildTelegramLink } from '../utils/contact';
import { buildCsvDocument, buildSummaryPdfBuffer } from '../utils/pdfReport';
import { serializeData } from '../utils/serializer';
import {
  CsvExportQuery,
  ReportDatePreset,
  ReportFilterQuery,
} from '../validators/report.validator';

export interface ResolvedDateRange {
  preset: ReportDatePreset;
  timezone: string;
  fromDate: string | null;
  toDate: string | null;
  start: Date | null;
  end: Date | null;
  label: string;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function getStudioTimezone(): string {
  return env.STUDIO_TIMEZONE;
}

function getTodayDateStringInTz(tz: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function formatYmdUtc(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseYmdUtc(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

function endOfDayUtc(ymd: string): Date {
  return new Date(`${ymd}T23:59:59.999Z`);
}

function toMonthKey(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const idx = Number(m) - 1;
  return `${MONTH_NAMES[idx] ?? m} ${y}`;
}

function buildMonthKeys(range: ResolvedDateRange, observedDates: Date[]): string[] {
  const set = new Set<string>();

  if (range.start && range.end) {
    const cursor = new Date(
      Date.UTC(range.start.getUTCFullYear(), range.start.getUTCMonth(), 1)
    );
    const limit = new Date(
      Date.UTC(range.end.getUTCFullYear(), range.end.getUTCMonth(), 1)
    );
    let safety = 0;
    while (cursor <= limit && safety < 36) {
      set.add(toMonthKey(cursor));
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      safety += 1;
    }
  }

  for (const d of observedDates) {
    set.add(toMonthKey(d));
  }

  return Array.from(set).sort();
}

export function resolveReportDateRange(input: {
  preset?: ReportDatePreset;
  fromDate?: string;
  toDate?: string;
}): ResolvedDateRange {
  const timezone = getStudioTimezone();
  const todayStr = getTodayDateStringInTz(timezone);
  const todayDate = parseYmdUtc(todayStr);

  // Explicit custom dates override preset if user supplied both
  const effectivePreset: ReportDatePreset =
    input.preset === 'custom' || (input.fromDate && input.toDate && !input.preset)
      ? 'custom'
      : input.preset ?? 'this_month';

  let fromStr: string | null = null;
  let toStr: string | null = null;
  let label = 'All Time';

  switch (effectivePreset) {
    case 'today': {
      fromStr = todayStr;
      toStr = todayStr;
      label = `Today (${todayStr})`;
      break;
    }
    case 'this_week': {
      const dow = todayDate.getUTCDay(); // 0=Sun..6=Sat
      const mondayOffset = dow === 0 ? -6 : 1 - dow;
      const mon = new Date(todayDate);
      mon.setUTCDate(mon.getUTCDate() + mondayOffset);
      const sun = new Date(mon);
      sun.setUTCDate(sun.getUTCDate() + 6);
      fromStr = formatYmdUtc(mon);
      toStr = formatYmdUtc(sun);
      label = `This Week (${fromStr} to ${toStr})`;
      break;
    }
    case 'this_month': {
      const start = new Date(
        Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth(), 1)
      );
      const end = new Date(
        Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() + 1, 0)
      );
      fromStr = formatYmdUtc(start);
      toStr = formatYmdUtc(end);
      label = `This Month (${formatMonthLabel(toMonthKey(start))})`;
      break;
    }
    case 'last_month': {
      const start = new Date(
        Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() - 1, 1)
      );
      const end = new Date(
        Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth(), 0)
      );
      fromStr = formatYmdUtc(start);
      toStr = formatYmdUtc(end);
      label = `Last Month (${formatMonthLabel(toMonthKey(start))})`;
      break;
    }
    case 'last_3_months': {
      const start = new Date(
        Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() - 2, 1)
      );
      const end = new Date(
        Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() + 1, 0)
      );
      fromStr = formatYmdUtc(start);
      toStr = formatYmdUtc(end);
      label = `Last 3 Months (${fromStr} to ${toStr})`;
      break;
    }
    case 'this_year': {
      const y = todayDate.getUTCFullYear();
      fromStr = `${y}-01-01`;
      toStr = `${y}-12-31`;
      label = `This Year (${y})`;
      break;
    }
    case 'custom': {
      fromStr = input.fromDate ?? todayStr;
      toStr = input.toDate ?? todayStr;
      label = `Custom (${fromStr} to ${toStr})`;
      break;
    }
    case 'all_time': {
      fromStr = input.fromDate ?? null;
      toStr = input.toDate ?? null;
      label =
        fromStr && toStr ? `Custom (${fromStr} to ${toStr})` : 'All Time';
      break;
    }
  }

  return {
    preset: effectivePreset,
    timezone,
    fromDate: fromStr,
    toDate: toStr,
    start: fromStr ? parseYmdUtc(fromStr) : null,
    end: toStr ? endOfDayUtc(toStr) : null,
    label,
  };
}

function sumDecimals(values: Prisma.Decimal[]): Prisma.Decimal {
  return values.reduce((acc, v) => acc.plus(v), new Prisma.Decimal(0));
}

async function getStudioContext() {
  const settings = await prisma.studioSetting.findFirst({
    orderBy: { id: 'asc' },
    select: { studioName: true, currencyCode: true },
  });
  return {
    studioName: settings?.studioName ?? 'Deva Photography Studio',
    currencyCode: settings?.currencyCode ?? 'ETB',
  };
}

export async function getFinancialReport(query: Partial<ReportFilterQuery>) {
  const range = resolveReportDateRange(query);
  const studio = await getStudioContext();

  const paymentDateWhere: Prisma.PaymentWhereInput = range.start && range.end
    ? {
        OR: [
          { verifiedAt: { gte: range.start, lte: range.end } },
          { verifiedAt: null, createdAt: { gte: range.start, lte: range.end } },
        ],
      }
    : {};

  const createdRangeWhere =
    range.start && range.end ? { createdAt: { gte: range.start, lte: range.end } } : {};

  const expenseRangeWhere =
    range.start && range.end ? { expenseDate: { gte: range.start, lte: range.end } } : {};

  const [approvedPayments, unverifiedPayments, invoices, activeExpenses] = await Promise.all([
    prisma.payment.findMany({
      where: {
        status: PaymentStatus.APPROVED,
        ...paymentDateWhere,
      },
      include: {
        invoice: { select: { id: true, invoiceNumber: true, totalAmount: true } },
      },
      orderBy: { verifiedAt: 'desc' },
    }),
    prisma.payment.findMany({
      where: {
        status: {
          in: [
            PaymentStatus.PENDING_RECEIPT,
            PaymentStatus.UNDER_VERIFICATION,
            PaymentStatus.REQUEST_RESUBMISSION,
          ],
        },
        ...createdRangeWhere,
      },
      select: { id: true, amount: true, status: true },
    }),
    prisma.invoice.findMany({
      where: {
        status: { notIn: [InvoiceStatus.DRAFT, InvoiceStatus.VOID] },
        ...createdRangeWhere,
      },
      select: {
        id: true,
        invoiceNumber: true,
        totalAmount: true,
        amountPaid: true,
        balanceDue: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.expense.findMany({
      where: {
        status: ExpenseStatus.ACTIVE,
        ...expenseRangeWhere,
      },
      select: {
        id: true,
        amount: true,
        expenseDate: true,
      },
    }),
  ]);

  const totalApprovedPayments = sumDecimals(approvedPayments.map((p) => p.amount));
  const totalActiveExpenses = sumDecimals(activeExpenses.map((e) => e.amount));
  const netCashFlow = totalApprovedPayments.minus(totalActiveExpenses);

  const totalInvoicedAmount = sumDecimals(invoices.map((i) => i.totalAmount));
  const outstandingBalance = sumDecimals(invoices.map((i) => i.balanceDue));
  const partiallyPaidInvoices = invoices.filter(
    (i) => i.status === InvoiceStatus.PARTIALLY_PAID
  );
  const fullyPaidInvoices = invoices.filter((i) => i.status === InvoiceStatus.PAID);

  // Count approved transactions that were partial installments (< invoice total)
  const partialPaymentTransactionsCount = approvedPayments.filter((p) =>
    p.amount.lt(p.invoice.totalAmount)
  ).length;

  const unverifiedPendingAmount = sumDecimals(unverifiedPayments.map((p) => p.amount));

  // Monthly aggregation
  const revByMonth = new Map<string, Prisma.Decimal>();
  const expByMonth = new Map<string, Prisma.Decimal>();
  const invByMonth = new Map<string, Prisma.Decimal>();
  const observedDates: Date[] = [];

  for (const p of approvedPayments) {
    const dt = p.verifiedAt ?? p.createdAt;
    observedDates.push(dt);
    const key = toMonthKey(dt);
    revByMonth.set(key, (revByMonth.get(key) ?? new Prisma.Decimal(0)).plus(p.amount));
  }
  for (const e of activeExpenses) {
    observedDates.push(e.expenseDate);
    const key = toMonthKey(e.expenseDate);
    expByMonth.set(key, (expByMonth.get(key) ?? new Prisma.Decimal(0)).plus(e.amount));
  }
  for (const inv of invoices) {
    observedDates.push(inv.createdAt);
    const key = toMonthKey(inv.createdAt);
    invByMonth.set(
      key,
      (invByMonth.get(key) ?? new Prisma.Decimal(0)).plus(inv.totalAmount)
    );
  }

  const monthKeys = buildMonthKeys(range, observedDates);
  const monthlyTrends = monthKeys.map((month) => {
    const rev = revByMonth.get(month) ?? new Prisma.Decimal(0);
    const exp = expByMonth.get(month) ?? new Prisma.Decimal(0);
    const inv = invByMonth.get(month) ?? new Prisma.Decimal(0);
    const net = rev.minus(exp);
    return {
      month,
      label: formatMonthLabel(month),
      revenue: Number(rev.toFixed(2)),
      expenses: Number(exp.toFixed(2)),
      netCashFlow: Number(net.toFixed(2)),
      invoiced: Number(inv.toFixed(2)),
      revenueDecimal: rev.toFixed(2),
      expensesDecimal: exp.toFixed(2),
      netCashFlowDecimal: net.toFixed(2),
    };
  });

  return serializeData({
    dateRange: range,
    currencyCode: studio.currencyCode,
    summary: {
      totalApprovedPayments: totalApprovedPayments.toFixed(2),
      approvedPaymentsCount: approvedPayments.length,
      totalActiveExpenses: totalActiveExpenses.toFixed(2),
      activeExpensesCount: activeExpenses.length,
      netCashFlow: netCashFlow.toFixed(2),
      totalInvoicedAmount: totalInvoicedAmount.toFixed(2),
      invoicesCount: invoices.length,
      outstandingBalance: outstandingBalance.toFixed(2),
      partialPaymentsCount: partialPaymentTransactionsCount,
      partiallyPaidInvoicesCount: partiallyPaidInvoices.length,
      fullyPaidInvoicesCount: fullyPaidInvoices.length,
      unverifiedPendingCount: unverifiedPayments.length,
      unverifiedPendingAmount: unverifiedPendingAmount.toFixed(2),
    },
    monthlyTrends,
  });
}

export async function getBookingsReport(query: Partial<ReportFilterQuery>) {
  const range = resolveReportDateRange(query);
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 20;

  const where: Prisma.BookingWhereInput =
    range.start && range.end ? { createdAt: { gte: range.start, lte: range.end } } : {};

  const skip = (page - 1) * pageSize;

  const [allMatching, items, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      select: {
        id: true,
        status: true,
        bookingType: true,
        createdAt: true,
      },
    }),
    prisma.booking.findMany({
      where,
      include: {
        service: { select: { id: true, name: true } },
        package: { select: { id: true, name: true } },
        customer: {
          include: {
            user: { select: { id: true, fullName: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: pageSize,
    }),
    prisma.booking.count({ where }),
  ]);

  const statusMap = new Map<string, number>();
  let standardCount = 0;
  let customCount = 0;
  let approvedPipelineCount = 0;
  let rejectedCount = 0;
  let completedCount = 0;
  let cancelledCount = 0;

  const APPROVED_PROGRESS_SET = new Set<BookingStatus>([
    BookingStatus.APPROVED,
    BookingStatus.AWAITING_QUOTATION,
    BookingStatus.QUOTATION_SENT,
    BookingStatus.QUOTATION_ACCEPTED,
    BookingStatus.AWAITING_CONTRACT,
    BookingStatus.AWAITING_PAYMENT,
    BookingStatus.PARTIALLY_PAID,
    BookingStatus.CONFIRMED,
    BookingStatus.IN_PROGRESS,
    BookingStatus.AWAITING_CUSTOMER_REVIEW,
    BookingStatus.REVISION_REQUESTED,
    BookingStatus.READY_FOR_PUBLICATION,
    BookingStatus.COMPLETED,
  ]);

  const monthlyMap = new Map<
    string,
    { total: number; standard: number; custom: number; completed: number; cancelled: number }
  >();
  const observedDates: Date[] = [];

  for (const b of allMatching) {
    statusMap.set(b.status, (statusMap.get(b.status) ?? 0) + 1);
    if (b.bookingType === BookingType.STANDARD) standardCount += 1;
    if (b.bookingType === BookingType.CUSTOM) customCount += 1;
    if (APPROVED_PROGRESS_SET.has(b.status)) approvedPipelineCount += 1;
    if (b.status === BookingStatus.REJECTED) rejectedCount += 1;
    if (b.status === BookingStatus.COMPLETED) completedCount += 1;
    if (b.status === BookingStatus.CANCELLED) cancelledCount += 1;

    observedDates.push(b.createdAt);
    const key = toMonthKey(b.createdAt);
    const cur = monthlyMap.get(key) ?? {
      total: 0,
      standard: 0,
      custom: 0,
      completed: 0,
      cancelled: 0,
    };
    cur.total += 1;
    if (b.bookingType === BookingType.STANDARD) cur.standard += 1;
    if (b.bookingType === BookingType.CUSTOM) cur.custom += 1;
    if (b.status === BookingStatus.COMPLETED) cur.completed += 1;
    if (b.status === BookingStatus.CANCELLED) cur.cancelled += 1;
    monthlyMap.set(key, cur);
  }

  const byStatus = Array.from(statusMap.entries())
    .map(([status, count]) => ({ status, count }))
    .sort((a, b) => b.count - a.count);

  const monthKeys = buildMonthKeys(range, observedDates);
  const monthlyTrends = monthKeys.map((month) => {
    const m = monthlyMap.get(month) ?? {
      total: 0,
      standard: 0,
      custom: 0,
      completed: 0,
      cancelled: 0,
    };
    return {
      month,
      label: formatMonthLabel(month),
      ...m,
    };
  });

  return serializeData({
    dateRange: range,
    summary: {
      totalBookings: allMatching.length,
      standardCount,
      customCount,
      approvedCount: approvedPipelineCount,
      rejectedCount,
      completedCount,
      cancelledCount,
    },
    byStatus,
    standardVsCustom: [
      { type: 'STANDARD', count: standardCount },
      { type: 'CUSTOM', count: customCount },
    ],
    monthlyTrends,
    items,
    pagination: {
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 1,
    },
  });
}

export async function getExpensesReport(query: Partial<ReportFilterQuery>) {
  const range = resolveReportDateRange(query);
  const studio = await getStudioContext();
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 20;

  const where: Prisma.ExpenseWhereInput =
    range.start && range.end ? { expenseDate: { gte: range.start, lte: range.end } } : {};

  const skip = (page - 1) * pageSize;

  const [allMatching, items, total] = await Promise.all([
    prisma.expense.findMany({
      where,
      select: {
        id: true,
        category: true,
        paymentMethod: true,
        amount: true,
        status: true,
        expenseDate: true,
      },
    }),
    prisma.expense.findMany({
      where,
      include: {
        recordedByUser: { select: { id: true, fullName: true } },
      },
      orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
      skip,
      take: pageSize,
    }),
    prisma.expense.count({ where }),
  ]);

  const activeExpenses = allMatching.filter((e) => e.status === ExpenseStatus.ACTIVE);
  const voidedExpenses = allMatching.filter((e) => e.status === ExpenseStatus.VOIDED);

  const totalActiveAmount = sumDecimals(activeExpenses.map((e) => e.amount));
  const totalVoidedAmount = sumDecimals(voidedExpenses.map((e) => e.amount));

  const catMap = new Map<string, { total: Prisma.Decimal; count: number }>();
  const methodMap = new Map<string, { total: Prisma.Decimal; count: number }>();
  const monthMap = new Map<string, { total: Prisma.Decimal; count: number }>();
  const observedDates: Date[] = [];

  for (const e of activeExpenses) {
    const cat = catMap.get(e.category) ?? { total: new Prisma.Decimal(0), count: 0 };
    cat.total = cat.total.plus(e.amount);
    cat.count += 1;
    catMap.set(e.category, cat);

    const met = methodMap.get(e.paymentMethod) ?? { total: new Prisma.Decimal(0), count: 0 };
    met.total = met.total.plus(e.amount);
    met.count += 1;
    methodMap.set(e.paymentMethod, met);

    observedDates.push(e.expenseDate);
    const key = toMonthKey(e.expenseDate);
    const mon = monthMap.get(key) ?? { total: new Prisma.Decimal(0), count: 0 };
    mon.total = mon.total.plus(e.amount);
    mon.count += 1;
    monthMap.set(key, mon);
  }

  const byCategory = Array.from(catMap.entries())
    .map(([category, v]) => ({
      category,
      totalAmount: Number(v.total.toFixed(2)),
      totalAmountDecimal: v.total.toFixed(2),
      count: v.count,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);

  const byPaymentMethod = Array.from(methodMap.entries())
    .map(([paymentMethod, v]) => ({
      paymentMethod,
      totalAmount: Number(v.total.toFixed(2)),
      totalAmountDecimal: v.total.toFixed(2),
      count: v.count,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);

  const monthKeys = buildMonthKeys(range, observedDates);
  const monthlyTrends = monthKeys.map((month) => {
    const v = monthMap.get(month) ?? { total: new Prisma.Decimal(0), count: 0 };
    return {
      month,
      label: formatMonthLabel(month),
      amount: Number(v.total.toFixed(2)),
      amountDecimal: v.total.toFixed(2),
      count: v.count,
    };
  });

  return serializeData({
    dateRange: range,
    currencyCode: studio.currencyCode,
    summary: {
      totalActiveAmount: totalActiveAmount.toFixed(2),
      activeCount: activeExpenses.length,
      voidedCount: voidedExpenses.length,
      voidedAmount: totalVoidedAmount.toFixed(2),
    },
    byCategory,
    byPaymentMethod,
    monthlyTrends,
    items,
    pagination: {
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 1,
    },
  });
}

export async function getPhotographersReport(query: Partial<ReportFilterQuery>) {
  const range = resolveReportDateRange(query);

  const photographers = await prisma.photographerProfile.findMany({
    include: {
      user: { select: { id: true, fullName: true, isActive: true } },
      jobAssignments: {
        where: {
          assignmentStatus: { not: AssignmentStatus.REMOVED },
          ...(range.start &&
            range.end && {
              job: {
                createdAt: { gte: range.start, lte: range.end },
              },
            }),
        },
        include: {
          job: {
            select: {
              id: true,
              status: true,
              photoAssets: {
                select: {
                  revisionRequests: { select: { id: true } },
                },
              },
            },
          },
        },
      },
    },
    orderBy: { id: 'asc' },
  });

  const rows = photographers.map((p) => {
    const jobs = p.jobAssignments.map((a) => a.job);
    const assignedJobs = jobs.length;
    const completedJobs = jobs.filter((j) => j.status === JobStatus.COMPLETED).length;
    const activeJobs = jobs.filter(
      (j) => j.status !== JobStatus.COMPLETED && j.status !== JobStatus.CANCELLED
    ).length;

    let jobsRequiringRevisions = 0;
    let totalRevisionRequests = 0;

    for (const j of jobs) {
      const revCount = j.photoAssets.reduce(
        (sum, asset) => sum + asset.revisionRequests.length,
        0
      );
      totalRevisionRequests += revCount;
      if (revCount > 0 || j.status === JobStatus.REVISION) {
        jobsRequiringRevisions += 1;
      }
    }

    const completionRate =
      assignedJobs > 0 ? Number(((completedJobs / assignedJobs) * 100).toFixed(1)) : 0;

    return {
      photographerProfileId: p.id,
      fullName: p.user.fullName,
      isActive: p.user.isActive,
      specialization: p.specialization,
      assignedJobs,
      completedJobs,
      activeJobs,
      jobsRequiringRevisions,
      totalRevisionRequests,
      completionRate,
    };
  });

  const totals = rows.reduce(
    (acc, r) => ({
      assignedJobs: acc.assignedJobs + r.assignedJobs,
      completedJobs: acc.completedJobs + r.completedJobs,
      activeJobs: acc.activeJobs + r.activeJobs,
      jobsRequiringRevisions: acc.jobsRequiringRevisions + r.jobsRequiringRevisions,
    }),
    { assignedJobs: 0, completedJobs: 0, activeJobs: 0, jobsRequiringRevisions: 0 }
  );

  const overallCompletionRate =
    totals.assignedJobs > 0
      ? Number(((totals.completedJobs / totals.assignedJobs) * 100).toFixed(1))
      : 0;

  return serializeData({
    dateRange: range,
    summary: {
      totalPhotographers: rows.length,
      ...totals,
      overallCompletionRate,
    },
    photographers: rows,
  });
}

export async function getCustomersReport(query: Partial<ReportFilterQuery>) {
  const range = resolveReportDateRange(query);
  const createdRangeWhere =
    range.start && range.end ? { createdAt: { gte: range.start, lte: range.end } } : {};

  const [
    totalRegisteredCustomers,
    customersInRange,
    bookingsInRange,
    allValidBookings,
    feedbackInRange,
  ] = await Promise.all([
    prisma.customerProfile.count(),
    prisma.customerProfile.findMany({
      where: createdRangeWhere,
      select: { id: true, createdAt: true },
    }),
    prisma.booking.findMany({
      where: createdRangeWhere,
      select: { customerId: true, status: true },
    }),
    prisma.booking.findMany({
      where: {
        ...createdRangeWhere,
        status: { notIn: [BookingStatus.CANCELLED, BookingStatus.REJECTED] },
      },
      select: { customerId: true },
    }),
    prisma.feedback.findMany({
      where: createdRangeWhere,
      select: { rating: true, isHidden: true },
    }),
  ]);

  const completedCustomerIds = new Set<string>();
  for (const b of bookingsInRange) {
    if (b.status === BookingStatus.COMPLETED) {
      completedCustomerIds.add(b.customerId.toString());
    }
  }

  const bookingCountByCustomer = new Map<string, number>();
  for (const b of allValidBookings) {
    const cid = b.customerId.toString();
    bookingCountByCustomer.set(cid, (bookingCountByCustomer.get(cid) ?? 0) + 1);
  }
  const repeatCustomers = Array.from(bookingCountByCustomer.values()).filter(
    (c) => c >= 2
  ).length;

  const newByMonth = new Map<string, number>();
  const observedDates: Date[] = [];
  for (const c of customersInRange) {
    observedDates.push(c.createdAt);
    const key = toMonthKey(c.createdAt);
    newByMonth.set(key, (newByMonth.get(key) ?? 0) + 1);
  }

  const monthKeys = buildMonthKeys(range, observedDates);
  const newCustomersByMonth = monthKeys.map((month) => ({
    month,
    label: formatMonthLabel(month),
    count: newByMonth.get(month) ?? 0,
  }));

  // Public-facing feedback average strictly excludes hidden feedback
  const visibleFeedback = feedbackInRange.filter((f) => !f.isHidden);
  const hiddenCount = feedbackInRange.length - visibleFeedback.length;
  const ratingBreakdown: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let ratingSum = 0;
  for (const f of visibleFeedback) {
    ratingSum += f.rating;
    ratingBreakdown[f.rating] = (ratingBreakdown[f.rating] ?? 0) + 1;
  }
  const averageRating =
    visibleFeedback.length > 0
      ? Number((ratingSum / visibleFeedback.length).toFixed(2))
      : null;

  return serializeData({
    dateRange: range,
    summary: {
      totalRegisteredCustomers,
      newCustomersInRange: customersInRange.length,
      customersWithCompletedBookings: completedCustomerIds.size,
      repeatCustomers,
    },
    newCustomersByMonth,
    feedback: {
      averageRating,
      visibleCount: visibleFeedback.length,
      hiddenCount,
      totalCount: feedbackInRange.length,
      ratingBreakdown,
    },
  });
}

export async function getDeliveriesReport(query: Partial<ReportFilterQuery>) {
  const range = resolveReportDateRange(query);
  const where: Prisma.ExternalDeliveryWhereInput =
    range.start && range.end
      ? { updatedAt: { gte: range.start, lte: range.end } }
      : {};

  const items = await prisma.externalDelivery.findMany({
    where,
    include: {
      booking: {
        select: {
          bookingNumber: true,
          requestedDate: true,
          status: true,
          service: { select: { name: true } },
        },
      },
      customer: {
        select: {
          id: true,
          telegramUsername: true,
          user: { select: { fullName: true, phone: true } },
        },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  const byStatusMap = new Map<string, number>();
  const byChannelMap = new Map<string, number>();
  for (const item of items) {
    byStatusMap.set(item.status, (byStatusMap.get(item.status) ?? 0) + 1);
    byChannelMap.set(item.channel, (byChannelMap.get(item.channel) ?? 0) + 1);
  }

  return serializeData({
    dateRange: range,
    summary: {
      totalDeliveries: items.length,
      readyCount: byStatusMap.get(ExternalDeliveryStatus.READY) ?? 0,
      sentCount: byStatusMap.get(ExternalDeliveryStatus.SENT) ?? 0,
      confirmedCount: byStatusMap.get(ExternalDeliveryStatus.CUSTOMER_CONFIRMED) ?? 0,
      failedCount: byStatusMap.get(ExternalDeliveryStatus.FAILED) ?? 0,
      retryingCount: byStatusMap.get(ExternalDeliveryStatus.RETRYING) ?? 0,
    },
    byStatus: Array.from(byStatusMap.entries()).map(([status, count]) => ({ status, count })),
    byChannel: Array.from(byChannelMap.entries()).map(([channel, count]) => ({ channel, count })),
    items: items.slice(0, 50).map((d) => ({
      ...d,
      customer: {
        ...d.customer,
        telegramLink: buildTelegramLink(d.customer.telegramUsername),
      },
    })),
  });
}

export async function getServicesPopularityReport(query: Partial<ReportFilterQuery>) {
  const range = resolveReportDateRange(query);
  const studio = await getStudioContext();
  const where: Prisma.BookingWhereInput =
    range.start && range.end
      ? { createdAt: { gte: range.start, lte: range.end } }
      : {};

  const bookings = await prisma.booking.findMany({
    where,
    include: {
      service: { select: { id: true, name: true } },
      package: { select: { id: true, name: true } },
      invoices: {
        where: { status: { not: InvoiceStatus.VOID } },
        select: { totalAmount: true, amountPaid: true },
      },
    },
  });

  const serviceMap = new Map<
    string,
    {
      serviceId: string;
      serviceName: string;
      bookingsCount: number;
      confirmedOrCompletedCount: number;
      totalInvoiced: Prisma.Decimal;
      totalPaid: Prisma.Decimal;
    }
  >();

  for (const b of bookings) {
    const key = b.service.id.toString();
    const cur = serviceMap.get(key) ?? {
      serviceId: key,
      serviceName: b.service.name,
      bookingsCount: 0,
      confirmedOrCompletedCount: 0,
      totalInvoiced: new Prisma.Decimal(0),
      totalPaid: new Prisma.Decimal(0),
    };
    cur.bookingsCount += 1;
    if (b.status === BookingStatus.CONFIRMED || b.status === BookingStatus.COMPLETED) {
      cur.confirmedOrCompletedCount += 1;
    }
    for (const inv of b.invoices) {
      cur.totalInvoiced = cur.totalInvoiced.plus(inv.totalAmount);
      cur.totalPaid = cur.totalPaid.plus(inv.amountPaid);
    }
    serviceMap.set(key, cur);
  }

  const services = Array.from(serviceMap.values())
    .map((s) => ({
      serviceId: s.serviceId,
      serviceName: s.serviceName,
      bookingsCount: s.bookingsCount,
      confirmedOrCompletedCount: s.confirmedOrCompletedCount,
      totalInvoiced: s.totalInvoiced.toFixed(2),
      totalPaid: s.totalPaid.toFixed(2),
    }))
    .sort((a, b) => b.bookingsCount - a.bookingsCount);

  return serializeData({
    dateRange: range,
    currencyCode: studio.currencyCode,
    services,
  });
}

export async function getCustomerHistoryReport(query: Partial<ReportFilterQuery>) {
  const range = resolveReportDateRange(query);
  const studio = await getStudioContext();

  const customers = await prisma.customerProfile.findMany({
    include: {
      user: { select: { id: true, fullName: true, phone: true, email: true, isActive: true } },
      bookings: {
        where:
          range.start && range.end
            ? { createdAt: { gte: range.start, lte: range.end } }
            : {},
        include: {
          invoices: {
            where: { status: { notIn: [InvoiceStatus.DRAFT, InvoiceStatus.VOID] } },
            select: { totalAmount: true, amountPaid: true, balanceDue: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
    orderBy: { id: 'desc' },
    take: 100,
  });

  const rows = customers.map((c) => {
    let totalInvoiced = new Prisma.Decimal(0);
    let totalPaid = new Prisma.Decimal(0);
    let outstandingBalance = new Prisma.Decimal(0);
    for (const b of c.bookings) {
      for (const inv of b.invoices) {
        totalInvoiced = totalInvoiced.plus(inv.totalAmount);
        totalPaid = totalPaid.plus(inv.amountPaid);
        outstandingBalance = outstandingBalance.plus(inv.balanceDue);
      }
    }
    return {
      customerId: c.id,
      userId: c.userId,
      fullName: c.user.fullName,
      phone: c.user.phone,
      email: c.user.email,
      telegramUsername: c.telegramUsername,
      telegramLink: buildTelegramLink(c.telegramUsername),
      isActive: c.user.isActive,
      bookingsCount: c.bookings.length,
      completedCount: c.bookings.filter((b) => b.status === BookingStatus.COMPLETED).length,
      totalInvoiced: totalInvoiced.toFixed(2),
      totalPaid: totalPaid.toFixed(2),
      outstandingBalance: outstandingBalance.toFixed(2),
      lastBookingNumber: c.bookings[0]?.bookingNumber ?? null,
    };
  });

  return serializeData({
    dateRange: range,
    currencyCode: studio.currencyCode,
    customers: rows,
  });
}

export async function getOverviewReport(query: Partial<ReportFilterQuery>) {
  const [financial, bookings, expenses, photographers, customers, deliveries, services] =
    await Promise.all([
      getFinancialReport({ ...query, page: 1, pageSize: 5 }),
      getBookingsReport({ ...query, page: 1, pageSize: 5 }),
      getExpensesReport({ ...query, page: 1, pageSize: 5 }),
      getPhotographersReport(query),
      getCustomersReport(query),
      getDeliveriesReport(query),
      getServicesPopularityReport(query),
    ]);

  return serializeData({
    dateRange: financial.dateRange,
    currencyCode: financial.currencyCode,
    financial: {
      summary: financial.summary,
      monthlyTrends: financial.monthlyTrends,
    },
    bookings: {
      summary: bookings.summary,
      byStatus: bookings.byStatus,
      standardVsCustom: bookings.standardVsCustom,
      monthlyTrends: bookings.monthlyTrends,
    },
    expenses: {
      summary: expenses.summary,
      byCategory: expenses.byCategory,
      byPaymentMethod: expenses.byPaymentMethod,
      monthlyTrends: expenses.monthlyTrends,
    },
    photographers: {
      summary: photographers.summary,
      photographers: photographers.photographers,
    },
    customers,
    deliveries: {
      summary: deliveries.summary,
      byChannel: deliveries.byChannel,
    },
    services: services.services,
  });
}

export async function exportReportCsv(query: CsvExportQuery): Promise<{
  filename: string;
  csv: string;
}> {
  const range = resolveReportDateRange(query);
  const stamp = range.fromDate && range.toDate ? `${range.fromDate}_to_${range.toDate}` : 'all-time';

  if (query.section === 'financial') {
    const fin = await getFinancialReport(query);
    const headers = [
      'Month',
      'Label',
      `Approved Revenue (${fin.currencyCode})`,
      `Active Expenses (${fin.currencyCode})`,
      `Net Cash Flow (${fin.currencyCode})`,
      `Invoiced Amount (${fin.currencyCode})`,
    ];
    const rows: Array<Array<unknown>> = fin.monthlyTrends.map((m: any) => [
      m.month,
      m.label,
      m.revenueDecimal,
      m.expensesDecimal,
      m.netCashFlowDecimal,
      m.invoiced.toFixed(2),
    ]);
    rows.push([]);
    rows.push([
      'SUMMARY',
      fin.dateRange.label,
      fin.summary.totalApprovedPayments,
      fin.summary.totalActiveExpenses,
      fin.summary.netCashFlow,
      fin.summary.totalInvoicedAmount,
    ]);
    return {
      filename: `deva-financial-report-${stamp}.csv`,
      csv: buildCsvDocument(headers, rows),
    };
  }

  if (query.section === 'bookings') {
    const bk = await getBookingsReport({ ...query, page: 1, pageSize: 100 });
    const headers = [
      'Booking Number',
      'Customer',
      'Service',
      'Package',
      'Type',
      'Status',
      'Requested Date',
      'Created At',
    ];
    const rows = bk.items.map((b: any) => [
      b.bookingNumber,
      b.customer?.user?.fullName ?? '',
      b.service?.name ?? '',
      b.package?.name ?? '',
      b.bookingType,
      b.status,
      String(b.requestedDate).slice(0, 10),
      String(b.createdAt).slice(0, 10),
    ]);
    return {
      filename: `deva-bookings-report-${stamp}.csv`,
      csv: buildCsvDocument(headers, rows),
    };
  }

  if (query.section === 'expenses') {
    const exp = await getExpensesReport({ ...query, page: 1, pageSize: 100 });
    const headers = [
      'Title',
      'Category',
      'Vendor',
      'Payment Method',
      'Reference Number',
      'Amount',
      'Currency',
      'Expense Date',
      'Status',
    ];
    const rows = exp.items.map((e: any) => [
      e.title,
      e.category,
      e.vendor ?? '',
      e.paymentMethod,
      e.referenceNumber ?? '',
      e.amount,
      e.currencyCode,
      String(e.expenseDate).slice(0, 10),
      e.status,
    ]);
    return {
      filename: `deva-expenses-report-${stamp}.csv`,
      csv: buildCsvDocument(headers, rows),
    };
  }

  if (query.section === 'deliveries') {
    const del = await getDeliveriesReport(query);
    const headers = [
      'Booking Number',
      'Customer',
      'Phone',
      'Telegram',
      'Channel',
      'Status',
      'Delivered At',
      'Confirmed At',
    ];
    const rows = del.items.map((d: any) => [
      d.booking?.bookingNumber ?? '',
      d.customer?.user?.fullName ?? '',
      d.customer?.user?.phone ?? '',
      d.customer?.telegramUsername ? `@${d.customer.telegramUsername}` : '',
      d.channel,
      d.status,
      d.deliveredAt ? String(d.deliveredAt).slice(0, 10) : '',
      d.customerConfirmedAt ? String(d.customerConfirmedAt).slice(0, 10) : '',
    ]);
    return {
      filename: `deva-deliveries-report-${stamp}.csv`,
      csv: buildCsvDocument(headers, rows),
    };
  }

  if (query.section === 'services') {
    const srv = await getServicesPopularityReport(query);
    const headers = [
      'Service',
      'Bookings',
      'Confirmed/Completed',
      `Invoiced (${srv.currencyCode})`,
      `Paid (${srv.currencyCode})`,
    ];
    const rows = srv.services.map((s: any) => [
      s.serviceName,
      s.bookingsCount,
      s.confirmedOrCompletedCount,
      s.totalInvoiced,
      s.totalPaid,
    ]);
    return {
      filename: `deva-services-report-${stamp}.csv`,
      csv: buildCsvDocument(headers, rows),
    };
  }

  if (query.section === 'customer-history') {
    const hist = await getCustomerHistoryReport(query);
    const headers = [
      'Customer',
      'Phone',
      'Telegram',
      'Bookings',
      'Completed',
      `Invoiced (${hist.currencyCode})`,
      `Paid (${hist.currencyCode})`,
      `Outstanding (${hist.currencyCode})`,
    ];
    const rows = hist.customers.map((c: any) => [
      c.fullName,
      c.phone ?? '',
      c.telegramUsername ? `@${c.telegramUsername}` : '',
      c.bookingsCount,
      c.completedCount,
      c.totalInvoiced,
      c.totalPaid,
      c.outstandingBalance,
    ]);
    return {
      filename: `deva-customer-history-${stamp}.csv`,
      csv: buildCsvDocument(headers, rows),
    };
  }

  // photographers (historical)
  const ph = await getPhotographersReport(query);
  const headers = [
    'Photographer',
    'Specialization',
    'Active Account',
    'Assigned Jobs',
    'Completed Jobs',
    'Active Jobs',
    'Jobs Requiring Revisions',
    'Completion Rate (%)',
  ];
  const rows = ph.photographers.map((p: any) => [
    p.fullName,
    p.specialization ?? '',
    p.isActive ? 'Yes' : 'No',
    p.assignedJobs,
    p.completedJobs,
    p.activeJobs,
    p.jobsRequiringRevisions,
    p.completionRate,
  ]);
  return {
    filename: `deva-photographers-report-${stamp}.csv`,
    csv: buildCsvDocument(headers, rows),
  };
}

export async function exportReportPdf(query: Partial<ReportFilterQuery>): Promise<{
  filename: string;
  buffer: Buffer;
}> {
  const studio = await getStudioContext();
  const overview = await getOverviewReport(query);
  const stamp =
    overview.dateRange.fromDate && overview.dateRange.toDate
      ? `${overview.dateRange.fromDate}_to_${overview.dateRange.toDate}`
      : 'all-time';
  const cur = overview.currencyCode;

  const sections = [
    {
      heading: '1. Financial Summary (Approved Revenue & Active Expenses)',
      lines: [
        `Total Approved Customer Payments: ${cur} ${overview.financial.summary.totalApprovedPayments} (${overview.financial.summary.approvedPaymentsCount} payments)`,
        `Total Active Studio Expenses: ${cur} ${overview.financial.summary.totalActiveExpenses} (${overview.financial.summary.activeExpensesCount} active entries)`,
        `Net Cash Flow (Approved Payments - Active Expenses): ${cur} ${overview.financial.summary.netCashFlow}`,
        `Total Invoiced Amount (Non-Draft/Non-Void): ${cur} ${overview.financial.summary.totalInvoicedAmount} (${overview.financial.summary.invoicesCount} invoices)`,
        `Outstanding Invoice Balances: ${cur} ${overview.financial.summary.outstandingBalance}`,
        `Partially Paid Invoices: ${overview.financial.summary.partiallyPaidInvoicesCount} | Partial Installments: ${overview.financial.summary.partialPaymentsCount} | Fully Paid Invoices: ${overview.financial.summary.fullyPaidInvoicesCount}`,
        `Excluded Pending/Unverified Claims: ${overview.financial.summary.unverifiedPendingCount} (${cur} ${overview.financial.summary.unverifiedPendingAmount})`,
      ],
    },
    {
      heading: '2. Booking Analytics',
      lines: [
        `Total Bookings: ${overview.bookings.summary.totalBookings} | Standard: ${overview.bookings.summary.standardCount} | Custom: ${overview.bookings.summary.customCount}`,
        `Approved Pipeline: ${overview.bookings.summary.approvedCount} | Completed: ${overview.bookings.summary.completedCount} | Rejected: ${overview.bookings.summary.rejectedCount} | Cancelled: ${overview.bookings.summary.cancelledCount}`,
      ],
    },
    {
      heading: '3. Expense Categories Breakdown (VOIDED Excluded)',
      lines:
        overview.expenses.byCategory.length > 0
          ? overview.expenses.byCategory.map(
              (c: any) => `${c.category}: ${cur} ${c.totalAmountDecimal} (${c.count} items)`
            )
          : ['No active expenses recorded in this period.'],
    },
    {
      heading: '4. Photographer Performance',
      lines:
        overview.photographers.photographers.length > 0
          ? overview.photographers.photographers.map(
              (p: any) =>
                `${p.fullName}: Assigned ${p.assignedJobs}, Completed ${p.completedJobs}, Active ${p.activeJobs}, Revisions ${p.jobsRequiringRevisions}, Rate ${p.completionRate}%`
            )
          : ['No photographer records available.'],
    },
    {
      heading: '5. Customer & Feedback Metrics (Hidden Feedback Excluded)',
      lines: [
        `Total Registered Customers: ${overview.customers.summary.totalRegisteredCustomers} | New in Range: ${overview.customers.summary.newCustomersInRange}`,
        `Completed Booking Customers: ${overview.customers.summary.customersWithCompletedBookings} | Repeat Customers (2+ Bookings): ${overview.customers.summary.repeatCustomers}`,
        `Feedback Average Rating: ${overview.customers.feedback.averageRating ?? 'N/A'} / 5.00 (${overview.customers.feedback.visibleCount} visible, ${overview.customers.feedback.hiddenCount} hidden)`,
      ],
    },
  ];

  const buffer = buildSummaryPdfBuffer({
    studioName: studio.studioName,
    title: 'Executive Studio Reports & Analytics Summary',
    subtitle: `Period: ${overview.dateRange.label} | Timezone: ${overview.dateRange.timezone}`,
    generatedAtIso: new Date().toISOString(),
    sections,
  });

  return {
    filename: `deva-studio-report-${stamp}.pdf`,
    buffer,
  };
}
