import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Download,
  FileText,
  Loader2,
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
import { getApiErrorMessage } from '../../services/api';
import {
  fetchMyInvoices,
  submitPaymentClaim,
  uploadPaymentReceipt,
} from '../../services/billing.service';
import type { InvoiceSummary, StudioBankAccount } from '../../types';

export default function CustomerInvoicesPage() {
  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [bankAccounts, setBankAccounts] = useState<StudioBankAccount[]>([]);
  const [loading, setLoading] = useState(true);

  const [payInvoice, setPayInvoice] = useState<InvoiceSummary | null>(null);
  const [amount, setAmount] = useState('');
  const [bankName, setBankName] = useState('');
  const [transactionReference, setTransactionReference] = useState('');
  const [transferDate, setTransferDate] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [resubmitPaymentId, setResubmitPaymentId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, banks] = await Promise.all([
        fetchMyInvoices({ pageSize: 50 }),
        fetchCustomerBankAccounts(),
      ]);
      setInvoices(invRes.items);
      setBankAccounts(banks);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load invoices.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openPayModal = (inv: InvoiceSummary) => {
    setPayInvoice(inv);
    setAmount(inv.balanceDue);
    setBankName(bankAccounts[0]?.bankName ?? '');
    setTransactionReference('');
    setTransferDate(new Date().toISOString().slice(0, 10));
    setReceiptFile(null);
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
          <EmptyState
            icon={FileText}
            title="No invoices issued yet"
            description="Invoices will appear here once your booking is approved or your quotation is finalized."
          />
        ) : (
          <div className="space-y-5">
            {invoices.map((inv) => (
              <div key={inv.id} className="studio-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3 className="font-serif text-lg font-bold text-studio-navy">
                        {inv.invoiceNumber}
                      </h3>
                      <StatusBadge status={inv.status} />
                    </div>
                    <p className="text-xs text-slate-500">
                      Booking: {inv.booking?.bookingNumber ?? inv.bookingId}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-5 text-sm">
                    <div>
                      <p className="text-xs text-slate-500">Total</p>
                      <p className="font-bold text-studio-navy">
                        {inv.currencyCode} {inv.totalAmount}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Verified Paid</p>
                      <p className="font-bold text-emerald-700">
                        {inv.currencyCode} {inv.amountPaid}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Balance Due</p>
                      <p className="font-bold text-brand-700">
                        {inv.currencyCode} {inv.balanceDue}
                      </p>
                    </div>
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
            ))}
          </div>
        )}
      </div>

      {/* Submit Payment Claim Modal */}
      <Modal
        open={Boolean(payInvoice)}
        onClose={() => setPayInvoice(null)}
        title={`Submit Bank Transfer — ${payInvoice?.invoiceNumber ?? ''}`}
        subtitle="Your invoice balance updates only after Admin verifies your transfer against bank records."
      >
        <form onSubmit={handleSubmitClaim} className="space-y-4">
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
                Bank Name *
              </label>
              <input
                type="text"
                required
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="e.g., Commercial Bank of Ethiopia"
                className="studio-input mt-1"
              />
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
              Transfer Receipt (JPG, PNG, or PDF)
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
