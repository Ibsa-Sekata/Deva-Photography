import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Building2,
  CalendarDays,
  Camera,
  Clock,
  Loader2,
  Receipt,
  Settings,
  Star,
  Users,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import StarRating from '../../components/common/StarRating';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage } from '../../services/api';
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

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<AdminOverviewState | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchAdminOverviewData()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) toast.error(getApiErrorMessage(err, 'Failed to load admin overview.'));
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

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Hero Banner inspired by Deva Studio reference */}
        <section className="relative overflow-hidden rounded-2xl bg-studio-charcoal text-white shadow-card">
          <img
            src="/images/hero-studio.jpg"
            alt="Deva Photography Studio"
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-studio-charcoal via-studio-charcoal/85 to-transparent" />

          <div className="relative flex flex-col justify-between gap-6 p-6 sm:p-8 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-300">
                Studio Control Center
              </p>
              <h1 className="mt-1.5 font-serif text-2xl font-bold sm:text-3xl">
                Welcome back, {user?.fullName}!
              </h1>
              <p className="mt-2 text-sm text-slate-300">
                Manage bookings, verify manual bank-transfer receipts, assign
                photographers, and oversee studio operations from one place.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link to="/admin/bookings" className="studio-btn-gold">
                  Review Bookings
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/admin/payments"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition"
                >
                  Verify Receipts
                </Link>
              </div>
            </div>
          </div>
        </section>

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading live studio metrics…
          </div>
        ) : (
          <>
            {/* Live KPI Cards */}
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                title="Total Bookings"
                value={data?.totalBookings ?? 0}
                subtitle={`${activeServicesCount} active services`}
                icon={CalendarDays}
                accent="gold"
              />
              <StatCard
                title="User Accounts"
                value={data?.totalUsers ?? 0}
                subtitle="Admin, Photographers & Customers"
                icon={Users}
                accent="navy"
              />
              <StatCard
                title="Pending Receipt Reviews"
                value={data?.totalPendingPayments ?? 0}
                subtitle="Awaiting manual bank verification"
                icon={Receipt}
                accent="emerald"
              />
              <StatCard
                title="Active Jobs"
                value={activeJobsCount}
                subtitle={`${data?.jobs.length ?? 0} total photography jobs`}
                icon={Briefcase}
                accent="purple"
              />
            </section>

            {/* Main 2-column live summary */}
            <section className="grid gap-6 lg:grid-cols-12">
              {/* Recent Bookings */}
              <div className="studio-card p-6 lg:col-span-7">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="font-serif text-lg font-bold text-studio-navy">
                      Recent Bookings
                    </h2>
                    <p className="text-xs text-slate-500">
                      Live booking requests from PostgreSQL
                    </p>
                  </div>
                </div>

                {!data || data.bookings.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
                    <CalendarDays className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-semibold text-slate-700">
                      No bookings yet
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Customer booking requests will appear here once submitted.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.bookings.map((booking) => (
                      <div
                        key={booking.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-studio-navy">
                            {booking.bookingNumber} ·{' '}
                            <span className="font-normal text-slate-600">
                              {booking.service?.name ?? 'Photography Service'}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500">
                            {booking.customer?.user?.fullName ?? 'Customer'} ·{' '}
                            {new Date(booking.requestedDate).toLocaleDateString()}
                          </p>
                        </div>
                        <StatusBadge status={booking.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Studio Policy & Bank Accounts Card */}
              <div className="studio-card p-6 lg:col-span-5 space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Settings className="h-5 w-5 text-brand-500" />
                    <h2 className="font-serif text-lg font-bold text-studio-navy">
                      Studio Policies
                    </h2>
                  </div>
                  <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                    {data?.settings?.currencyCode ?? 'ETB'}
                  </span>
                </div>

                {data?.settings ? (
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-xl bg-slate-50 p-3">
                      <dt className="text-xs text-slate-500">Required Deposit</dt>
                      <dd className="mt-0.5 font-bold text-studio-navy">
                        {data.settings.depositPercentage}%
                      </dd>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <dt className="text-xs text-slate-500">Revision Rounds</dt>
                      <dd className="mt-0.5 font-bold text-studio-navy">
                        {data.settings.includedRevisionRounds} included
                      </dd>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <dt className="text-xs text-slate-500">Max Receipt Size</dt>
                      <dd className="mt-0.5 font-bold text-studio-navy">
                        {data.settings.maxReceiptSizeMb} MB
                      </dd>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <dt className="text-xs text-slate-500">Review Target</dt>
                      <dd className="mt-0.5 flex items-center gap-1 font-bold text-studio-navy">
                        <Clock className="h-3.5 w-3.5 text-brand-500" />
                        {data.settings.paymentReviewTargetHours}h
                      </dd>
                    </div>
                  </dl>
                ) : null}

                <div className="border-t border-slate-100 pt-4">
                  <div className="flex items-center justify-between mb-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <Building2 className="h-4 w-4 text-brand-500" />
                      Studio Bank Accounts ({data?.bankAccounts.length ?? 0})
                    </p>
                  </div>
                  {!data || data.bankAccounts.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No studio bank accounts configured yet. Add one in the next stage
                      so customers see transfer instructions.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {data.bankAccounts.slice(0, 2).map((acc) => (
                        <div
                          key={acc.id}
                          className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-studio-navy">{acc.bankName}</p>
                            <p className="text-slate-500">{acc.accountNumber}</p>
                          </div>
                          <StatusBadge status={acc.isActive ? 'ACTIVE' : 'INACTIVE'} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Customer Feedback Live Summary */}
            <section className="studio-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-2.5">
                  <Star className="h-5 w-5 text-amber-500" />
                  <div>
                    <h2 className="font-serif text-lg font-bold text-studio-navy">
                      Customer Feedback Summary
                    </h2>
                    <p className="text-xs text-slate-500">
                      Live ratings and review metrics from PostgreSQL
                    </p>
                  </div>
                </div>
                <Link to="/admin/feedback" className="studio-btn-outline text-xs">
                  Manage Feedback
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {data?.feedbackStats && data.feedbackStats.totalCount > 0 ? (
                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 p-4 space-y-1">
                    <p className="text-xs text-slate-500">Average Visible Rating</p>
                    <div className="flex items-center gap-2">
                      <span className="font-serif text-2xl font-bold text-studio-navy">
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
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Visible Reviews</p>
                    <p className="mt-1 font-serif text-2xl font-bold text-studio-navy">
                      {data.feedbackStats.visibleCount}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Pending Admin Review</p>
                    <p className="mt-1 font-serif text-2xl font-bold text-brand-600">
                      {data.feedbackStats.pendingReviewCount}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Moderated / Hidden</p>
                    <p className="mt-1 font-serif text-2xl font-bold text-amber-700">
                      {data.feedbackStats.hiddenCount}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  No customer feedback submitted yet. Reviews will appear here once customers rate completed bookings.
                </p>
              )}
            </section>

            {/* Studio Expenses Live Summary */}
            <section className="studio-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <Wallet className="h-5 w-5 text-brand-500" />
                  <div>
                    <h2 className="font-serif text-lg font-bold text-studio-navy">
                      Studio Expenses Overview
                    </h2>
                    <p className="text-xs text-slate-500">
                      Live operational spending totals, categories, and recent entries
                    </p>
                  </div>
                </div>
                <Link to="/admin/expenses" className="studio-btn-outline text-xs">
                  Manage Expenses
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {data?.expenseStats ? (
                <div className="grid gap-6 lg:grid-cols-12">
                  <div className="grid gap-3 sm:grid-cols-2 lg:col-span-4">
                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-xs text-slate-500">Total Active Expenses</p>
                      <p className="mt-1 font-serif text-xl font-bold text-studio-navy">
                        {data.expenseStats.currencyCode}{' '}
                        {Number(data.expenseStats.totalActiveAmount).toLocaleString()}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {data.expenseStats.totalActiveCount} active entries
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-xs text-slate-500">Current Month</p>
                      <p className="mt-1 font-serif text-xl font-bold text-brand-600">
                        {data.expenseStats.currencyCode}{' '}
                        {Number(data.expenseStats.currentMonthAmount).toLocaleString()}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {data.expenseStats.currentMonthCount} entries this month
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 lg:col-span-4 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Category Breakdown
                    </p>
                    {data.expenseStats.categoryBreakdown.length === 0 ? (
                      <p className="text-xs text-slate-400">No active expenses yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {data.expenseStats.categoryBreakdown.slice(0, 4).map((cat) => (
                          <div
                            key={cat.category}
                            className="flex items-center justify-between text-xs"
                          >
                            <span className="truncate text-slate-600 pr-2">
                              {cat.category}
                            </span>
                            <span className="font-semibold text-studio-navy shrink-0">
                              {data.expenseStats!.currencyCode}{' '}
                              {Number(cat.totalAmount).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 lg:col-span-4 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Recent Expenses
                    </p>
                    {data.expenseStats.recentExpenses.length === 0 ? (
                      <p className="text-xs text-slate-400">No recent expenses recorded.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {data.expenseStats.recentExpenses.slice(0, 4).map((exp) => (
                          <div
                            key={exp.id}
                            className="flex items-center justify-between text-xs gap-2"
                          >
                            <span className="truncate font-medium text-studio-navy">
                              {exp.title}
                            </span>
                            <span className="text-slate-600 shrink-0">
                              {exp.currencyCode} {Number(exp.amount).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">No expense data available.</p>
              )}
            </section>

            {/* Bottom Studio Camera Banner */}
            <section className="relative overflow-hidden rounded-2xl bg-studio-navy text-white shadow-card">
              <img
                src="/images/camera-accent.jpg"
                alt="Deva Studio Equipment"
                className="absolute inset-0 h-full w-full object-cover opacity-55"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-studio-navy via-studio-navy/85 to-transparent" />
              <div className="relative flex flex-wrap items-center justify-between gap-4 p-6 sm:px-8">
                <div>
                  <p className="font-serif text-lg font-bold">
                    Deva Photography — Studio Quick Navigation
                  </p>
                  <p className="mt-1 text-xs text-slate-300">
                    Jump directly to Users, Services, Packages, Bookings, Manual Payment
                    Verification, Jobs, Galleries, or Studio Settings.
                  </p>
                </div>
                <Link to="/admin/services" className="studio-btn-gold text-xs">
                  <Camera className="h-4 w-4" />
                  Manage {data?.services.length ?? 0} Services
                </Link>
              </div>
            </section>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
