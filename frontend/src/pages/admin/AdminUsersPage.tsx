import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  Edit3,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import TelegramContactBadge from '../../components/common/TelegramContactBadge';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';
import {
  createAdminUser,
  deactivateAdminUser,
  deleteAdminUser,
  fetchAdminUserDeleteSummary,
  fetchAdminUsers,
  reactivateAdminUser,
  updateAdminUser,
  type UserDeleteSummary,
} from '../../services/admin.service';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import type { User, UserRole } from '../../types';

interface UserFormValues {
  fullName: string;
  phone: string;
  telegramUsername: string;
  email: string;
  password: string;
  role: UserRole;
  mustChangePassword: boolean;
  address: string;
  preferredContactMethod: string;
}

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState<UserRole | ''>('');
  const [activeFilter, setActiveFilter] = useState<'' | 'true' | 'false'>('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [deleteSummary, setDeleteSummary] = useState<UserDeleteSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { isSubmitting },
  } = useForm<UserFormValues>({
    defaultValues: {
      fullName: '',
      phone: '',
      telegramUsername: '',
      email: '',
      password: '',
      role: 'CUSTOMER',
      mustChangePassword: false,
      address: '',
      preferredContactMethod: 'TELEGRAM',
    },
  });

  const watchedRole = watch('role');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminUsers({
        ...(roleFilter && { role: roleFilter }),
        ...(activeFilter !== '' && { isActive: activeFilter === 'true' }),
        ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
        pageSize: 50,
      });
      setUsers(res.items);
      setTotal(res.pagination.total);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load customers & accounts.');
    } finally {
      setLoading(false);
    }
  }, [roleFilter, activeFilter, debouncedSearch]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const openCreateModal = () => {
    setEditingUser(null);
    reset({
      fullName: '',
      phone: '',
      telegramUsername: '',
      email: '',
      password: '',
      role: 'CUSTOMER',
      mustChangePassword: false,
      address: '',
      preferredContactMethod: 'TELEGRAM',
    });
    setModalOpen(true);
  };

  const openEditModal = (u: User) => {
    setEditingUser(u);
    reset({
      fullName: u.fullName,
      phone: u.phone ?? '',
      telegramUsername: u.telegramUsername ?? u.customerProfile?.telegramUsername ?? '',
      email: u.email ?? '',
      password: '',
      role: u.role === 'ADMIN' ? 'ADMIN' : 'CUSTOMER',
      mustChangePassword: u.mustChangePassword,
      address: u.customerProfile?.address ?? '',
      preferredContactMethod: u.customerProfile?.preferredContactMethod ?? 'TELEGRAM',
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: UserFormValues) => {
    try {
      if (editingUser) {
        await updateAdminUser(editingUser.id, {
          fullName: values.fullName.trim(),
          phone: values.phone.trim() || null,
          email: values.email.trim() || null,
          role: values.role,
          ...(values.role === 'CUSTOMER' && {
            telegramUsername: values.telegramUsername.trim() || null,
            address: values.address.trim() || null,
            preferredContactMethod: values.preferredContactMethod.trim() || null,
          }),
        });
        toast.success('Account updated successfully.');
      } else {
        await createAdminUser({
          fullName: values.fullName.trim(),
          phone: values.phone.trim() || null,
          email: values.email.trim() ? values.email.trim().toLowerCase() : null,
          password: values.password,
          role: values.role,
          mustChangePassword: values.mustChangePassword,
          ...(values.role === 'CUSTOMER' && {
            telegramUsername: values.telegramUsername.trim() || null,
            address: values.address.trim() || null,
            preferredContactMethod: values.preferredContactMethod.trim() || null,
          }),
        });
        toast.success(`${values.role} account created successfully.`);
      }
      setModalOpen(false);
      await loadUsers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save account.'));
    }
  };

  const handleToggleActive = async (u: User) => {
    try {
      if (u.isActive) {
        await deactivateAdminUser(u.id);
        toast.success(`${u.fullName} has been archived / deactivated.`);
      } else {
        await reactivateAdminUser(u.id);
        toast.success(`${u.fullName} has been reactivated.`);
      }
      await loadUsers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update account status.'));
    }
  };

  const openDeleteModal = async (u: User) => {
    setDeleteTarget(u);
    setDeleteSummary(null);
    setSummaryLoading(true);
    try {
      const summary = await fetchAdminUserDeleteSummary(u.id);
      setDeleteSummary(summary);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load associated record counts.'));
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAdminUser(deleteTarget.id);
      toast.success(`User account "${deleteTarget.fullName}" and associated records deleted permanently.`);
      setDeleteTarget(null);
      setDeleteSummary(null);
      await loadUsers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to delete account.'));
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Directory"
          title="Customers & Studio Accounts"
          subtitle={`Manage Customer contact & Telegram delivery handles and Admin accounts (${total} active view).`}
          actions={
            <button type="button" onClick={openCreateModal} className="studio-btn-gold">
              <Plus className="h-4 w-4" />
              Add Customer / Admin
            </button>
          }
        />

        {/* Filters */}
        <div className="studio-card p-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, phone, Telegram username, or email…"
                className="studio-input pl-10"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as UserRole | '')}
              className="studio-input"
            >
              <option value="">Active Roles (Customer & Admin)</option>
              <option value="CUSTOMER">CUSTOMER</option>
              <option value="ADMIN">ADMIN</option>
            </select>

            <select
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value as '' | 'true' | 'false')}
              className="studio-input"
            >
              <option value="">All Statuses</option>
              <option value="true">Active</option>
              <option value="false">Archived / Inactive</option>
            </select>
          </div>
        </div>

        {/* Users Table */}
        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading accounts…
          </div>
        ) : users.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No matching accounts"
            description="Adjust your search filters or add a new Customer account."
          />
        ) : (
          <div className="studio-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50/80 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Customer / User</th>
                    <th className="px-5 py-3.5">Telegram Contact</th>
                    <th className="px-5 py-3.5">Role</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {users.map((u) => {
                    const isSelf = currentUser?.id === u.id;
                    const isPrimaryAdmin = u.id === '1';
                    const tgUsername =
                      u.telegramUsername ?? u.customerProfile?.telegramUsername ?? null;
                    const tgLink = u.telegramLink ?? u.customerProfile?.telegramLink ?? null;

                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-studio-navy">{u.fullName}</p>
                          <p className="text-xs text-slate-600">{u.phone || 'No phone'}</p>
                          {u.email && <p className="text-xs text-slate-400">{u.email}</p>}
                        </td>
                        <td className="px-5 py-4">
                          {u.role === 'CUSTOMER' ? (
                            <TelegramContactBadge username={tgUsername} telegramLink={tgLink} />
                          ) : (
                            <span className="text-xs text-slate-400">Studio Staff</span>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-studio-navy">
                            <ShieldCheck className="h-3.5 w-3.5 text-brand-500" />
                            {u.role}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge status={u.isActive ? 'ACTIVE' : 'INACTIVE'} />
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              className="studio-btn-outline px-3 py-1.5 text-xs"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            {!isSelf && !isPrimaryAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleToggleActive(u)}
                                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                                    u.isActive
                                      ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                                      : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  }`}
                                >
                                  {u.isActive ? (
                                    <>
                                      <UserMinus className="h-3.5 w-3.5" />
                                      Archive
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="h-3.5 w-3.5" />
                                      Restore
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void openDeleteModal(u)}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingUser ? `Edit Account: ${editingUser.fullName}` : 'Add Customer or Admin'}
        subtitle="Active studio roles: CUSTOMER and ADMIN."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Full Name *</label>
              <input
                className="studio-input mt-1"
                required
                minLength={2}
                {...register('fullName')}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Role *</label>
              <select className="studio-input mt-1" {...register('role')}>
                <option value="CUSTOMER">CUSTOMER</option>
                <option value="ADMIN">ADMIN</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Phone Number *</label>
              <input
                className="studio-input mt-1"
                placeholder="+251 9XX XXX XXX"
                required={watchedRole === 'CUSTOMER'}
                {...register('phone')}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Email {watchedRole === 'ADMIN' ? '*' : '(Optional)'}
              </label>
              <input
                type="email"
                className="studio-input mt-1"
                required={watchedRole === 'ADMIN'}
                {...register('email')}
              />
            </div>
          </div>

          {!editingUser && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Initial Password *
              </label>
              <input
                type="password"
                className="studio-input mt-1"
                required
                minLength={6}
                placeholder="Min 6 characters"
                {...register('password')}
              />
            </div>
          )}

          {watchedRole === 'CUSTOMER' && (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Telegram Username
                </label>
                <input
                  className="studio-input mt-1"
                  placeholder="username (without @)"
                  {...register('telegramUsername')}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Address (Optional)
                </label>
                <input className="studio-input mt-1" {...register('address')} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Preferred Contact
                </label>
                <select className="studio-input mt-1" {...register('preferredContactMethod')}>
                  <option value="TELEGRAM">TELEGRAM</option>
                  <option value="PHONE">PHONE</option>
                  <option value="WHATSAPP">WHATSAPP</option>
                  <option value="EMAIL">EMAIL</option>
                </select>
              </div>
            </div>
          )}

          {!editingUser && (
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-brand-500 focus:ring-brand-500"
                {...register('mustChangePassword')}
              />
              Require password change on first login
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="studio-btn-outline"
            >
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting} className="studio-btn-gold">
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingUser ? 'Save Changes' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>
      <DeleteConfirmationModal
        open={Boolean(deleteTarget)}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteSummary(null);
        }}
        onConfirm={handleConfirmDelete}
        title={
          deleteTarget?.role === 'CUSTOMER'
            ? 'Permanently Delete Customer?'
            : 'Permanently Delete Admin Account?'
        }
        message={
          deleteTarget?.role === 'CUSTOMER'
            ? 'This action will permanently delete this customer and all associated records, including bookings, appointments, invoices, payments, statements, quotations, contracts, delivery records, feedback, and uploaded receipts. This operation cannot be undone.'
            : 'This action will permanently delete this secondary Admin account while preserving existing audit logs and studio records.'
        }
        recordName={
          deleteTarget
            ? `${deleteTarget.fullName}${deleteTarget.phone ? ` (${deleteTarget.phone})` : ''}`
            : ''
        }
        recordType={deleteTarget?.role === 'CUSTOMER' ? 'Customer Account' : 'Admin Account'}
        detailsLoading={summaryLoading}
        details={
          deleteSummary
            ? [
                { label: 'Full Name', value: deleteSummary.fullName },
                { label: 'Phone', value: deleteSummary.phone || '—' },
                { label: 'Bookings', value: deleteSummary.counts.bookings },
                { label: 'Invoices', value: deleteSummary.counts.invoices },
                { label: 'Payments', value: deleteSummary.counts.payments },
                { label: 'Other Associated Records', value: deleteSummary.counts.otherRecords },
              ]
            : undefined
        }
        consequences={[
          'All dependent bookings, appointments, invoices, payments, receipts, statements, quotations, contracts, deliveries, feedback, and notifications for this user are permanently removed.',
          'An Admin deletion audit record is retained for compliance.',
        ]}
        confirmLabel="Permanently Delete"
        requireTypedDelete
      />
    </DashboardLayout>
  );
}
