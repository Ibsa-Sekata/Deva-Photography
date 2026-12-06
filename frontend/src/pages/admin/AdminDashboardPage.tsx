import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  CalendarDays,
  Camera,
  CheckCircle2,
  Images,
  Landmark,
  Loader2,
  Package,
  PieChart,
  Receipt,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  Zap,
} from 'lucide-react';
import StarRating from '../../components/common/StarRating';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { notifyNavigationLoadError } from '../../services/api';
import { fetchAdminOverviewData } from '../../services/dashboard.service';
import type {
  BookingSummary,
  ExpenseStats,
  FeedbackStats,
  PaymentSummary,
  PhotographyJobSummary,
  ServiceItem,
  StudioBankAccount,
  StudioSettings,
} from '../../types';

interface AdminOverviewState {
  totalUsers: number;
  totalCustomers: number;
  services: ServiceItem[];
  bookings: BookingSummary[];
  totalBookings: number;
  pendingPayments: PaymentSummary[];
  totalPendingPayments: number;
  jobs: PhotographyJobSummary[];
  settings: StudioSettings | null;
  bankAccounts: StudioBankAccount[];
  feedbackStats: FeedbackStats | null;
  expenseStats: ExpenseStats | null;
}

const CARD_CLASS =
  'rounded-xl border border-slate-200/80 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)]';

const QUICK_NAV_ITEMS = [
  { label: 'Users', to: '/admin/users', icon: Users },
  { label: 'Services', to: '/admin/services', icon: Sparkles },
  { label: 'Packages', to: '/admin/packages', icon: Package },
  { label: 'Bookings', to: '/admin/bookings', icon: CalendarDays },
  { label: 'Payments', to: '/admin/payments', icon: Receipt },
  { label: 'Jobs', to: '/admin/jobs', icon: Camera },
  { label: 'Galleries', to: '/admin/galleries', icon: Images },
  { label: 'Reports', to: '/admin/reports', icon: BarChart3 },
  { label: 'Settings', to: '/admin/settings', icon: Settings },
];

function KpiSparkAccent({ color = '#D4962A' }: { color?: string }) {
  return (
    <svg
      viewBox="0 0 64 24"
      fill="none"
      aria-hidden="true"
      className="h-5 w-14 shrink-0 opacity-60"
    >
      <path
        d="M2 20 C 12 20, 14 13, 22 14 C 30 15, 34 7, 42 11 C 50 15, 54 5, 62 4"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminOverviewState | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchAdminOverviewData()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) notifyNavigationLoadError(err, 'Failed to load admin overview.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const activeJobsCount =
    data?.jobs.filter((j) => j.status !== 'COMPLETED' && j.status !== 'CANCELLED').length ?? 0;
  const activeServicesCount = data?.services.filter((s) => s.isActive).length ?? 0;

  const expenseCurrency = data?.expenseStats?.currencyCode ?? data?.settings?.currencyCode ?? 'ETB';
  const totalActiveExpenses = Number(data?.expenseStats?.totalActiveAmount ?? 0);
  const currentMonthExpenses = Number(data?.expenseStats?.currentMonthAmount ?? 0);
  const expenseRatio =
    totalActiveExpenses > 0
      ? Math.min(100, Math.round((currentMonthExpenses / totalActiveExpenses) * 100))
      : 0;
  const ringCircumference = 2 * Math.PI * 18;
  const ringOffset = ringCircumference * (1 - expenseRatio / 100);

  return (
    <DashboardLayout>
      <div className="space-y-3">
        {/* Compact Dashboard Heading */}
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 leading-tight">
            Dashboard
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">Studio overview</p>
        </div>

        {loading ? (
          <div className={`${CARD_CLASS} flex items-center justify-center p-12 text-sm text-slate-500`}>
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading live studio metrics…
          </div>
        ) : (
          <>
            {/* 6 Compact KPI Cards in One Horizontal Desktop Row */}
            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
              {/* 1. Total Bookings */}
              <div className={`${CARD_CLASS} flex flex-col justify-between px-3.5 py-3 transition hover:border-brand-300/80`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand-200/70 bg-brand-50 text-brand-600">
                    <CalendarDays className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                    Total Bookings
                  </span>
                </div>
                <div className="mt-2 flex items-end justify-between gap-2">
                  <span className="text-2xl font-bold tracking-tight text-slate-900 leading-none">
                    {data?.totalBookings ?? 0}
                  </span>
                  <KpiSparkAccent />
                </div>
                <p className="mt-1.5 truncate text-[10px] font-medium text-slate-500">
                  {data?.bookings.length ?? 0} recent requests
                </p>
              </div>

              {/* 2. Active Services */}
              <div className={`${CARD_CLASS} flex flex-col justify-between px-3.5 py-3 transition hover:border-brand-300/80`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand-200/70 bg-brand-50 text-brand-600">
                    <Sparkles className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                    Active Services
                  </span>
                </div>
                <div className="mt-2 flex items-end justify-between gap-2">
                  <span className="text-2xl font-bold tracking-tight text-slate-900 leading-none">
                    {activeServicesCount}
                  </span>
                  <KpiSparkAccent />
                </div>
                <Link
                  to="/admin/services"
                  className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-medium text-slate-600 hover:text-brand-600 transition"
                >
                  View Services
                  <ArrowRight className="h-2.5 w-2.5" />
                </Link>
              </div>

              {/* 3. User Accounts */}
              <div className={`${CARD_CLASS} flex flex-col justify-between px-3.5 py-3 transition hover:border-brand-300/80`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand-200/70 bg-brand-50 text-brand-600">
                    <Users className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                    User Accounts
                  </span>
                </div>
                <div className="mt-2 flex items-end justify-between gap-2">
                  <span className="text-2xl font-bold tracking-tight text-slate-900 leading-none">
                    {data?.totalUsers ?? 0}
                  </span>
                  <KpiSparkAccent />
                </div>
                <p className="mt-1.5 truncate text-[10px] text-slate-500">
                  Admin, Photographers &amp; Customers
                </p>
              </div>

              {/* 4. Pending Receipt Reviews */}
              <div className={`${CARD_CLASS} flex flex-col justify-between px-3.5 py-3 transition hover:border-brand-300/80`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-200/70 bg-emerald-50 text-emerald-600">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                    Pending Receipt Reviews
                  </span>
                </div>
                <div className="mt-2 flex items-end justify-between gap-2">
                  <span className="text-2xl font-bold tracking-tight text-slate-900 leading-none">
                    {data?.totalPendingPayments ?? 0}
                  </span>
                  <KpiSparkAccent />
                </div>
                <p className="mt-1.5 truncate text-[10px] text-slate-500">
                  Awaiting manual bank verification
                </p>
              </div>

              {/* 5. Active Jobs */}
              <div className={`${CARD_CLASS} flex flex-col justify-between px-3.5 py-3 transition hover:border-brand-300/80`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand-200/70 bg-brand-50 text-brand-600">
                    <Briefcase className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                    Active Jobs
                  </span>
                </div>
                <div className="mt-2 flex items-end justify-between gap-2">
                  <span className="text-2xl font-bold tracking-tight text-slate-900 leading-none">
                    {activeJobsCount}
                  </span>
                  <KpiSparkAccent />
                </div>
                <p className="mt-1.5 truncate text-[10px] text-slate-500">
                  {data?.jobs.length ?? 0} total jobs
                </p>
              </div>

              {/* 6. Total Customers */}
              <div className={`${CARD_CLASS} flex flex-col justify-between px-3.5 py-3 transition hover:border-brand-300/80`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand-200/70 bg-brand-50 text-brand-600">
                    <Users className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                    Total Customers
                  </span>
                </div>
                <div className="mt-2 flex items-end justify-between gap-2">
                  <span className="text-2xl font-bold tracking-tight text-slate-900 leading-none">
                    {data?.totalCustomers ?? 0}
                  </span>
                  <KpiSparkAccent />
                </div>
                <p className="mt-1.5 truncate text-[10px] text-slate-500">
                  Registered customers
                </p>
              </div>
            </section>

            {/* Middle 3 Equal-Width Panels */}
            <section className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              {/* LEFT: Recent Bookings */}
              <div className={`${CARD_CLASS} flex flex-col p-3.5`}>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand-200/70 bg-brand-50 text-brand-600">
                      <CalendarDays className="h-3.5 w-3.5" />
                    </span>
                    <h2 className="truncate text-sm font-bold text-slate-900">
                      Recent Bookings
                    </h2>
                  </div>
                  <Link
                    to="/admin/bookings"
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 transition"
                  >
                    View All
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                {!data || data.bookings.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center">
                    <CalendarDays className="h-6 w-6 text-slate-300" />
                    <p className="mt-1.5 text-xs font-semibold text-slate-700">
                      No bookings yet
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Requests will appear here once submitted.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.bookings.slice(0, 3).map((booking) => (
                      <div
                        key={booking.id}
                        className="flex items-center justify-between gap-2.5 py-2 first:pt-0.5 last:pb-0.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand-200/60 bg-brand-50/80 text-brand-600">
                            <Camera className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-900">
                              {booking.bookingNumber}
                            </p>
                            <p className="truncate text-[11px] text-slate-500">
                              {booking.customer?.user?.fullName ?? 'Customer'} •{' '}
                              {new Date(booking.requestedDate).toLocaleDateString()}
                            </p>
                            <p className="truncate text-[11px] text-slate-600">
                              {booking.service?.name ?? 'Photography Service'}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0">
                          <StatusBadge status={booking.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* CENTER: Studio Policies */}
              <div className={`${CARD_CLASS} flex flex-col p-3.5`}>
                <div className="mb-2.5 flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand-200/70 bg-brand-50 text-brand-600">
                    <ShieldCheck className="h-3.5 w-3.5" />
                  </span>
                  <h2 className="text-sm font-bold text-slate-900">Studio Policies</h2>
                </div>

                <dl className="divide-y divide-slate-100 text-xs">
                  <div className="flex items-center justify-between py-1.5">
                    <dt className="text-slate-600">Currency</dt>
                    <dd className="font-semibold text-slate-900">
                      {data?.settings?.currencyCode ?? 'ETB'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <dt className="text-slate-600">Required Deposit</dt>
                    <dd className="font-semibold text-slate-900">
                      {data?.settings?.depositPercentage ?? 30}%
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <dt className="text-slate-600">Revision Rounds</dt>
                    <dd className="font-semibold text-slate-900">
                      {data?.settings?.includedRevisionRounds ?? 2} included
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <dt className="text-slate-600">Max Receipt Size</dt>
                    <dd className="font-semibold text-slate-900">
                      {data?.settings?.maxReceiptSizeMb ?? 10} MB
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <dt className="text-slate-600">Review Target</dt>
                    <dd className="font-semibold text-slate-900">
                      {data?.settings?.paymentReviewTargetHours ?? 24}h
                    </dd>
                  </div>
                </dl>
              </div>

              {/* RIGHT: Studio Bank Accounts */}
              <div className={`${CARD_CLASS} flex flex-col p-3.5`}>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand-200/70 bg-brand-50 text-brand-600">
                      <Landmark className="h-3.5 w-3.5" />
                    </span>
                    <h2 className="truncate text-sm font-bold text-slate-900">
                      Studio Bank Accounts ({data?.bankAccounts.length ?? 0})
                    </h2>
                  </div>
                  <Link
                    to="/admin/bank-accounts"
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 transition"
                  >
                    View All
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                {!data || data.bankAccounts.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center">
                    <Landmark className="h-6 w-6 text-slate-300" />
                    <p className="mt-1.5 text-xs font-semibold text-slate-700">
                      No bank accounts configured
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Add one so customers see transfer instructions.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.bankAccounts.slice(0, 2).map((acc) => (
                      <div
                        key={acc.id}
                        className="flex items-center justify-between gap-2.5 py-2.5 first:pt-1 last:pb-1"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand-200/60 bg-brand-50/80 text-brand-600">
                            <Landmark className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-900">
                              {acc.bankName}
                            </p>
                            <p className="truncate text-[11px] text-slate-500">
                              {acc.accountNumber}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0">
                          <StatusBadge status={acc.isActive ? 'ACTIVE' : 'INACTIVE'} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Lower 2 Compact Panels */}
            <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {/* LEFT: Customer Feedback Summary */}
              <div className={`${CARD_CLASS} flex flex-col justify-between p-3.5`}>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand-200/70 bg-brand-50 text-brand-600">
                      <Star className="h-3.5 w-3.5 fill-brand-500 text-brand-500" />
                    </span>
                    <h2 className="truncate text-sm font-bold text-slate-900">
                      Customer Feedback Summary
                    </h2>
                  </div>
                  <Link
                    to="/admin/feedback"
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 transition"
                  >
                    Manage Feedback
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                {data?.feedbackStats && data.feedbackStats.totalCount > 0 ? (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
                      <p className="text-[10px] font-medium text-slate-500">Average Rating</p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="text-base font-bold text-slate-900">
                          {data.feedbackStats.averageRating !== null
                            ? data.feedbackStats.averageRating.toFixed(2)
                            : '—'}
                        </span>
                        {data.feedbackStats.averageRating !== null && (
                          <StarRating
                            value={Math.round(data.feedbackStats.averageRating)}
                            readOnly
                            size="sm"
                          />
                        )}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
                      <p className="text-[10px] font-medium text-slate-500">Visible Reviews</p>
                      <p className="mt-1 text-base font-bold text-slate-900">
                        {data.feedbackStats.visibleCount}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
                      <p className="text-[10px] font-medium text-slate-500">Pending Review</p>
                      <p className="mt-1 text-base font-bold text-brand-600">
                        {data.feedbackStats.pendingReviewCount}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
                      <p className="text-[10px] font-medium text-slate-500">Total Reviews</p>
                      <p className="mt-1 text-base font-bold text-slate-800">
                        {data.feedbackStats.totalCount}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-1 items-center justify-center gap-4 py-2 text-left sm:justify-start sm:px-3">
                    <Star className="h-9 w-9 shrink-0 text-slate-300" strokeWidth={1.5} />
                    <div>
                      <p className="text-xs font-semibold text-slate-800">
                        No customer feedback submitted yet.
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Reviews will appear here once customers rate completed bookings.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT: Studio Expenses Overview */}
              <div className={`${CARD_CLASS} flex flex-col justify-between p-3.5`}>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand-200/70 bg-brand-50 text-brand-600">
                      <PieChart className="h-3.5 w-3.5" />
                    </span>
                    <h2 className="truncate text-sm font-bold text-slate-900">
                      Studio Expenses Overview
                    </h2>
                  </div>
                  <Link
                    to="/admin/expenses"
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 transition"
                  >
                    Manage Expenses
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                {data?.expenseStats ? (
                  <div className="grid grid-cols-3 items-center gap-3">
                    <div>
                      <p className="text-lg font-bold tracking-tight text-slate-900 leading-tight">
                        {expenseCurrency} {totalActiveExpenses.toLocaleString()}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Total Active Expenses
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {data.expenseStats.totalActiveCount} active entries
                      </p>
                    </div>

                    <div>
                      <p className="text-lg font-bold tracking-tight text-slate-900 leading-tight">
                        {expenseCurrency} {currentMonthExpenses.toLocaleString()}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">Current Month</p>
                      {data.expenseStats.categoryBreakdown.length > 0 && (
                        <p className="truncate text-[10px] text-slate-400">
                          Top: {data.expenseStats.categoryBreakdown[0].category}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-center justify-center text-center">
                      <div className="relative flex h-11 w-11 items-center justify-center">
                        <svg viewBox="0 0 44 44" className="h-11 w-11 -rotate-90">
                          <circle
                            cx="22"
                            cy="22"
                            r="18"
                            fill="none"
                            stroke="#F5EAD3"
                            strokeWidth="6"
                          />
                          {expenseRatio > 0 && (
                            <circle
                              cx="22"
                              cy="22"
                              r="18"
                              fill="none"
                              stroke="#D4962A"
                              strokeWidth="6"
                              strokeDasharray={ringCircumference}
                              strokeDashoffset={ringOffset}
                              strokeLinecap="round"
                            />
                          )}
                        </svg>
                      </div>
                      <p className="mt-1 text-[10px] text-slate-500">
                        {data.expenseStats.currentMonthCount} entries this month
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="py-2 text-xs text-slate-500">No expense data available.</p>
                )}
              </div>
            </section>

            {/* Bottom Compact Quick Navigation */}
            <section className={`${CARD_CLASS} flex flex-wrap items-center gap-2 px-3.5 py-2.5`}>
              <span className="inline-flex items-center gap-1.5 pr-1 text-xs font-bold text-slate-800 shrink-0">
                <Zap className="h-3.5 w-3.5 text-brand-500" />
                Quick Navigation
              </span>
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {QUICK_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50/70 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-brand-300 hover:bg-brand-50/60 hover:text-slate-900"
                    >
                      <Icon className="h-3.5 w-3.5 text-brand-600 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
