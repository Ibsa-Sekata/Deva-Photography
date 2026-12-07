import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Landmark,
  Loader2,
  Package,
  Receipt,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import StarRating from '../../components/common/StarRating';
import StatusBadge from '../../components/common/StatusBadge';
import TelegramContactBadge from '../../components/common/TelegramContactBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { notifyNavigationLoadError } from '../../services/api';
import { fetchAdminOverviewData } from '../../services/dashboard.service';
import type {
  BookingSummary,
  ExpenseStats,
  ExternalDelivery,
  FeedbackStats,
  OverviewReportData,
  PaymentSummary,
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
  recentDeliveries: ExternalDelivery[];
  todayAppointments: BookingSummary[];
  overview: OverviewReportData | null;
  settings: StudioSettings | null;
  bankAccounts: StudioBankAccount[];
  feedbackStats: FeedbackStats | null;
  expenseStats: ExpenseStats | null;
}

const CARD_CLASS =
  'rounded-xl border border-slate-200/80 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)]';

const QUICK_NAV_ITEMS = [
  { label: 'Calendar', to: '/admin/appointments', icon: CalendarClock },
  { label: 'Bookings', to: '/admin/bookings', icon: CalendarDays },
  { label: 'Customers', to: '/admin/customers', icon: Users },
  { label: 'Statements', to: '/admin/statements', icon: FileSpreadsheet },
  { label: 'Invoices', to: '/admin/invoices', icon: Sparkles },
  { label: 'Payments', to: '/admin/payments', icon: Receipt },
  { label: 'Deliveries', to: '/admin/deliveries', icon: Send },
  { label: 'Services', to: '/admin/services', icon: Package },
  { label: 'Reports', to: '/admin/reports', icon: BarChart3 },
  { label: 'Settings', to: '/admin/settings', icon: Settings },
];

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

  const currency = data?.overview?.currencyCode ?? data?.settings?.currencyCode ?? 'ETB';
  const fin = data?.overview?.financial.summary;
  const totalRevenue = Number(fin?.totalApprovedPayments ?? 0);
  const totalActiveExpenses = Number(
    fin?.totalActiveExpenses ?? data?.expenseStats?.totalActiveAmount ?? 0
  );
  const netCashFlow = Number(fin?.netCashFlow ?? totalRevenue - totalActiveExpenses);
  const outstandingBalance = Number(fin?.outstandingBalance ?? 0);

  const byStatusMap = new Map(
    (data?.overview?.bookings.byStatus ?? []).map((item) => [item.status, item.count])
  );
  const pendingApprovalCount = byStatusMap.get('PENDING_APPROVAL') ?? 0;
  const confirmedBookingsCount = byStatusMap.get('CONFIRMED') ?? 0;

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 leading-tight">
              Studio Executive Overview
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Bookings, appointments calendar, Telegram deliveries, and financial health
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/admin/appointments" className="studio-btn-outline text-xs py-1.5 px-3">
              <CalendarClock className="h-3.5 w-3.5" />
              View Calendar
            </Link>
            <Link to="/admin/deliveries" className="studio-btn-gold text-xs py-1.5 px-3">
              <Send className="h-3.5 w-3.5" />
              Manage Deliveries
            </Link>
          </div>
        </div>

        {loading ? (
          <div className={`${CARD_CLASS} flex items-center justify-center p-12 text-sm text-slate-500`}>
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading live studio metrics…
          </div>
        ) : (
          <>
            {/* Top 6 KPI Cards */}
            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
              <div className={`${CARD_CLASS} flex flex-col justify-between px-3.5 py-3`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand-200/70 bg-brand-50 text-brand-600">
                    <CalendarDays className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700">Total Bookings</span>
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900">{data?.totalBookings ?? 0}</p>
                <p className="mt-1 text-[10px] text-slate-500">
                  {pendingApprovalCount} pending · {confirmedBookingsCount} confirmed
                </p>
              </div>

              <div className={`${CARD_CLASS} flex flex-col justify-between px-3.5 py-3`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-200/70 bg-amber-50 text-amber-600">
                    <Clock className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700">Today&apos;s Sessions</span>
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {data?.todayAppointments.length ?? 0}
                </p>
                <Link
                  to="/admin/appointments"
                  className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-brand-600 hover:underline"
                >
                  Open Calendar <ArrowRight className="h-2.5 w-2.5" />
                </Link>
              </div>

              <div className={`${CARD_CLASS} flex flex-col justify-between px-3.5 py-3`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-sky-200/70 bg-sky-50 text-sky-600">
                    <Users className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700">Total Customers</span>
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900">{data?.totalCustomers ?? 0}</p>
                <Link
                  to="/admin/customers"
                  className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-brand-600 hover:underline"
                >
                  Customer Directory <ArrowRight className="h-2.5 w-2.5" />
                </Link>
              </div>

              <div className={`${CARD_CLASS} flex flex-col justify-between px-3.5 py-3`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-200/70 bg-emerald-50 text-emerald-600">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700">Receipt Queue</span>
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {data?.totalPendingPayments ?? 0}
                </p>
                <Link
                  to="/admin/payments"
                  className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-brand-600 hover:underline"
                >
                  Verify Transfers <ArrowRight className="h-2.5 w-2.5" />
                </Link>
              </div>

              <div className={`${CARD_CLASS} flex flex-col justify-between px-3.5 py-3`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-200/70 bg-emerald-50 text-emerald-700">
                    <TrendingUp className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700">Verified Revenue</span>
                </div>
                <p className="mt-2 text-lg font-bold text-slate-900">
                  {currency} {totalRevenue.toLocaleString()}
                </p>
                <p className="mt-1 text-[10px] text-slate-500">
                  Due: {currency} {outstandingBalance.toLocaleString()}
                </p>
              </div>

              <div className={`${CARD_CLASS} flex flex-col justify-between px-3.5 py-3`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand-200/70 bg-brand-50 text-brand-700">
                    <Wallet className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700">Net Cash Flow</span>
                </div>
                <p
                  className={`mt-2 text-lg font-bold ${
                    netCashFlow >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {currency} {netCashFlow.toLocaleString()}
                </p>
                <p className="mt-1 text-[10px] text-slate-500">
                  Expenses: {currency} {totalActiveExpenses.toLocaleString()}
                </p>
              </div>
            </section>

            {/* Middle 3 Panels */}
            <section className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              {/* LEFT: Recent Bookings with Telegram contact */}
              <div className={`${CARD_CLASS} flex flex-col p-3.5`}>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand-200/70 bg-brand-50 text-brand-600">
                      <CalendarDays className="h-3.5 w-3.5" />
                    </span>
                    <h2 className="truncate text-sm font-bold text-slate-900">Recent Bookings</h2>
                  </div>
                  <Link
                    to="/admin/bookings"
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
                  >
                    View All <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                {!data || data.bookings.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center">
                    <Camera className="h-6 w-6 text-slate-300" />
                    <p className="mt-1.5 text-xs font-semibold text-slate-700">No bookings yet</p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.bookings.slice(0, 4).map((booking) => (
                      <div key={booking.id} className="flex items-start justify-between gap-2 py-2">
                        <div className="min-w-0 space-y-0.5">
                          <p className="truncate text-xs font-bold text-slate-900">
                            {booking.bookingNumber} · {booking.service?.name ?? 'Studio Service'}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {booking.customer?.user?.fullName ?? 'Customer'} •{' '}
                            {new Date(booking.requestedDate).toLocaleDateString()}
                          </p>
                          <TelegramContactBadge
                            compact
                            showMissingText={false}
                            username={
                              booking.customer?.user?.telegramUsername ??
                              booking.customer?.telegramUsername
                            }
                            telegramLink={
                              booking.customer?.user?.telegramLink ??
                              booking.customer?.telegramLink
                            }
                          />
                        </div>
                        <StatusBadge status={booking.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* CENTER: Recent Deliveries & Studio Schedule */}
              <div className={`${CARD_CLASS} flex flex-col p-3.5`}>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-sky-200/70 bg-sky-50 text-sky-600">
                      <Send className="h-3.5 w-3.5" />
                    </span>
                    <h2 className="truncate text-sm font-bold text-slate-900">
                      External Photo Deliveries
                    </h2>
                  </div>
                  <Link
                    to="/admin/deliveries"
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
                  >
                    Track All <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                {!data || data.recentDeliveries.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center">
                    <Send className="h-6 w-6 text-slate-300" />
                    <p className="mt-1.5 text-xs font-semibold text-slate-700">
                      No delivery records yet
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Record Telegram/social delivery status once photos are sent.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.recentDeliveries.slice(0, 4).map((d) => (
                      <div key={d.id} className="flex items-start justify-between gap-2 py-2">
                        <div className="min-w-0 space-y-0.5">
                          <p className="truncate text-xs font-bold text-slate-900">
                            {d.booking?.bookingNumber ?? 'Booking'} · {d.channel}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {d.booking?.customer?.user?.fullName ?? 'Customer'}
                          </p>
                          <TelegramContactBadge
                            compact
                            showMissingText={false}
                            username={
                              d.booking?.customer?.user?.telegramUsername ??
                              d.booking?.customer?.telegramUsername
                            }
                            telegramLink={
                              d.booking?.customer?.user?.telegramLink ??
                              d.booking?.customer?.telegramLink
                            }
                          />
                        </div>
                        <StatusBadge status={d.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* RIGHT: Studio Policies & Bank Accounts */}
              <div className={`${CARD_CLASS} flex flex-col p-3.5 space-y-3`}>
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand-200/70 bg-brand-50 text-brand-600">
                        <ShieldCheck className="h-3.5 w-3.5" />
                      </span>
                      <h2 className="text-sm font-bold text-slate-900">Studio Schedule & Rules</h2>
                    </div>
                    <Link
                      to="/admin/settings"
                      className="text-xs font-medium text-brand-600 hover:underline"
                    >
                      Configure
                    </Link>
                  </div>
                  <dl className="divide-y divide-slate-100 text-xs">
                    <div className="flex justify-between py-1">
                      <dt className="text-slate-600">Hours</dt>
                      <dd className="font-semibold text-slate-900">
                        {data?.settings?.workStartTime ?? '09:00'} –{' '}
                        {data?.settings?.workEndTime ?? '18:00'}
                      </dd>
                    </div>
                    <div className="flex justify-between py-1">
                      <dt className="text-slate-600">Default Duration</dt>
                      <dd className="font-semibold text-slate-900">
                        {data?.settings?.defaultAppointmentDurationMinutes ?? 60} mins
                      </dd>
                    </div>
                    <div className="flex justify-between py-1">
                      <dt className="text-slate-600">Required Deposit</dt>
                      <dd className="font-semibold text-slate-900">
                        {data?.settings?.depositPercentage ?? 30}% ({currency})
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="border-t border-slate-100 pt-2.5">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <Landmark className="h-3.5 w-3.5 text-brand-600" />
                      Bank Accounts ({data?.bankAccounts.length ?? 0})
                    </span>
                    <Link
                      to="/admin/bank-accounts"
                      className="text-xs font-medium text-brand-600 hover:underline"
                    >
                      Manage
                    </Link>
                  </div>
                  {data?.bankAccounts.slice(0, 2).map((acc) => (
                    <div key={acc.id} className="flex items-center justify-between py-1 text-xs">
                      <span className="truncate font-medium text-slate-700">
                        {acc.bankName} ({acc.accountNumber})
                      </span>
                      <StatusBadge status={acc.isActive ? 'ACTIVE' : 'INACTIVE'} />
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Lower Feedback + Quick Nav */}
            <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className={`${CARD_CLASS} flex items-center justify-between gap-4 p-3.5`}>
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-brand-200/70 bg-brand-50 text-brand-600">
                    <Star className="h-4 w-4 fill-brand-500 text-brand-500" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-slate-900">Customer Satisfaction</p>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                      <StarRating
                        value={Math.round(data?.feedbackStats?.averageRating ?? 0)}
                        readOnly
                      />
                      <span>
                        {data?.feedbackStats?.averageRating
                          ? `${data.feedbackStats.averageRating.toFixed(1)} / 5`
                          : 'No ratings yet'}{' '}
                        ({data?.feedbackStats?.totalCount ?? 0} reviews)
                      </span>
                    </div>
                  </div>
                </div>
                <Link
                  to="/admin/feedback"
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-brand-600 hover:underline"
                >
                  Manage Feedback <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              <div className={`${CARD_CLASS} flex flex-wrap items-center gap-2 px-3.5 py-3`}>
                <span className="inline-flex items-center gap-1.5 pr-1 text-xs font-bold text-slate-800 shrink-0">
                  <Zap className="h-3.5 w-3.5 text-brand-500" />
                  Quick Navigation
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50/70 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-brand-300 hover:bg-brand-50/60 hover:text-slate-900"
                      >
                        <Icon className="h-3 w-3 text-brand-600 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
