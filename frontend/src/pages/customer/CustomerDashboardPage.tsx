import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Camera,
  FileText,
  Images,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage } from '../../services/api';
import { fetchCustomerOverviewData } from '../../services/dashboard.service';
import type {
  BookingSummary,
  GallerySummary,
  InvoiceSummary,
  ServiceItem,
  StudioBankAccount,
} from '../../types';

interface CustomerOverviewState {
  bookings: BookingSummary[];
  totalBookings: number;
  invoices: InvoiceSummary[];
  totalInvoices: number;
  galleries: GallerySummary[];
  bankAccounts: StudioBankAccount[];
  services: ServiceItem[];
}

export default function CustomerDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<CustomerOverviewState | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchCustomerOverviewData()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) toast.error(getApiErrorMessage(err, 'Failed to load your dashboard.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const openInvoicesCount =
    data?.invoices.filter((inv) => inv.status !== 'PAID' && inv.status !== 'VOID').length ??
    0;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Customer Hero Banner */}
        <section className="relative overflow-hidden rounded-2xl bg-studio-navy text-white shadow-card">
          <img
            src="/images/hero-studio.jpg"
            alt="Deva Photography Customer Portal"
            className="absolute inset-0 h-full w-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-studio-navy via-studio-navy/90 to-brand-900/40" />

          <div className="relative p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-300">
              Customer Self-Service Portal
            </p>
            <h1 className="mt-1.5 font-serif text-2xl font-bold sm:text-3xl">
              Welcome, {user?.fullName}!
            </h1>
            <p className="mt-2 max-w-xl text-sm text-slate-300">
              Track your session bookings, accept quotations and contracts, upload manual
              bank-transfer receipts, and review your published galleries.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/customer/services" className="studio-btn-gold">
                Book a Session
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/customer/invoices"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition"
              >
                Invoices &amp; Receipts
              </Link>
              <Link
                to="/customer/galleries"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition"
              >
                My Galleries
              </Link>
            </div>
          </div>
        </section>

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading your bookings, invoices, and galleries…
          </div>
        ) : (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                title="My Bookings"
                value={data?.totalBookings ?? 0}
                subtitle="Submitted & active requests"
                icon={CalendarDays}
                accent="gold"
              />
              <StatCard
                title="Open Invoices"
                value={openInvoicesCount}
                subtitle={`${data?.totalInvoices ?? 0} total invoices`}
                icon={FileText}
                accent="navy"
              />
              <StatCard
                title="My Galleries"
                value={data?.galleries.length ?? 0}
                subtitle="Preview & published galleries"
                icon={Images}
                accent="purple"
              />
              <StatCard
                title="Available Services"
                value={data?.services.length ?? 0}
                subtitle="Active studio offerings"
                icon={Camera}
                accent="emerald"
              />
            </section>

            <section className="grid gap-6 lg:grid-cols-12">
              {/* Recent Bookings */}
              <div className="studio-card p-6 lg:col-span-7">
                <h2 className="font-serif text-lg font-bold text-studio-navy">
                  Your Recent Bookings
                </h2>
                <p className="text-xs text-slate-500 mb-4">
                  Live booking records linked to your customer profile
                </p>

                {!data || data.bookings.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
                    <CalendarDays className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-semibold text-slate-700">
                      You have no bookings yet
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Booking request screens will be added in the next frontend stage.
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
                            Requested: {new Date(booking.requestedDate).toLocaleDateString()}
                          </p>
                        </div>
                        <StatusBadge status={booking.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Manual Bank Transfer Instructions */}
              <div className="studio-card p-6 lg:col-span-5 space-y-4">
                <div className="flex items-center gap-2.5">
                  <Building2 className="h-5 w-5 text-brand-500" />
                  <h2 className="font-serif text-lg font-bold text-studio-navy">
                    Studio Bank Transfer Details
                  </h2>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <span>
                    Payments are accepted via <strong>manual bank transfer only</strong>.
                    After transferring, upload your receipt; balances update only after
                    Admin verification.
                  </span>
                </div>

                {!data || data.bankAccounts.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No active bank accounts have been published by the studio yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data.bankAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1"
                      >
                        <p className="font-bold text-studio-navy">{acc.bankName}</p>
                        <p className="text-slate-600">
                          Account Holder: <span className="font-medium">{acc.accountHolder}</span>
                        </p>
                        <p className="text-slate-600">
                          Account Number:{' '}
                          <span className="font-mono font-semibold text-studio-navy">
                            {acc.accountNumber}
                          </span>
                        </p>
                        {acc.branchName && (
                          <p className="text-slate-500">Branch: {acc.branchName}</p>
                        )}
                        {acc.instructions && (
                          <p className="pt-1 text-slate-500 italic">{acc.instructions}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
