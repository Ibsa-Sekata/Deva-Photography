import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, Building2, CheckCircle2, CreditCard, Loader2, ShieldAlert, Upload } from 'lucide-react';
import { toast } from 'sonner';
import Modal from '../common/Modal';
import { fetchCustomerBankAccounts } from '../../services/admin.service';
import { getApiErrorMessage } from '../../services/api';
import { submitPaymentClaim } from '../../services/billing.service';
import type { BookingSummary, StudioBankAccount } from '../../types';
import {
  formatDecimalCurrency,
  getSimplifiedPaymentStatusMeta,
  isPositiveDecimal,
  normalizeDecimalString,
} from '../../utils/decimalMoney';

interface BookingDetailsModalProps {
  booking: BookingSummary | null;
  open: boolean;
  loading?: boolean;
  mode: 'ADMIN' | 'CUSTOMER';
  customerFallbackName?: string;
  onClose: () => void;
  onPaymentSubmitted?: () => Promise<void> | void;
}

export default function BookingDetailsModal({
  booking,
  open,
  loading = false,
  mode,
  customerFallbackName,
  onClose,
  onPaymentSubmitted,
}: BookingDetailsModalProps) {
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [bankAccounts, setBankAccounts] = useState<StudioBankAccount[]>([]);
  const [bankLoading, setBankLoading] = useState(false);
  const [bankName, setBankName] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const [transferDate, setTransferDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payAmount, setPayAmount] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const finance = booking?.financeSummary;
  const currency = finance?.currencyCode ?? 'ETB';
  const totalPriceStr = finance?.totalPrice ?? null;
  const totalPaidStr = finance?.totalPaid ?? '0.00';
  const remainingStr = finance?.remainingBalance ?? null;
  const statusMeta = getSimplifiedPaymentStatusMeta(finance?.paymentStatus);

  const activeInvoice = useMemo(
    () => (booking?.invoices ?? []).find((inv) => inv.status !== 'VOID') ?? null,
    [booking?.invoices]
  );

  const bookingClosed =
    booking?.status === 'CANCELLED' || booking?.status === 'REJECTED';
  const isBalanceDue =
    totalPriceStr !== null && isPositiveDecimal(remainingStr);
  const canCustomerPay =
    mode === 'CUSTOMER' &&
    Boolean(activeInvoice) &&
    isBalanceDue &&
    !bookingClosed;

  useEffect(() => {
    setShowPaymentForm(false);
    setTransactionRef('');
    setReceiptFile(null);
    setPayAmount(normalizeDecimalString(remainingStr) ?? '');
  }, [booking?.id, remainingStr, open]);

  useEffect(() => {
    if (!open || !showPaymentForm || mode !== 'CUSTOMER') return;
    let active = true;
    setBankLoading(true);
    fetchCustomerBankAccounts()
      .then((accounts) => {
        if (!active) return;
        const activeOnly = accounts.filter((a) => a.isActive);
        setBankAccounts(activeOnly);
        if (activeOnly.length > 0) {
          setBankName((prev) => prev || activeOnly[0].bankName);
        }
      })
      .catch(() => {
        // Non-blocking fallback to manual bank name entry
      })
      .finally(() => {
        if (active) setBankLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, showPaymentForm, mode]);

  const handleSubmitPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeInvoice) return;

    const normalizedAmount = normalizeDecimalString(payAmount);
    if (!normalizedAmount || !isPositiveDecimal(normalizedAmount)) {
      toast.error('Please enter a valid positive payment amount.');
      return;
    }
    if (!bankName.trim()) {
      toast.error('Please select or enter the bank name.');
      return;
    }
    if (transactionRef.trim().length < 3) {
      toast.error('Please enter your transaction reference.');
      return;
    }
    if (!receiptFile) {
      toast.error('Please attach your bank transfer receipt.');
      return;
    }

    const fd = new FormData();
    fd.append('bankName', bankName.trim());
    fd.append('transactionReference', transactionRef.trim());
    fd.append('transferDate', transferDate);
    fd.append('amount', normalizedAmount);
    fd.append('receipt', receiptFile);

    setSubmitting(true);
    try {
      await submitPaymentClaim(activeInvoice.id, fd);
      toast.success('Payment receipt submitted for verification.');
      setShowPaymentForm(false);
      setTransactionRef('');
      setReceiptFile(null);
      if (onPaymentSubmitted) {
        await onPaymentSubmitted();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const customerName =
    booking?.customer?.user?.fullName || customerFallbackName || '—';
  const serviceDisplay = booking?.service?.name ?? 'Photography Session';
  const bookingDateDisplay = booking
    ? `${new Date(booking.requestedDate).toLocaleDateString()}${
        booking.requestedStartTime
          ? ` at ${new Date(booking.requestedStartTime).toISOString().slice(11, 16)}`
          : ''
      }`
    : '—';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Booking Details"
      subtitle={booking ? booking.bookingNumber : undefined}
      maxWidthClass="max-w-lg"
    >
      {loading || !booking ? (
        <div className="flex items-center justify-center py-10 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
          Loading booking details…
        </div>
      ) : showPaymentForm && mode === 'CUSTOMER' && activeInvoice ? (
        <form onSubmit={handleSubmitPayment} className="space-y-4">
          <button
            type="button"
            onClick={() => setShowPaymentForm(false)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-studio-navy"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Booking Details
          </button>

          <div className="rounded-xl border border-brand-200 bg-brand-50/40 p-3.5 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Remaining Amount</span>
            <span className="font-serif text-lg font-bold text-studio-navy">
              {formatDecimalCurrency(remainingStr, currency)}
            </span>
          </div>

          {bankLoading ? (
            <p className="text-xs text-slate-500">Loading studio bank accounts…</p>
          ) : bankAccounts.length > 0 ? (
            <div className="space-y-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Building2 className="h-3.5 w-3.5 text-brand-500" />
                Studio Bank Accounts
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {bankAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px]"
                  >
                    <p className="font-bold text-studio-navy">{acc.bankName}</p>
                    <p className="text-slate-600">{acc.accountHolder}</p>
                    <p className="font-mono font-semibold text-studio-navy">{acc.accountNumber}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>Enter the bank details provided by the studio.</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Bank Name *
              </label>
              {bankAccounts.length > 0 ? (
                <select
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="studio-input text-xs"
                  required
                >
                  {bankAccounts.map((acc) => (
                    <option key={acc.id} value={acc.bankName}>
                      {acc.bankName} ({acc.accountNumber})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="e.g. Commercial Bank of Ethiopia"
                  className="studio-input text-xs"
                />
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="studio-input text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Transaction Reference *
              </label>
              <input
                type="text"
                required
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                placeholder="e.g. FT261210ABC"
                className="studio-input text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Transfer Date *
              </label>
              <input
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className="studio-input text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Payment Receipt (JPG, PNG, WEBP, or PDF) *
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              required
              onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-studio-navy hover:file:bg-slate-50"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="studio-btn-gold w-full justify-center py-2.5 text-sm"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            Submit Payment
          </button>
        </form>
      ) : (
        <div className="space-y-5">
          {/* Core Booking Facts: Customer, Service, Booking Date */}
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
              <span className="text-slate-500">Customer</span>
              <span className="font-semibold text-studio-navy text-right">{customerName}</span>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
              <span className="text-slate-500">Service</span>
              <span className="font-semibold text-studio-navy text-right">{serviceDisplay}</span>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
              <span className="text-slate-500">Booking Date</span>
              <span className="font-semibold text-studio-navy text-right">
                {bookingDateDisplay}
              </span>
            </div>
            {finance?.itemQuantity != null && finance?.pricePerItem && (
              <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                <span className="text-slate-500">Items &amp; Rate</span>
                <span className="font-semibold text-studio-navy text-right">
                  {finance.itemQuantity} × {formatDecimalCurrency(finance.pricePerItem, currency)}
                </span>
              </div>
            )}
          </div>

          {/* Core Money Numbers: Total Price, Paid, Status */}
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-slate-50/70">
            <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
              <span className="text-slate-600">Total price</span>
              <span className="font-bold text-studio-navy">
                {formatDecimalCurrency(totalPriceStr, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
              <span className="text-slate-600">Amount paid</span>
              <span className="font-bold text-emerald-700">
                {formatDecimalCurrency(totalPaidStr, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
              <span className="text-slate-600">Payment status</span>
              <span
                className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
            </div>
          </div>

          {/* Prominent Remaining Amount Callout */}
          {totalPriceStr === null ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-5 text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Remaining amount
              </p>
              <p className="mt-1 font-serif text-xl font-bold text-studio-navy">
                Pending Studio Pricing
              </p>
            </div>
          ) : !isBalanceDue ? (
            <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 px-5 py-5 text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Remaining amount
              </div>
              <p className="mt-1 font-serif text-3xl font-bold text-emerald-800">
                {formatDecimalCurrency('0.00', currency)}
              </p>
              <p className="mt-1 text-xs text-emerald-700">Fully Paid</p>
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-brand-300 bg-brand-50/40 px-5 py-5 text-center shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-brand-800">
                {mode === 'ADMIN' ? 'Remaining amount owed' : 'Remaining amount to pay'}
              </p>
              <p className="mt-1.5 font-serif text-3xl font-bold text-studio-navy">
                {formatDecimalCurrency(remainingStr, currency)}
              </p>
            </div>
          )}

          {/* Customer Pay Action when payment is due */}
          {canCustomerPay && (
            <button
              type="button"
              onClick={() => setShowPaymentForm(true)}
              className="studio-btn-gold w-full justify-center py-3 text-sm"
            >
              <CreditCard className="h-4 w-4" />
              Pay / Submit Payment
            </button>
          )}

          {mode === 'CUSTOMER' && isBalanceDue && !activeInvoice && !bookingClosed && (
            <p className="text-center text-xs text-slate-500">
              Payment submission will appear here once the studio sends your invoice.
            </p>
          )}

          {booking.externalDelivery &&
            ['DELIVERED', 'SENT', 'CUSTOMER_CONFIRMED'].includes(booking.externalDelivery.status) && (
              <div className="rounded-2xl border border-teal-200 bg-teal-50/70 px-4 py-3.5 text-xs text-teal-900 space-y-1">
                <p className="font-semibold">
                  {booking.externalDelivery.status === 'DELIVERED' ||
                  booking.externalDelivery.status === 'CUSTOMER_CONFIRMED'
                    ? 'Photographs Delivered via Telegram'
                    : 'Photographs Sent'}
                </p>
                <p className="text-teal-800">
                  Your photographs have been sent through {booking.externalDelivery.channel}
                  {booking.externalDelivery.deliveredAt
                    ? ` on ${new Date(booking.externalDelivery.deliveredAt).toLocaleString()}`
                    : ''}.
                </p>
              </div>
            )}
        </div>
      )}
    </Modal>
  );
}
