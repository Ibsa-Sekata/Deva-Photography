import { useCallback, useEffect, useState } from 'react';
import { Archive, Download, FileSpreadsheet, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import TelegramContactBadge from '../../components/common/TelegramContactBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import {
  createAdminStatement,
  deleteAdminStatement,
  downloadDocumentPdf,
  fetchAdminStatements,
  supersedeAdminStatement,
} from '../../services/billing.service';
import { fetchAdminBookings } from '../../services/booking.service';
import type { BookingStatement, BookingSummary } from '../../types';

export default function AdminStatementsPage() {
  const [statements, setStatements] = useState<BookingStatement[]>([]);
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'' | 'ISSUED' | 'SUPERSEDED'>('');
  const [deleteTarget, setDeleteTarget] = useState<BookingStatement | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadStatements = useCallback(async () => {
    setLoading(true);
    try {
      const [stmtRes, bookRes] = await Promise.all([
        fetchAdminStatements({
          ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
          pageSize: 50,
        }),
        fetchAdminBookings({ pageSize: 50 }),
      ]);
      setStatements(stmtRes.items);
      setBookings(bookRes.items);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load booking statements.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    void loadStatements();
  }, [loadStatements]);

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBookingId) {
      toast.error('Please choose a booking.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await createAdminStatement(selectedBookingId, {
        ...(notes.trim() && { notes: notes.trim() }),
        ...(terms.trim() && { terms: terms.trim() }),
      });
      toast.success(`Issued booking statement ${created.statementNumber}.`);
      setModalOpen(false);
      setNotes('');
      setTerms('');
      await loadStatements();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchiveStatement = async (st: BookingStatement) => {
    try {
      await supersedeAdminStatement(st.id);
      toast.success(`Statement ${st.statementNumber} archived (superseded).`);
      await loadStatements();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAdminStatement(deleteTarget.id);
      toast.success(`Statement ${deleteTarget.statementNumber} deleted permanently.`);
      setDeleteTarget(null);
      await loadStatements();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const visibleStatements = statements.filter(
    (st) => !statusFilter || st.status === statusFilter
  );

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Documents"
          title="Booking Statements"
          subtitle="Issue official summary statements showing booking details, deposit obligations, and payment balance."
          actions={
            <button type="button" onClick={() => setModalOpen(true)} className="studio-btn-gold">
              <Plus className="h-4 w-4" />
              Issue Booking Statement
            </button>
          }
        />

        <div className="studio-card p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search statement #, booking #, or customer…"
              className="studio-input pl-10"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as '' | 'ISSUED' | 'SUPERSEDED')}
            className="studio-input w-56"
          >
            <option value="">All Statements</option>
            <option value="ISSUED">Issued</option>
            <option value="SUPERSEDED">Archived / Superseded</option>
          </select>
        </div>

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading booking statements…
          </div>
        ) : visibleStatements.length === 0 ? (
          <EmptyState
            icon={FileSpreadsheet}
            title="No booking statements issued yet"
            description="Issue a booking statement to share a downloadable PDF financial & schedule summary."
          />
        ) : (
          <div className="studio-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Statement #</th>
                    <th className="px-5 py-3.5">Customer</th>
                    <th className="px-5 py-3.5">Booking</th>
                    <th className="px-5 py-3.5">Financial Summary</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {visibleStatements.map((st) => (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-studio-navy">{st.statementNumber}</p>
                        <p className="text-xs text-slate-400">
                          Issued {new Date(st.issuedAt).toLocaleDateString()}
                        </p>
                      </td>
                      <td className="px-5 py-4 space-y-1">
                        <p className="font-medium text-slate-800">
                          {st.booking?.customer?.user?.fullName ?? '—'}
                        </p>
                        <TelegramContactBadge
                          compact
                          username={
                            st.booking?.customer?.user?.telegramUsername ??
                            st.booking?.customer?.telegramUsername
                          }
                          telegramLink={
                            st.booking?.customer?.user?.telegramLink ??
                            st.booking?.customer?.telegramLink
                          }
                        />
                      </td>
                      <td className="px-5 py-4 text-xs">
                        <p className="font-semibold text-slate-700">
                          {st.booking?.bookingNumber ?? '—'}
                        </p>
                        <p className="text-slate-500">{st.booking?.service?.name}</p>
                      </td>
                      <td className="px-5 py-4 text-xs">
                        <p>
                          Agreed: <strong>{st.currencyCode} {st.agreedAmount}</strong>
                        </p>
                        <p className="text-slate-500">
                          Paid: {st.currencyCode} {st.paidAmount} · Due: {st.currencyCode}{' '}
                          {st.remainingBalance}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={st.status} />
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() =>
                            void downloadDocumentPdf(
                              'statement',
                              st.id,
                              `${st.statementNumber}.pdf`
                            )
                          }
                          className="studio-btn-outline px-2.5 py-1.5 text-xs"
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF
                        </button>
                        {st.status === 'ISSUED' && (
                          <button
                            type="button"
                            onClick={() => void handleArchiveStatement(st)}
                            className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            <Archive className="h-3.5 w-3.5" />
                            Archive
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(st)}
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
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Issue Booking Statement"
        subtitle="Creates a versioned studio statement PDF from current booking, quotation, or invoice totals."
      >
        <form onSubmit={handleIssue} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Booking *</label>
            <select
              value={selectedBookingId}
              onChange={(e) => setSelectedBookingId(e.target.value)}
              className="studio-input mt-1"
              required
            >
              <option value="">Select booking…</option>
              {bookings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bookingNumber} — {b.customer?.user?.fullName} ({b.service?.name})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="studio-input mt-1"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Terms (Optional)
            </label>
            <textarea
              rows={2}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              className="studio-input mt-1"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="studio-btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="studio-btn-gold">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Issue Statement
            </button>
          </div>
        </form>
      </Modal>

      <DeleteConfirmationModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        recordName={deleteTarget?.statementNumber ?? ''}
        recordType="Booking Statement"
        details={deleteTarget ? [{ label: 'Status', value: deleteTarget.status }] : undefined}
        consequences="Permanently deletes this booking statement document while preserving the parent booking, invoices, and customer records."
        confirmLabel="Permanently Delete"
        requireTypedDelete
      />
    </DashboardLayout>
  );
}
