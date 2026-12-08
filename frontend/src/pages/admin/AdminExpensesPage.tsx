import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Download,
  Edit3,
  Eye,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Wallet,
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
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import {
  createAdminExpense,
  deleteAdminExpense,
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  fetchAdminExpenses,
  updateAdminExpense,
  voidAdminExpense,
} from '../../services/expense.service';
import type { ExpenseItem, ExpenseStats } from '../../types';

export default function AdminExpensesPage() {
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [stats, setStats] = useState<ExpenseStats | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'ACTIVE' | 'VOIDED'>('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Form Modal State (Create / Edit)
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseItem | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<string>('CASH');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [vendor, setVendor] = useState('');
  const [description, setDescription] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Detail, Void & Delete Modals
  const [detailTarget, setDetailTarget] = useState<ExpenseItem | null>(null);
  const [voidTarget, setVoidTarget] = useState<ExpenseItem | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ExpenseItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminExpenses({
        ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
        ...(categoryFilter && { category: categoryFilter }),
        ...(paymentMethodFilter && { paymentMethod: paymentMethodFilter }),
        ...(statusFilter && { status: statusFilter }),
        ...(fromDate && { fromDate }),
        ...(toDate && { toDate }),
        pageSize: 50,
      });
      setExpenses(res.items);
      setStats(res.stats);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load studio expenses.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, categoryFilter, paymentMethodFilter, statusFilter, fromDate, toDate]);

  useEffect(() => {
    void loadExpenses();
  }, [loadExpenses]);

  const openCreateModal = () => {
    setEditing(null);
    setTitle('');
    setCategory(EXPENSE_CATEGORIES[0]);
    setAmount('');
    setExpenseDate(new Date().toISOString().slice(0, 10));
    setPaymentMethod('CASH');
    setReferenceNumber('');
    setVendor('');
    setDescription('');
    setReceiptFile(null);
    setFormOpen(true);
  };

  const openEditModal = (exp: ExpenseItem) => {
    setEditing(exp);
    setTitle(exp.title);
    setCategory(exp.category);
    setAmount(exp.amount);
    setExpenseDate(exp.expenseDate.slice(0, 10));
    setPaymentMethod(exp.paymentMethod);
    setReferenceNumber(exp.referenceNumber ?? '');
    setVendor(exp.vendor ?? '');
    setDescription(exp.description ?? '');
    setReceiptFile(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('category', category);
      fd.append('amount', amount);
      fd.append('expenseDate', expenseDate);
      fd.append('paymentMethod', paymentMethod);
      fd.append('referenceNumber', referenceNumber.trim());
      fd.append('vendor', vendor.trim());
      fd.append('description', description.trim());
      if (receiptFile) {
        fd.append('receipt', receiptFile);
      }

      if (editing) {
        await updateAdminExpense(editing.id, fd);
        toast.success('Expense updated.');
      } else {
        await createAdminExpense(fd);
        toast.success('Studio expense recorded.');
      }
      setFormOpen(false);
      await loadExpenses();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    setSubmitting(true);
    try {
      await voidAdminExpense(voidTarget.id, voidReason.trim());
      toast.success('Expense voided and history preserved.');
      setVoidTarget(null);
      setVoidReason('');
      await loadExpenses();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setCategoryFilter('');
    setPaymentMethodFilter('');
    setStatusFilter('');
    setFromDate('');
    setToDate('');
  };

  const handleDeleteExpense = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteAdminExpense(deleteTarget.id);
      toast.success(`Expense "${deleteTarget.title}" deleted.`);
      if (detailTarget?.id === deleteTarget.id) {
        setDetailTarget(null);
      }
      setDeleteTarget(null);
      await loadExpenses();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const currency = stats?.currencyCode ?? 'ETB';

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Studio Accounting"
          title="Expenses Management"
          subtitle="Record operational outlays, attach vendor receipts, categorize studio spending, and void errors without losing audit history."
          actions={
            <button type="button" onClick={openCreateModal} className="studio-btn-gold">
              <Plus className="h-4 w-4" />
              Record Expense
            </button>
          }
        />

        {/* Genuine Database KPIs */}
        {stats && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="studio-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Active Expenses
              </p>
              <p className="mt-1 font-serif text-2xl font-bold text-studio-navy">
                {stats.currencyCode} {Number(stats.totalActiveAmount).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {stats.totalActiveCount} active record(s)
              </p>
            </div>

            <div className="studio-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Current Month Spend
              </p>
              <p className="mt-1 font-serif text-2xl font-bold text-brand-600">
                {stats.currencyCode} {Number(stats.currentMonthAmount).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {stats.currentMonthCount} expense(s) this month
              </p>
            </div>

            <div className="studio-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Voided Entries
              </p>
              <p className="mt-1 font-serif text-2xl font-bold text-slate-700">
                {stats.voidedCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Preserved in audit trail, excluded from totals
              </p>
            </div>

            <div className="studio-card p-5 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Top Categories
              </p>
              {stats.categoryBreakdown.length === 0 ? (
                <p className="text-xs text-slate-400">No active expenses recorded yet.</p>
              ) : (
                stats.categoryBreakdown.slice(0, 3).map((cat) => (
                  <div key={cat.category} className="flex items-center justify-between text-xs">
                    <span className="truncate text-slate-600 pr-2">{cat.category}</span>
                    <span className="font-semibold text-studio-navy shrink-0">
                      {stats.currencyCode} {Number(cat.totalAmount).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Search & Filters */}
        <div className="studio-card p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, vendor, ref…"
            className="studio-input"
          />

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="studio-input"
          >
            <option value="">All Categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={paymentMethodFilter}
            onChange={(e) => setPaymentMethodFilter(e.target.value)}
            className="studio-input"
          >
            <option value="">All Methods</option>
            {EXPENSE_PAYMENT_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="studio-input"
            aria-label="From expense date"
          />

          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="studio-input"
            aria-label="To expense date"
          />

          <div className="flex gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as '' | 'ACTIVE' | 'VOIDED')}
              className="studio-input flex-1"
            >
              <option value="">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="VOIDED">Voided</option>
            </select>
            <button
              type="button"
              onClick={resetFilters}
              className="studio-btn-outline px-2.5"
              title="Reset filters"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Expenses Table */}
        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading studio expenses…
          </div>
        ) : expenses.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title="No expenses found"
            description="Record studio expenses for equipment, rent, utilities, salaries, or printing to keep accurate financial records."
            action={
              <button type="button" onClick={openCreateModal} className="studio-btn-gold">
                <Plus className="h-4 w-4" />
                Record First Expense
              </button>
            }
          />
        ) : (
          <div className="studio-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Title &amp; Category</th>
                    <th className="px-5 py-3.5">Vendor &amp; Method</th>
                    <th className="px-5 py-3.5">Date</th>
                    <th className="px-5 py-3.5">Amount</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {expenses.map((exp) => (
                    <tr
                      key={exp.id}
                      className={`hover:bg-slate-50/70 ${
                        exp.status === 'VOIDED' ? 'opacity-65' : ''
                      }`}
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-studio-navy">{exp.title}</p>
                        <p className="text-xs text-slate-500">{exp.category}</p>
                      </td>
                      <td className="px-5 py-4 text-xs">
                        <p className="font-medium text-slate-800">
                          {exp.vendor ?? '—'}
                        </p>
                        <p className="text-slate-500">
                          {exp.paymentMethod.replace(/_/g, ' ')}
                          {exp.referenceNumber ? ` · Ref: ${exp.referenceNumber}` : ''}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-600">
                        {new Date(exp.expenseDate).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-4 font-bold text-studio-navy">
                        {exp.currencyCode} {Number(exp.amount).toLocaleString()}
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={exp.status} />
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailTarget(exp)}
                            className="studio-btn-outline px-2.5 py-1.5 text-xs"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </button>
                          {exp.status === 'ACTIVE' && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(exp)}
                                className="studio-btn-outline px-2.5 py-1.5 text-xs"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setVoidTarget(exp);
                                  setVoidReason('');
                                }}
                                className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                              >
                                <Ban className="h-3.5 w-3.5" />
                                Void
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(exp)}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Record / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Expense: ${editing.title}` : 'Record Studio Expense'}
        subtitle={`Monetary amounts are recorded in ${currency}.`}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Expense Title *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={180}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Canon 24-70mm Lens Calibration"
                className="studio-input mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="studio-input mt-1"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="studio-input mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Expense Date *
              </label>
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="studio-input mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Payment Method *
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="studio-input mt-1"
              >
                {EXPENSE_PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Vendor / Recipient
              </label>
              <input
                type="text"
                maxLength={160}
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                placeholder="e.g., Addis Photo Gear Ltd"
                className="studio-input mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Reference Number
              </label>
              <input
                type="text"
                maxLength={120}
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="Invoice / transfer / voucher ref"
                className="studio-input mt-1"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Description</label>
              <textarea
                rows={3}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional breakdown or notes about this expense…"
                className="studio-input mt-1"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Receipt Attachment (JPG, PNG, or PDF)
              </label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-xl file:border file:border-slate-200 file:bg-slate-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-studio-navy hover:file:bg-slate-100"
              />
              {editing?.receiptOriginalFilename && !receiptFile && (
                <p className="mt-1 text-xs text-slate-500">
                  Current receipt: {editing.receiptOriginalFilename}
                </p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="studio-btn-outline"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="studio-btn-gold">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? 'Save Changes' : 'Record Expense'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Expense Details Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.title ?? 'Expense Details'}
        subtitle={detailTarget ? `${detailTarget.category} · ${detailTarget.currencyCode} ${detailTarget.amount}` : undefined}
        maxWidthClass="max-w-2xl"
      >
        {detailTarget && (
          <div className="space-y-4">
            <dl className="grid gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Status</dt>
                <dd className="mt-1">
                  <StatusBadge status={detailTarget.status} />
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Expense Date</dt>
                <dd className="mt-1 font-semibold text-studio-navy">
                  {new Date(detailTarget.expenseDate).toLocaleDateString()}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Payment Method</dt>
                <dd className="mt-1 font-semibold text-studio-navy">
                  {detailTarget.paymentMethod.replace(/_/g, ' ')}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Reference Number</dt>
                <dd className="mt-1 font-mono text-studio-navy">
                  {detailTarget.referenceNumber ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Vendor / Recipient</dt>
                <dd className="mt-1 font-semibold text-studio-navy">
                  {detailTarget.vendor ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Recorded By</dt>
                <dd className="mt-1 font-semibold text-studio-navy">
                  {detailTarget.recordedByUser?.fullName ?? 'Admin'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Created At</dt>
                <dd className="mt-1 text-slate-700">
                  {new Date(detailTarget.createdAt).toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Last Updated</dt>
                <dd className="mt-1 text-slate-700">
                  {new Date(detailTarget.updatedAt).toLocaleString()}
                </dd>
              </div>
            </dl>

            {detailTarget.description && (
              <div className="rounded-xl border border-slate-200 p-3.5 text-xs text-slate-700 whitespace-pre-line">
                <p className="font-semibold text-studio-navy mb-1">Description</p>
                {detailTarget.description}
              </div>
            )}

            {detailTarget.status === 'VOIDED' && detailTarget.voidReason && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 space-y-1">
                <p className="font-bold">Voided Record</p>
                <p>Reason: {detailTarget.voidReason}</p>
                {detailTarget.voidedAt && (
                  <p>
                    Voided on {new Date(detailTarget.voidedAt).toLocaleString()}
                    {detailTarget.voidedByUser
                      ? ` by ${detailTarget.voidedByUser.fullName}`
                      : ''}
                  </p>
                )}
              </div>
            )}

            {detailTarget.receiptFilePath ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <FileText className="h-4 w-4 text-brand-500" />
                    Receipt ({detailTarget.receiptOriginalFilename ?? 'Attachment'})
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      downloadProtectedFile(
                        `/admin/expenses/${detailTarget.id}/receipt/download`,
                        detailTarget.receiptOriginalFilename ?? 'expense-receipt'
                      )
                    }
                    className="studio-btn-outline px-3 py-1.5 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Receipt
                  </button>
                </div>
                <ProtectedImage
                  url={`/admin/expenses/${detailTarget.id}/receipt/download`}
                  alt={detailTarget.receiptOriginalFilename ?? detailTarget.title}
                  mimeType={detailTarget.receiptMimeType ?? undefined}
                  className="max-h-72 w-full rounded-xl border border-slate-200 object-contain bg-slate-50"
                />
              </div>
            ) : (
              <p className="text-xs text-slate-400">No receipt attachment on this expense.</p>
            )}
          </div>
        )}
      </Modal>

      {/* Void Confirmation Modal */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={`Void Expense: ${voidTarget?.title ?? ''}`}
        subtitle="Voided expenses remain visible in financial audit history but are excluded from active totals."
      >
        <form onSubmit={handleVoid} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Void Reason *
            </label>
            <textarea
              rows={3}
              required
              minLength={3}
              maxLength={1000}
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Explain why this expense entry is being voided (e.g., duplicate entry, cancelled purchase)…"
              className="studio-input mt-1"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setVoidTarget(null)}
              className="studio-btn-outline"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="studio-btn-gold">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm Void
            </button>
          </div>
        </form>
      </Modal>

      <DeleteConfirmationModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteExpense}
        loading={deleting}
        title="Permanently Delete Expense?"
        recordType="Studio Expense"
        recordName={
          deleteTarget
            ? `${deleteTarget.title} (${deleteTarget.currencyCode} ${deleteTarget.amount})`
            : ''
        }
        details={
          deleteTarget
            ? [
                { label: 'Status', value: deleteTarget.status },
                { label: 'Category', value: deleteTarget.category },
                { label: 'Attached Receipt', value: deleteTarget.receiptFilePath ? 'Yes (1 file)' : 'None' },
              ]
            : undefined
        }
        requireTypedDelete
        confirmLabel="Permanently Delete"
        consequences={[
          'Permanently deletes this expense entry and cleans up its private vendor receipt file.',
          'An Admin deletion audit entry is retained for accounting traceability.',
        ]}
      />
    </DashboardLayout>
  );
}
