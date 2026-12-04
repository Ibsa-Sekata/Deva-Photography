import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  CheckCircle2,
  Eye,
  Loader2,
  Plus,
  Send,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage } from '../../services/api';
import {
  cancelMyBooking,
  fetchMyBookingDetail,
  fetchMyBookings,
  respondToContract,
  respondToQuotation,
  submitMyBooking,
} from '../../services/booking.service';
import type { BookingSummary } from '../../types';

export default function CustomerBookingsPage() {
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<BookingSummary | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [acting, setActing] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMyBookings({ pageSize: 50 });
      setBookings(res.items);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load your bookings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const detail = await fetchMyBookingDetail(id);
      setSelected(detail);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleQuoteDecision = async (quotationId: string, decision: 'ACCEPT' | 'REJECT') => {
    if (!selected) return;
    setActing(true);
    try {
      await respondToQuotation(quotationId, decision);
      toast.success(`Quotation ${decision === 'ACCEPT' ? 'accepted' : 'rejected'}.`);
      await openDetail(selected.id);
      await loadBookings();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActing(false);
    }
  };

  const handleContractDecision = async (contractId: string, decision: 'ACCEPT' | 'DECLINE') => {
    if (!selected) return;
    setActing(true);
    try {
      await respondToContract(contractId, decision);
      toast.success(`Contract ${decision === 'ACCEPT' ? 'accepted' : 'declined'}.`);
      await openDetail(selected.id);
      await loadBookings();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActing(false);
    }
  };

  const handleCancel = async (id: string) => {
    setActing(true);
    try {
      await cancelMyBooking(id, 'Cancelled by customer.');
      toast.success('Booking cancelled.');
      setSelected(null);
      await loadBookings();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActing(false);
    }
  };

  const handleSubmitDraft = async (id: string) => {
    setActing(true);
    try {
      await submitMyBooking(id);
      toast.success('Booking submitted for Admin review.');
      await openDetail(id);
      await loadBookings();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActing(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Self-Service"
          title="My Bookings, Quotations & Contracts"
          subtitle="Track booking approvals, respond to custom quotations, and review service agreements."
          actions={
            <Link to="/customer/services" className="studio-btn-gold">
              <Plus className="h-4 w-4" />
              New Booking Request
            </Link>
          }
        />

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading your bookings…
          </div>
        ) : bookings.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="You have no bookings yet"
            description="Browse our photography services and packages to submit your first booking request."
            action={
              <Link to="/customer/services" className="studio-btn-gold">
                <Plus className="h-4 w-4" />
                Browse Services
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {bookings.map((b) => (
              <div key={b.id} className="studio-card p-6 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold text-studio-navy">{b.bookingNumber}</p>
                    <p className="text-sm text-slate-600">
                      {b.service?.name}{' '}
                      {b.package ? `· ${b.package.name}` : '· Custom Request'}
                    </p>
                  </div>
                  <StatusBadge status={b.status} />
                </div>

                <div className="text-xs text-slate-500 space-y-1">
                  <p>Requested Date: {new Date(b.requestedDate).toLocaleDateString()}</p>
                  {b.location && <p>Location: {b.location}</p>}
                  {b.rejectionReason && (
                    <p className="text-rose-700 font-medium">Reason: {b.rejectionReason}</p>
                  )}
                </div>

                <div className="flex justify-end border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => openDetail(b.id)}
                    className="studio-btn-outline px-3 py-1.5 text-xs"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Details, Quotes &amp; Contract
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(selected) || detailLoading}
        onClose={() => setSelected(null)}
        title={selected ? `Booking ${selected.bookingNumber}` : 'Loading booking…'}
        maxWidthClass="max-w-2xl"
      >
        {detailLoading || !selected ? (
          <div className="flex items-center justify-center py-10 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading…
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 p-4">
              <div>
                <p className="text-sm font-bold text-studio-navy">{selected.service?.name}</p>
                <p className="text-xs text-slate-500">
                  {selected.package?.name ?? 'Custom Request'} ·{' '}
                  {new Date(selected.requestedDate).toLocaleDateString()}
                </p>
              </div>
              <StatusBadge status={selected.status} />
            </div>

            {(selected.status === 'DRAFT' || selected.status === 'CHANGES_REQUESTED') && (
              <button
                type="button"
                disabled={acting}
                onClick={() => handleSubmitDraft(selected.id)}
                className="studio-btn-gold text-xs"
              >
                <Send className="h-4 w-4" />
                Submit for Admin Approval
              </button>
            )}

            {/* Quotations */}
            {selected.quotations && selected.quotations.filter((q) => q.status !== 'DRAFT').length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Custom Quotations
                </p>
                {selected.quotations
                  .filter((q) => q.status !== 'DRAFT')
                  .map((q) => (
                    <div key={q.id} className="rounded-xl border border-slate-200 p-4 space-y-2 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-studio-navy">
                          {q.quotationNumber} (v{q.versionNumber})
                        </span>
                        <StatusBadge status={q.status} />
                      </div>
                      <ul className="space-y-1 text-xs text-slate-600">
                        {q.items.map((it) => (
                          <li key={it.id} className="flex justify-between">
                            <span>
                              {it.description} × {it.quantity}
                            </span>
                            <span>
                              {q.currencyCode} {it.lineTotal}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <p className="font-bold text-brand-700 pt-1 border-t border-slate-100">
                        Total: {q.currencyCode} {q.totalAmount}
                      </p>
                      {q.status === 'SENT' && (
                        <div className="flex gap-2 pt-2">
                          <button
                            type="button"
                            disabled={acting}
                            onClick={() => handleQuoteDecision(q.id, 'ACCEPT')}
                            className="studio-btn-gold text-xs"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Accept Quotation
                          </button>
                          <button
                            type="button"
                            disabled={acting}
                            onClick={() => handleQuoteDecision(q.id, 'REJECT')}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                          >
                            <XCircle className="h-4 w-4" />
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            )}

            {/* Contract */}
            {selected.contract && selected.contract.status !== 'DRAFT' && (
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-studio-navy">
                    Contract {selected.contract.contractNumber}
                  </span>
                  <StatusBadge status={selected.contract.status} />
                </div>
                <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700 bg-slate-50 rounded-lg p-3">
                  {selected.contract.contractText}
                </p>
                {selected.contract.status === 'SENT' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => handleContractDecision(selected.contract!.id, 'ACCEPT')}
                      className="studio-btn-gold text-xs"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Accept Contract
                    </button>
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => handleContractDecision(selected.contract!.id, 'DECLINE')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                    >
                      <XCircle className="h-4 w-4" />
                      Decline
                    </button>
                  </div>
                )}
              </div>
            )}

            {[
              'DRAFT',
              'PENDING_APPROVAL',
              'CHANGES_REQUESTED',
              'QUOTATION_SENT',
              'AWAITING_PAYMENT',
            ].includes(selected.status) && (
              <div className="flex justify-end border-t border-slate-100 pt-3">
                <button
                  type="button"
                  disabled={acting}
                  onClick={() => handleCancel(selected.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <XCircle className="h-4 w-4" />
                  Cancel Booking
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
