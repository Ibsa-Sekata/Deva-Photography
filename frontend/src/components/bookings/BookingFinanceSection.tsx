import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Loader2,
  Receipt,
  ShieldAlert,
  Upload,
  Wallet,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { downloadProtectedFile } from '../common/ProtectedMedia';
import StatusBadge from '../common/StatusBadge';
import { fetchCustomerBankAccounts } from '../../services/admin.service';
import { getApiErrorMessage } from '../../services/api';
import {
  createAdminInvoice,
  submitPaymentClaim,
  verifyAdminPayment,
} from '../../services/billing.service';
import { updateAdminBookingAgreedPrice } from '../../services/booking.service';
import type {
  BookingFinanceSummary,
  BookingSummary,
  PaymentSummary,
  StudioBankAccount,
} from '../../types';
import {
  formatDecimalCurrency,
  getSimplifiedPaymentStatusMeta,
} from '../../utils/decimalMoney';

interface BookingFinanceSectionProps {
  booking: BookingSummary;
  mode: 'ADMIN' | 'CUSTOMER';
  compact?: boolean;
  onUpdated: () => Promise<void> | void;
}

function formatMoney(value: string | number | null | undefined, currencyCode = 'ETB') {
  if (value === null || value === undefined || value === '') return 'Not set';
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value);
  return `${currencyCode} ${num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function buildFallbackFinanceSummary(booking: BookingSummary): BookingFinanceSummary {
  const activeInvoices = (booking.invoices ?? []).filter((inv) => inv.status !== 'VOID');
  const acceptedQuote = (booking.quotations ?? []).find((q) => q.status === 'ACCEPTED');
  const issuedStatement = (booking.statements ?? []).find((st) => st.status === 'ISSUED');

  let totalPrice: number | null = null;
  if (activeInvoices.length > 0) {
    totalPrice = activeInvoices.reduce((s, inv) => s + Number(inv.totalAmount), 0);
  } else if (issuedStatement) {
    totalPrice = Number(issuedStatement.agreedAmount);
  } else if (acceptedQuote) {
    totalPrice = Number(acceptedQuote.totalAmount);
  } else if (booking.package?.price) {
    totalPrice = Number(booking.package.price);
  } else if (booking.service?.basePrice) {
    totalPrice = Number(booking.service.basePrice);
  }

  let hasPendingPayments = false;
  const totalPaid = activeInvoices.reduce((sum, inv) => {
    if (Array.isArray(inv.payments)) {
      return (
        sum +
        inv.payments.reduce((pSum, p) => {
          if (p.status === 'PENDING_RECEIPT' || p.status === 'UNDER_VERIFICATION') {
            hasPendingPayments = true;
          }
          return p.status === 'APPROVED' ? pSum + Number(p.amount) : pSum;
        }, 0)
      );
    }
    return sum + Number(inv.amountPaid);
  }, 0);

  const depositPct = 30;
  const depositRequired = totalPrice !== null ? (totalPrice * depositPct) / 100 : null;
  const remainingBalance = totalPrice !== null ? Math.max(0, totalPrice - totalPaid) : null;
  let paymentStatus: BookingFinanceSummary['paymentStatus'] = 'UNPAID';
  if (
    activeInvoices.length === 0 &&
    (booking.invoices ?? []).some((i) => i.status === 'VOID') &&
    totalPaid <= 0
  ) {
    paymentStatus = 'VOID';
  } else if (totalPrice !== null && totalPrice > 0 && totalPaid >= totalPrice) {
    paymentStatus = 'PAID';
  } else if (totalPaid > 0) {
    paymentStatus = 'PARTIALLY_PAID';
  }

  const editableStatuses = new Set([
    'DRAFT',
    'PENDING_APPROVAL',
    'CHANGES_REQUESTED',
    'APPROVED',
    'AWAITING_QUOTATION',
    'QUOTATION_SENT',
    'QUOTATION_ACCEPTED',
    'QUOTATION_REJECTED',
    'AWAITING_CONTRACT',
    'AWAITING_PAYMENT',
    'PARTIALLY_PAID',
  ]);

  return {
    currencyCode: activeInvoices[0]?.currencyCode ?? 'ETB',
    totalPrice: totalPrice !== null ? totalPrice.toFixed(2) : null,
    depositPercentage: depositPct.toFixed(2),
    depositRequired: depositRequired !== null ? depositRequired.toFixed(2) : null,
    totalPaid: totalPaid.toFixed(2),
    remainingBalance: remainingBalance !== null ? remainingBalance.toFixed(2) : null,
    paymentStatus,
    canUpdatePrice: editableStatuses.has(booking.status),
    hasPendingPayments,
  };
}

export default function BookingFinanceSection({
  booking,
  mode,
  compact = false,
  onUpdated,
}: BookingFinanceSectionProps) {
  const finance = useMemo(
    () => booking.financeSummary ?? buildFallbackFinanceSummary(booking),
    [booking]
  );
  const currency = finance.currencyCode || 'ETB';
  const activeInvoices = useMemo(
    () => (booking.invoices ?? []).filter((inv) => inv.status !== 'VOID'),
    [booking.invoices]
  );
  const primaryInvoice = activeInvoices[0] ?? null;

  const paymentHistory = useMemo(() => {
    const rows: Array<{ payment: PaymentSummary; invoiceNumber: string }> = [];
    for (const inv of booking.invoices ?? []) {
      for (const p of inv.payments ?? []) {
        rows.push({ payment: p, invoiceNumber: inv.invoiceNumber });
      }
    }
    rows.sort((a, b) => {
      const tA = new Date(a.payment.submittedAt ?? a.payment.transferDate).getTime();
      const tB = new Date(b.payment.submittedAt ?? b.payment.transferDate).getTime();
      return tB - tA;
    });
    return rows;
  }, [booking.invoices]);

  // Admin: Agreed price editing state
  const [editingPrice, setEditingPrice] = useState(false);
  const [priceInput, setPriceInput] = useState(finance.totalPrice ?? '');
  const [priceNotes, setPriceNotes] = useState('');
  const [priceSaving, setPriceSaving] = useState(false);

  // Admin: Issue payment request state
  const [requestAmountInput, setRequestAmountInput] = useState('');
  const [issuingRequest, setIssuingRequest] = useState(false);

  // Admin: Inline payment verification state
  const [verifyingPaymentId, setVerifyingPaymentId] = useState<string | null>(null);
  const [verifyBankChecked, setVerifyBankChecked] = useState(false);
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifySubmitting, setVerifySubmitting] = useState(false);

  // Customer: Bank transfer submission state
  const [bankAccounts, setBankAccounts] = useState<StudioBankAccount[]>([]);
  const [bankLoading, setBankLoading] = useState(false);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [bankName, setBankName] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const [transferDate, setTransferDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payAmount, setPayAmount] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submittingClaim, setSubmittingClaim] = useState(false);

  useEffect(() => {
    setEditingPrice(false);
    setPriceInput(finance.totalPrice ?? '');
    setPriceNotes('');
    setRequestAmountInput(finance.totalPrice ?? '');
    setVerifyingPaymentId(null);
    setVerifyBankChecked(false);
    setVerifyNotes('');
    setShowPaymentForm(false);
    setTransactionRef('');
    setReceiptFile(null);
    const defaultPay =
      Number(finance.totalPaid) === 0 &&
      finance.depositRequired &&
      Number(finance.depositRequired) > 0
        ? finance.depositRequired
        : finance.remainingBalance ?? '';
    setPayAmount(defaultPay);
  }, [booking.id, finance.totalPrice, finance.depositRequired, finance.remainingBalance, finance.totalPaid]);

  useEffect(() => {
    if (mode !== 'CUSTOMER') return;
    let active = true;
    setBankLoading(true);
    fetchCustomerBankAccounts()
      .then((accounts) => {
        if (!active) return;
        const onlyActive = accounts.filter((a) => a.isActive);
        setBankAccounts(onlyActive);
        if (onlyActive.length > 0) {
          setBankName((prev) => prev || onlyActive[0].bankName);
        }
      })
      .catch(() => {
        // Non-blocking fallback
      })
      .finally(() => {
        if (active) setBankLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode]);

  const handleSaveAgreedPrice = async (e: FormEvent) => {
    e.preventDefault();
    const numeric = Number(priceInput);
    if (!Number.isFinite(numeric) || numeric < 0) {
      toast.error('Please enter a valid non-negative price.');
      return;
    }
    setPriceSaving(true);
    try {
      await updateAdminBookingAgreedPrice(booking.id, {
        agreedPrice: numeric,
        ...(priceNotes.trim() && { notes: priceNotes.trim() }),
      });
      toast.success('Agreed booking price updated.');
      setEditingPrice(false);
      await onUpdated();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setPriceSaving(false);
    }
  };

  const handleIssuePaymentRequest = async () => {
    const raw = requestAmountInput.trim();
    const parsed = raw ? Number(raw) : finance.totalPrice ? Number(finance.totalPrice) : NaN;
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error('Set a valid positive booking price before issuing a payment request.');
      return;
    }
    setIssuingRequest(true);
    try {
      await createAdminInvoice(booking.id, {
        subtotal: parsed,
        issueImmediately: true,
      });
      toast.success('Payment request issued to customer.');
      await onUpdated();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setIssuingRequest(false);
    }
  };

  const handleVerifyDecision = async (
    paymentId: string,
    decision: 'APPROVED' | 'REJECTED'
  ) => {
    if (decision === 'APPROVED' && !verifyBankChecked) {
      toast.error('Please confirm you checked the studio bank account statement first.');
      return;
    }
    if (decision === 'REJECTED' && !verifyNotes.trim()) {
      toast.error('Please enter a rejection reason so the customer knows why.');
      return;
    }
    setVerifySubmitting(true);
    try {
      await verifyAdminPayment(paymentId, {
        decision,
        bankChecked: verifyBankChecked,
        ...(verifyNotes.trim() && { notes: verifyNotes.trim() }),
      });
      toast.success(
        decision === 'APPROVED'
          ? 'Payment approved and remaining balance recalculated.'
          : 'Payment rejected.'
      );
      setVerifyingPaymentId(null);
      await onUpdated();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setVerifySubmitting(false);
    }
  };

  const handleCustomerSubmitPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!primaryInvoice) return;
    const numericAmount = Number(payAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error('Enter a valid payment amount.');
      return;
    }
    if (!bankName.trim()) {
      toast.error('Enter or select the bank name used for the transfer.');
      return;
    }
    if (transactionRef.trim().length < 3) {
      toast.error('Enter your bank transaction reference.');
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
    fd.append('amount', numericAmount.toFixed(2));
    fd.append('receipt', receiptFile);

    setSubmittingClaim(true);
    try {
      await submitPaymentClaim(primaryInvoice.id, fd);
      toast.success('Bank transfer submitted! Status is now Under Verification.');
      setShowPaymentForm(false);
      setTransactionRef('');
      setReceiptFile(null);
      await onUpdated();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmittingClaim(false);
    }
  };

  const isBookingClosed = booking.status === 'CANCELLED' || booking.status === 'REJECTED';
  const canCustomerPay =
    mode === 'CUSTOMER' &&
    primaryInvoice !== null &&
    !isBookingClosed &&
    (finance.remainingBalance === null || Number(finance.remainingBalance) > 0);

  if (compact && mode === 'ADMIN') {
    const payStatusMeta = getSimplifiedPaymentStatusMeta(finance.paymentStatus);

    return (
      <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Wallet className="h-3.5 w-3.5 text-brand-500" />
            <h3 className="text-[14px] font-semibold text-studio-navy">Booking Price</h3>
          </div>
          <div className="flex items-center gap-1.5">
            {primaryInvoice && (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                {primaryInvoice.invoiceNumber}
              </span>
            )}
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${payStatusMeta.badgeClass}`}
            >
              {payStatusMeta.label}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-lg bg-slate-50 px-3 py-2">
          <div>
            <p className="text-[11px] text-slate-500">Total Price</p>
            <p className="text-[13px] font-bold text-studio-navy">
              {formatDecimalCurrency(finance.totalPrice, currency, 'Not set')}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">
              Deposit ({Number(finance.depositPercentage)}%)
            </p>
            <p className="text-[12px] font-semibold text-studio-navy">
              {formatDecimalCurrency(finance.depositRequired, currency, '—')}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-emerald-700">Amount Paid</p>
            <p className="text-[13px] font-bold text-emerald-700">
              {formatDecimalCurrency(finance.totalPaid, currency, 'ETB 0.00')}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-amber-800">Remaining</p>
            <p className="text-[13px] font-bold text-studio-navy">
              {formatDecimalCurrency(finance.remainingBalance, currency, 'Not set')}
            </p>
          </div>
        </div>

        {!isBookingClosed && (
          <div className="pt-0.5">
            {finance.canUpdatePrice ? (
              editingPrice ? (
                <form
                  onSubmit={handleSaveAgreedPrice}
                  className="rounded-lg bg-slate-50 p-2.5 space-y-2"
                >
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={priceInput}
                      onChange={(e) => setPriceInput(e.target.value)}
                      placeholder={`Agreed price (${currency})`}
                      className="studio-input rounded-lg px-2.5 py-1.5 text-[12px]"
                    />
                    <input
                      type="text"
                      value={priceNotes}
                      onChange={(e) => setPriceNotes(e.target.value)}
                      placeholder="Audit note (optional)"
                      className="studio-input rounded-lg px-2.5 py-1.5 text-[12px]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="submit"
                      disabled={priceSaving}
                      className="studio-btn-gold rounded-lg px-2.5 py-1 text-[12px] gap-1"
                    >
                      {priceSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Save Price
                    </button>
                    <button
                      type="button"
                      disabled={priceSaving}
                      onClick={() => setEditingPrice(false)}
                      className="studio-btn-outline rounded-lg px-2.5 py-1 text-[12px]"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPriceInput(finance.totalPrice ?? '');
                      setEditingPrice(true);
                    }}
                    className="studio-btn-outline rounded-lg px-2.5 py-1 text-[12px] gap-1"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    {finance.totalPrice !== null ? 'Edit Price' : 'Set Agreed Price'}
                  </button>

                  {!primaryInvoice &&
                    booking.status !== 'PENDING_APPROVAL' &&
                    booking.status !== 'DRAFT' && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {finance.totalPrice === null && (
                          <input
                            type="number"
                            min="1"
                            step="0.01"
                            value={requestAmountInput}
                            onChange={(e) => setRequestAmountInput(e.target.value)}
                            placeholder={`Amount (${currency})`}
                            className="studio-input w-32 rounded-lg px-2.5 py-1 text-[12px]"
                          />
                        )}
                        <button
                          type="button"
                          disabled={issuingRequest}
                          onClick={() => void handleIssuePaymentRequest()}
                          className="studio-btn-gold rounded-lg px-2.5 py-1 text-[12px] gap-1"
                        >
                          {issuingRequest ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Receipt className="h-3.5 w-3.5" />
                          )}
                          Issue Payment Request
                        </button>
                      </div>
                    )}
                </div>
              )
            ) : (
              <p className="text-[11px] text-slate-500">
                Agreed price is locked after booking confirmation ({booking.status.replace(/_/g, ' ')}).
              </p>
            )}
          </div>
        )}

        <div className="border-t border-slate-100 pt-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-studio-navy">
              <CreditCard className="h-3.5 w-3.5 text-brand-500" />
              Payment History ({paymentHistory.length})
            </span>
            {finance.hasPendingPayments && (
              <span className="text-[11px] font-medium text-amber-700">
                Pending verification
              </span>
            )}
          </div>

          {paymentHistory.length === 0 ? (
            <p className="text-[11px] text-slate-500">No bank-transfer payments submitted yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {paymentHistory.map(({ payment: p, invoiceNumber }) => {
                const canVerify =
                  p.status === 'UNDER_VERIFICATION' || p.status === 'REQUEST_RESUBMISSION';
                const isVerifying = verifyingPaymentId === p.id;

                return (
                  <div key={p.id} className="py-2 first:pt-0.5 last:pb-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[12px] font-semibold text-studio-navy">
                          {formatDecimalCurrency(p.amount, p.currencyCode, 'ETB 0.00')}{' '}
                          <span className="text-[11px] font-normal text-slate-500">
                            · {invoiceNumber}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {p.bankName} · Ref {p.transactionReference} ·{' '}
                          {new Date(p.transferDate).toLocaleDateString()}
                        </p>
                        {p.rejectionReason && (
                          <p className="text-[11px] font-medium text-rose-700">
                            Note: {p.rejectionReason}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={p.status} />
                        {p.receipts &&
                          p.receipts.map((rec) => (
                            <button
                              key={rec.id}
                              type="button"
                              onClick={() =>
                                void downloadProtectedFile(
                                  `/payments/${p.id}/receipts/${rec.id}/download`,
                                  rec.originalFilename
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-studio-navy hover:bg-slate-50"
                            >
                              <Download className="h-3 w-3" />
                              Receipt
                            </button>
                          ))}
                        {canVerify && !isVerifying && (
                          <button
                            type="button"
                            onClick={() => {
                              setVerifyingPaymentId(p.id);
                              setVerifyBankChecked(false);
                              setVerifyNotes('');
                            }}
                            className="studio-btn-gold rounded-lg px-2 py-0.5 text-[11px]"
                          >
                            Verify
                          </button>
                        )}
                      </div>
                    </div>

                    {isVerifying && (
                      <div className="rounded-lg bg-slate-50 p-2.5 space-y-2">
                        <label className="flex items-center gap-2 text-[11px] text-slate-700">
                          <input
                            type="checkbox"
                            checked={verifyBankChecked}
                            onChange={(e) => setVerifyBankChecked(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600"
                          />
                          <span>Verified in studio bank statement</span>
                        </label>
                        <input
                          type="text"
                          value={verifyNotes}
                          onChange={(e) => setVerifyNotes(e.target.value)}
                          placeholder="Note (required if rejecting)"
                          className="studio-input rounded-lg px-2.5 py-1 text-[12px]"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={verifySubmitting}
                            onClick={() => void handleVerifyDecision(p.id, 'APPROVED')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={verifySubmitting}
                            onClick={() => void handleVerifyDecision(p.id, 'REJECTED')}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                          <button
                            type="button"
                            disabled={verifySubmitting}
                            onClick={() => setVerifyingPaymentId(null)}
                            className="studio-btn-outline rounded-lg px-2.5 py-1 text-[12px]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Payment Summary Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-brand-500" />
            <p className="text-xs font-bold uppercase tracking-wider text-studio-navy">
              Payment Summary
            </p>
          </div>
          <div className="flex items-center gap-2">
            {primaryInvoice && (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                {primaryInvoice.invoiceNumber}
              </span>
            )}
            <StatusBadge status={finance.paymentStatus} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3">
            <p className="text-[11px] font-medium text-slate-500">Total Booking Price</p>
            <p className="mt-1 text-base font-bold text-studio-navy">
              {formatMoney(finance.totalPrice, currency)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3">
            <p className="text-[11px] font-medium text-slate-500">
              Deposit Required ({Number(finance.depositPercentage)}%)
            </p>
            <p className="mt-1 text-base font-bold text-studio-navy">
              {formatMoney(finance.depositRequired, currency)}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3">
            <p className="text-[11px] font-medium text-emerald-700">Total Paid (Approved)</p>
            <p className="mt-1 text-base font-bold text-emerald-800">
              {formatMoney(finance.totalPaid, currency)}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3">
            <p className="text-[11px] font-medium text-amber-800">Remaining Balance</p>
            <p className="mt-1 text-base font-bold text-studio-navy">
              {formatMoney(finance.remainingBalance, currency)}
            </p>
          </div>
        </div>

        {/* Admin: Edit Agreed Price (pre-confirmation) & Issue Payment Request */}
        {mode === 'ADMIN' && !isBookingClosed && (
          <div className="flex flex-col gap-3 border-t border-slate-100 pt-3">
            {finance.canUpdatePrice ? (
              editingPrice ? (
                <form
                  onSubmit={handleSaveAgreedPrice}
                  className="rounded-xl border border-brand-200 bg-brand-50/20 p-3 space-y-2.5"
                >
                  <p className="text-xs font-bold text-studio-navy">
                    Set or Update Agreed Booking Price ({currency})
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={priceInput}
                      onChange={(e) => setPriceInput(e.target.value)}
                      placeholder="Agreed total price"
                      className="studio-input text-xs"
                    />
                    <input
                      type="text"
                      value={priceNotes}
                      onChange={(e) => setPriceNotes(e.target.value)}
                      placeholder="Reason / note for audit history (optional)"
                      className="studio-input text-xs"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={priceSaving}
                      className="studio-btn-gold px-3 py-1.5 text-xs"
                    >
                      {priceSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Save Agreed Price
                    </button>
                    <button
                      type="button"
                      disabled={priceSaving}
                      onClick={() => setEditingPrice(false)}
                      className="studio-btn-outline px-3 py-1.5 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPriceInput(finance.totalPrice ?? '');
                      setEditingPrice(true);
                    }}
                    className="studio-btn-outline px-3 py-1.5 text-xs"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    {finance.totalPrice !== null ? 'Edit Agreed Price' : 'Set Agreed Price'}
                  </button>

                  {!primaryInvoice && booking.status !== 'PENDING_APPROVAL' && booking.status !== 'DRAFT' && (
                    <div className="flex flex-wrap items-center gap-2">
                      {finance.totalPrice === null && (
                        <input
                          type="number"
                          min="1"
                          step="0.01"
                          value={requestAmountInput}
                          onChange={(e) => setRequestAmountInput(e.target.value)}
                          placeholder={`Amount (${currency})`}
                          className="studio-input w-36 py-1.5 text-xs"
                        />
                      )}
                      <button
                        type="button"
                        disabled={issuingRequest}
                        onClick={() => void handleIssuePaymentRequest()}
                        className="studio-btn-gold px-3 py-1.5 text-xs"
                      >
                        {issuingRequest ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Receipt className="h-3.5 w-3.5" />
                        )}
                        Issue Payment Request
                      </button>
                    </div>
                  )}
                </div>
              )
            ) : (
              <p className="text-[11px] text-slate-500">
                Agreed price is locked after booking confirmation ({booking.status.replace(/_/g, ' ')}).
              </p>
            )}
          </div>
        )}

        {/* Customer: Request / Payment Prompt */}
        {mode === 'CUSTOMER' && !primaryInvoice && !isBookingClosed && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
            {booking.status === 'PENDING_APPROVAL' || booking.status === 'DRAFT'
              ? 'Your booking request is awaiting Admin review. Once reviewed and priced, payment instructions will appear here.'
              : 'Your studio administrator has not issued a payment request for this booking yet.'}
          </div>
        )}

        {/* Customer: Bank Transfer & Receipt Upload */}
        {canCustomerPay && (
          <div className="border-t border-slate-100 pt-3 space-y-3">
            {!showPaymentForm ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600">
                  Ready to transfer by bank? Submit your transfer details and upload your receipt below.
                </p>
                <button
                  type="button"
                  onClick={() => setShowPaymentForm(true)}
                  className="studio-btn-gold px-3.5 py-2 text-xs"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Submit Bank Transfer &amp; Receipt
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleCustomerSubmitPayment}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-studio-navy">
                    <Building2 className="h-4 w-4 text-brand-500" />
                    Manual Bank Transfer Submission
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPaymentForm(false)}
                    className="text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    Close
                  </button>
                </div>

                {bankLoading ? (
                  <p className="text-xs text-slate-500">Loading studio bank accounts…</p>
                ) : bankAccounts.length > 0 ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {bankAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px]"
                      >
                        <p className="font-bold text-studio-navy">{acc.bankName}</p>
                        <p className="text-slate-600">Holder: {acc.accountHolder}</p>
                        <p className="font-mono font-semibold text-studio-navy">
                          Acct: {acc.accountNumber}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    <span>Enter the bank details provided by the studio administrator.</span>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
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
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Amount Transferred ({currency}) *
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
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Transaction Reference *
                    </label>
                    <input
                      type="text"
                      required
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      placeholder="e.g. FT261209XYZ"
                      className="studio-input text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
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
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Receipt File (JPG, PNG, WEBP, or PDF) *
                  </label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    required
                    onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-studio-navy hover:file:bg-slate-50"
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={submittingClaim}
                    className="studio-btn-gold px-4 py-2 text-xs"
                  >
                    {submittingClaim ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Submit Payment Receipt
                  </button>
                  <button
                    type="button"
                    disabled={submittingClaim}
                    onClick={() => setShowPaymentForm(false)}
                    className="studio-btn-outline px-3 py-2 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Payment History Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-brand-500" />
            <p className="text-xs font-bold uppercase tracking-wider text-studio-navy">
              Payment History ({paymentHistory.length})
            </p>
          </div>
          {finance.hasPendingPayments && (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
              Pending Admin Verification
            </span>
          )}
        </div>

        {paymentHistory.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
            No bank-transfer payments have been submitted for this booking yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {paymentHistory.map(({ payment: p, invoiceNumber }) => {
              const canVerify =
                mode === 'ADMIN' &&
                (p.status === 'UNDER_VERIFICATION' || p.status === 'REQUEST_RESUBMISSION');
              const isVerifying = verifyingPaymentId === p.id;

              return (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-studio-navy">
                        {formatMoney(p.amount, p.currencyCode)}{' '}
                        <span className="font-normal text-slate-500">· {invoiceNumber}</span>
                      </p>
                      <p className="text-slate-600 mt-0.5">
                        {p.bankName} · Ref:{' '}
                        <span className="font-mono font-medium">{p.transactionReference}</span> ·
                        Transfer Date: {new Date(p.transferDate).toLocaleDateString()}
                      </p>
                      {p.rejectionReason && (
                        <p className="mt-1 text-rose-700 font-medium">
                          Note: {p.rejectionReason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={p.status} />
                      {p.receipts &&
                        p.receipts.length > 0 &&
                        p.receipts.map((rec) => (
                          <button
                            key={rec.id}
                            type="button"
                            onClick={() =>
                              void downloadProtectedFile(
                                `/payments/${p.id}/receipts/${rec.id}/download`,
                                rec.originalFilename
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-studio-navy hover:bg-slate-50"
                          >
                            <Download className="h-3 w-3" />
                            Receipt
                          </button>
                        ))}
                      {canVerify && !isVerifying && (
                        <button
                          type="button"
                          onClick={() => {
                            setVerifyingPaymentId(p.id);
                            setVerifyBankChecked(false);
                            setVerifyNotes('');
                          }}
                          className="studio-btn-gold px-2.5 py-1 text-[11px]"
                        >
                          Verify
                        </button>
                      )}
                    </div>
                  </div>

                  {isVerifying && (
                    <div className="rounded-lg border border-brand-200 bg-white p-3 space-y-2.5">
                      <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={verifyBankChecked}
                          onChange={(e) => setVerifyBankChecked(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-brand-600"
                        />
                        <span>
                          I have verified the actual bank transaction in the studio bank account.
                        </span>
                      </label>
                      <input
                        type="text"
                        value={verifyNotes}
                        onChange={(e) => setVerifyNotes(e.target.value)}
                        placeholder="Verification note (required if rejecting)"
                        className="studio-input text-xs"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={verifySubmitting}
                          onClick={() => void handleVerifyDecision(p.id, 'APPROVED')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {verifySubmitting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          Approve Payment
                        </button>
                        <button
                          type="button"
                          disabled={verifySubmitting}
                          onClick={() => void handleVerifyDecision(p.id, 'REJECTED')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject Payment
                        </button>
                        <button
                          type="button"
                          disabled={verifySubmitting}
                          onClick={() => setVerifyingPaymentId(null)}
                          className="studio-btn-outline px-3 py-1.5 text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
