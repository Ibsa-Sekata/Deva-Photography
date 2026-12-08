import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Copy,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import { downloadDocumentPdf } from '../../services/billing.service';
import {
  createAdminQuotation,
  deleteAdminQuotation,
  fetchAdminBookings,
  fetchAdminQuotations,
  fetchBookingQuotations,
  sendAdminQuotation,
} from '../../services/booking.service';
import type { BookingSummary, Quotation } from '../../types';

interface DraftLine {
  description: string;
  quantity: string;
  unitPrice: string;
}

const QUOTATION_STATUS_OPTIONS = [
  'DRAFT',
  'SENT',
  'ACCEPTED',
  'REJECTED',
  'EXPIRED',
  'SUPERSEDED',
];

export default function AdminQuotationsPage() {
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [allQuotations, setAllQuotations] = useState<Quotation[]>([]);
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [bookingSearch, setBookingSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [lines, setLines] = useState<DraftLine[]>([
    { description: '', quantity: '1', unitPrice: '0' },
  ]);
  const [discountAmount, setDiscountAmount] = useState('0');
  const [taxAmount, setTaxAmount] = useState('0');
  const [validUntil, setValidUntil] = useState('');
  const [terms, setTerms] = useState('');
  const [sendImmediately, setSendImmediately] = useState(true);
  const [quotationToDelete, setQuotationToDelete] = useState<Quotation | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(bookingSearch), 300);
    return () => window.clearTimeout(timer);
  }, [bookingSearch]);

  useEffect(() => {
    fetchAdminBookings({ pageSize: 100 })
      .then((res) => {
        // Prioritize CUSTOM bookings awaiting quotation / approved at the top of the selector
        const sorted = [...res.items].sort((a, b) => {
          const aPriority = a.bookingType === 'CUSTOM' ? 0 : 1;
          const bPriority = b.bookingType === 'CUSTOM' ? 0 : 1;
          return aPriority - bPriority;
        });
        setBookings(sorted);
        if (sorted.length > 0) {
          setSelectedBookingId(sorted[0].id);
        }
      })
      .catch((err) => notifyNavigationLoadError(err, 'Failed to load bookings.'))
      .finally(() => setLoading(false));
  }, []);

  const loadAllQuotations = useCallback(async () => {
    try {
      const res = await fetchAdminQuotations({
        ...(statusFilter && { status: statusFilter }),
        ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
        pageSize: 50,
      });
      setAllQuotations(res.items);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load quotations.');
    }
  }, [statusFilter, debouncedSearch]);

  useEffect(() => {
    void loadAllQuotations();
  }, [loadAllQuotations]);

  const loadQuotations = useCallback(async (bookingId: string) => {
    if (!bookingId) return;
    try {
      const list = await fetchBookingQuotations(bookingId);
      setQuotations(list);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load quotation history.');
    }
  }, []);

  useEffect(() => {
    if (selectedBookingId) {
      void loadQuotations(selectedBookingId);
    }
  }, [selectedBookingId, loadQuotations]);

  const selectedBooking = bookings.find((b) => b.id === selectedBookingId) ?? null;

  const filteredBookings = bookings.filter((b) => {
    const q = bookingSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      b.bookingNumber.toLowerCase().includes(q) ||
      (b.customer?.user?.fullName ?? '').toLowerCase().includes(q) ||
      (b.service?.name ?? '').toLowerCase().includes(q)
    );
  });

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
      await Promise.all([loadQuotations(selectedBookingId), loadAllQuotations()]);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteQuotation = async () => {
    if (!quotationToDelete) return;
    setDeleting(true);
    try {
      await deleteAdminQuotation(quotationToDelete.id);
      toast.success(`Quotation ${quotationToDelete.quotationNumber} deleted.`);
      setQuotationToDelete(null);
      await Promise.all([
        selectedBookingId ? loadQuotations(selectedBookingId) : Promise.resolve(),
        loadAllQuotations(),
      ]);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleSendDraft = async (quotationId: string) => {
    try {
      await sendAdminQuotation(quotationId);
      toast.success('Quotation sent to customer.');
      await Promise.all([
        selectedBookingId ? loadQuotations(selectedBookingId) : Promise.resolve(),
        loadAllQuotations(),
      ]);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const loadIntoForm = (q: Quotation) => {
    setSelectedBookingId(q.bookingId);
    setLines(
      q.items.map((it) => ({
        description: it.description,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
      }))
    );
    setDiscountAmount(q.discountAmount);
    setTaxAmount(q.taxAmount);
    setValidUntil(q.validUntil ? q.validUntil.slice(0, 10) : '');
    setTerms(q.terms ?? '');
    toast.info(`Loaded ${q.quotationNumber} into the form to prepare a new version.`);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Commercial"
          title="Custom Quotations"
          subtitle="Prepare itemized versioned quotations for custom photography requests, send them to customers, and track responses."
          actions={
            <div className="flex flex-wrap gap-2">
              <Link to="/admin/contracts" className="studio-btn-outline text-xs">
                <FileCheck2 className="h-4 w-4" />
                Contracts
              </Link>
              <Link to="/admin/invoices" className="studio-btn-outline text-xs">
                <FileText className="h-4 w-4" />
                Invoices
              </Link>
            </div>
          }
        />

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading bookings &amp; quotations…
          </div>
        ) : bookings.length === 0 ? (
          <EmptyState
            icon={FileSpreadsheet}
            title="No bookings available"
            description="Custom quotations are linked to customer booking requests. Once a booking is submitted, select it here to prepare a quotation."
          />
        ) : (
          <>
            {/* Search & Filter Bar */}
            <div className="studio-card p-4 grid gap-3 sm:grid-cols-3">
              <div className="relative sm:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={bookingSearch}
                  onChange={(e) => setBookingSearch(e.target.value)}
                  placeholder="Search by booking # (e.g. BK-20261206-B14544), quotation #, or customer…"
                  className="studio-input pl-9"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="studio-input"
              >
                <option value="">All Quotation Statuses</option>
                {QUOTATION_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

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
                    {(filteredBookings.length > 0 ? filteredBookings : bookings).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bookingNumber} — {b.customer?.user?.fullName} ({b.bookingType},{' '}
                        {b.status})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedBooking && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-semibold text-studio-navy">
                        {selectedBooking.service?.name ?? 'Photography Service'} ·{' '}
                        {selectedBooking.bookingType}
                      </p>
                      <p className="text-slate-500">
                        Customer: {selectedBooking.customer?.user?.fullName} · Date:{' '}
                        {new Date(selectedBooking.requestedDate).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={selectedBooking.status} />
                      {selectedBooking.contract && (
                        <span className="text-[11px] text-slate-500">
                          Contract: {selectedBooking.contract.status}
                        </span>
                      )}
                    </div>
                  </div>
                )}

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

              {/* Selected Booking Quotation History */}
              <div className="studio-card p-6 space-y-4 lg:col-span-5">
                <h2 className="font-serif text-lg font-bold text-studio-navy">
                  Booking Quotation History ({quotations.length})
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
                        {q.respondedAt && (
                          <p className="text-[11px] text-slate-500">
                            Customer responded: {new Date(q.respondedAt).toLocaleString()}
                          </p>
                        )}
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
                        <div className="flex flex-wrap gap-2 pt-2">
                          {q.status === 'DRAFT' && (
                            <button
                              type="button"
                              onClick={() => handleSendDraft(q.id)}
                              className="studio-btn-gold flex-1 text-xs"
                            >
                              <Send className="h-3.5 w-3.5" />
                              Send Draft to Customer
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => loadIntoForm(q)}
                            className="studio-btn-outline text-xs"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            New Version
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuotationToDelete(q)}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* All Customer Quotations Overview Table */}
            <div className="studio-card overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-base font-bold text-studio-navy">
                    All Customer Quotations ({allQuotations.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Click any row to manage versions, check contract/invoice status, or send drafts.
                  </p>
                </div>
              </div>
              {allQuotations.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No quotations match the current filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Quotation #</th>
                        <th className="px-5 py-3">Booking &amp; Customer</th>
                        <th className="px-5 py-3">Total</th>
                        <th className="px-5 py-3">Status</th>
                        <th className="px-5 py-3">Contract / Invoice</th>
                        <th className="px-5 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {allQuotations.map((q) => (
                        <tr
                          key={q.id}
                          onClick={() => setSelectedBookingId(q.bookingId)}
                          className={`cursor-pointer hover:bg-slate-50/80 ${
                            selectedBookingId === q.bookingId ? 'bg-brand-50/40' : ''
                          }`}
                        >
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-studio-navy">
                              {q.quotationNumber} (v{q.versionNumber})
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {new Date(q.createdAt).toLocaleDateString()}
                            </p>
                          </td>
                          <td className="px-5 py-3.5 text-xs">
                            <p className="font-semibold text-slate-800">
                              {q.booking?.bookingNumber ?? q.bookingId}
                            </p>
                            <p className="text-slate-500">
                              {q.booking?.customer?.user?.fullName ?? '—'} ·{' '}
                              {q.booking?.service?.name ?? ''}
                            </p>
                          </td>
                          <td className="px-5 py-3.5 font-semibold text-studio-navy">
                            {q.currencyCode} {q.totalAmount}
                          </td>
                          <td className="px-5 py-3.5">
                            <StatusBadge status={q.status} />
                          </td>
                          <td className="px-5 py-3.5 text-xs text-slate-600 space-y-0.5">
                            <p>
                              Contract:{' '}
                              <span className="font-medium">
                                {q.booking?.contract ? q.booking.contract.status : 'None'}
                              </span>
                            </p>
                            <p>
                              Invoice:{' '}
                              <span className="font-medium">
                                {q.booking?.invoices && q.booking.invoices.length > 0
                                  ? `${q.booking.invoices[0].invoiceNumber} (${q.booking.invoices[0].status})`
                                  : 'Not issued'}
                              </span>
                            </p>
                          </td>
                          <td
                            className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                void downloadDocumentPdf(
                                  'quotation',
                                  q.id,
                                  `${q.quotationNumber}.pdf`
                                )
                              }
                              className="studio-btn-outline px-2.5 py-1.5 text-xs"
                            >
                              <Download className="h-3.5 w-3.5" />
                              PDF
                            </button>
                            {q.status === 'DRAFT' ? (
                              <button
                                type="button"
                                onClick={() => handleSendDraft(q.id)}
                                className="studio-btn-gold px-3 py-1.5 text-xs"
                              >
                                Send
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSelectedBookingId(q.bookingId)}
                                className="studio-btn-outline px-3 py-1.5 text-xs"
                              >
                                Select
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setQuotationToDelete(q)}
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
              )}
            </div>
          </>
        )}
      </div>

      <DeleteConfirmationModal
        open={Boolean(quotationToDelete)}
        onClose={() => setQuotationToDelete(null)}
        onConfirm={handleDeleteQuotation}
        loading={deleting}
        title="Permanently Delete Quotation?"
        recordType="Quotation"
        recordName={
          quotationToDelete
            ? `${quotationToDelete.quotationNumber} (v${quotationToDelete.versionNumber})`
            : ''
        }
        details={
          quotationToDelete
            ? [
                { label: 'Status', value: quotationToDelete.status },
                {
                  label: 'Total',
                  value: `${quotationToDelete.currencyCode} ${quotationToDelete.totalAmount}`,
                },
                { label: 'Line Items', value: quotationToDelete.items?.length ?? 0 },
              ]
            : undefined
        }
        requireTypedDelete
        confirmLabel="Permanently Delete"
        consequences={[
          'Permanently deletes this quotation and all of its line items.',
          'Booking status reverts to Awaiting Quotation if this was the active sent or accepted quotation.',
        ]}
      />
    </DashboardLayout>
  );
}
