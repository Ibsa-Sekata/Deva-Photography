import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  ExternalLink,
  FileText,
  Loader2,
  Pencil,
  Phone,
  RefreshCw,
  Send,
  ShieldCheck,
  User,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { getApiErrorMessage } from '../../services/api';
import { createAdminInvoice } from '../../services/billing.service';
import {
  cancelAdminBooking,
  decideAdminBooking,
  setAdminBookingFinalPrice,
} from '../../services/booking.service';
import { markBookingDeliveredByAdmin } from '../../services/delivery.service';
import type { BookingSummary } from '../../types';
import {
  formatDecimalCurrency,
  multiplyIntegerByDecimalString,
  normalizeDecimalString,
} from '../../utils/decimalMoney';
import StatusBadge from '../common/StatusBadge';

interface AdminManageBookingModalProps {
  booking: BookingSummary | null;
  open: boolean;
  loading?: boolean;
  onClose: () => void;
  onUpdated: (updatedBooking?: BookingSummary) => Promise<void> | void;
}

function formatStatusLabel(status: string): string {
  return status
    .toLowerCase()
    .split('_')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
    .join(' ');
}

export default function AdminManageBookingModal({
  booking,
  open,
  loading = false,
  onClose,
  onUpdated,
}: AdminManageBookingModalProps) {
  // Stage 1 reason actions
  const [pendingReasonMode, setPendingReasonMode] = useState<
    'REJECT' | 'REQUEST_CHANGES' | 'CANCEL' | null
  >(null);
  const [reasonText, setReasonText] = useState('');
  const [acting, setActing] = useState(false);

  // Stage 2 Set Final Price state
  const [editingPrice, setEditingPrice] = useState(false);
  const [quantityInput, setQuantityInput] = useState('1');
  const [pricePerItemInput, setPricePerItemInput] = useState('');
  const [finalPriceInput, setFinalPriceInput] = useState('');
  const [manualOverride, setManualOverride] = useState(false);
  const [adjustmentReason, setAdjustmentReason] = useState('');
  const [confirmingPriceSave, setConfirmingPriceSave] = useState(false);
  const [savingPrice, setSavingPrice] = useState(false);
  const [issuingInvoice, setIssuingInvoice] = useState(false);

  // Stage 4 Delivery state
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [confirmingDelivery, setConfirmingDelivery] = useState(false);
  const [markingDelivered, setMarkingDelivered] = useState(false);

  const finance = booking?.financeSummary;
  const currency = finance?.currencyCode ?? 'ETB';
  const totalPriceStr = finance?.totalPrice ?? null;
  const totalPaidStr = finance?.totalPaid ?? '0.00';
  const remainingStr = finance?.remainingBalance ?? null;

  const activeInvoice = useMemo(
    () => (booking?.invoices ?? []).find((inv) => inv.status !== 'VOID') ?? null,
    [booking?.invoices]
  );

  const liveCalculatedTotal = useMemo(
    () => multiplyIntegerByDecimalString(quantityInput, pricePerItemInput),
    [quantityInput, pricePerItemInput]
  );

  const normalizedFinalInput = normalizeDecimalString(finalPriceInput);
  const isPriceAdjusted =
    Boolean(liveCalculatedTotal) &&
    Boolean(normalizedFinalInput) &&
    liveCalculatedTotal !== normalizedFinalInput;

  useEffect(() => {
    setPendingReasonMode(null);
    setReasonText('');
    setConfirmingPriceSave(false);
    setConfirmingDelivery(false);
    setDeliveryNotes('');

    const existingQty = finance?.itemQuantity ?? booking?.itemQuantity ?? null;
    const existingUnit = finance?.pricePerItem ?? booking?.pricePerItem ?? null;
    const existingCalc = finance?.calculatedTotal ?? booking?.calculatedTotal ?? null;
    const existingAgreed = finance?.agreedPrice ?? booking?.agreedPrice ?? totalPriceStr ?? null;

    setQuantityInput(existingQty ? String(existingQty) : '1');
    setPricePerItemInput(existingUnit ? String(existingUnit) : '');
    setFinalPriceInput(existingAgreed ? String(existingAgreed) : '');
    setManualOverride(
      Boolean(existingAgreed && existingCalc && normalizeDecimalString(existingAgreed) !== normalizeDecimalString(existingCalc))
    );
    setAdjustmentReason(
      finance?.priceAdjustmentReason ?? booking?.priceAdjustmentReason ?? ''
    );
    setEditingPrice(!(finance?.isFinalPriceConfirmed ?? false));
  }, [
    booking?.id,
    booking?.itemQuantity,
    booking?.pricePerItem,
    booking?.calculatedTotal,
    booking?.agreedPrice,
    booking?.priceAdjustmentReason,
    finance?.itemQuantity,
    finance?.pricePerItem,
    finance?.calculatedTotal,
    finance?.agreedPrice,
    finance?.priceAdjustmentReason,
    finance?.isFinalPriceConfirmed,
    totalPriceStr,
    open,
  ]);

  useEffect(() => {
    if (!manualOverride) {
      setFinalPriceInput(liveCalculatedTotal ?? '');
    }
  }, [liveCalculatedTotal, manualOverride]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const tgHandle =
    booking?.customer?.user?.telegramUsername ??
    booking?.customer?.telegramUsername ??
    null;
  const tgLink =
    booking?.customer?.user?.telegramLink ??
    booking?.customer?.telegramLink ??
    null;

  const isBeforeApproval =
    booking !== null &&
    ['DRAFT', 'PENDING_APPROVAL', 'CHANGES_REQUESTED'].includes(booking.status);

  const hasActiveInvoice =
    Boolean(finance?.hasActiveInvoice) || Boolean(activeInvoice);

  const isFinalPriceConfirmed = Boolean(finance?.isFinalPriceConfirmed);

  const isDeliveryRecorded =
    booking?.externalDelivery?.status === 'DELIVERED' ||
    booking?.externalDelivery?.status === 'CUSTOMER_CONFIRMED';

  const isPaymentSatisfied = Boolean(finance?.isPaymentSatisfied);

  const isTerminalClosed =
    booking?.status === 'REJECTED' || booking?.status === 'CANCELLED';

  const isPostSessionPreInvoice =
    booking !== null &&
    !isBeforeApproval &&
    !isTerminalClosed &&
    !hasActiveInvoice &&
    booking.status !== 'COMPLETED';

  const isAwaitingPaymentStage =
    booking !== null &&
    !isBeforeApproval &&
    !isTerminalClosed &&
    hasActiveInvoice &&
    !isPaymentSatisfied &&
    !isDeliveryRecorded &&
    booking.status !== 'COMPLETED';

  const isReadyForDeliveryStage =
    booking !== null &&
    !isBeforeApproval &&
    !isTerminalClosed &&
    hasActiveInvoice &&
    isPaymentSatisfied &&
    !isDeliveryRecorded &&
    booking.status !== 'COMPLETED';

  const handleApprove = async () => {
    if (!booking) return;
    setActing(true);
    try {
      const updated = await decideAdminBooking(booking.id, { decision: 'APPROVE' });
      toast.success('Booking approved. You can set the final price after the session.');
      setPendingReasonMode(null);
      await onUpdated(updated);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActing(false);
    }
  };

  const handleSubmitReasonAction = async (e: FormEvent) => {
    e.preventDefault();
    if (!booking || !pendingReasonMode) return;
    const trimmed = reasonText.trim();
    if (trimmed.length < 3) {
      toast.error('Please enter at least 3 characters.');
      return;
    }

    setActing(true);
    try {
      let updated: BookingSummary;
      if (pendingReasonMode === 'REJECT') {
        updated = await decideAdminBooking(booking.id, {
          decision: 'REJECT',
          rejectionReason: trimmed,
        });
        toast.success('Booking rejected.');
      } else if (pendingReasonMode === 'REQUEST_CHANGES') {
        updated = await decideAdminBooking(booking.id, {
          decision: 'REQUEST_CHANGES',
          notes: trimmed,
        });
        toast.success('Requested changes from customer.');
      } else {
        updated = await cancelAdminBooking(booking.id, trimmed);
        toast.success('Booking cancelled.');
      }
      setPendingReasonMode(null);
      setReasonText('');
      await onUpdated(updated);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActing(false);
    }
  };

  const handleRequestPriceConfirm = (e: FormEvent) => {
    e.preventDefault();
    const qty = Number(quantityInput);
    const unit = Number(pricePerItemInput);
    const finalNum = Number(finalPriceInput);
    if (!Number.isInteger(qty) || qty < 1) {
      toast.error('Quantity must be a whole number of at least 1.');
      return;
    }
    if (!Number.isFinite(unit) || unit < 0 || !pricePerItemInput.trim()) {
      toast.error('Enter a valid non-negative price per item.');
      return;
    }
    if (!Number.isFinite(finalNum) || finalNum < 0 || !finalPriceInput.trim()) {
      toast.error('Enter a valid final agreed price.');
      return;
    }
    setConfirmingPriceSave(true);
  };

  const handleConfirmSaveFinalPrice = async () => {
    if (!booking) return;
    const qty = Number(quantityInput);
    const unit = Number(pricePerItemInput);
    const finalNum = Number(finalPriceInput);

    setSavingPrice(true);
    try {
      const updated = await setAdminBookingFinalPrice(booking.id, {
        quantity: qty,
        pricePerItem: unit,
        finalAgreedPrice: finalNum,
        ...(isPriceAdjusted && adjustmentReason.trim()
          ? { adjustmentReason: adjustmentReason.trim() }
          : { adjustmentReason: null }),
        confirm: true,
      });
      toast.success('Final quantity and agreed price confirmed.');
      setConfirmingPriceSave(false);
      setEditingPrice(false);
      await onUpdated(updated);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingPrice(false);
    }
  };

  const handleCreateAndSendInvoice = async () => {
    if (!booking) return;
    setIssuingInvoice(true);
    try {
      await createAdminInvoice(booking.id, { issueImmediately: true });
      toast.success('Invoice created and sent to the customer.');
      await onUpdated();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setIssuingInvoice(false);
    }
  };

  const handleConfirmMarkDelivered = async () => {
    if (!booking) return;
    setMarkingDelivered(true);
    try {
      await markBookingDeliveredByAdmin(booking.id, {
        channel: 'TELEGRAM',
        deliveryNotes: deliveryNotes.trim() || null,
      });
      toast.success('Photographs marked as delivered and customer notified.');
      setConfirmingDelivery(false);
      await onUpdated();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setMarkingDelivered(false);
    }
  };

  const dateDisplay = booking
    ? `${new Date(booking.requestedDate).toLocaleDateString()}${
        booking.requestedStartTime
          ? ` at ${new Date(booking.requestedStartTime).toISOString().slice(11, 16)}`
          : ''
      }`
    : '—';

  const serviceDisplay = booking?.service?.name ?? '—';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-studio-navy/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="relative flex items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-amber-200/80 bg-amber-50">
              <CalendarDays className="h-5 w-5 text-brand-600" />
            </div>
            <div>
              <h2 className="text-[18px] font-bold leading-tight text-studio-navy">
                Manage Booking
              </h2>
              {booking && (
                <p className="mt-0.5 text-[12px] font-medium text-slate-500">
                  {booking.bookingNumber}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 pr-5">
            {booking && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[12px] font-semibold text-amber-800">
                <Clock className="h-3.5 w-3.5 text-amber-700" />
                {formatStatusLabel(booking.status)}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        {loading || !booking ? (
          <div className="flex items-center justify-center py-12 text-[12px] text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-brand-500" />
            Loading booking details…
          </div>
        ) : (
          <div className="p-5 space-y-3.5">
            {/* Section 1: Booking Information (Always visible) */}
            <div className="rounded-xl border border-slate-200/90 bg-white p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-brand-600" />
                  <h3 className="text-[14px] font-semibold text-studio-navy">
                    Booking Information
                  </h3>
                </div>
                <StatusBadge status={booking.status} />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:divide-x sm:divide-slate-100">
                <div>
                  <p className="text-[11px] text-slate-500">Customer</p>
                  <p className="mt-0.5 text-[13px] font-semibold text-studio-navy">
                    {booking.customer?.user?.fullName ?? '—'}
                  </p>
                  {(booking.customer?.user?.phone || booking.customer?.user?.email) && (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Phone className="h-3 w-3 text-slate-400" />
                      {booking.customer?.user?.phone || booking.customer?.user?.email}
                    </p>
                  )}
                </div>

                <div className="sm:pl-4">
                  <p className="text-[11px] text-slate-500">Photography Service</p>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-studio-navy">
                    <Camera className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                    <span>{serviceDisplay}</span>
                  </p>
                </div>

                <div className="sm:pl-4">
                  <p className="text-[11px] text-slate-500">Date &amp; Time</p>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-studio-navy">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                    <span>{dateDisplay}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* STAGE 1: Before Photography Session — Approve / Reject */}
            {isBeforeApproval && (
              <div className="rounded-xl border border-slate-200/90 bg-white p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-brand-600" />
                  <h3 className="text-[14px] font-semibold text-studio-navy">
                    Admin Actions
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500">
                  No invoice is created on approval. You will enter item quantity and final pricing after the photography session.
                </p>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => void handleApprove()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-500 px-3 py-2 text-[12px] font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-60"
                  >
                    {acting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    Approve Booking
                  </button>

                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => {
                      setPendingReasonMode('REJECT');
                      setReasonText('');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-300/80 bg-white px-3 py-2 text-[12px] font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject Booking
                  </button>

                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => {
                      setPendingReasonMode('REQUEST_CHANGES');
                      setReasonText('');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-300/80 bg-white px-3 py-2 text-[12px] font-semibold text-studio-navy transition hover:bg-amber-50/60 disabled:opacity-60"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Request Changes
                  </button>
                </div>
              </div>
            )}

            {/* STAGE 2: After Session — Set Final Price & Create and Send Invoice */}
            {isPostSessionPreInvoice && (
              <div className="rounded-xl border border-amber-200/80 bg-[#FDF9F1] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Coins className="h-4 w-4 text-brand-600" />
                    <h3 className="text-[14px] font-semibold text-studio-navy">
                      Set Final Price
                    </h3>
                  </div>
                  {isFinalPriceConfirmed && !editingPrice && (
                    <button
                      type="button"
                      onClick={() => setEditingPrice(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-studio-navy hover:bg-amber-50"
                    >
                      <Pencil className="h-3 w-3 text-brand-600" />
                      Edit Price
                    </button>
                  )}
                </div>

                {editingPrice || !isFinalPriceConfirmed ? (
                  <form onSubmit={handleRequestPriceConfirm} className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          Quantity (items delivered) *
                        </label>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          required
                          value={quantityInput}
                          onChange={(e) => {
                            setQuantityInput(e.target.value);
                            setConfirmingPriceSave(false);
                          }}
                          className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[12px] text-studio-navy focus:border-brand-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          Price Per Item ({currency}) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          value={pricePerItemInput}
                          onChange={(e) => {
                            setPricePerItemInput(e.target.value);
                            setConfirmingPriceSave(false);
                          }}
                          placeholder="e.g. 300"
                          className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[12px] text-studio-navy focus:border-brand-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-start">
                      <div className="rounded-lg border border-amber-200/80 bg-white px-3 py-2">
                        <p className="text-[11px] text-slate-500">Calculated Total</p>
                        <p className="mt-0.5 text-[15px] font-bold text-studio-navy">
                          {liveCalculatedTotal
                            ? formatDecimalCurrency(liveCalculatedTotal, currency)
                            : '—'}
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center justify-between">
                          <label className="block text-[11px] font-semibold text-slate-600">
                            Final Agreed Price ({currency}) *
                          </label>
                          {manualOverride && liveCalculatedTotal && (
                            <button
                              type="button"
                              onClick={() => {
                                setManualOverride(false);
                                setFinalPriceInput(liveCalculatedTotal);
                                setAdjustmentReason('');
                              }}
                              className="text-[11px] font-medium text-brand-700 hover:underline"
                            >
                              Reset to calculated
                            </button>
                          )}
                        </div>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          value={finalPriceInput}
                          onChange={(e) => {
                            setManualOverride(true);
                            setFinalPriceInput(e.target.value);
                            setConfirmingPriceSave(false);
                          }}
                          placeholder="Auto-calculated total"
                          className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[12px] font-semibold text-studio-navy focus:border-brand-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    {isPriceAdjusted && (
                      <div className="space-y-1.5 rounded-lg border border-amber-200 bg-white p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-500">
                            Original Calculated:{' '}
                            <strong className="text-studio-navy">
                              {formatDecimalCurrency(liveCalculatedTotal, currency)}
                            </strong>
                          </span>
                          <span className="text-amber-800 font-semibold">
                            Adjusted Final:{' '}
                            {formatDecimalCurrency(normalizedFinalInput, currency)}
                          </span>
                        </div>
                        <input
                          type="text"
                          value={adjustmentReason}
                          onChange={(e) => setAdjustmentReason(e.target.value)}
                          placeholder="Optional reason for price adjustment (e.g. Studio loyalty discount)…"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] text-studio-navy focus:border-brand-500 focus:outline-none"
                        />
                      </div>
                    )}

                    {!confirmingPriceSave ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setPendingReasonMode('CANCEL');
                            setReasonText('');
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-rose-700 hover:bg-rose-50"
                        >
                          Cancel Booking
                        </button>
                        <div className="flex gap-2">
                          {isFinalPriceConfirmed && (
                            <button
                              type="button"
                              onClick={() => setEditingPrice(false)}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-slate-600 hover:bg-slate-50"
                            >
                              Cancel Edit
                            </button>
                          )}
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-sm hover:bg-brand-600"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Confirm Final Price
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-amber-300 bg-[#FBECCF] p-3 space-y-2">
                        <p className="text-[12px] font-semibold text-studio-navy">
                          Confirm Final Pricing Summary
                        </p>
                        <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                          <div>
                            <span className="text-slate-600">Quantity</span>
                            <p className="font-bold text-studio-navy">{quantityInput}</p>
                          </div>
                          <div>
                            <span className="text-slate-600">Price / Item</span>
                            <p className="font-bold text-studio-navy">
                              {formatDecimalCurrency(pricePerItemInput, currency)}
                            </p>
                          </div>
                          <div>
                            <span className="text-slate-600">Calculated</span>
                            <p className="font-bold text-studio-navy">
                              {formatDecimalCurrency(liveCalculatedTotal, currency)}
                            </p>
                          </div>
                          <div>
                            <span className="text-slate-600">Final Agreed</span>
                            <p className="font-bold text-amber-900">
                              {formatDecimalCurrency(finalPriceInput, currency)}
                            </p>
                          </div>
                        </div>
                        <div className="flex justify-end gap-2 pt-1">
                          <button
                            type="button"
                            disabled={savingPrice}
                            onClick={() => setConfirmingPriceSave(false)}
                            className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-[12px] font-medium text-slate-700 hover:bg-amber-50"
                          >
                            Back
                          </button>
                          <button
                            type="button"
                            disabled={savingPrice}
                            onClick={() => void handleConfirmSaveFinalPrice()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-1 text-[12px] font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                          >
                            {savingPrice && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            Save Confirmed Price
                          </button>
                        </div>
                      </div>
                    )}
                  </form>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-amber-200/70 bg-white p-3 text-[12px] sm:grid-cols-4">
                      <div>
                        <p className="text-[11px] text-slate-500">Quantity</p>
                        <p className="font-bold text-studio-navy">
                          {finance?.itemQuantity ?? '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">Price Per Item</p>
                        <p className="font-bold text-studio-navy">
                          {formatDecimalCurrency(finance?.pricePerItem, currency, '—')}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">Calculated Total</p>
                        <p className="font-bold text-studio-navy">
                          {formatDecimalCurrency(finance?.calculatedTotal, currency, '—')}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">Final Agreed Price</p>
                        <p className="font-bold text-amber-800">
                          {formatDecimalCurrency(totalPriceStr, currency)}
                        </p>
                      </div>
                    </div>

                    {finance?.priceAdjustmentReason && (
                      <p className="text-[11px] text-slate-600">
                        Adjustment note: <span className="font-medium">{finance.priceAdjustmentReason}</span>
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPendingReasonMode('CANCEL');
                          setReasonText('');
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-rose-700 hover:bg-rose-50"
                      >
                        Cancel Booking
                      </button>

                      <button
                        type="button"
                        disabled={issuingInvoice}
                        onClick={() => void handleCreateAndSendInvoice()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-[12px] font-semibold text-white shadow-sm hover:bg-brand-600 disabled:opacity-60"
                      >
                        {issuingInvoice ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <FileText className="h-3.5 w-3.5" />
                        )}
                        Create and Send Invoice
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STAGE 3: After Invoice Issuance — Payment Summary & Verification Status */}
            {isAwaitingPaymentStage && (
              <div className="rounded-xl border border-amber-200/80 bg-[#FDF9F1] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Wallet className="h-4 w-4 text-brand-600" />
                    <h3 className="text-[14px] font-semibold text-studio-navy">
                      Invoice &amp; Payment Summary
                    </h3>
                  </div>
                  {activeInvoice && (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono font-semibold text-slate-600">
                        {activeInvoice.invoiceNumber}
                      </span>
                      <StatusBadge status={activeInvoice.status} />
                    </div>
                  )}
                </div>

                {finance?.itemQuantity != null && finance?.pricePerItem && (
                  <p className="text-[11px] text-slate-600">
                    Items: <strong>{finance.itemQuantity}</strong> ×{' '}
                    <strong>{formatDecimalCurrency(finance.pricePerItem, currency)}</strong>
                    {finance.calculatedTotal && (
                      <> (Calculated: {formatDecimalCurrency(finance.calculatedTotal, currency)})</>
                    )}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-amber-200/60 bg-white px-3 py-2.5">
                    <p className="text-[11px] text-slate-500">Final Agreed Total</p>
                    <p className="mt-0.5 text-[15px] font-bold text-studio-navy">
                      {formatDecimalCurrency(totalPriceStr, currency)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-amber-200/60 bg-white px-3 py-2.5">
                    <p className="text-[11px] text-slate-500">Amount Paid</p>
                    <p className="mt-0.5 text-[15px] font-bold text-emerald-700">
                      {formatDecimalCurrency(totalPaidStr, currency, 'ETB 0.00')}
                    </p>
                  </div>
                  <div className="rounded-lg border border-amber-200/80 bg-[#FBECCF] px-3 py-2.5">
                    <p className="text-[11px] font-medium text-studio-navy">Remaining Balance</p>
                    <p className="mt-0.5 text-[16px] font-bold text-amber-900">
                      {formatDecimalCurrency(remainingStr, currency, 'ETB 0.00')}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-[12px]">
                  {finance?.hasPendingPayments ? (
                    <>
                      <span className="font-medium text-amber-800">
                        Receipt submitted — awaiting Admin verification.
                      </span>
                      <Link
                        to="/admin/payments"
                        onClick={onClose}
                        className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
                      >
                        Review Payments →
                      </Link>
                    </>
                  ) : (
                    <>
                      <span className="text-slate-600">
                        Awaiting customer bank-transfer payment and receipt upload.
                      </span>
                      <Link
                        to="/admin/invoices"
                        onClick={onClose}
                        className="font-semibold text-brand-700 hover:underline"
                      >
                        View Invoices →
                      </Link>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* STAGE 4: Payment Satisfied — Open Customer Telegram & Mark as Delivered */}
            {isReadyForDeliveryStage && (
              <div className="rounded-xl border border-amber-200/80 bg-[#FDF9F1] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Send className="h-4 w-4 text-brand-600" />
                    <h3 className="text-[14px] font-semibold text-studio-navy">
                      Telegram Photograph Delivery
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3 w-3" />
                    Payment Satisfied ({formatDecimalCurrency(totalPaidStr, currency)})
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200/70 bg-white px-3.5 py-2.5">
                  <div>
                    <p className="text-[11px] text-slate-500">Customer Telegram Username</p>
                    <p className="mt-0.5 text-[13px] font-semibold text-studio-navy">
                      {tgHandle ? `@${tgHandle.replace(/^@+/, '')}` : 'Telegram username not provided'}
                    </p>
                  </div>

                  {tgLink ? (
                    <a
                      href={tgLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-[12px] font-semibold text-sky-800 hover:bg-sky-100"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open Customer Telegram
                    </a>
                  ) : (
                    <span className="text-[11px] text-amber-800">
                      Ask customer to update Telegram handle in profile
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-slate-600">
                  Send the finished photographs manually via Telegram, then return here and mark the booking as delivered.
                </p>

                <div>
                  <input
                    type="text"
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(e.target.value)}
                    placeholder="Optional delivery note (e.g. Sent 10 high-resolution portraits via Telegram)…"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12px] text-studio-navy focus:border-brand-500 focus:outline-none"
                  />
                </div>

                {!confirmingDelivery ? (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setConfirmingDelivery(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-[12px] font-semibold text-white shadow-sm hover:bg-brand-600"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark as Delivered
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-[#FBECCF] px-3 py-2.5 text-[12px]">
                    <span className="font-medium text-studio-navy">
                      Confirm photographs were sent to the customer on Telegram?
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={markingDelivered}
                        onClick={() => setConfirmingDelivery(false)}
                        className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[12px] font-medium text-slate-700 hover:bg-amber-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={markingDelivered}
                        onClick={() => void handleConfirmMarkDelivered()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1 text-[12px] font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                      >
                        {markingDelivered && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Confirm Delivered
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STAGE 5: Completed / Delivered or Closed */}
            {(isDeliveryRecorded || booking.status === 'COMPLETED' || isTerminalClosed) && (
              <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <h3 className="text-[14px] font-semibold text-studio-navy">
                      {isTerminalClosed ? 'Booking Closed' : 'Delivery & Completion Summary'}
                    </h3>
                  </div>
                  {booking.externalDelivery && (
                    <StatusBadge status={booking.externalDelivery.status} />
                  )}
                </div>

                {!isTerminalClosed && (
                  <div className="grid grid-cols-1 gap-2 text-[12px] sm:grid-cols-3">
                    <div>
                      <p className="text-[11px] text-slate-500">Final Total</p>
                      <p className="font-bold text-studio-navy">
                        {formatDecimalCurrency(totalPriceStr, currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Paid</p>
                      <p className="font-bold text-emerald-700">
                        {formatDecimalCurrency(totalPaidStr, currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Delivered At</p>
                      <p className="font-semibold text-studio-navy">
                        {booking.externalDelivery?.deliveredAt
                          ? new Date(booking.externalDelivery.deliveredAt).toLocaleString()
                          : 'Recorded'}
                      </p>
                    </div>
                  </div>
                )}

                {booking.rejectionReason && (
                  <p className="text-[12px] text-rose-700">
                    Reason: {booking.rejectionReason}
                  </p>
                )}

                {tgLink && !isTerminalClosed && (
                  <div className="pt-1">
                    <a
                      href={tgLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-[12px] font-semibold text-sky-800 hover:bg-sky-50"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open Customer Telegram (@{tgHandle?.replace(/^@+/, '')})
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* Inline Reason Box for Reject / Request Changes / Cancel */}
            {pendingReasonMode && (
              <form
                onSubmit={handleSubmitReasonAction}
                className="flex flex-col sm:flex-row gap-2 rounded-xl border border-rose-200 bg-rose-50/40 p-3"
              >
                <input
                  type="text"
                  required
                  value={reasonText}
                  onChange={(e) => setReasonText(e.target.value)}
                  placeholder={
                    pendingReasonMode === 'REJECT'
                      ? 'Enter rejection reason…'
                      : pendingReasonMode === 'REQUEST_CHANGES'
                        ? 'Describe requested booking changes…'
                        : 'Enter cancellation reason…'
                  }
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[12px] text-studio-navy focus:border-brand-500 focus:outline-none"
                />
                <div className="flex gap-1.5">
                  <button
                    type="submit"
                    disabled={acting}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                  >
                    {acting ? 'Saving…' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => setPendingReasonMode(null)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
