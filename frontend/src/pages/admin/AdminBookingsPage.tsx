import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  Search,
  Send,
  StickyNote,
  Trash2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import TelegramContactBadge from '../../components/common/TelegramContactBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import { createAdminStatement, downloadDocumentPdf } from '../../services/billing.service';
import {
  cancelAdminBooking,
  confirmAdminBooking,
  decideAdminBooking,
  deleteAdminBooking,
  fetchAdminBookingDeleteSummary,
  fetchAdminBookingDetail,
  fetchAdminBookings,
  proposeAdminBookingDate,
  rescheduleAdminBooking,
  updateAdminBookingNotes,
  type BookingDeleteSummary,
} from '../../services/booking.service';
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
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
];

export default function AdminBookingsPage() {
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [selected, setSelected] = useState<BookingSummary | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [decisionNote, setDecisionNote] = useState('');
  const [waiveDeposit, setWaiveDeposit] = useState(false);
  const [waiveReason, setWaiveReason] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [proposedDate, setProposedDate] = useState('');
  const [proposedStartTime, setProposedStartTime] = useState('');
  const [proposalNotes, setProposalNotes] = useState('');
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleNotes, setRescheduleNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BookingSummary | null>(null);
  const [deleteSummary, setDeleteSummary] = useState<BookingDeleteSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<BookingSummary | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminBookings({
        ...(statusFilter && { status: statusFilter }),
        ...(typeFilter && { bookingType: typeFilter }),
        ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
        ...(fromDate && { fromDate }),
        ...(toDate && { toDate }),
        pageSize: 50,
      });
      setBookings(res.items);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, debouncedSearch, fromDate, toDate]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    setDecisionNote('');
    setWaiveDeposit(false);
    setWaiveReason('');
    setProposalNotes('');
    setRescheduleNotes('');
    try {
      const detail = await fetchAdminBookingDetail(id);
      setSelected(detail);
      setInternalNotes(detail.internalNotes ?? '');
      const dateStr = detail.requestedDate ? detail.requestedDate.slice(0, 10) : '';
      const timeStr = detail.requestedStartTime
        ? new Date(detail.requestedStartTime).toISOString().slice(11, 16)
        : '';
      setProposedDate(dateStr);
      setProposedStartTime(timeStr);
      setRescheduleDate(dateStr);
      setRescheduleTime(timeStr);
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

  const handleSaveNotes = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      const updated = await updateAdminBookingNotes(selected.id, internalNotes.trim() || null);
      setSelected(updated);
      toast.success('Internal studio notes saved (hidden from customers).');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleProposeAlternativeDate = async () => {
    if (!selected || !proposedDate) {
      toast.error('Select a proposed alternative date.');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await proposeAdminBookingDate(selected.id, {
        proposedDate,
        ...(proposedStartTime && { proposedStartTime }),
        ...(proposalNotes.trim() && { proposalNotes: proposalNotes.trim() }),
      });
      setSelected(updated);
      toast.success('Alternative appointment date proposed to customer.');
      await loadBookings();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReschedule = async () => {
    if (!selected || !rescheduleDate) {
      toast.error('Select a new appointment date.');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await rescheduleAdminBooking(selected.id, {
        requestedDate: rescheduleDate,
        ...(rescheduleTime && { requestedStartTime: rescheduleTime }),
        ...(rescheduleNotes.trim() && { notes: rescheduleNotes.trim() }),
      });
      setSelected(updated);
      toast.success('Appointment rescheduled.');
      await loadBookings();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleIssueStatement = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      const stmt = await createAdminStatement(selected.id, {});
      toast.success(`Booking Statement ${stmt.statementNumber} issued.`);
      await openDetail(selected.id);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const openDeleteModal = async (b: BookingSummary) => {
    setDeleteTarget(b);
    setDeleteSummary(null);
    setSummaryLoading(true);
    try {
      const summary = await fetchAdminBookingDeleteSummary(b.id);
      setDeleteSummary(summary);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load booking dependencies.'));
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAdminBooking(deleteTarget.id);
      toast.success(`Booking ${deleteTarget.bookingNumber} and all dependent records deleted permanently.`);
      if (selected?.id === deleteTarget.id) setSelected(null);
      setDeleteTarget(null);
      setDeleteSummary(null);
      await loadBookings();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleConfirmCancel = async (reason?: string) => {
    if (!cancelTarget) return;
    try {
      await cancelAdminBooking(cancelTarget.id, reason);
      toast.success(`Booking ${cancelTarget.bookingNumber} cancelled.`);
      if (selected?.id === cancelTarget.id) await openDetail(cancelTarget.id);
      setCancelTarget(null);
      await loadBookings();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Operations"
          title="Bookings & Schedule Management"
          subtitle="Approve requests, prevent scheduling conflicts, contact customers via Telegram, and issue statements."
          actions={
            <Link to="/admin/appointments" className="studio-btn-outline">
              <CalendarClock className="h-4 w-4" />
              Appointments Calendar
            </Link>
          }
        />

        {/* Filters */}
        <div className="studio-card p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search booking #, customer, phone, or @telegram…"
              className="studio-input pl-10"
            />
          </div>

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
            <option value="">All Types</option>
            <option value="STANDARD">STANDARD</option>
            <option value="CUSTOM">CUSTOM</option>
          </select>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              aria-label="From date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="studio-input text-xs"
            />
            <input
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="studio-input text-xs"
            />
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
                    <th className="px-5 py-3.5">Customer & Telegram</th>
                    <th className="px-5 py-3.5">Service / Package</th>
                    <th className="px-5 py-3.5">Session Date</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {bookings.map((b) => {
                    const tgHandle =
                      b.customer?.user?.telegramUsername ?? b.customer?.telegramUsername;
                    const tgLink = b.customer?.user?.telegramLink ?? b.customer?.telegramLink;

                    return (
                      <tr key={b.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-studio-navy">{b.bookingNumber}</p>
                          <p className="text-xs text-slate-500">{b.bookingType}</p>
                        </td>
                        <td className="px-5 py-4 space-y-1">
                          <p className="font-medium text-slate-800">
                            {b.customer?.user?.fullName ?? '—'}
                          </p>
                          <p className="text-xs text-slate-500">
                            {b.customer?.user?.phone || b.customer?.user?.email || '—'}
                          </p>
                          <TelegramContactBadge compact username={tgHandle} telegramLink={tgLink} />
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-medium text-slate-800">{b.service?.name ?? '—'}</p>
                          <p className="text-xs text-slate-500">
                            {b.package ? `${b.package.name} (ETB ${b.package.price})` : 'Custom Request'}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-600">
                          <p>{new Date(b.requestedDate).toLocaleDateString()}</p>
                          {b.requestedStartTime && (
                            <p className="text-slate-500">
                              {new Date(b.requestedStartTime).toISOString().slice(11, 16)}
                            </p>
                          )}
                          {b.proposedDate && (
                            <p className="mt-0.5 text-amber-700 font-medium">
                              Proposed: {new Date(b.proposedDate).toLocaleDateString()}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-4 space-y-1">
                          <StatusBadge status={b.status} />
                          {b.externalDelivery && (
                            <div className="text-[11px] text-slate-500">
                              Delivery: <StatusBadge status={b.externalDelivery.status} />
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-4 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => void openDetail(b.id)}
                            className="studio-btn-outline px-3 py-1.5 text-xs"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Manage
                          </button>
                          <button
                            type="button"
                            onClick={() => void openDeleteModal(b)}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })}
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
            ? `${selected.bookingType} · ${selected.service?.name ?? ''} · ${new Date(
                selected.requestedDate
              ).toLocaleDateString()}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {detailLoading || !selected ? (
          <div className="flex items-center justify-center py-10 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading booking details…
          </div>
        ) : (
          <div className="space-y-5">
            {/* Customer & Telegram */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
              <div className="space-y-1">
                <p className="text-xs text-slate-500">Customer Contact</p>
                <p className="font-semibold text-studio-navy">
                  {selected.customer?.user?.fullName} ·{' '}
                  {selected.customer?.user?.phone || selected.customer?.user?.email || 'No phone'}
                </p>
                <TelegramContactBadge
                  username={
                    selected.customer?.user?.telegramUsername ??
                    selected.customer?.telegramUsername
                  }
                  telegramLink={
                    selected.customer?.user?.telegramLink ?? selected.customer?.telegramLink
                  }
                />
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

            {/* Admin Decision Controls */}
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
                    onClick={() => void handleDecision('APPROVE')}
                    className="studio-btn-gold text-xs"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve Booking
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleDecision('REQUIRE_QUOTATION')}
                    className="studio-btn-navy text-xs"
                  >
                    Require Custom Quotation
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleDecision('REQUEST_CHANGES')}
                    className="studio-btn-outline text-xs"
                  >
                    Request Changes
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleDecision('REJECT')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </button>
                </div>
              </div>
            )}

            {/* Propose Alternative Date OR Reschedule */}
            {!['COMPLETED', 'REJECTED', 'CANCELLED'].includes(selected.status) && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Propose Alternative Date (Needs Customer Accept)
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={proposedDate}
                      onChange={(e) => setProposedDate(e.target.value)}
                      className="studio-input text-xs"
                    />
                    <input
                      type="time"
                      value={proposedStartTime}
                      onChange={(e) => setProposedStartTime(e.target.value)}
                      className="studio-input text-xs"
                    />
                  </div>
                  <input
                    type="text"
                    value={proposalNotes}
                    onChange={(e) => setProposalNotes(e.target.value)}
                    placeholder="Reason for proposing new time…"
                    className="studio-input text-xs"
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleProposeAlternativeDate()}
                    className="studio-btn-outline w-full text-xs"
                  >
                    Send Alternative Proposal
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Direct Admin Reschedule
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      className="studio-input text-xs"
                    />
                    <input
                      type="time"
                      value={rescheduleTime}
                      onChange={(e) => setRescheduleTime(e.target.value)}
                      className="studio-input text-xs"
                    />
                  </div>
                  <input
                    type="text"
                    value={rescheduleNotes}
                    onChange={(e) => setRescheduleNotes(e.target.value)}
                    placeholder="Reschedule notes…"
                    className="studio-input text-xs"
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleReschedule()}
                    className="studio-btn-navy w-full text-xs"
                  >
                    Reschedule Appointment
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
                  Confirm Booking Slot
                </p>
                <p className="text-xs text-slate-600">
                  Locks the studio calendar slot (checks conflicts). Requires deposit payment
                  unless waived below.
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
                  onClick={() => void handleConfirm()}
                  className="studio-btn-gold text-xs"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Confirm Booking
                </button>
              </div>
            )}

            {/* Booking Statements & Invoices PDF actions */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Statements &amp; Invoices
                </p>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleIssueStatement()}
                  className="studio-btn-outline px-3 py-1.5 text-xs"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Issue Booking Statement
                </button>
              </div>

              {selected.statements && selected.statements.length > 0 && (
                <div className="space-y-1.5">
                  {selected.statements.map((st) => (
                    <div
                      key={st.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
                    >
                      <span>
                        <strong>{st.statementNumber}</strong> · Agreed: {st.currencyCode}{' '}
                        {st.agreedAmount} · Due: {st.currencyCode} {st.remainingBalance}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void downloadDocumentPdf('statement', st.id, `${st.statementNumber}.pdf`)
                        }
                        className="font-semibold text-brand-600 hover:underline"
                      >
                        Download PDF
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {selected.invoices && selected.invoices.length > 0 && (
                <div className="space-y-1.5">
                  {selected.invoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
                    >
                      <span>
                        <strong>{inv.invoiceNumber}</strong> · Paid {inv.currencyCode} {inv.amountPaid}{' '}
                        / {inv.totalAmount}
                      </span>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={inv.status} />
                        <button
                          type="button"
                          onClick={() =>
                            void downloadDocumentPdf('invoice', inv.id, `${inv.invoiceNumber}.pdf`)
                          }
                          className="font-semibold text-brand-600 hover:underline"
                        >
                          PDF
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Admin-only Internal Notes */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                <StickyNote className="h-3.5 w-3.5 text-brand-500" />
                Internal Studio Notes (Admin-Only)
              </p>
              <textarea
                rows={2}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Private staff notes — never visible to the customer…"
                className="studio-input bg-white"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSaveNotes()}
                  className="studio-btn-outline text-xs"
                >
                  Save Internal Notes
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  {!['COMPLETED', 'REJECTED', 'CANCELLED'].includes(selected.status) && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(selected)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel Booking
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void openDeleteModal(selected)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Booking
                  </button>
                  <Link
                    to="/admin/deliveries"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:underline"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Record Telegram Photo Delivery
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <DeleteConfirmationModal
        open={Boolean(deleteTarget)}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteSummary(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Permanently Delete Booking?"
        message="This will permanently delete this booking and every associated appointment, statement, quotation, contract, invoice, payment, receipt file, external delivery record, and feedback entry. This cannot be undone."
        recordName={deleteTarget?.bookingNumber ?? ''}
        recordType="Booking Record"
        detailsLoading={summaryLoading}
        details={
          deleteSummary
            ? [
                { label: 'Customer', value: deleteSummary.customerName },
                { label: 'Appointments', value: deleteSummary.counts.appointments },
                { label: 'Invoices', value: deleteSummary.counts.invoices },
                { label: 'Payments', value: deleteSummary.counts.payments },
                { label: 'Statements / Quotes', value: deleteSummary.counts.statements + deleteSummary.counts.quotations },
                {
                  label: 'Contracts / Deliveries / Reviews',
                  value:
                    deleteSummary.counts.contracts +
                    deleteSummary.counts.externalDeliveries +
                    deleteSummary.counts.feedback,
                },
              ]
            : undefined
        }
        consequences={[
          'All dependent invoices, payment records, verification events, uploaded receipts, statements, quotations, contracts, deliveries, and feedback for this booking will be permanently deleted.',
          'The customer account itself is preserved, and an Admin deletion audit entry is retained.',
        ]}
        confirmLabel="Permanently Delete"
        requireTypedDelete
      />

      <DeleteConfirmationModal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
        title="Cancel Booking?"
        message="Are you sure you want to cancel this booking? Financial and historical records remain preserved."
        recordName={cancelTarget?.bookingNumber ?? ''}
        recordType="Booking Cancellation"
        consequences="Booking status will be updated to CANCELLED and customer will be notified."
        confirmLabel="Confirm Cancellation"
        requireReason
        reasonLabel="Cancellation Reason"
      />
    </DashboardLayout>
  );
}
