import { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Eye,
  Loader2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import {
  confirmAdminBooking,
  decideAdminBooking,
  fetchAdminBookingDetail,
  fetchAdminBookings,
} from '../../services/booking.service';
import { createAdminJob } from '../../services/jobGallery.service';
import type { BookingSummary } from '../../types';

const BOOKING_STATUS_OPTIONS = [
  'PENDING_APPROVAL',
  'CHANGES_REQUESTED',
  'APPROVED',
  'AWAITING_QUOTATION',
  'QUOTATION_SENT',
  'QUOTATION_ACCEPTED',
  'AWAITING_CONTRACT',
  'AWAITING_PAYMENT',
  'PARTIALLY_PAID',
  'CONFIRMED',
  'IN_PROGRESS',
  'AWAITING_CUSTOMER_REVIEW',
  'REVISION_REQUESTED',
  'READY_FOR_PUBLICATION',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
];

export default function AdminBookingsPage() {
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [selected, setSelected] = useState<BookingSummary | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [decisionNote, setDecisionNote] = useState('');
  const [waiveDeposit, setWaiveDeposit] = useState(false);
  const [waiveReason, setWaiveReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminBookings({
        ...(statusFilter && { status: statusFilter }),
        ...(typeFilter && { bookingType: typeFilter }),
        pageSize: 50,
      });
      setBookings(res.items);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    setDecisionNote('');
    setWaiveDeposit(false);
    setWaiveReason('');
    try {
      const detail = await fetchAdminBookingDetail(id);
      setSelected(detail);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDecision = async (
    decision: 'APPROVE' | 'REQUIRE_QUOTATION' | 'REQUEST_CHANGES' | 'REJECT'
  ) => {
    if (!selected) return;
    setSubmitting(true);
    try {
      const updated = await decideAdminBooking(selected.id, {
        decision,
        ...(decision === 'REJECT' && { rejectionReason: decisionNote }),
        ...(decision === 'REQUEST_CHANGES' && { notes: decisionNote }),
      });
      setSelected(updated);
      if (decision === 'APPROVE' && updated.invoices && updated.invoices.length > 0) {
        toast.success(
          `Booking approved and invoice ${updated.invoices[0].invoiceNumber} issued to customer.`
        );
      } else {
        toast.success(`Booking decision (${decision}) saved.`);
      }
      await loadBookings();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirm = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      const updated = await confirmAdminBooking(selected.id, {
        waiveDeposit,
        ...(waiveDeposit && { waiveReason }),
      });
      setSelected(updated);
      toast.success('Booking confirmed!');
      await loadBookings();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateJob = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      await createAdminJob(selected.id, {});
      toast.success('Photography job created.');
      await openDetail(selected.id);
      await loadBookings();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Operations"
          title="Bookings Queue"
          subtitle="Review customer booking requests, enforce confirmation prerequisites, and activate jobs."
        />

        <div className="studio-card p-4 grid gap-3 sm:grid-cols-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="studio-input"
          >
            <option value="">All Statuses</option>
            {BOOKING_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st.replace(/_/g, ' ')}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="studio-input"
          >
            <option value="">All Booking Types</option>
            <option value="STANDARD">STANDARD</option>
            <option value="CUSTOM">CUSTOM</option>
          </select>

          <div className="flex items-center justify-end text-xs font-medium text-slate-500">
            Showing {bookings.length} bookings
          </div>
        </div>

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading bookings…
          </div>
        ) : bookings.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No bookings match your filters"
            description="Customer booking submissions will appear here for review and approval."
          />
        ) : (
          <div className="studio-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Reference</th>
                    <th className="px-5 py-3.5">Customer</th>
                    <th className="px-5 py-3.5">Service / Package</th>
                    <th className="px-5 py-3.5">Requested Date</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {bookings.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-studio-navy">{b.bookingNumber}</p>
                        <p className="text-xs text-slate-500">{b.bookingType}</p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-slate-800">
                          {b.customer?.user?.fullName ?? '—'}
                        </p>
                        <p className="text-xs text-slate-500">{b.customer?.user?.email}</p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-slate-800">{b.service?.name ?? '—'}</p>
                        <p className="text-xs text-slate-500">
                          {b.package ? `${b.package.name} (ETB ${b.package.price})` : 'Custom Request'}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-600">
                        {new Date(b.requestedDate).toLocaleDateString()}
                        {b.location && <p className="text-slate-400">{b.location}</p>}
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={b.status} />
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => openDetail(b.id)}
                          className="studio-btn-outline px-3 py-1.5 text-xs"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Manage
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(selected) || detailLoading}
        onClose={() => setSelected(null)}
        title={selected ? `Booking ${selected.bookingNumber}` : 'Loading booking…'}
        subtitle={
          selected
            ? `${selected.bookingType} · ${selected.service?.name ?? ''}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {detailLoading || !selected ? (
          <div className="flex items-center justify-center py-10 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading booking details…
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
              <div>
                <p className="text-xs text-slate-500">Customer</p>
                <p className="font-semibold text-studio-navy">
                  {selected.customer?.user?.fullName} ({selected.customer?.user?.email})
                </p>
              </div>
              <StatusBadge status={selected.status} />
            </div>

            {selected.customerRequirements && (
              <div className="rounded-xl border border-slate-200 p-3.5 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Customer Requirements
                </p>
                <p className="mt-1 text-slate-700">{selected.customerRequirements}</p>
              </div>
            )}

            {selected.invoices && selected.invoices.length > 0 && (
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-2 text-xs">
                <p className="font-bold uppercase tracking-wider text-slate-400">
                  Linked Invoices
                </p>
                {selected.invoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"
                  >
                    <div>
                      <p className="font-semibold text-studio-navy">{inv.invoiceNumber}</p>
                      <p className="text-slate-500">
                        Total: {inv.currencyCode} {inv.totalAmount} · Paid: {inv.currencyCode}{' '}
                        {inv.amountPaid} · Due: {inv.currencyCode} {inv.balanceDue}
                      </p>
                    </div>
                    <StatusBadge status={inv.status} />
                  </div>
                ))}
              </div>
            )}

            {/* Admin Decision Controls for PENDING_APPROVAL / CHANGES_REQUESTED */}
            {(selected.status === 'PENDING_APPROVAL' ||
              selected.status === 'CHANGES_REQUESTED') && (
              <div className="space-y-3 rounded-xl border border-brand-200 bg-brand-50/50 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-brand-800">
                  Admin Review Decision
                </p>
                <textarea
                  rows={2}
                  value={decisionNote}
                  onChange={(e) => setDecisionNote(e.target.value)}
                  placeholder="Optional notes, or required reason if rejecting / requesting changes…"
                  className="studio-input"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision('APPROVE')}
                    className="studio-btn-gold text-xs"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve Booking
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision('REQUIRE_QUOTATION')}
                    className="studio-btn-navy text-xs"
                  >
                    Require Custom Quotation
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision('REQUEST_CHANGES')}
                    className="studio-btn-outline text-xs"
                  >
                    Request Changes
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision('REJECT')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </button>
                </div>
              </div>
            )}

            {/* Confirmation Check Section */}
            {[
              'APPROVED',
              'QUOTATION_ACCEPTED',
              'AWAITING_CONTRACT',
              'AWAITING_PAYMENT',
              'PARTIALLY_PAID',
            ].includes(selected.status) && (
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  Confirm Booking
                </p>
                <p className="text-xs text-slate-600">
                  Requires accepted quotation (if custom), accepted contract (if issued),
                  and verified deposit payment unless explicitly waived with an audited
                  reason.
                </p>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={waiveDeposit}
                    onChange={(e) => setWaiveDeposit(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Waive deposit requirement (audited Admin override)
                </label>
                {waiveDeposit && (
                  <input
                    type="text"
                    value={waiveReason}
                    onChange={(e) => setWaiveReason(e.target.value)}
                    placeholder="Reason for deposit waiver (required)…"
                    className="studio-input"
                  />
                )}
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirm}
                  className="studio-btn-gold text-xs"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Confirm Booking
                </button>
              </div>
            )}

            {/* Create Photography Job once Confirmed */}
            {selected.status === 'CONFIRMED' && !selected.photographyJob && (
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <p className="text-sm font-semibold text-studio-navy">
                    Ready for Photography Job
                  </p>
                  <p className="text-xs text-slate-500">
                    Booking is confirmed. Create a job to assign a photographer.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCreateJob}
                  className="studio-btn-gold text-xs"
                >
                  <Briefcase className="h-4 w-4" />
                  Create Job
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
