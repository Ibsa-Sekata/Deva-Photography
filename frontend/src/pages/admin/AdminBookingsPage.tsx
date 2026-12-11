import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  CalendarDays,
  Eye,
  Loader2,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import AdminManageBookingModal from '../../components/bookings/AdminManageBookingModal';
import BookingDetailsModal from '../../components/bookings/BookingDetailsModal';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import TelegramContactBadge from '../../components/common/TelegramContactBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import {
  deleteAdminBooking,
  fetchAdminBookingDeleteSummary,
  fetchAdminBookingDetail,
  fetchAdminBookings,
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
  const [detailsBooking, setDetailsBooking] = useState<BookingSummary | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<BookingSummary | null>(null);
  const [deleteSummary, setDeleteSummary] = useState<BookingDeleteSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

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

  const openViewDetails = async (id: string) => {
    setDetailsLoading(true);
    try {
      const detail = await fetchAdminBookingDetail(id);
      setDetailsBooking(detail);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDetailsLoading(false);
    }
  };

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const detail = await fetchAdminBookingDetail(id);
      setSelected(detail);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDetailLoading(false);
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
                    <th className="px-5 py-3.5">Service</th>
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
                          <button
                            type="button"
                            onClick={() => void openViewDetails(b.id)}
                            className="font-semibold text-studio-navy hover:text-brand-600 hover:underline text-left"
                          >
                            {b.bookingNumber}
                          </button>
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
                            {b.service?.basePrice ? `From ETB ${b.service.basePrice}` : b.bookingType}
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
                            onClick={() => void openViewDetails(b.id)}
                            className="studio-btn-gold px-3 py-1.5 text-xs"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View Details
                          </button>
                          <button
                            type="button"
                            onClick={() => void openDetail(b.id)}
                            className="studio-btn-outline px-3 py-1.5 text-xs"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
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

      <BookingDetailsModal
        booking={detailsBooking}
        open={Boolean(detailsBooking) || detailsLoading}
        loading={detailsLoading}
        mode="ADMIN"
        onClose={() => setDetailsBooking(null)}
      />

      <AdminManageBookingModal
        booking={selected}
        open={Boolean(selected) || detailLoading}
        loading={detailLoading}
        onClose={() => setSelected(null)}
        onUpdated={async (updatedBooking) => {
          if (updatedBooking) {
            setSelected(updatedBooking);
          } else if (selected) {
            await openDetail(selected.id);
          }
          await loadBookings();
        }}
      />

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
    </DashboardLayout>
  );
}
