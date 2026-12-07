import { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  CalendarDays,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Send,
  ShieldAlert,
  Star,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import StarRating from '../../components/common/StarRating';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import TelegramContactBadge from '../../components/common/TelegramContactBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import {
  downloadReportCsv,
  downloadReportPdf,
  fetchBookingsReport,
  fetchCustomerHistoryReport,
  fetchCustomersReport,
  fetchDeliveriesReport,
  fetchExpensesReport,
  fetchFinancialReport,
  fetchOverviewReport,
  fetchServicesPopularityReport,
} from '../../services/report.service';
import type {
  BookingsReportData,
  CustomerHistoryReportData,
  CustomersReportData,
  DeliveriesReportData,
  ExpensesReportData,
  FinancialReportData,
  OverviewReportData,
  ReportDatePreset,
  ServicesPopularityReportData,
} from '../../types';

const PRESET_OPTIONS: Array<{ value: ReportDatePreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'this_week', label: 'This Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'last_3_months', label: 'Last 3 Months' },
  { value: 'this_year', label: 'This Year' },
  { value: 'all_time', label: 'All Time' },
  { value: 'custom', label: 'Custom Range' },
];

type ReportTab =
  | 'overview'
  | 'financial'
  | 'bookings'
  | 'expenses'
  | 'deliveries'
  | 'services'
  | 'customer-history'
  | 'customers';

const CHART_COLORS = ['#C69749', '#0F172A', '#7C3AED', '#10B981', '#E11D48', '#0EA5E9'];

function formatCurrency(currency: string, val: string | number): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return `${currency} 0.00`;
  return `${currency} ${num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function AdminReportsPage() {
  const [tab, setTab] = useState<ReportTab>('overview');
  const [preset, setPreset] = useState<ReportDatePreset>('this_month');
  const [fromDate, setFromDate] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10)
  );
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));

  const [bookingsPage, setBookingsPage] = useState(1);
  const [expensesPage, setExpensesPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);

  const [overview, setOverview] = useState<OverviewReportData | null>(null);
  const [financial, setFinancial] = useState<FinancialReportData | null>(null);
  const [bookingsReport, setBookingsReport] = useState<BookingsReportData | null>(null);
  const [expensesReport, setExpensesReport] = useState<ExpensesReportData | null>(null);
  const [deliveriesReport, setDeliveriesReport] = useState<DeliveriesReportData | null>(null);
  const [servicesReport, setServicesReport] =
    useState<ServicesPopularityReportData | null>(null);
  const [customerHistoryReport, setCustomerHistoryReport] =
    useState<CustomerHistoryReportData | null>(null);
  const [customersReport, setCustomersReport] = useState<CustomersReportData | null>(null);

  const buildParams = useCallback(
    (page = 1) => ({
      preset,
      ...(preset === 'custom' && { fromDate, toDate }),
      page,
      pageSize: 15,
    }),
    [preset, fromDate, toDate]
  );

  const loadReports = useCallback(async () => {
    if (preset === 'custom' && (!fromDate || !toDate || fromDate > toDate)) {
      setErrorMsg('Select a valid custom date range (Start Date <= End Date).');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const [ov, fin, bk, exp, deliv, svc, hist, cust] = await Promise.all([
        fetchOverviewReport(buildParams(1)),
        fetchFinancialReport(buildParams(1)),
        fetchBookingsReport(buildParams(bookingsPage)),
        fetchExpensesReport(buildParams(expensesPage)),
        fetchDeliveriesReport(buildParams(1)),
        fetchServicesPopularityReport(buildParams(1)),
        fetchCustomerHistoryReport(buildParams(1)),
        fetchCustomersReport(buildParams(1)),
      ]);
      setOverview(ov);
      setFinancial(fin);
      setBookingsReport(bk);
      setExpensesReport(exp);
      setDeliveriesReport(deliv);
      setServicesReport(svc);
      setCustomerHistoryReport(hist);
      setCustomersReport(cust);
    } catch (err) {
      const msg = notifyNavigationLoadError(err, 'Failed to load studio reports.');
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, [preset, fromDate, toDate, bookingsPage, expensesPage, buildParams]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handlePresetClick = (next: ReportDatePreset) => {
    setBookingsPage(1);
    setExpensesPage(1);
    setPreset(next);
  };

  const handleCsvExport = async (
    section:
      | 'financial'
      | 'bookings'
      | 'expenses'
      | 'deliveries'
      | 'services'
      | 'customer-history'
  ) => {
    setExporting(`csv-${section}`);
    try {
      await downloadReportCsv(section, buildParams(1));
      toast.success(`Exported ${section} CSV report.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'CSV export failed.'));
    } finally {
      setExporting(null);
    }
  };

  const handlePdfExport = async () => {
    setExporting('pdf');
    try {
      await downloadReportPdf(buildParams(1));
      toast.success('Exported executive PDF summary report.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'PDF export failed.'));
    } finally {
      setExporting(null);
    }
  };

  const currency = overview?.currencyCode ?? financial?.currencyCode ?? 'ETB';
  const finSummary = financial?.summary;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Executive Analytics"
          title="Studio Reports & Analytics"
          subtitle="Database-verified revenue (approved payments only), active expenses, booking pipelines, external deliveries, service popularity, and customer history."
          actions={
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={Boolean(exporting)}
                onClick={handlePdfExport}
                className="studio-btn-gold text-xs"
              >
                {exporting === 'pdf' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileText className="h-4 w-4" />
                )}
                Export PDF Summary
              </button>
              <button
                type="button"
                disabled={Boolean(exporting)}
                onClick={() =>
                  handleCsvExport(
                    tab === 'bookings' ||
                      tab === 'expenses' ||
                      tab === 'deliveries' ||
                      tab === 'services' ||
                      tab === 'customer-history'
                      ? tab
                      : 'financial'
                  )
                }
                className="studio-btn-outline text-xs"
              >
                {exporting?.startsWith('csv') ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4" />
                )}
                Export Current CSV
              </button>
            </div>
          }
        />

        {/* Date Filter Bar */}
        <div className="studio-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {PRESET_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handlePresetClick(opt.value)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    preset === opt.value
                      ? 'bg-studio-charcoal text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {overview?.dateRange && (
              <span className="rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
                {overview.dateRange.label} ({overview.dateRange.timezone})
              </span>
            )}
          </div>

          {preset === 'custom' && (
            <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  From Date
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setBookingsPage(1);
                    setExpensesPage(1);
                    setFromDate(e.target.value);
                  }}
                  className="studio-input mt-1"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  To Date
                </label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setBookingsPage(1);
                    setExpensesPage(1);
                    setToDate(e.target.value);
                  }}
                  className="studio-input mt-1"
                />
              </div>
            </div>
          )}

          {/* Section Tabs */}
          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            {(
              [
                ['overview', 'Executive Overview'],
                ['financial', 'Financials & Cash Flow'],
                ['bookings', 'Bookings'],
                ['expenses', 'Expenses'],
                ['deliveries', 'Deliveries'],
                ['services', 'Service Popularity'],
                ['customer-history', 'Customer History'],
                ['customers', 'Feedback & Acquisition'],
              ] as Array<[ReportTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  tab === key
                    ? 'bg-brand-500 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Compliance Reminder Banner */}
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
          <span>
            Revenue includes <strong>APPROVED</strong> customer bank transfers only (excluding{' '}
            {finSummary?.unverifiedPendingCount ?? 0} unverified/pending claim(s) totaling{' '}
            {formatCurrency(currency, finSummary?.unverifiedPendingAmount ?? 0)}). Studio
            expenses exclude <strong>VOIDED</strong> entries.
          </span>
        </div>

        {errorMsg ? (
          <div className="studio-card border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
            {errorMsg}
          </div>
        ) : loading ? (
          <div className="studio-card flex items-center justify-center p-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Computing live PostgreSQL reports…
          </div>
        ) : (
          <>
            {/* OVERVIEW & FINANCIAL KPI CARDS */}
            {(tab === 'overview' || tab === 'financial') && finSummary && (
              <div className="space-y-6">
                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard
                    title="Approved Revenue"
                    value={formatCurrency(currency, finSummary.totalApprovedPayments)}
                    subtitle={`${finSummary.approvedPaymentsCount} approved payment(s)`}
                    icon={TrendingUp}
                    accent="emerald"
                  />
                  <StatCard
                    title="Active Studio Expenses"
                    value={formatCurrency(currency, finSummary.totalActiveExpenses)}
                    subtitle={`${finSummary.activeExpensesCount} active entry(ies)`}
                    icon={Wallet}
                    accent="navy"
                  />
                  <StatCard
                    title="Net Cash Flow"
                    value={formatCurrency(currency, finSummary.netCashFlow)}
                    subtitle="Approved payments minus active expenses"
                    icon={TrendingUp}
                    accent="gold"
                  />
                  <StatCard
                    title="Outstanding Balances"
                    value={formatCurrency(currency, finSummary.outstandingBalance)}
                    subtitle={`Out of ${formatCurrency(currency, finSummary.totalInvoicedAmount)} invoiced`}
                    icon={FileText}
                    accent="purple"
                  />
                </section>

                {/* Invoice vs Payment Breakdown */}
                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="studio-card p-4">
                    <p className="text-xs text-slate-500">Total Invoiced (Issued/Active)</p>
                    <p className="mt-1 font-serif text-xl font-bold text-studio-navy">
                      {formatCurrency(currency, finSummary.totalInvoicedAmount)}
                    </p>
                    <p className="text-xs text-slate-400">
                      {finSummary.invoicesCount} non-void invoice(s)
                    </p>
                  </div>
                  <div className="studio-card p-4">
                    <p className="text-xs text-slate-500">Fully Paid Invoices</p>
                    <p className="mt-1 font-serif text-xl font-bold text-emerald-700">
                      {finSummary.fullyPaidInvoicesCount}
                    </p>
                    <p className="text-xs text-slate-400">Balance due = 0</p>
                  </div>
                  <div className="studio-card p-4">
                    <p className="text-xs text-slate-500">Partial Payments</p>
                    <p className="mt-1 font-serif text-xl font-bold text-brand-600">
                      {finSummary.partialPaymentsCount} installments
                    </p>
                    <p className="text-xs text-slate-400">
                      {finSummary.partiallyPaidInvoicesCount} partially paid invoice(s)
                    </p>
                  </div>
                  <div className="studio-card p-4">
                    <p className="text-xs text-slate-500">Unverified Claims (Excluded)</p>
                    <p className="mt-1 font-serif text-xl font-bold text-amber-700">
                      {finSummary.unverifiedPendingCount}
                    </p>
                    <p className="text-xs text-slate-400">
                      {formatCurrency(currency, finSummary.unverifiedPendingAmount)} awaiting Admin
                    </p>
                  </div>
                </section>

                {/* Revenue vs Expenses & Net Cash Flow Chart */}
                <section className="grid gap-6 lg:grid-cols-12">
                  <div className="studio-card p-6 lg:col-span-8 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-serif text-lg font-bold text-studio-navy">
                          Monthly Revenue vs Expenses &amp; Net Cash Flow
                        </h2>
                        <p className="text-xs text-slate-500">
                          Compares verified incoming transfers, active expenses, and net cash flow
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCsvExport('financial')}
                        className="studio-btn-outline px-3 py-1.5 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Financial CSV
                      </button>
                    </div>

                    {financial && financial.monthlyTrends.length > 0 ? (
                      <div className="h-80 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={financial.monthlyTrends}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                            <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                            <YAxis tick={{ fontSize: 12 }} />
                            <Tooltip
                              formatter={(val) => formatCurrency(currency, Number(val ?? 0))}
                            />
                            <Legend />
                            <Bar
                              dataKey="revenue"
                              name="Approved Revenue"
                              fill="#10B981"
                              radius={[6, 6, 0, 0]}
                            />
                            <Bar
                              dataKey="expenses"
                              name="Active Expenses"
                              fill="#0F172A"
                              radius={[6, 6, 0, 0]}
                            />
                            <Line
                              type="monotone"
                              dataKey="netCashFlow"
                              name="Net Cash Flow"
                              stroke="#C69749"
                              strokeWidth={3}
                              dot={{ r: 4 }}
                            />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <EmptyState
                        icon={TrendingUp}
                        title="No financial activity in this period"
                        description="Adjust the date filter to view monthly revenue and expense trends."
                      />
                    )}
                  </div>

                  {/* Invoiced vs Collected Area Trend */}
                  <div className="studio-card p-6 lg:col-span-4 space-y-4">
                    <div>
                      <h2 className="font-serif text-lg font-bold text-studio-navy">
                        Invoiced vs Received Revenue
                      </h2>
                      <p className="text-xs text-slate-500">
                        Issued invoice totals compared to approved bank receipts
                      </p>
                    </div>
                    {financial && financial.monthlyTrends.length > 0 ? (
                      <div className="h-80 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={financial.monthlyTrends}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                            <YAxis tick={{ fontSize: 11 }} />
                            <Tooltip
                              formatter={(val) => formatCurrency(currency, Number(val ?? 0))}
                            />
                            <Legend />
                            <Area
                              type="monotone"
                              dataKey="invoiced"
                              name="Invoiced"
                              stroke="#7C3AED"
                              fill="#7C3AED"
                              fillOpacity={0.18}
                            />
                            <Area
                              type="monotone"
                              dataKey="revenue"
                              name="Approved Paid"
                              stroke="#C69749"
                              fill="#C69749"
                              fillOpacity={0.28}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">No monthly invoice data.</p>
                    )}
                  </div>
                </section>
              </div>
            )}

            {/* OVERVIEW SNAPSHOT OF OTHER DOMAINS */}
            {tab === 'overview' && overview && (
              <section className="grid gap-6 md:grid-cols-2">
                <div className="studio-card p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif text-lg font-bold text-studio-navy">
                      Booking Summary
                    </h3>
                    <button
                      type="button"
                      onClick={() => setTab('bookings')}
                      className="text-xs font-semibold text-brand-600 hover:underline"
                    >
                      Open Booking Reports →
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-slate-500">Total Bookings</p>
                      <p className="font-serif text-xl font-bold text-studio-navy">
                        {overview.bookings.summary.totalBookings}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-slate-500">Completed / Cancelled</p>
                      <p className="font-serif text-xl font-bold text-studio-navy">
                        {overview.bookings.summary.completedCount} /{' '}
                        {overview.bookings.summary.cancelledCount}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-slate-500">Standard vs Custom</p>
                      <p className="font-semibold text-studio-navy">
                        {overview.bookings.summary.standardCount} Std ·{' '}
                        {overview.bookings.summary.customCount} Custom
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-slate-500">Approved / Rejected</p>
                      <p className="font-semibold text-studio-navy">
                        {overview.bookings.summary.approvedCount} Approved ·{' '}
                        {overview.bookings.summary.rejectedCount} Rejected
                      </p>
                    </div>
                  </div>
                </div>

                <div className="studio-card p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif text-lg font-bold text-studio-navy">
                      Customers, Deliveries &amp; Ratings
                    </h3>
                    <button
                      type="button"
                      onClick={() => setTab('deliveries')}
                      className="text-xs font-semibold text-brand-600 hover:underline"
                    >
                      View Details →
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-slate-500">Registered Customers</p>
                      <p className="font-serif text-xl font-bold text-studio-navy">
                        {overview.customers.summary.totalRegisteredCustomers}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {overview.customers.summary.repeatCustomers} repeat customers
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-slate-500">Feedback Rating (Visible)</p>
                      <p className="font-serif text-xl font-bold text-brand-600">
                        {overview.customers.feedback.averageRating !== null
                          ? `${overview.customers.feedback.averageRating.toFixed(2)} / 5`
                          : '—'}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {overview.customers.feedback.visibleCount} visible reviews
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-slate-500">External Deliveries</p>
                      <p className="font-semibold text-studio-navy">
                        {overview.deliveries?.summary.totalDeliveries ?? 0} total ·{' '}
                        {overview.deliveries?.summary.customerConfirmedCount ?? 0} confirmed
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-slate-500">Delivery Completion Rate</p>
                      <p className="font-serif text-xl font-bold text-emerald-700">
                        {overview.deliveries?.summary.completionRate ?? 0}%
                      </p>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* BOOKING REPORTS TAB */}
            {tab === 'bookings' && bookingsReport && (
              <div className="space-y-6">
                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard
                    title="Total Bookings"
                    value={bookingsReport.summary.totalBookings}
                    subtitle={`${bookingsReport.summary.standardCount} standard · ${bookingsReport.summary.customCount} custom`}
                    icon={CalendarDays}
                    accent="gold"
                  />
                  <StatCard
                    title="Approved Pipeline"
                    value={bookingsReport.summary.approvedCount}
                    subtitle={`${bookingsReport.summary.rejectedCount} rejected`}
                    icon={Camera}
                    accent="emerald"
                  />
                  <StatCard
                    title="Completed Shoots"
                    value={bookingsReport.summary.completedCount}
                    subtitle="Bookings marked COMPLETED"
                    icon={Briefcase}
                    accent="navy"
                  />
                  <StatCard
                    title="Cancelled"
                    value={bookingsReport.summary.cancelledCount}
                    subtitle="Cancelled bookings in range"
                    icon={CalendarDays}
                    accent="purple"
                  />
                </section>

                <section className="grid gap-6 lg:grid-cols-12">
                  <div className="studio-card p-6 lg:col-span-8 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="font-serif text-lg font-bold text-studio-navy">
                        Monthly Booking Trends
                      </h2>
                      <button
                        type="button"
                        onClick={() => handleCsvExport('bookings')}
                        className="studio-btn-outline px-3 py-1.5 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Bookings CSV
                      </button>
                    </div>
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={bookingsReport.monthlyTrends}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                          <Tooltip />
                          <Legend />
                          <Bar
                            dataKey="standard"
                            name="Standard"
                            fill="#C69749"
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="custom"
                            name="Custom"
                            fill="#0F172A"
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="completed"
                            name="Completed"
                            fill="#10B981"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="studio-card p-6 lg:col-span-4 space-y-4">
                    <h2 className="font-serif text-lg font-bold text-studio-navy">
                      Standard vs Custom &amp; Statuses
                    </h2>
                    <div className="h-48 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={bookingsReport.standardVsCustom}
                            dataKey="count"
                            nameKey="type"
                            outerRadius={70}
                            label
                          >
                            {bookingsReport.standardVsCustom.map((entry, idx) => (
                              <Cell
                                key={entry.type}
                                fill={CHART_COLORS[idx % CHART_COLORS.length]}
                              />
                            ))}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                      {bookingsReport.byStatus.map((s) => (
                        <div key={s.status} className="flex items-center justify-between">
                          <StatusBadge status={s.status} />
                          <span className="font-bold text-studio-navy">{s.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                {/* Paginated Bookings Table */}
                <div className="studio-card overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                      <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-5 py-3">Booking #</th>
                          <th className="px-5 py-3">Customer</th>
                          <th className="px-5 py-3">Service</th>
                          <th className="px-5 py-3">Type</th>
                          <th className="px-5 py-3">Requested Date</th>
                          <th className="px-5 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {bookingsReport.items.map((b) => (
                          <tr key={b.id}>
                            <td className="px-5 py-3 font-semibold text-studio-navy">
                              {b.bookingNumber}
                            </td>
                            <td className="px-5 py-3 text-xs">
                              {b.customer?.user?.fullName ?? '—'}
                            </td>
                            <td className="px-5 py-3 text-xs">{b.service?.name ?? '—'}</td>
                            <td className="px-5 py-3 text-xs">{b.bookingType}</td>
                            <td className="px-5 py-3 text-xs">
                              {new Date(b.requestedDate).toLocaleDateString()}
                            </td>
                            <td className="px-5 py-3">
                              <StatusBadge status={b.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
                    <span>
                      Page {bookingsReport.pagination.page} of{' '}
                      {bookingsReport.pagination.totalPages} ({bookingsReport.pagination.total}{' '}
                      total)
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={bookingsPage <= 1}
                        onClick={() => setBookingsPage((p) => p - 1)}
                        className="studio-btn-outline px-2.5 py-1 text-xs"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Prev
                      </button>
                      <button
                        type="button"
                        disabled={bookingsPage >= bookingsReport.pagination.totalPages}
                        onClick={() => setBookingsPage((p) => p + 1)}
                        className="studio-btn-outline px-2.5 py-1 text-xs"
                      >
                        Next
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* EXPENSES TAB */}
            {tab === 'expenses' && expensesReport && (
              <div className="space-y-6">
                <section className="grid gap-4 sm:grid-cols-3">
                  <StatCard
                    title="Active Expenses Total"
                    value={formatCurrency(currency, expensesReport.summary.totalActiveAmount)}
                    subtitle={`${expensesReport.summary.activeCount} active entry(ies)`}
                    icon={Wallet}
                    accent="navy"
                  />
                  <StatCard
                    title="Top Expense Category"
                    value={expensesReport.byCategory[0]?.category ?? '—'}
                    subtitle={
                      expensesReport.byCategory[0]
                        ? formatCurrency(
                            currency,
                            expensesReport.byCategory[0].totalAmountDecimal
                          )
                        : 'No expenses'
                    }
                    icon={Wallet}
                    accent="gold"
                  />
                  <StatCard
                    title="Voided Expenses (Excluded)"
                    value={expensesReport.summary.voidedCount}
                    subtitle={formatCurrency(currency, expensesReport.summary.voidedAmount)}
                    icon={ShieldAlert}
                    accent="purple"
                  />
                </section>

                <section className="grid gap-6 lg:grid-cols-12">
                  <div className="studio-card p-6 lg:col-span-7 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="font-serif text-lg font-bold text-studio-navy">
                        Expenses by Category
                      </h2>
                      <button
                        type="button"
                        onClick={() => handleCsvExport('expenses')}
                        className="studio-btn-outline px-3 py-1.5 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Expenses CSV
                      </button>
                    </div>
                    {expensesReport.byCategory.length > 0 ? (
                      <div className="h-72 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={expensesReport.byCategory} layout="vertical">
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                            <XAxis type="number" tick={{ fontSize: 11 }} />
                            <YAxis
                              type="category"
                              dataKey="category"
                              width={150}
                              tick={{ fontSize: 11 }}
                            />
                            <Tooltip
                              formatter={(val) => formatCurrency(currency, Number(val ?? 0))}
                            />
                            <Bar
                              dataKey="totalAmount"
                              name="Active Spend"
                              fill="#C69749"
                              radius={[0, 6, 6, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <EmptyState
                        icon={Wallet}
                        title="No active expenses in this range"
                        description="Adjust filters or record expenses under Admin > Expenses."
                      />
                    )}
                  </div>

                  <div className="studio-card p-6 lg:col-span-5 space-y-4">
                    <h2 className="font-serif text-lg font-bold text-studio-navy">
                      Payment Method Breakdown
                    </h2>
                    {expensesReport.byPaymentMethod.length > 0 ? (
                      <div className="h-72 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={expensesReport.byPaymentMethod}
                              dataKey="totalAmount"
                              nameKey="paymentMethod"
                              outerRadius={80}
                              label
                            >
                              {expensesReport.byPaymentMethod.map((entry, idx) => (
                                <Cell
                                  key={entry.paymentMethod}
                                  fill={CHART_COLORS[idx % CHART_COLORS.length]}
                                />
                              ))}
                            </Pie>
                            <Tooltip
                              formatter={(val) => formatCurrency(currency, Number(val ?? 0))}
                            />
                            <Legend />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">No expense payment methods recorded.</p>
                    )}
                  </div>
                </section>

                {/* Paginated Expenses Table */}
                <div className="studio-card overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                      <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-5 py-3">Title</th>
                          <th className="px-5 py-3">Category</th>
                          <th className="px-5 py-3">Method</th>
                          <th className="px-5 py-3">Date</th>
                          <th className="px-5 py-3">Amount</th>
                          <th className="px-5 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {expensesReport.items.map((e) => (
                          <tr key={e.id}>
                            <td className="px-5 py-3 font-semibold text-studio-navy">
                              {e.title}
                            </td>
                            <td className="px-5 py-3 text-xs">{e.category}</td>
                            <td className="px-5 py-3 text-xs">
                              {e.paymentMethod.replace(/_/g, ' ')}
                            </td>
                            <td className="px-5 py-3 text-xs">
                              {new Date(e.expenseDate).toLocaleDateString()}
                            </td>
                            <td className="px-5 py-3 font-bold text-studio-navy">
                              {formatCurrency(e.currencyCode, e.amount)}
                            </td>
                            <td className="px-5 py-3">
                              <StatusBadge status={e.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
                    <span>
                      Page {expensesReport.pagination.page} of{' '}
                      {expensesReport.pagination.totalPages} ({expensesReport.pagination.total}{' '}
                      total)
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={expensesPage <= 1}
                        onClick={() => setExpensesPage((p) => p - 1)}
                        className="studio-btn-outline px-2.5 py-1 text-xs"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Prev
                      </button>
                      <button
                        type="button"
                        disabled={expensesPage >= expensesReport.pagination.totalPages}
                        onClick={() => setExpensesPage((p) => p + 1)}
                        className="studio-btn-outline px-2.5 py-1 text-xs"
                      >
                        Next
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* EXTERNAL DELIVERIES REPORT TAB */}
            {tab === 'deliveries' && deliveriesReport && (
              <div className="space-y-6">
                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard
                    title="Total Deliveries"
                    value={deliveriesReport.summary.totalDeliveries}
                    subtitle={`${deliveriesReport.summary.readyCount} ready`}
                    icon={Send}
                    accent="navy"
                  />
                  <StatCard
                    title="Sent & Confirmed"
                    value={
                      deliveriesReport.summary.sentCount +
                      deliveriesReport.summary.customerConfirmedCount
                    }
                    subtitle={`${deliveriesReport.summary.customerConfirmedCount} customer confirmed`}
                    icon={TrendingUp}
                    accent="emerald"
                  />
                  <StatCard
                    title="Failed / Retrying"
                    value={
                      deliveriesReport.summary.failedCount +
                      deliveriesReport.summary.retryingCount
                    }
                    subtitle={`${deliveriesReport.summary.pendingCustomerConfirmationCount} awaiting confirm`}
                    icon={ShieldAlert}
                    accent="purple"
                  />
                  <StatCard
                    title="Delivery Rate"
                    value={`${deliveriesReport.summary.completionRate}%`}
                    subtitle="Sent or confirmed"
                    icon={TrendingUp}
                    accent="gold"
                  />
                </section>

                <div className="studio-card p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-lg font-bold text-studio-navy">
                      Delivery Channel Breakdown
                    </h2>
                    <button
                      type="button"
                      onClick={() => handleCsvExport('deliveries')}
                      className="studio-btn-outline px-3 py-1.5 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Deliveries CSV
                    </button>
                  </div>
                  {deliveriesReport.byChannel.length > 0 ? (
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={deliveriesReport.byChannel}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="channel" tick={{ fontSize: 12 }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                          <Tooltip />
                          <Bar dataKey="count" name="Deliveries" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <EmptyState
                      icon={Send}
                      title="No delivery records in range"
                      description="External photo delivery statuses recorded via Telegram or social channels will appear here."
                    />
                  )}
                </div>
              </div>
            )}

            {/* SERVICE & PACKAGE POPULARITY TAB */}
            {tab === 'services' && servicesReport && (
              <div className="space-y-6">
                <section className="grid gap-4 sm:grid-cols-3">
                  <StatCard
                    title="Catalog Services"
                    value={servicesReport.summary.totalServices}
                    icon={Camera}
                    accent="navy"
                  />
                  <StatCard
                    title="Bookings in Range"
                    value={servicesReport.summary.totalBookings}
                    icon={CalendarDays}
                    accent="gold"
                  />
                  <StatCard
                    title="Verified Service Revenue"
                    value={formatCurrency(currency, servicesReport.summary.totalRevenue)}
                    icon={TrendingUp}
                    accent="emerald"
                  />
                </section>

                <div className="studio-card overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <h2 className="font-serif text-lg font-bold text-studio-navy">
                      Service Popularity &amp; Verified Revenue
                    </h2>
                    <button
                      type="button"
                      onClick={() => handleCsvExport('services')}
                      className="studio-btn-outline px-3 py-1.5 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Services CSV
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                      <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-5 py-3">Service</th>
                          <th className="px-5 py-3">Bookings</th>
                          <th className="px-5 py-3">Completed</th>
                          <th className="px-5 py-3">Verified Revenue</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {servicesReport.services.map((s) => (
                          <tr key={s.serviceId}>
                            <td className="px-5 py-3 font-semibold text-studio-navy">
                              {s.serviceName}
                            </td>
                            <td className="px-5 py-3">{s.totalBookings}</td>
                            <td className="px-5 py-3 text-emerald-700 font-semibold">
                              {s.completedBookings}
                            </td>
                            <td className="px-5 py-3 font-semibold">
                              {formatCurrency(currency, s.revenueDecimal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* CUSTOMER HISTORY REPORT TAB */}
            {tab === 'customer-history' && customerHistoryReport && (
              <div className="space-y-6">
                <section className="grid gap-4 sm:grid-cols-3">
                  <StatCard
                    title="Total Customers"
                    value={customerHistoryReport.summary.totalCustomers}
                    icon={Users}
                    accent="navy"
                  />
                  <StatCard
                    title="Repeat Customers"
                    value={customerHistoryReport.summary.repeatCustomersCount}
                    icon={TrendingUp}
                    accent="gold"
                  />
                  <StatCard
                    title="Lifetime Paid Revenue"
                    value={formatCurrency(currency, customerHistoryReport.summary.totalLifetimeSpend)}
                    icon={Wallet}
                    accent="emerald"
                  />
                </section>

                <div className="studio-card overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <h2 className="font-serif text-lg font-bold text-studio-navy">
                      Customer Booking &amp; Payment History
                    </h2>
                    <button
                      type="button"
                      onClick={() => handleCsvExport('customer-history')}
                      className="studio-btn-outline px-3 py-1.5 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Customer History CSV
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                      <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-5 py-3">Customer</th>
                          <th className="px-5 py-3">Telegram</th>
                          <th className="px-5 py-3">Bookings</th>
                          <th className="px-5 py-3">Total Paid</th>
                          <th className="px-5 py-3">Balance Due</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {customerHistoryReport.customers.map((c) => (
                          <tr key={c.customerId}>
                            <td className="px-5 py-3">
                              <p className="font-semibold text-studio-navy">{c.fullName}</p>
                              <p className="text-xs text-slate-500">{c.phone || c.email || '—'}</p>
                            </td>
                            <td className="px-5 py-3">
                              <TelegramContactBadge
                                compact
                                username={c.telegramUsername}
                                telegramLink={c.telegramLink}
                              />
                            </td>
                            <td className="px-5 py-3">
                              {c.totalBookings} ({c.completedBookings} done)
                            </td>
                            <td className="px-5 py-3 font-semibold text-emerald-700">
                              {formatCurrency(currency, c.totalPaidDecimal)}
                            </td>
                            <td className="px-5 py-3 font-semibold text-amber-700">
                              {formatCurrency(currency, c.outstandingBalanceDecimal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* CUSTOMERS & FEEDBACK TAB */}
            {tab === 'customers' && customersReport && (
              <div className="space-y-6">
                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard
                    title="Total Customers"
                    value={customersReport.summary.totalRegisteredCustomers}
                    subtitle={`${customersReport.summary.newCustomersInRange} registered in range`}
                    icon={Users}
                    accent="navy"
                  />
                  <StatCard
                    title="Completed Booking Clients"
                    value={customersReport.summary.customersWithCompletedBookings}
                    subtitle="Distinct clients completed"
                    icon={CalendarDays}
                    accent="emerald"
                  />
                  <StatCard
                    title="Repeat Customers"
                    value={customersReport.summary.repeatCustomers}
                    subtitle="2+ non-cancelled bookings"
                    icon={Users}
                    accent="purple"
                  />
                  <StatCard
                    title="Average Feedback Rating"
                    value={
                      customersReport.feedback.averageRating !== null
                        ? `${customersReport.feedback.averageRating.toFixed(2)} / 5`
                        : '—'
                    }
                    subtitle={`${customersReport.feedback.visibleCount} visible (${customersReport.feedback.hiddenCount} hidden excluded)`}
                    icon={Star}
                    accent="gold"
                  />
                </section>

                <section className="grid gap-6 lg:grid-cols-12">
                  <div className="studio-card p-6 lg:col-span-7 space-y-4">
                    <h2 className="font-serif text-lg font-bold text-studio-navy">
                      New Customer Registrations by Month
                    </h2>
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={customersReport.newCustomersByMonth}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                          <Tooltip />
                          <Bar
                            dataKey="count"
                            name="New Customers"
                            fill="#0F172A"
                            radius={[6, 6, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="studio-card p-6 lg:col-span-5 space-y-4">
                    <h2 className="font-serif text-lg font-bold text-studio-navy">
                      Visible Customer Rating Breakdown
                    </h2>
                    {customersReport.feedback.averageRating !== null && (
                      <div className="flex items-center gap-3">
                        <span className="font-serif text-3xl font-bold text-studio-navy">
                          {customersReport.feedback.averageRating.toFixed(2)}
                        </span>
                        <StarRating
                          value={Math.round(customersReport.feedback.averageRating)}
                          readOnly
                          size="md"
                        />
                      </div>
                    )}
                    <div className="space-y-2.5 pt-2">
                      {[5, 4, 3, 2, 1].map((s) => {
                        const count = customersReport.feedback.ratingBreakdown[s] ?? 0;
                        const pct =
                          customersReport.feedback.visibleCount > 0
                            ? Math.round((count / customersReport.feedback.visibleCount) * 100)
                            : 0;
                        return (
                          <div key={s} className="flex items-center gap-2 text-xs">
                            <span className="w-8 font-semibold text-slate-700">{s} ★</span>
                            <div className="h-2.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-amber-400"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="w-10 text-right font-semibold text-slate-600">
                              {count}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              </div>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
