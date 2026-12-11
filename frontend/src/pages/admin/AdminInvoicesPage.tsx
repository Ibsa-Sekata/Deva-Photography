import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, Download, Eye, FileText, Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import {
  createAdminInvoice,
  deleteAdminInvoice,
  downloadDocumentPdf,
  fetchAdminInvoiceDeleteSummary,
  fetchAdminInvoices,
  voidAdminInvoice,
  type InvoiceDeleteSummary,
} from '../../services/billing.service';
import { fetchAdminBookings } from '../../services/booking.service';
import type { BookingSummary, InvoiceSummary } from '../../types';

export default function AdminInvoicesPage() {
  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceSummary | null>(null);

  const [bookingId, setBookingId] = useState('');
  const [subtotal, setSubtotal] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [taxAmount, setTaxAmount] = useState('0');
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [invoiceAction, setInvoiceAction] = useState<{
    mode: 'delete' | 'void';
    invoice: InvoiceSummary;
  } | null>(null);
  const [invoiceSummary, setInvoiceSummary] = useState<InvoiceDeleteSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, bkRes] = await Promise.all([
        fetchAdminInvoices({ pageSize: 50 }),
        fetchAdminBookings({ pageSize: 50 }),
      ]);
      setInvoices(invRes.items);
      setBookings(bkRes.items);
      if (bkRes.items.length > 0) {
        setBookingId((prev) => prev || bkRes.items[0].id);
      }
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load invoices.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingId) return;
    setSubmitting(true);
    try {
      await createAdminInvoice(bookingId, {
        ...(subtotal.trim() && { subtotal: Number(subtotal) }),
        discountAmount: Number(discountAmount) || 0,
        taxAmount: Number(taxAmount) || 0,
        dueDate: dueDate || null,
        issueImmediately: true,
      });
      toast.success('Invoice issued successfully.');
      setModalOpen(false);
      setSubtotal('');
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const openDeleteInvoiceModal = async (invoice: InvoiceSummary) => {
    setInvoiceAction({ mode: 'delete', invoice });
    setInvoiceSummary(null);
    setSummaryLoading(true);
    try {
      const summary = await fetchAdminInvoiceDeleteSummary(invoice.id);
      setInvoiceSummary(summary);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load invoice dependencies.'));
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleConfirmInvoiceAction = async (reason?: string) => {
    if (!invoiceAction) return;
    setActionLoading(true);
    try {
      if (invoiceAction.mode === 'delete') {
        await deleteAdminInvoice(invoiceAction.invoice.id);
        toast.success(
          `Invoice ${invoiceAction.invoice.invoiceNumber} and linked payments deleted permanently.`
        );
      } else {
        await voidAdminInvoice(invoiceAction.invoice.id, reason?.trim() || '');
        toast.success(`Invoice ${invoiceAction.invoice.invoiceNumber} voided.`);
      }
      if (selectedInvoice?.id === invoiceAction.invoice.id) {
        setSelectedInvoice(null);
      }
      setInvoiceAction(null);
      setInvoiceSummary(null);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Accounting"
          title="Invoices"
          subtitle="Issue customer invoices and track verified paid amounts vs. outstanding balances."
          actions={
            <button
              type="button"
              disabled={bookings.length === 0}
              onClick={() => setModalOpen(true)}
              className="studio-btn-gold"
            >
              <Plus className="h-4 w-4" />
              Issue Invoice
            </button>
          }
        />

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading invoices…
          </div>
        ) : invoices.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No invoices issued yet"
            description="Open a customer's approved booking in Bookings -> Manage to set quantity and final pricing, then click Create and Send Invoice."
          />
        ) : (
          <div className="studio-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Invoice #</th>
                    <th className="px-5 py-3.5">Customer</th>
                    <th className="px-5 py-3.5">Booking &amp; Service</th>
                    <th className="px-5 py-3.5">Total</th>
                    <th className="px-5 py-3.5">Verified Paid</th>
                    <th className="px-5 py-3.5">Balance Due</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-studio-navy">{inv.invoiceNumber}</p>
                        <p className="text-[11px] text-slate-400">
                          {inv.payments?.length ?? 0} payment claim
                          {(inv.payments?.length ?? 0) === 1 ? '' : 's'}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-slate-800">
                          {inv.booking?.customer?.user?.fullName ?? '—'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {inv.booking?.customer?.user?.email ?? ''}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-600">
                        <p className="font-semibold text-studio-navy">
                          {inv.booking?.bookingNumber ?? inv.bookingId}
                        </p>
                        <p className="text-slate-500">
                          {inv.booking?.service?.name ?? inv.booking?.bookingType ?? '—'}
                        </p>
                        {inv.itemQuantity != null && inv.pricePerItem && (
                          <p className="text-[11px] text-slate-500">
                            {inv.itemQuantity} × {inv.currencyCode} {inv.pricePerItem}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4 font-medium">
                        {inv.currencyCode} {inv.totalAmount}
                      </td>
                      <td className="px-5 py-4 font-semibold text-emerald-700">
                        {inv.currencyCode} {inv.amountPaid}
                      </td>
                      <td className="px-5 py-4 font-semibold text-studio-navy">
                        {inv.currencyCode} {inv.balanceDue}
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={inv.status} />
                      </td>
                      <td className="px-5 py-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            void downloadDocumentPdf(
                              'invoice',
                              inv.id,
                              `${inv.invoiceNumber}.pdf`
                            )
                          }
                          className="studio-btn-outline px-2.5 py-1.5 text-xs"
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedInvoice(inv)}
                          className="studio-btn-outline px-3 py-1.5 text-xs"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => void openDeleteInvoiceModal(inv)}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                        {(inv.status === 'ISSUED' || inv.status === 'OVERDUE') &&
                          Number(inv.amountPaid) === 0 && (
                            <button
                              type="button"
                              onClick={() => setInvoiceAction({ mode: 'void', invoice: inv })}
                              className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Void
                            </button>
                          )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Inspect Invoice & Linked Payments Modal */}
      <Modal
        open={Boolean(selectedInvoice)}
        onClose={() => setSelectedInvoice(null)}
        title={`Invoice ${selectedInvoice?.invoiceNumber ?? ''}`}
        subtitle={
          selectedInvoice?.booking
            ? `${selectedInvoice.booking.bookingNumber} · ${selectedInvoice.booking.customer?.user?.fullName ?? ''}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {selectedInvoice && (
          <div className="space-y-4">
            {(selectedInvoice.itemQuantity != null || selectedInvoice.pricePerItem != null) && (
              <div className="rounded-xl border border-amber-200/70 bg-amber-50/40 px-4 py-2.5 text-xs text-slate-700 flex flex-wrap gap-4">
                <span>
                  Quantity: <strong className="text-studio-navy">{selectedInvoice.itemQuantity ?? '—'}</strong>
                </span>
                <span>
                  Price / Item:{' '}
                  <strong className="text-studio-navy">
                    {selectedInvoice.pricePerItem
                      ? `${selectedInvoice.currencyCode} ${selectedInvoice.pricePerItem}`
                      : '—'}
                  </strong>
                </span>
                {selectedInvoice.calculatedTotal && (
                  <span>
                    Calculated Total:{' '}
                    <strong className="text-studio-navy">
                      {selectedInvoice.currencyCode} {selectedInvoice.calculatedTotal}
                    </strong>
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-4">
              <div>
                <p className="text-slate-500">Total Amount</p>
                <p className="mt-0.5 font-bold text-studio-navy">
                  {selectedInvoice.currencyCode} {selectedInvoice.totalAmount}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Required Deposit</p>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {selectedInvoice.currencyCode}{' '}
                  {selectedInvoice.requiredDepositAmount ?? selectedInvoice.totalAmount}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Verified Paid</p>
                <p className="mt-0.5 font-bold text-emerald-700">
                  {selectedInvoice.currencyCode} {selectedInvoice.amountPaid}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Balance Due</p>
                <p className="mt-0.5 font-bold text-brand-700">
                  {selectedInvoice.currencyCode} {selectedInvoice.balanceDue}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Payment Submissions ({selectedInvoice.payments?.length ?? 0})
                </p>
                <Link
                  to="/admin/payments"
                  onClick={() => setSelectedInvoice(null)}
                  className="text-xs font-semibold text-brand-600 hover:text-brand-700"
                >
                  Open Payment Verification →
                </Link>
              </div>

              {!selectedInvoice.payments || selectedInvoice.payments.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500 text-center">
                  No bank transfer receipts submitted for this invoice yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {selectedInvoice.payments.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-studio-navy">
                          {p.currencyCode} {p.amount} · {p.bankName}
                        </p>
                        <p className="text-slate-500">
                          Ref: <span className="font-mono">{p.transactionReference}</span> ·{' '}
                          {new Date(p.transferDate).toLocaleDateString()}
                        </p>
                      </div>
                      <StatusBadge status={p.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create and Send Invoice"
        subtitle="Leave Subtotal blank to use the confirmed post-session final price saved on the booking."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Booking *</label>
            <select
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
              className="studio-input mt-1"
            >
              {bookings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bookingNumber} — {b.customer?.user?.fullName} ({b.status})
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Subtotal (optional)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={subtotal}
                onChange={(e) => setSubtotal(e.target.value)}
                placeholder="Auto"
                className="studio-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Discount</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className="studio-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Tax</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={taxAmount}
                onChange={(e) => setTaxAmount(e.target.value)}
                className="studio-input mt-1"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="studio-input mt-1"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="studio-btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="studio-btn-gold">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Issue Invoice
            </button>
          </div>
        </form>
      </Modal>

      <DeleteConfirmationModal
        open={Boolean(invoiceAction)}
        onClose={() => {
          setInvoiceAction(null);
          setInvoiceSummary(null);
        }}
        onConfirm={handleConfirmInvoiceAction}
        loading={actionLoading}
        detailsLoading={invoiceAction?.mode === 'delete' ? summaryLoading : false}
        title={
          invoiceAction?.mode === 'void'
            ? 'Void Issued Invoice?'
            : 'Permanently Delete Invoice?'
        }
        message={
          invoiceAction?.mode === 'void'
            ? 'Voiding marks this unpaid invoice VOID with your audit reason and blocks further customer payment submissions while keeping the record.'
            : 'This will permanently delete this invoice and all linked payment claims, verification events, and uploaded receipt files. This cannot be undone.'
        }
        recordType={invoiceAction?.mode === 'void' ? 'Issued Invoice (Audit Void)' : 'Invoice Record'}
        recordName={invoiceAction?.invoice.invoiceNumber ?? ''}
        details={
          invoiceAction?.mode === 'delete' && invoiceSummary
            ? [
                { label: 'Status', value: invoiceSummary.status },
                {
                  label: 'Total',
                  value: `${invoiceSummary.currencyCode} ${invoiceSummary.totalAmount}`,
                },
                { label: 'Payments', value: invoiceSummary.counts.payments },
                { label: 'Receipts', value: invoiceSummary.counts.receipts },
                {
                  label: 'Verification Events',
                  value: invoiceSummary.counts.paymentVerificationEvents,
                },
              ]
            : undefined
        }
        confirmLabel={invoiceAction?.mode === 'void' ? 'Void Invoice' : 'Permanently Delete'}
        requireTypedDelete
        requireReason={invoiceAction?.mode === 'void'}
        reasonLabel="Void Reason (Minimum 3 characters)"
        reasonPlaceholder="e.g., Duplicate invoice issued or customer requested booking cancellation"
        consequences={
          invoiceAction?.mode === 'void'
            ? [
                'Sets invoice status to VOID and preserves its audit trail.',
                'Blocked automatically if verified/pending payment claims exist on the invoice.',
              ]
            : [
                'Permanently deletes this invoice and all associated payments, verification events, and private receipt files.',
                'Recalculates parent booking status if no active paid invoices remain.',
              ]
        }
      />
    </DashboardLayout>
  );
}
