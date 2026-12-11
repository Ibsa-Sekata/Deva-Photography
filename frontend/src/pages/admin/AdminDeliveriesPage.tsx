import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Search, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import TelegramContactBadge from '../../components/common/TelegramContactBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import { fetchAdminBookings } from '../../services/booking.service';
import {
  deleteAdminDelivery,
  fetchAdminDeliveries,
  upsertAdminBookingDelivery,
} from '../../services/delivery.service';
import type {
  BookingSummary,
  DeliveryChannel,
  ExternalDelivery,
  ExternalDeliveryStatus,
} from '../../types';

const CHANNELS: DeliveryChannel[] = ['TELEGRAM', 'WHATSAPP', 'INSTAGRAM', 'FACEBOOK', 'OTHER'];
const STATUSES: ExternalDeliveryStatus[] = [
  'DELIVERED',
  'READY',
  'SENT',
  'CUSTOMER_CONFIRMED',
  'FAILED',
  'RETRYING',
];

export default function AdminDeliveriesPage() {
  const [deliveries, setDeliveries] = useState<ExternalDelivery[]>([]);
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [bookingId, setBookingId] = useState('');
  const [channel, setChannel] = useState<DeliveryChannel>('TELEGRAM');
  const [status, setStatus] = useState<ExternalDeliveryStatus>('DELIVERED');
  const [deliveredAt, setDeliveredAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [failureReason, setFailureReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ExternalDelivery | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [delivRes, bookRes] = await Promise.all([
        fetchAdminDeliveries({
          ...(statusFilter && { status: statusFilter }),
          ...(channelFilter && { channel: channelFilter }),
          ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
          pageSize: 50,
        }),
        fetchAdminBookings({ pageSize: 50 }),
      ]);
      setDeliveries(delivRes.items);
      setBookings(bookRes.items);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load external photo deliveries.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, channelFilter, debouncedSearch]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openEditModal = (d?: ExternalDelivery) => {
    if (d) {
      setBookingId(d.bookingId);
      setChannel(d.channel);
      setStatus(d.status);
      setDeliveredAt(
        d.deliveredAt ? new Date(d.deliveredAt).toISOString().slice(0, 16) : ''
      );
      setDeliveryNotes(d.deliveryNotes ?? '');
      setFailureReason(d.failureReason ?? '');
    } else {
      setBookingId('');
      setChannel('TELEGRAM');
      setStatus('DELIVERED');
      setDeliveredAt(new Date().toISOString().slice(0, 16));
      setDeliveryNotes('');
      setFailureReason('');
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingId) {
      toast.error('Choose a booking first.');
      return;
    }
    setSaving(true);
    try {
      await upsertAdminBookingDelivery(bookingId, {
        channel,
        status,
        deliveredAt: deliveredAt ? new Date(deliveredAt).toISOString() : null,
        deliveryNotes: deliveryNotes.trim() || null,
        failureReason: failureReason.trim() || null,
      });
      toast.success('External photo delivery record updated.');
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAdminDelivery(deleteTarget.id);
      toast.success(
        `Delivery tracking record for ${deleteTarget.booking?.bookingNumber ?? 'booking'} deleted.`
      );
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Telegram & Social Dispatch"
          title="External Photo Deliveries"
          subtitle="Open the customer's Telegram chat to send finished photographs manually outside PSMS, then record the delivery status here."
          actions={
            <button type="button" onClick={() => openEditModal()} className="studio-btn-gold">
              <Plus className="h-4 w-4" />
              Record / Update Delivery
            </button>
          }
        />

        <div className="studio-card p-4 grid gap-3 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search booking #, customer name, phone, or @telegram…"
              className="studio-input pl-10"
            />
          </div>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="studio-input"
          >
            <option value="">All Channels</option>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="studio-input"
          >
            <option value="">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading delivery records…
          </div>
        ) : deliveries.length === 0 ? (
          <EmptyState
            icon={Send}
            title="No delivery tracking records yet"
            description="Click 'Record / Update Delivery' once finished photos are ready or sent on Telegram."
          />
        ) : (
          <div className="studio-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Booking</th>
                    <th className="px-5 py-3.5">Customer & Telegram Chat</th>
                    <th className="px-5 py-3.5">Channel</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Notes / Timestamp</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {deliveries.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-studio-navy">
                          {d.booking?.bookingNumber ?? '—'}
                        </p>
                        <p className="text-xs text-slate-500">{d.booking?.service?.name}</p>
                      </td>
                      <td className="px-5 py-4 space-y-1">
                        <p className="font-medium text-slate-800">
                          {d.booking?.customer?.user?.fullName ?? '—'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {d.booking?.customer?.user?.phone || 'No phone'}
                        </p>
                        <TelegramContactBadge
                          compact
                          username={
                            d.booking?.customer?.user?.telegramUsername ??
                            d.booking?.customer?.telegramUsername
                          }
                          telegramLink={
                            d.booking?.customer?.user?.telegramLink ??
                            d.booking?.customer?.telegramLink
                          }
                        />
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={d.channel} />
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={d.status} />
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-600 max-w-xs">
                        {d.deliveredAt && (
                          <p className="font-medium">
                            Sent: {new Date(d.deliveredAt).toLocaleString()}
                          </p>
                        )}
                        {d.deliveryNotes && <p className="truncate">{d.deliveryNotes}</p>}
                        {d.failureReason && (
                          <p className="text-rose-600 font-medium">Issue: {d.failureReason}</p>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(d)}
                          className="studio-btn-outline px-3 py-1.5 text-xs"
                        >
                          Update Status
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(d)}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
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
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record External Photo Delivery"
        subtitle="Log delivery manually after sending photos outside PSMS (e.g. via Telegram)."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Booking *</label>
            <select
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
              className="studio-input mt-1"
              required
            >
              <option value="">Select booking…</option>
              {bookings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bookingNumber} — {b.customer?.user?.fullName} ({b.status})
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Channel *</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as DeliveryChannel)}
                className="studio-input mt-1"
              >
                {CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Status *</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ExternalDeliveryStatus)}
                className="studio-input mt-1"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Delivered Timestamp (Optional)
            </label>
            <input
              type="datetime-local"
              value={deliveredAt}
              onChange={(e) => setDeliveredAt(e.target.value)}
              className="studio-input mt-1"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Delivery Notes (e.g. Telegram chat/album notes)
            </label>
            <textarea
              rows={2}
              value={deliveryNotes}
              onChange={(e) => setDeliveryNotes(e.target.value)}
              className="studio-input mt-1"
            />
          </div>

          {(status === 'FAILED' || status === 'RETRYING') && (
            <div>
              <label className="block text-xs font-semibold text-rose-700">
                Failure / Retry Reason
              </label>
              <textarea
                rows={2}
                value={failureReason}
                onChange={(e) => setFailureReason(e.target.value)}
                className="studio-input mt-1 border-rose-200"
              />
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="studio-btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="studio-btn-gold">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Delivery Status
            </button>
          </div>
        </form>
      </Modal>

      <DeleteConfirmationModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        recordName={`${deleteTarget?.booking?.bookingNumber ?? 'Booking'} (${deleteTarget?.channel ?? 'TELEGRAM'})`}
        recordType="External Delivery Record"
        details={deleteTarget ? [{ label: 'Status', value: deleteTarget.status }] : undefined}
        consequences="Permanently deletes this delivery tracking entry while keeping the booking and customer intact."
        confirmLabel="Permanently Delete"
      />
    </DashboardLayout>
  );
}
