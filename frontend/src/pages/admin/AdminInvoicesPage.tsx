import { useCallback, useEffect, useState } from 'react';
import { FileText, Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import { createAdminInvoice, fetchAdminInvoices } from '../../services/billing.service';
import { fetchAdminBookings } from '../../services/booking.service';
import type { BookingSummary, InvoiceSummary } from '../../types';

export default function AdminInvoicesPage() {
  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [bookingId, setBookingId] = useState('');
  const [subtotal, setSubtotal] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [taxAmount, setTaxAmount] = useState('0');
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
            description="Issue an invoice for an approved booking so the customer can submit a manual bank transfer receipt."
          />
        ) : (
          <div className="studio-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Invoice #</th>
                    <th className="px-5 py-3.5">Booking</th>
                    <th className="px-5 py-3.5">Total</th>
                    <th className="px-5 py-3.5">Verified Paid</th>
                    <th className="px-5 py-3.5">Balance Due</th>
                    <th className="px-5 py-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4 font-semibold text-studio-navy">
                        {inv.invoiceNumber}
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-600">
                        {inv.booking?.bookingNumber ?? inv.bookingId}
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Issue Invoice"
        subtitle="Leave Subtotal blank to automatically use the accepted quotation or package price."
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
    </DashboardLayout>
  );
}
