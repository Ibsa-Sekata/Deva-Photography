import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  Receipt,
  RotateCcw,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import {
  downloadProtectedFile,
  ProtectedImage,
} from '../../components/common/ProtectedMedia';
import StatusBadge from '../../components/common/StatusBadge';
import TelegramContactBadge from '../../components/common/TelegramContactBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import {
  deleteAdminPayment,
  fetchAdminPaymentDeleteSummary,
  fetchAdminPayments,
  reverseAdminPayment,
  verifyAdminPayment,
  type PaymentDeleteSummary,
} from '../../services/billing.service';
import type { PaymentSummary } from '../../types';

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<PaymentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('UNDER_VERIFICATION');
  const [selected, setSelected] = useState<PaymentSummary | null>(null);
  const [bankChecked, setBankChecked] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [paymentAction, setPaymentAction] = useState<{
    mode: 'delete' | 'reverse';
    payment: PaymentSummary;
  } | null>(null);
  const [paymentSummary, setPaymentSummary] = useState<PaymentDeleteSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminPayments({
        ...(statusFilter && { status: statusFilter }),
        pageSize: 50,
      });
      setPayments(res.items);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load payment submissions.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  const openVerifyModal = (p: PaymentSummary) => {
    setSelected(p);
    setBankChecked(false);
    setNotes('');
  };

  const handleVerify = async (
    decision: 'APPROVED' | 'REJECTED' | 'REQUEST_RESUBMISSION'
  ) => {
    if (!selected) return;
    setSubmitting(true);
    try {
      await verifyAdminPayment(selected.id, {
        decision,
        bankChecked,
        ...(notes.trim() && { notes: notes.trim() }),
      });
      toast.success(`Payment marked as ${decision}.`);
      setSelected(null);
      await loadPayments();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const openDeletePaymentModal = async (payment: PaymentSummary) => {
    setPaymentAction({ mode: 'delete', payment });
    setPaymentSummary(null);
    setSummaryLoading(true);
    try {
      const summary = await fetchAdminPaymentDeleteSummary(payment.id);
      setPaymentSummary(summary);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load payment dependencies.'));
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleConfirmPaymentAction = async (reason?: string) => {
    if (!paymentAction) return;
    setActionLoading(true);
    try {
      if (paymentAction.mode === 'delete') {
        await deleteAdminPayment(paymentAction.payment.id);
        toast.success('Payment record, verification events, and receipts deleted permanently.');
      } else {
        await reverseAdminPayment(paymentAction.payment.id, reason?.trim() || '');
        toast.success('Verified payment reversed and invoice balance recalculated.');
      }
      if (selected?.id === paymentAction.payment.id) {
        setSelected(null);
      }
      setPaymentAction(null);
      setPaymentSummary(null);
      await loadPayments();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  const currentReceipt =
    selected?.receipts?.find((r) => r.isCurrent) ?? selected?.receipts?.[0] ?? null;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Accounting & Verification"
          title="Manual Bank-Transfer Verification"
          subtitle="Inspect uploaded transfer receipts against actual studio bank statements before authorizing payments."
        />

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex items-start gap-2.5">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
          <span>
            Uploading a receipt never approves a payment automatically. Only verified{' '}
            <strong>APPROVED</strong> submissions increase invoice paid totals.
          </span>
        </div>

        <div className="studio-card p-4 flex flex-wrap items-center justify-between gap-4">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="studio-input w-64"
          >
            <option value="UNDER_VERIFICATION">Pending Verification</option>
            <option value="">All Submissions</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="REQUEST_RESUBMISSION">Resubmission Requested</option>
            <option value="PENDING_RECEIPT">Pending Receipt</option>
          </select>
          <span className="text-xs font-medium text-slate-500">
            Showing {payments.length} payment claims
          </span>
        </div>

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading payment verification queue…
          </div>
        ) : payments.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No payment submissions in this queue"
            description="Customer bank-transfer receipt submissions will appear here for manual verification."
          />
        ) : (
          <div className="studio-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Customer &amp; Invoice</th>
                    <th className="px-5 py-3.5">Bank &amp; Reference</th>
                    <th className="px-5 py-3.5">Amount</th>
                    <th className="px-5 py-3.5">Transfer Date</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4 space-y-1">
                        <p className="font-semibold text-studio-navy">
                          {p.customer?.user?.fullName ?? 'Customer'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {p.invoice?.invoiceNumber ?? `Invoice #${p.invoiceId}`}
                        </p>
                        <TelegramContactBadge
                          compact
                          showMissingText={false}
                          username={
                            p.customer?.user?.telegramUsername ?? p.customer?.telegramUsername
                          }
                          telegramLink={
                            p.customer?.user?.telegramLink ?? p.customer?.telegramLink
                          }
                        />
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-slate-800">{p.bankName}</p>
                        <p className="font-mono text-xs text-slate-500">
                          Ref: {p.transactionReference}
                        </p>
                      </td>
                      <td className="px-5 py-4 font-bold text-studio-navy">
                        {p.currencyCode} {p.amount}
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-600">
                        {new Date(p.transferDate).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="px-5 py-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openVerifyModal(p)}
                          className="studio-btn-outline px-3 py-1.5 text-xs"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect
                        </button>
                        {p.status === 'APPROVED' && (
                          <button
                            type="button"
                            onClick={() => setPaymentAction({ mode: 'reverse', payment: p })}
                            className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            Reverse
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void openDeletePaymentModal(p)}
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
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Verify Payment (${selected.currencyCode} ${selected.amount})` : ''}
        subtitle={
          selected
            ? `${selected.bankName} · Ref: ${selected.transactionReference}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {selected && (
          <div className="space-y-5">
            <div className="grid gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-2">
              <div>
                <p className="text-slate-500">Customer</p>
                <p className="font-semibold text-studio-navy">
                  {selected.customer?.user?.fullName} ({selected.customer?.user?.email})
                </p>
              </div>
              <div>
                <p className="text-slate-500">Invoice &amp; Current Balance</p>
                <p className="font-semibold text-studio-navy">
                  {selected.invoice?.invoiceNumber} · Due: {selected.currencyCode}{' '}
                  {selected.invoice?.balanceDue}
                </p>
              </div>
            </div>

            {currentReceipt ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Uploaded Receipt ({currentReceipt.originalFilename})
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      downloadProtectedFile(
                        `/payments/${selected.id}/receipts/${currentReceipt.id}/download`,
                        currentReceipt.originalFilename
                      )
                    }
                    className="studio-btn-outline px-3 py-1.5 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Receipt
                  </button>
                </div>
                <ProtectedImage
                  url={`/payments/${selected.id}/receipts/${currentReceipt.id}/download`}
                  alt={currentReceipt.originalFilename}
                  mimeType={currentReceipt.mimeType}
                  className="max-h-72 w-full rounded-xl border border-slate-200 object-contain bg-slate-50"
                />
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                No receipt file has been uploaded for this claim yet.
              </div>
            )}

            {selected.status === 'UNDER_VERIFICATION' ? (
              <div className="space-y-3 rounded-xl border border-brand-200 bg-brand-50/40 p-4">
                <label className="flex items-start gap-2.5 text-xs font-semibold text-studio-navy">
                  <input
                    type="checkbox"
                    checked={bankChecked}
                    onChange={(e) => setBankChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-500"
                  />
                  <span>
                    I confirm I checked the actual studio bank account records/statement
                    and verified this incoming transfer. (Required to approve)
                  </span>
                </label>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Verification Notes / Rejection Reason
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional note for approval; required reason for rejection or resubmission."
                    className="studio-input mt-1"
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleVerify('APPROVED')}
                    className="studio-btn-gold text-xs"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve Payment
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleVerify('REQUEST_RESUBMISSION')}
                    className="studio-btn-outline text-xs"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Request Resubmission
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleVerify('REJECTED')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                <div>
                  Current status: <StatusBadge status={selected.status} />
                  {selected.rejectionReason && (
                    <p className="mt-2 text-rose-700">Reason: {selected.rejectionReason}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {selected.status === 'APPROVED' && (
                    <button
                      type="button"
                      onClick={() => setPaymentAction({ mode: 'reverse', payment: selected })}
                      className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Reverse Verified Payment
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void openDeletePaymentModal(selected)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Permanently
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <DeleteConfirmationModal
        open={Boolean(paymentAction)}
        onClose={() => {
          setPaymentAction(null);
          setPaymentSummary(null);
        }}
        onConfirm={handleConfirmPaymentAction}
        loading={actionLoading}
        detailsLoading={paymentAction?.mode === 'delete' ? summaryLoading : false}
        title={
          paymentAction?.mode === 'reverse'
            ? 'Reverse Verified Payment?'
            : 'Permanently Delete Payment Record?'
        }
        message={
          paymentAction?.mode === 'reverse'
            ? 'Reversing marks this payment REJECTED with your reason, appends a verification audit event, and recalculates invoice balances without deleting the submission.'
            : 'This will permanently delete this payment record, its verification history, and its uploaded receipt files, and recalculate the parent invoice balance.'
        }
        recordType={
          paymentAction?.mode === 'reverse'
            ? 'Verified Payment (Financial Reversal)'
            : 'Payment Record'
        }
        recordName={
          paymentAction
            ? `${paymentAction.payment.currencyCode} ${paymentAction.payment.amount} · Ref ${paymentAction.payment.transactionReference}`
            : ''
        }
        details={
          paymentAction?.mode === 'delete' && paymentSummary
            ? [
                { label: 'Invoice', value: paymentSummary.invoiceNumber },
                { label: 'Status', value: paymentSummary.status },
                { label: 'Uploaded Receipts', value: paymentSummary.counts.receipts },
                {
                  label: 'Verification Events',
                  value: paymentSummary.counts.paymentVerificationEvents,
                },
              ]
            : undefined
        }
        confirmLabel={paymentAction?.mode === 'reverse' ? 'Reverse Payment' : 'Permanently Delete'}
        requireTypedDelete
        requireReason={paymentAction?.mode === 'reverse'}
        reasonLabel="Reversal Reason (Minimum 5 characters)"
        reasonPlaceholder="e.g., Bank transfer bounced or misattributed to wrong invoice"
        consequences={
          paymentAction?.mode === 'reverse'
            ? [
                'Records an immutable PaymentVerificationEvent audit entry.',
                'Recalculates invoice amountPaid, balanceDue, status, and booking payment state.',
              ]
            : [
                'Permanently deletes this payment submission, verification events, and private receipt files.',
                'Recalculates parent invoice amountPaid, balanceDue, status, and booking payment state.',
              ]
        }
      />
    </DashboardLayout>
  );
}
