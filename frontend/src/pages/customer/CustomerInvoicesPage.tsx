import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  CalendarDays,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import { downloadProtectedFile } from '../../components/common/ProtectedMedia';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { fetchCustomerBankAccounts } from '../../services/admin.service';
import {
  clearApiReadCache,
  getApiErrorMessage,
  notifyNavigationLoadError,
} from '../../services/api';
import {
  downloadDocumentPdf,
  fetchMyInvoices,
  submitPaymentClaim,
  uploadPaymentReceipt,
} from '../../services/billing.service';
import { fetchMyBookings } from '../../services/booking.service';
import type { BookingSummary, InvoiceSummary, StudioBankAccount } from '../../types';

function getVisibleQuotation(booking: BookingSummary) {
  const nonDraft = (booking.quotations ?? []).filter((q) => q.status !== 'DRAFT');
  return nonDraft[0] ?? null;
}

function getVisibleContract(booking: BookingSummary) {
  if (!booking.contract || booking.contract.status === 'DRAFT') return null;
  return booking.contract;
}

function describeBookingInvoiceReadiness(booking: BookingSummary): {
  title: string;
  message: string;
  actionLabel: string;
  isWarning?: boolean;
  showRefresh?: boolean;
} {
  const visibleQuotations = (booking.quotations ?? []).filter((q) => q.status !== 'DRAFT');
  const latestQuotation = visibleQuotations[0] ?? null;
  const hasAcceptedQuotation = visibleQuotations.some((q) => q.status === 'ACCEPTED');
  const visibleContract = getVisibleContract(booking);
  const contractPending =
    booking.status === 'AWAITING_CONTRACT' ||
    (visibleContract !== null && visibleContract.status !== 'ACCEPTED');

  if (booking.status === 'REJECTED' || booking.status === 'CANCELLED') {
    return {
      title: `Booking ${booking.status.toLowerCase()} (${booking.bookingNumber})`,
      message: `No invoice is active for ${booking.status.toLowerCase()} bookings.`,
      actionLabel: 'View My Bookings',
    };
  }

  if (
    booking.status === 'DRAFT' ||
    booking.status === 'PENDING_APPROVAL' ||
    booking.status === 'CHANGES_REQUESTED'
  ) {
    return {
      title: `Awaiting booking approval (${booking.bookingNumber})`,
      message:
        'Once an administrator approves your request and completes the photography session, your final invoice will be sent here.',
      actionLabel: 'View My Bookings',
    };
  }

  if (booking.status === 'APPROVED' || booking.status === 'IN_PROGRESS') {
    return {
      title: `Post-session pricing pending (${booking.bookingNumber})`,
      message:
        'Your booking is approved. After your photography session, our studio administrator will set the item quantity and final agreed price and send your invoice here.',
      actionLabel: 'View My Bookings',
    };
  }

  if (booking.bookingType === 'CUSTOM') {
    if (latestQuotation?.status === 'SENT' || booking.status === 'QUOTATION_SENT') {
      return {
        title: `Custom quotation ready (${booking.bookingNumber})`,
        message: 'Your quotation is ready. Please review and accept it to proceed with invoicing.',
        actionLabel: 'Review Quotations',
      };
    }

    if (
      !hasAcceptedQuotation &&
      (booking.status === 'QUOTATION_REJECTED' ||
        latestQuotation?.status === 'REJECTED' ||
        latestQuotation?.status === 'EXPIRED')
    ) {
      return {
        title: `Updated quotation required (${booking.bookingNumber})`,
        message:
          'Your previous custom quotation was declined or has expired. Our studio administrator will prepare a revised quotation before an invoice can be issued.',
        actionLabel: 'View Quotations',
      };
    }

    if (!hasAcceptedQuotation) {
      return {
        title: `Custom quotation pending (${booking.bookingNumber})`,
        message:
          'Your booking request has been approved. Our studio administrator needs to prepare a quotation for your custom photography request.',
        actionLabel: 'View Quotations',
      };
    }

    if (contractPending) {
      return {
        title: `Contract acceptance required (${booking.bookingNumber})`,
        message:
          visibleContract?.status === 'DECLINED'
            ? 'Your quotation is accepted, but the service contract was declined. Please review your contract status or contact our studio administrator.'
            : 'Your quotation is accepted. The service contract must also be accepted before your invoice can be issued.',
        actionLabel: 'Review Quotations & Contract',
      };
    }

    return {
      title: `Invoice pending for ${booking.bookingNumber}`,
      message:
        'All required quotation and contract approvals are complete, but no issued invoice was found yet. Please click Refresh below or contact our studio administrator.',
      actionLabel: 'View Quotations & Bookings',
      isWarning: true,
      showRefresh: true,
    };
  }

  // STANDARD booking flow
  if (contractPending) {
    return {
      title: `Contract acceptance required (${booking.bookingNumber})`,
      message:
        'Your studio service contract must also be accepted before your invoice can be finalized for payment.',
      actionLabel: 'Review Contract',
    };
  }

  if (booking.status === 'AWAITING_PAYMENT') {
    return {
      title: `Invoice pending for ${booking.bookingNumber}`,
      message:
        'Your booking pricing is ready, but no issued invoice was found yet. Please click Refresh below or contact our studio administrator.',
      actionLabel: 'View My Bookings',
      isWarning: true,
      showRefresh: true,
    };
  }

  return {
    title: `Booking ${booking.bookingNumber} (${booking.status.replace(/_/g, ' ')})`,
    message: 'No issued invoice is attached to this booking yet.',
    actionLabel: 'View My Bookings',
  };
}

export default function CustomerInvoicesPage() {
  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [bankAccounts, setBankAccounts] = useState<StudioBankAccount[]>([]);
  const [loading, setLoading] = useState(true);

  const [payInvoice, setPayInvoice] = useState<InvoiceSummary | null>(null);
  const [amount, setAmount] = useState('');
  const [selectedBankId, setSelectedBankId] = useState('');
  const [bankName, setBankName] = useState('');
  const [transactionReference, setTransactionReference] = useState('');
  const [transferDate, setTransferDate] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [resubmitPaymentId, setResubmitPaymentId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, banks, bkRes] = await Promise.all([
        fetchMyInvoices({ pageSize: 50 }),
        fetchCustomerBankAccounts(),
        fetchMyBookings({ pageSize: 20 }),
      ]);
      setInvoices(invRes.items);
      setBankAccounts(banks);
      setBookings(bkRes.items);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load invoices.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openPayModal = (inv: InvoiceSummary) => {
    const defaultBank = bankAccounts[0];
    setPayInvoice(inv);
    setAmount(inv.balanceDue);
    setSelectedBankId(defaultBank ? defaultBank.id : 'OTHER');
    setBankName(defaultBank ? defaultBank.bankName : '');
    setTransactionReference('');
    setTransferDate(new Date().toISOString().slice(0, 10));
    setReceiptFile(null);
  };

  const handleBankSelect = (value: string) => {
    setSelectedBankId(value);
    if (value === 'OTHER') {
      setBankName('');
      return;
    }
    const matched = bankAccounts.find((b) => b.id === value);
    if (matched) {
      setBankName(matched.bankName);
    }
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payInvoice) return;
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('amount', amount);
      fd.append('bankName', bankName.trim());
      fd.append('transactionReference', transactionReference.trim());
      fd.append('transferDate', transferDate);
      if (receiptFile) {
        fd.append('receipt', receiptFile);
      }

      const res = await submitPaymentClaim(payInvoice.id, fd);
      if (res.duplicateReceiptWarning) {
        toast.warning(
          'Payment submitted, but this receipt file matches an existing upload and is flagged for Admin review.'
        );
      } else {
        toast.success(
          receiptFile
            ? 'Receipt uploaded and queued for Admin verification.'
            : 'Payment claim saved. Upload your receipt to start verification.'
        );
      }
      setPayInvoice(null);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResubmitReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resubmitPaymentId || !receiptFile) {
      toast.error('Please choose a receipt image or PDF.');
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('receipt', receiptFile);
      await uploadPaymentReceipt(resubmitPaymentId, fd);
      toast.success('Updated receipt uploaded for Admin verification.');
      setResubmitPaymentId(null);
      setReceiptFile(null);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const pendingBookings = bookings.filter(
    (b) =>
      b.status !== 'CANCELLED' &&
      b.status !== 'REJECTED' &&
      b.status !== 'COMPLETED' &&
      !(b.invoices && b.invoices.some((inv) => inv.status !== 'VOID'))
  );
  const latestBooking = pendingBookings[0] ?? bookings[0];
  const emptyInfo = latestBooking ? describeBookingInvoiceReadiness(latestBooking) : null;
  const latestQuotation = latestBooking ? getVisibleQuotation(latestBooking) : null;
  const latestContract = latestBooking ? getVisibleContract(latestBooking) : null;

  const handleRefresh = () => {
    clearApiReadCache();
    void loadAll();
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Billing & Manual Bank Transfer"
          title="My Invoices & Bank Transfer Receipts"
          subtitle="Transfer funds to our studio bank account and upload your transfer receipt for Admin verification."
        />

        {/* Bank Transfer Instructions Banner */}
        <div className="studio-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-serif text-base font-bold text-studio-navy">
              <Building2 className="h-5 w-5 text-brand-500" />
              Official Studio Bank Accounts
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 border border-amber-200">
              <ShieldAlert className="h-3.5 w-3.5" />
              Manual Verification Required — Balances update after Admin approval
            </span>
          </div>

          {bankAccounts.length === 0 ? (
            <p className="text-xs text-slate-500">
              No active bank accounts published yet. Contact studio Admin for transfer
              instructions.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {bankAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1"
                >
                  <p className="font-bold text-studio-navy">{acc.bankName}</p>
                  <p className="text-slate-600">
                    Holder: <span className="font-medium">{acc.accountHolder}</span> · Acc:{' '}
                    <span className="font-mono font-bold text-studio-navy">
                      {acc.accountNumber}
                    </span>
                  </p>
                  {acc.instructions && (
                    <p className="text-slate-500 italic">{acc.instructions}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Invoices List */}
        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading your invoices…
          </div>
        ) : invoices.length === 0 ? (
          latestBooking && emptyInfo ? (
            <div className="studio-card p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                      emptyInfo.isWarning
                        ? 'border-amber-200 bg-amber-50 text-amber-700'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    {emptyInfo.isWarning ? (
                      <AlertCircle className="h-5 w-5" />
                    ) : (
                      <FileText className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <h3 className="font-serif text-base font-bold text-studio-navy">
                      {emptyInfo.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 max-w-2xl">
                      {emptyInfo.message}
                    </p>
                  </div>
                </div>
                <StatusBadge status={latestBooking.status} />
              </div>

              <div className="space-y-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4 text-slate-600">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-studio-navy">
                      <CalendarDays className="h-3.5 w-3.5 text-brand-500" />
                      {latestBooking.bookingNumber}
                    </span>
                    <span>
                      {latestBooking.service?.name ?? 'Photography Service'}
                      {latestBooking.bookingType === 'CUSTOM' ? ' · Custom Request' : ''}
                    </span>
                    <span>
                      Date: {new Date(latestBooking.requestedDate).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRefresh}
                      className="studio-btn-outline px-3 py-1.5 text-xs"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Refresh
                    </button>
                    <Link
                      to={`/customer/bookings?bookingId=${encodeURIComponent(latestBooking.id)}${
                        latestQuotation ? `&quotationId=${encodeURIComponent(latestQuotation.id)}` : ''
                      }`}
                      className="studio-btn-gold px-3 py-1.5 text-xs"
                    >
                      {emptyInfo.actionLabel}
                    </Link>
                  </div>
                </div>

                {(latestBooking.bookingType === 'CUSTOM' ||
                  latestQuotation !== null ||
                  latestContract !== null ||
                  latestBooking.status === 'AWAITING_CONTRACT') && (
                  <div className="flex flex-wrap items-center gap-4 border-t border-slate-200/70 pt-2.5 text-[11px] text-slate-600">
                    {(latestBooking.bookingType === 'CUSTOM' || latestQuotation !== null) && (
                      <div className="inline-flex items-center gap-1.5">
                        <span className="font-semibold text-slate-700">Quotation Status:</span>
                        {latestQuotation ? (
                          <>
                            <span className="font-mono text-slate-600">
                              {latestQuotation.quotationNumber}
                            </span>
                            <StatusBadge status={latestQuotation.status} />
                          </>
                        ) : (
                          <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-600">
                            Not prepared yet
                          </span>
                        )}
                      </div>
                    )}

                    {(latestContract !== null || latestBooking.status === 'AWAITING_CONTRACT') && (
                      <div className="inline-flex items-center gap-1.5">
                        <span className="font-semibold text-slate-700">Contract Status:</span>
                        {latestContract ? (
                          <>
                            <span className="font-mono text-slate-600">
                              {latestContract.contractNumber}
                            </span>
                            <StatusBadge status={latestContract.status} />
                          </>
                        ) : (
                          <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                            Awaiting acceptance
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <EmptyState
              icon={FileText}
              title="No invoices issued yet"
              description="Browse our photography services and submit a booking request. After your session, Admin will send your final invoice here."
              action={
                <Link to="/customer/services" className="studio-btn-gold text-xs">
                  Browse Services
                </Link>
              }
            />
          )
        ) : (
          <div className="space-y-5">
            {invoices.map((inv) => {
              const serviceLabel = inv.booking?.service?.name ?? 'Photography Service';
              const typeLabel =
                inv.booking?.bookingType === 'CUSTOM' ? ' · Custom Request' : '';
              const depositText = inv.requiredDepositAmount
                ? `${inv.currencyCode} ${inv.requiredDepositAmount}${inv.depositPercentage ? ` (${inv.depositPercentage}%)` : ''}`
                : null;

              return (
                <div key={inv.id} className="studio-card p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h3 className="font-serif text-lg font-bold text-studio-navy">
                          {inv.invoiceNumber}
                        </h3>
                        <StatusBadge status={inv.status} />
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Booking:{' '}
                        <span className="font-semibold text-studio-navy">
                          {inv.booking?.bookingNumber ?? inv.bookingId}
                        </span>{' '}
                        · {serviceLabel}
                        {typeLabel}
                      </p>
                      {(inv.itemQuantity != null || inv.pricePerItem != null) && (
                        <p className="mt-1 text-xs text-slate-600">
                          Quantity:{' '}
                          <span className="font-semibold text-studio-navy">
                            {inv.itemQuantity ?? '—'}
                          </span>
                          {' · '}
                          Price per item:{' '}
                          <span className="font-semibold text-studio-navy">
                            {inv.pricePerItem ? `${inv.currencyCode} ${inv.pricePerItem}` : '—'}
                          </span>
                          {inv.calculatedTotal && (
                            <>
                              {' · '}Calculated:{' '}
                              <span className="font-medium text-slate-700">
                                {inv.currencyCode} {inv.calculatedTotal}
                              </span>
                            </>
                          )}
                          {inv.priceAdjustmentReason && (
                            <span className="ml-1.5 text-amber-800">
                              ({inv.priceAdjustmentReason})
                            </span>
                          )}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-5 text-sm">
                      <div>
                        <p className="text-xs text-slate-500">Final Agreed Total</p>
                        <p className="font-bold text-studio-navy">
                          {inv.currencyCode} {inv.totalAmount}
                        </p>
                      </div>
                      {depositText && (
                        <div>
                          <p className="text-xs text-slate-500">Required Deposit</p>
                          <p className="font-semibold text-slate-700">{depositText}</p>
                        </div>
                      )}
                      <div>
                        <p className="text-xs text-slate-500">Amount Paid</p>
                        <p className="font-bold text-emerald-700">
                          {inv.currencyCode} {inv.amountPaid}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Remaining Balance</p>
                        <p className="font-bold text-brand-700">
                          {inv.currencyCode} {inv.balanceDue}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void downloadDocumentPdf(
                            'invoice',
                            inv.id,
                            `${inv.invoiceNumber}.pdf`
                          )
                        }
                        className="studio-btn-outline text-xs"
                      >
                        <Download className="h-4 w-4" />
                        Download PDF
                      </button>
                      {Number(inv.balanceDue) > 0 && inv.status !== 'VOID' && (
                        <button
                          type="button"
                          onClick={() => openPayModal(inv)}
                          className="studio-btn-gold text-xs"
                        >
                          <Upload className="h-4 w-4" />
                          Submit Bank Transfer
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Payment Submissions */}
                  {inv.payments && inv.payments.length > 0 && (
                    <div className="border-t border-slate-100 pt-4 space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Payment Submissions
                      </p>
                      {inv.payments.map((p) => {
                        const receipt =
                          p.receipts?.find((r) => r.isCurrent) ?? p.receipts?.[0];
                        return (
                          <div
                            key={p.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-studio-navy">
                                {p.currencyCode} {p.amount} · {p.bankName} (Ref:{' '}
                                <span className="font-mono">{p.transactionReference}</span>)
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                Transfer Date: {new Date(p.transferDate).toLocaleDateString()}
                              </p>
                              {p.rejectionReason && (
                                <p className="mt-1 text-rose-700 font-medium">
                                  Admin Note: {p.rejectionReason}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <StatusBadge status={p.status} />
                              {receipt && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadProtectedFile(
                                      `/payments/${p.id}/receipts/${receipt.id}/download`,
                                      receipt.originalFilename
                                    )
                                  }
                                  className="studio-btn-outline px-2.5 py-1 text-[11px]"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  Receipt
                                </button>
                              )}
                              {(p.status === 'PENDING_RECEIPT' ||
                                p.status === 'REQUEST_RESUBMISSION') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResubmitPaymentId(p.id);
                                    setReceiptFile(null);
                                  }}
                                  className="studio-btn-gold px-2.5 py-1 text-[11px]"
                                >
                                  Upload Receipt
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Submit Payment Claim Modal */}
      <Modal
        open={Boolean(payInvoice)}
        onClose={() => setPayInvoice(null)}
        title={`Submit Bank Transfer — ${payInvoice?.invoiceNumber ?? ''}`}
        subtitle="Your submission stays UNDER_VERIFICATION and balances update only after Admin verifies the bank transaction."
      >
        <form onSubmit={handleSubmitClaim} className="space-y-4">
          {payInvoice && (
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div>
                <p className="text-slate-500">Total Amount</p>
                <p className="font-bold text-studio-navy">
                  {payInvoice.currencyCode} {payInvoice.totalAmount}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Required Deposit</p>
                <p className="font-semibold text-slate-800">
                  {payInvoice.currencyCode}{' '}
                  {payInvoice.requiredDepositAmount ?? payInvoice.totalAmount}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Balance Due</p>
                <p className="font-bold text-brand-700">
                  {payInvoice.currencyCode} {payInvoice.balanceDue}
                </p>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Amount Transferred ({payInvoice?.currencyCode}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={payInvoice?.balanceDue}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="studio-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Transfer Date *
              </label>
              <input
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className="studio-input mt-1"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Studio Bank Account *
              </label>
              {bankAccounts.length > 0 ? (
                <select
                  value={selectedBankId}
                  onChange={(e) => handleBankSelect(e.target.value)}
                  className="studio-input mt-1"
                >
                  {bankAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.bankName} — {acc.accountNumber}
                    </option>
                  ))}
                  <option value="OTHER">Other Bank (enter manually)</option>
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="e.g., Commercial Bank of Ethiopia"
                  className="studio-input mt-1"
                />
              )}
              {bankAccounts.length > 0 && selectedBankId === 'OTHER' && (
                <input
                  type="text"
                  required
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Enter bank name"
                  className="studio-input mt-2"
                />
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Transaction Reference *
              </label>
              <input
                type="text"
                required
                value={transactionReference}
                onChange={(e) => setTransactionReference(e.target.value)}
                placeholder="FT24..."
                className="studio-input mt-1 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Transfer Receipt (JPG, PNG, WEBP, or PDF)
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
              className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-xl file:border-0 file:bg-brand-50 file:px-4 file:py-2 file:font-semibold file:text-brand-700"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayInvoice(null)} className="studio-btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="studio-btn-gold">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Submit Payment Evidence
            </button>
          </div>
        </form>
      </Modal>

      {/* Resubmit Receipt Modal */}
      <Modal
        open={Boolean(resubmitPaymentId)}
        onClose={() => setResubmitPaymentId(null)}
        title="Upload Transfer Receipt"
      >
        <form onSubmit={handleResubmitReceipt} className="space-y-4">
          <input
            type="file"
            required
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-xl file:border-0 file:bg-brand-50 file:px-4 file:py-2 file:font-semibold file:text-brand-700"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResubmitPaymentId(null)}
              className="studio-btn-outline"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="studio-btn-gold">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Upload Receipt
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
