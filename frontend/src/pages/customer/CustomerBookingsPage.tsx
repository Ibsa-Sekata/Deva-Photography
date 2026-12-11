import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CalendarDays,
  Eye,
  Loader2,
  Plus,
  Send,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import BookingDetailsModal from '../../components/bookings/BookingDetailsModal';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';
import { clearApiReadCache, getApiErrorMessage } from '../../services/api';
import {
  cancelMyBooking,
  fetchMyBookingDetail,
  fetchMyBookings,
  respondToBookingProposal,
  submitMyBooking,
} from '../../services/booking.service';
import type { BookingSummary } from '../../types';
import {
  formatDecimalCurrency,
  getSimplifiedPaymentStatusMeta,
} from '../../utils/decimalMoney';

export default function CustomerBookingsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<BookingSummary | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [acting, setActing] = useState(false);
  const autoOpenedDeepLinkRef = useRef<string | null>(null);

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

  const openDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const detail = await fetchMyBookingDetail(id);
      setSelected(detail);
      return detail;
    } catch (err) {
      toast.error(getApiErrorMessage(err));
      return null;
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const bookingIdParam = searchParams.get('bookingId');
    if (loading || !bookingIdParam) return;
    if (autoOpenedDeepLinkRef.current === bookingIdParam) return;
    autoOpenedDeepLinkRef.current = bookingIdParam;

    if (bookings.some((b) => b.id === bookingIdParam)) {
      void openDetail(bookingIdParam);
    }
  }, [bookings, loading, openDetail, searchParams]);

  const handleCloseModal = () => {
    setSelected(null);
    if (searchParams.has('bookingId') || searchParams.has('quotationId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('bookingId');
      next.delete('quotationId');
      setSearchParams(next, { replace: true });
    }
  };

  const handleProposalResponse = async (bookingId: string, decision: 'ACCEPT' | 'DECLINE') => {
    setActing(true);
    try {
      await respondToBookingProposal(bookingId, { decision });
      clearApiReadCache();
      await loadBookings();
      toast.success(
        decision === 'ACCEPT'
          ? 'Proposed studio date accepted!'
          : 'Proposed date declined; studio will follow up.'
      );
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
      clearApiReadCache();
      toast.success('Booking cancelled.');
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
      clearApiReadCache();
      toast.success('Booking submitted for Admin review.');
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
          title="My Bookings"
          subtitle="Check your session bookings, total agreed price, amount paid, and remaining balance."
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
            description="Browse our photography services to submit your first booking request."
            action={
              <Link to="/customer/services" className="studio-btn-gold">
                <Plus className="h-4 w-4" />
                Browse Services
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {bookings.map((b) => {
              const fin = b.financeSummary;
              const currency = fin?.currencyCode ?? 'ETB';
              const payMeta = getSimplifiedPaymentStatusMeta(fin?.paymentStatus);

              return (
                <div key={b.id} className="studio-card p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <button
                        type="button"
                        onClick={() => void openDetail(b.id)}
                        className="font-bold text-studio-navy hover:text-brand-600 hover:underline text-left"
                      >
                        {b.bookingNumber}
                      </button>
                      <p className="text-sm text-slate-600">
                        {b.service?.name ?? 'Photography Service'}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StatusBadge status={b.status} />
                      {b.externalDelivery && (
                        <StatusBadge status={b.externalDelivery.status} />
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Booking Date</span>
                      <span className="font-medium text-studio-navy">
                        {new Date(b.requestedDate).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Total Price</span>
                      <span className="font-semibold text-studio-navy">
                        {formatDecimalCurrency(fin?.totalPrice, currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Remaining Amount</span>
                      <span className="font-bold text-studio-navy">
                        {formatDecimalCurrency(fin?.remainingBalance, currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-slate-500">Payment Status</span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${payMeta.badgeClass}`}
                      >
                        {payMeta.label}
                      </span>
                    </div>
                  </div>

                  {b.proposedDate && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs space-y-2">
                      <p className="font-semibold text-amber-900">
                        Alternative Date Proposed:{' '}
                        {new Date(b.proposedDate).toLocaleDateString()}
                        {b.proposedStartTime
                          ? ` at ${new Date(b.proposedStartTime).toISOString().slice(11, 16)}`
                          : ''}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={acting}
                          onClick={() => void handleProposalResponse(b.id, 'ACCEPT')}
                          className="studio-btn-gold px-2.5 py-1 text-[11px]"
                        >
                          Accept Date
                        </button>
                        <button
                          type="button"
                          disabled={acting}
                          onClick={() => void handleProposalResponse(b.id, 'DECLINE')}
                          className="studio-btn-outline px-2.5 py-1 text-[11px]"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                    {(b.status === 'DRAFT' || b.status === 'CHANGES_REQUESTED') && (
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => void handleSubmitDraft(b.id)}
                        className="studio-btn-outline px-3 py-1.5 text-xs"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Submit Request
                      </button>
                    )}
                    {[
                      'DRAFT',
                      'PENDING_APPROVAL',
                      'CHANGES_REQUESTED',
                      'QUOTATION_SENT',
                      'AWAITING_PAYMENT',
                    ].includes(b.status) && (
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => void handleCancel(b.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void openDetail(b.id)}
                      className="studio-btn-gold px-3.5 py-1.5 text-xs"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View Details
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <BookingDetailsModal
        booking={selected}
        open={Boolean(selected) || detailLoading}
        loading={detailLoading}
        mode="CUSTOMER"
        customerFallbackName={user?.fullName}
        onClose={handleCloseModal}
        onPaymentSubmitted={async () => {
          if (selected) {
            await openDetail(selected.id);
          }
          await loadBookings();
        }}
      />
    </DashboardLayout>
  );
}
