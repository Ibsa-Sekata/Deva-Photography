import { useCallback, useEffect, useState } from 'react';
import { FileCheck2, Loader2, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import {
  deleteAdminContract,
  fetchAdminBookings,
  fetchBookingContract,
  sendAdminContract,
  upsertAdminContract,
} from '../../services/booking.service';
import type { BookingSummary, Contract } from '../../types';

export default function AdminContractsPage() {
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [contract, setContract] = useState<Contract | null>(null);
  const [contractText, setContractText] = useState('');
  const [sendImmediately, setSendImmediately] = useState(true);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetchAdminBookings({ pageSize: 50 })
      .then((res) => {
        setBookings(res.items);
        if (res.items.length > 0) setSelectedBookingId(res.items[0].id);
      })
      .catch((err) => notifyNavigationLoadError(err, 'Failed to load bookings.'))
      .finally(() => setLoading(false));
  }, []);

  const loadContract = useCallback(async (bookingId: string) => {
    if (!bookingId) return;
    try {
      const c = await fetchBookingContract(bookingId);
      setContract(c);
      setContractText(c.contractText);
    } catch {
      setContract(null);
      setContractText(
        'Deva Photography Studio agrees to provide the scheduled photography coverage and edited digital deliverables subject to studio deposit, cancellation, and revision policies.'
      );
    }
  }, []);

  useEffect(() => {
    if (selectedBookingId) {
      void loadContract(selectedBookingId);
    }
  }, [selectedBookingId, loadContract]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBookingId) return;
    setSubmitting(true);
    try {
      const saved = await upsertAdminContract(selectedBookingId, {
        contractText,
        sendImmediately,
      });
      setContract(saved);
      toast.success(sendImmediately ? 'Contract saved and sent.' : 'Draft contract saved.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSend = async () => {
    if (!contract) return;
    setSubmitting(true);
    try {
      const sent = await sendAdminContract(contract.id);
      setContract(sent);
      toast.success('Contract sent to customer.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteContract = async () => {
    if (!contract) return;
    setDeleting(true);
    try {
      await deleteAdminContract(contract.id);
      toast.success(`Contract ${contract.contractNumber} deleted.`);
      setConfirmDeleteOpen(false);
      setContract(null);
      setContractText(
        'Deva Photography Studio agrees to provide the scheduled photography coverage and edited digital deliverables subject to studio deposit, cancellation, and revision policies.'
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Commercial"
          title="Service Contracts"
          subtitle="Issue and track customer service agreements per booking."
        />

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading bookings…
          </div>
        ) : bookings.length === 0 ? (
          <EmptyState
            icon={FileCheck2}
            title="No bookings available"
            description="Contracts are attached to customer bookings. Once a booking exists, manage its agreement here."
          />
        ) : (
          <div className="studio-card p-6 space-y-5 max-w-4xl">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex-1 min-w-[260px]">
                <label className="block text-xs font-semibold text-slate-700">Booking</label>
                <select
                  value={selectedBookingId}
                  onChange={(e) => setSelectedBookingId(e.target.value)}
                  className="studio-input mt-1"
                >
                  {bookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bookingNumber} — {b.customer?.user?.fullName} ({b.status})
                    </option>
                  ))}
                </select>
              </div>
              {contract && (
                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono font-semibold text-slate-600">
                    {contract.contractNumber}
                  </span>
                  <StatusBadge status={contract.status} />
                </div>
              )}
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Contract Terms &amp; Agreement Text
                </label>
                <textarea
                  rows={8}
                  required
                  minLength={10}
                  disabled={contract?.status === 'ACCEPTED'}
                  value={contractText}
                  onChange={(e) => setContractText(e.target.value)}
                  className="studio-input mt-1 font-sans leading-relaxed"
                />
              </div>

              {contract?.status === 'ACCEPTED' ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs font-semibold text-emerald-700">
                    Accepted by customer on{' '}
                    {contract.acceptedByCustomerAt
                      ? new Date(contract.acceptedByCustomerAt).toLocaleString()
                      : '—'}
                    . Accepted contracts are locked for editing.
                  </p>
                  <button
                    type="button"
                    disabled={submitting || deleting}
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete Contract
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={sendImmediately}
                      onChange={(e) => setSendImmediately(e.target.checked)}
                      className="h-4 w-4 rounded"
                    />
                    Send to customer immediately
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {contract && contract.status !== 'ACCEPTED' && (
                      <button
                        type="button"
                        disabled={submitting || deleting}
                        onClick={() => setConfirmDeleteOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete Contract
                      </button>
                    )}
                    {contract?.status === 'DRAFT' && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleSend}
                        className="studio-btn-outline"
                      >
                        <Send className="h-4 w-4" />
                        Send Existing Draft
                      </button>
                    )}
                    <button type="submit" disabled={submitting} className="studio-btn-gold">
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      {sendImmediately ? 'Save & Send Contract' : 'Save Draft'}
                    </button>
                  </div>
                </div>
              )}
            </form>
          </div>
        )}
      </div>

      <DeleteConfirmationModal
        open={confirmDeleteOpen && Boolean(contract)}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDeleteContract}
        loading={deleting}
        title="Permanently Delete Service Contract?"
        recordType="Service Contract"
        recordName={contract?.contractNumber ?? ''}
        details={contract ? [{ label: 'Status', value: contract.status }] : undefined}
        requireTypedDelete
        confirmLabel="Permanently Delete"
        consequences={[
          'Permanently deletes this service contract from the selected booking.',
          'Preserves the booking, customer account, and any other booking records.',
        ]}
      />
    </DashboardLayout>
  );
}
