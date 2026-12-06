import { useCallback, useEffect, useState } from 'react';
import { FileSpreadsheet, Loader2, Plus, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import {
  createAdminQuotation,
  fetchAdminBookings,
  fetchBookingQuotations,
  sendAdminQuotation,
} from '../../services/booking.service';
import type { BookingSummary, Quotation } from '../../types';

interface DraftLine {
  description: string;
  quantity: string;
  unitPrice: string;
}

export default function AdminQuotationsPage() {
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [lines, setLines] = useState<DraftLine[]>([
    { description: '', quantity: '1', unitPrice: '0' },
  ]);
  const [discountAmount, setDiscountAmount] = useState('0');
  const [taxAmount, setTaxAmount] = useState('0');
  const [validUntil, setValidUntil] = useState('');
  const [terms, setTerms] = useState('');
  const [sendImmediately, setSendImmediately] = useState(true);

  useEffect(() => {
    fetchAdminBookings({ pageSize: 50 })
      .then((res) => {
        setBookings(res.items);
        if (res.items.length > 0) {
          setSelectedBookingId(res.items[0].id);
        }
      })
      .catch((err) => notifyNavigationLoadError(err, 'Failed to load bookings.'))
      .finally(() => setLoading(false));
  }, []);

  const loadQuotations = useCallback(async (bookingId: string) => {
    if (!bookingId) return;
    try {
      const list = await fetchBookingQuotations(bookingId);
      setQuotations(list);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load quotations.');
    }
  }, []);

  useEffect(() => {
    if (selectedBookingId) {
      void loadQuotations(selectedBookingId);
    }
  }, [selectedBookingId, loadQuotations]);

  const subtotal = lines.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0),
    0
  );
  const total = Math.max(
    0,
    subtotal - (Number(discountAmount) || 0) + (Number(taxAmount) || 0)
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBookingId) return;
    setSubmitting(true);
    try {
      await createAdminQuotation(selectedBookingId, {
        items: lines.map((l) => ({
          description: l.description.trim(),
          quantity: Number(l.quantity),
          unitPrice: Number(l.unitPrice),
        })),
        discountAmount: Number(discountAmount) || 0,
        taxAmount: Number(taxAmount) || 0,
        validUntil: validUntil || null,
        terms: terms.trim() || null,
        sendImmediately,
      });
      toast.success(sendImmediately ? 'Quotation created and sent!' : 'Draft quotation saved.');
      setLines([{ description: '', quantity: '1', unitPrice: '0' }]);
      await loadQuotations(selectedBookingId);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendDraft = async (quotationId: string) => {
    try {
      await sendAdminQuotation(quotationId);
      toast.success('Quotation sent to customer.');
      await loadQuotations(selectedBookingId);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Commercial"
          title="Custom Quotations"
          subtitle="Prepare itemized versioned quotations for custom photography requests."
        />

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading bookings…
          </div>
        ) : bookings.length === 0 ? (
          <EmptyState
            icon={FileSpreadsheet}
            title="No bookings available"
            description="Custom quotations are linked to customer booking requests. Once a booking is submitted, select it here to prepare a quotation."
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Create Quotation Form */}
            <form onSubmit={handleCreate} className="studio-card p-6 space-y-4 lg:col-span-7">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Target Booking *
                </label>
                <select
                  value={selectedBookingId}
                  onChange={(e) => setSelectedBookingId(e.target.value)}
                  className="studio-input mt-1"
                >
                  {bookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bookingNumber} — {b.customer?.user?.fullName} ({b.bookingType},{' '}
                      {b.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Line Items
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        { description: '', quantity: '1', unitPrice: '0' },
                      ])
                    }
                    className="studio-btn-outline px-2.5 py-1 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Item
                  </button>
                </div>

                {lines.map((line, idx) => (
                  <div key={idx} className="grid gap-2 sm:grid-cols-12 items-center">
                    <input
                      type="text"
                      required
                      placeholder="Item description"
                      value={line.description}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, description: e.target.value } : it
                          )
                        )
                      }
                      className="studio-input sm:col-span-6"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      placeholder="Qty"
                      value={line.quantity}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, quantity: e.target.value } : it
                          )
                        )
                      }
                      className="studio-input sm:col-span-2"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      placeholder="Unit ETB"
                      value={line.unitPrice}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, unitPrice: e.target.value } : it
                          )
                        )
                      }
                      className="studio-input sm:col-span-3"
                    />
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setLines((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-2 text-rose-500 hover:text-rose-700 sm:col-span-1"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Discount (ETB)
                  </label>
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
                  <label className="block text-xs font-semibold text-slate-700">
                    Tax (ETB)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={taxAmount}
                    onChange={(e) => setTaxAmount(e.target.value)}
                    className="studio-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Valid Until
                  </label>
                  <input
                    type="date"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="studio-input mt-1"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Terms</label>
                <textarea
                  rows={2}
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  className="studio-input mt-1"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-50 p-4">
                <div>
                  <p className="text-xs text-slate-500">Calculated Total</p>
                  <p className="text-xl font-bold text-studio-navy">ETB {total.toFixed(2)}</p>
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={sendImmediately}
                    onChange={(e) => setSendImmediately(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Send to customer immediately
                </label>

                <button type="submit" disabled={submitting} className="studio-btn-gold">
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {sendImmediately ? 'Create & Send' : 'Save Draft'}
                </button>
              </div>
            </form>

            {/* Existing Quotation Versions */}
            <div className="studio-card p-6 space-y-4 lg:col-span-5">
              <h2 className="font-serif text-lg font-bold text-studio-navy">
                Quotation History ({quotations.length})
              </h2>
              {quotations.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No quotations created for this booking yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {quotations.map((q) => (
                    <div
                      key={q.id}
                      className="rounded-xl border border-slate-200 p-4 text-sm space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-studio-navy">
                          {q.quotationNumber} (v{q.versionNumber})
                        </span>
                        <StatusBadge status={q.status} />
                      </div>
                      <p className="font-semibold text-brand-700">
                        {q.currencyCode} {q.totalAmount}
                      </p>
                      <ul className="space-y-1 text-xs text-slate-600">
                        {q.items.map((it) => (
                          <li key={it.id} className="flex justify-between">
                            <span>
                              {it.description} × {it.quantity}
                            </span>
                            <span>{it.lineTotal}</span>
                          </li>
                        ))}
                      </ul>
                      {q.status === 'DRAFT' && (
                        <button
                          type="button"
                          onClick={() => handleSendDraft(q.id)}
                          className="studio-btn-gold w-full text-xs mt-2"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Send Draft to Customer
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
