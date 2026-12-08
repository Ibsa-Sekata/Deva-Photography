import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Building2, Edit3, Loader2, Plus, Power, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import {
  createAdminBankAccount,
  deleteAdminBankAccount,
  fetchAdminBankAccounts,
  toggleAdminBankAccountStatus,
  updateAdminBankAccount,
} from '../../services/admin.service';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import type { StudioBankAccount } from '../../types';

interface BankFormValues {
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  branchName: string;
  instructions: string;
  isActive: boolean;
}

export default function AdminBankAccountsPage() {
  const [accounts, setAccounts] = useState<StudioBankAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StudioBankAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudioBankAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<BankFormValues>();

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAdminBankAccounts();
      setAccounts(list);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load bank accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const openCreate = () => {
    setEditing(null);
    reset({
      bankName: '',
      accountHolder: '',
      accountNumber: '',
      branchName: '',
      instructions: '',
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (acc: StudioBankAccount) => {
    setEditing(acc);
    reset({
      bankName: acc.bankName,
      accountHolder: acc.accountHolder,
      accountNumber: acc.accountNumber,
      branchName: acc.branchName ?? '',
      instructions: acc.instructions ?? '',
      isActive: acc.isActive ?? true,
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: BankFormValues) => {
    try {
      const payload = {
        bankName: values.bankName.trim(),
        accountHolder: values.accountHolder.trim(),
        accountNumber: values.accountNumber.trim(),
        branchName: values.branchName.trim() || null,
        instructions: values.instructions.trim() || null,
        isActive: values.isActive,
      };
      if (editing) {
        await updateAdminBankAccount(editing.id, payload);
        toast.success('Bank account updated.');
      } else {
        await createAdminBankAccount(payload);
        toast.success('Bank account added.');
      }
      setModalOpen(false);
      await loadAccounts();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save bank account.'));
    }
  };

  const handleToggle = async (acc: StudioBankAccount) => {
    try {
      const currentActive = acc.isActive ?? true;
      await toggleAdminBankAccountStatus(acc.id, !currentActive);
      toast.success(currentActive ? 'Bank account archived.' : 'Bank account restored.');
      await loadAccounts();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteAdminBankAccount(deleteTarget.id);
      toast.success(`Bank account ${deleteTarget.bankName} deleted.`);
      setDeleteTarget(null);
      await loadAccounts();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Manual Bank Transfer Policy"
          title="Studio Bank Accounts"
          subtitle="Active bank accounts are displayed to customers for external bank transfers. Photographers never see bank accounts."
          actions={
            <button type="button" onClick={openCreate} className="studio-btn-gold">
              <Plus className="h-4 w-4" />
              Add Bank Account
            </button>
          }
        />

        <div className="rounded-2xl border border-brand-200 bg-brand-50/70 p-4 text-xs text-brand-900 flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 text-brand-600" />
          <span>
            Only active accounts appear on Customer dashboards and invoices. Always verify
            transfers against actual bank records before authorizing payments.
          </span>
        </div>

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading bank accounts…
          </div>
        ) : accounts.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No studio bank accounts yet"
            description="Add at least one active bank account so customers know where to transfer booking deposits."
            action={
              <button type="button" onClick={openCreate} className="studio-btn-gold">
                <Plus className="h-4 w-4" />
                Add Bank Account
              </button>
            }
          />
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {accounts.map((acc) => (
              <div key={acc.id} className="studio-card p-6 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-lg font-bold text-studio-navy">
                      {acc.bankName}
                    </h2>
                    <p className="text-xs text-slate-500">{acc.branchName || 'Main Branch'}</p>
                  </div>
                  <StatusBadge status={acc.isActive ? 'ACTIVE' : 'INACTIVE'} />
                </div>

                <div className="rounded-xl bg-slate-50 p-3.5 text-sm space-y-1">
                  <p className="text-slate-600">
                    Account Holder:{' '}
                    <span className="font-semibold text-studio-navy">{acc.accountHolder}</span>
                  </p>
                  <p className="text-slate-600">
                    Account Number:{' '}
                    <span className="font-mono font-bold text-studio-navy">
                      {acc.accountNumber}
                    </span>
                  </p>
                </div>

                {acc.instructions && (
                  <p className="text-xs text-slate-600 italic">{acc.instructions}</p>
                )}

                <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => openEdit(acc)}
                    className="studio-btn-outline px-3 py-1.5 text-xs"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggle(acc)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      acc.isActive
                        ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {acc.isActive ? 'Archive' : 'Restore'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(acc)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Studio Bank Account' : 'Add Studio Bank Account'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Bank Name *</label>
            <input className="studio-input mt-1" required {...register('bankName')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Account Holder *
              </label>
              <input className="studio-input mt-1" required {...register('accountHolder')} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Account Number *
              </label>
              <input className="studio-input mt-1 font-mono" required {...register('accountNumber')} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Branch Name</label>
            <input className="studio-input mt-1" {...register('branchName')} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Transfer Instructions for Customers
            </label>
            <textarea
              rows={2}
              className="studio-input mt-1"
              placeholder="e.g., Put your Invoice Number in the transfer reason."
              {...register('instructions')}
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input type="checkbox" className="h-4 w-4 rounded" {...register('isActive')} />
            Active and visible to customers
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="studio-btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting} className="studio-btn-gold">
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? 'Save Account' : 'Add Account'}
            </button>
          </div>
        </form>
      </Modal>

      <DeleteConfirmationModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Permanently Delete Studio Bank Account?"
        recordType="Studio Bank Account"
        recordName={
          deleteTarget ? `${deleteTarget.bankName} (${deleteTarget.accountNumber})` : ''
        }
        requireTypedDelete
        confirmLabel="Permanently Delete"
        consequences={[
          'Permanently deletes this studio bank account instruction from customer payment views.',
          'Historical customer payment submissions and invoices remain completely intact.',
        ]}
      />
    </DashboardLayout>
  );
}
