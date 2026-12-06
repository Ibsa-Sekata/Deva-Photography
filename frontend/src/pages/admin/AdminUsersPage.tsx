import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  Edit3,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';
import {
  createAdminUser,
  deactivateAdminUser,
  fetchAdminUsers,
  reactivateAdminUser,
  updateAdminUser,
} from '../../services/admin.service';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import type { User, UserRole } from '../../types';

interface UserFormValues {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  role: UserRole;
  mustChangePassword: boolean;
  specialization: string;
  bio: string;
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

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { isSubmitting },
  } = useForm<UserFormValues>({
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      password: '',
      role: 'PHOTOGRAPHER',
      mustChangePassword: true,
      specialization: '',
      bio: '',
      address: '',
      preferredContactMethod: 'EMAIL',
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
      notifyNavigationLoadError(err, 'Failed to load users.');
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
      email: '',
      phone: '',
      password: '',
      role: 'PHOTOGRAPHER',
      mustChangePassword: true,
      specialization: '',
      bio: '',
      address: '',
      preferredContactMethod: 'EMAIL',
    });
    setModalOpen(true);
  };

  const openEditModal = (u: User) => {
    setEditingUser(u);
    reset({
      fullName: u.fullName,
      email: u.email,
      phone: u.phone ?? '',
      password: '',
      role: u.role,
      mustChangePassword: u.mustChangePassword,
      specialization: u.photographerProfile?.specialization ?? '',
      bio: u.photographerProfile?.bio ?? '',
      address: u.customerProfile?.address ?? '',
      preferredContactMethod: u.customerProfile?.preferredContactMethod ?? 'EMAIL',
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: UserFormValues) => {
    try {
      if (editingUser) {
        await updateAdminUser(editingUser.id, {
          fullName: values.fullName.trim(),
          phone: values.phone.trim() || null,
          role: values.role,
          ...(values.role === 'PHOTOGRAPHER' && {
            specialization: values.specialization.trim() || null,
            bio: values.bio.trim() || null,
          }),
          ...(values.role === 'CUSTOMER' && {
            address: values.address.trim() || null,
            preferredContactMethod: values.preferredContactMethod.trim() || null,
          }),
        });
        toast.success('User updated successfully.');
      } else {
        await createAdminUser({
          fullName: values.fullName.trim(),
          email: values.email.trim().toLowerCase(),
          phone: values.phone.trim() || null,
          password: values.password,
          role: values.role,
          mustChangePassword: values.mustChangePassword,
          ...(values.role === 'PHOTOGRAPHER' && {
            specialization: values.specialization.trim() || null,
            bio: values.bio.trim() || null,
          }),
          ...(values.role === 'CUSTOMER' && {
            address: values.address.trim() || null,
            preferredContactMethod: values.preferredContactMethod.trim() || null,
          }),
        });
        toast.success(`${values.role} account created successfully.`);
      }
      setModalOpen(false);
      await loadUsers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save user.'));
    }
  };

  const handleToggleActive = async (u: User) => {
    try {
      if (u.isActive) {
        await deactivateAdminUser(u.id);
        toast.success(`${u.fullName} has been deactivated.`);
      } else {
        await reactivateAdminUser(u.id);
        toast.success(`${u.fullName} has been reactivated.`);
      }
      await loadUsers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update user status.'));
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Administration"
          title="Users & Staff Management"
          subtitle={`Manage ADMIN, PHOTOGRAPHER, and CUSTOMER accounts (${total} total).`}
          actions={
            <button type="button" onClick={openCreateModal} className="studio-btn-gold">
              <Plus className="h-4 w-4" />
              Create User / Staff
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
                placeholder="Search by name, email, or phone…"
                className="studio-input pl-10"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as UserRole | '')}
              className="studio-input"
            >
              <option value="">All Roles</option>
              <option value="ADMIN">ADMIN</option>
              <option value="PHOTOGRAPHER">PHOTOGRAPHER</option>
              <option value="CUSTOMER">CUSTOMER</option>
            </select>

            <select
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value as '' | 'true' | 'false')}
              className="studio-input"
            >
              <option value="">All Statuses</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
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
            title="No matching user accounts"
            description="Adjust your search or role filters, or create a new Photographer or Customer account."
          />
        ) : (
          <div className="studio-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50/80 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">User</th>
                    <th className="px-5 py-3.5">Role</th>
                    <th className="px-5 py-3.5">Profile Details</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {users.map((u) => {
                    const isSelf = currentUser?.id === u.id;
                    const isPrimaryAdmin = u.id === '1';

                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-studio-navy">{u.fullName}</p>
                          <p className="text-xs text-slate-500">{u.email}</p>
                          {u.phone && <p className="text-xs text-slate-400">{u.phone}</p>}
                        </td>
                        <td className="px-5 py-4">
                          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-studio-navy">
                            <ShieldCheck className="h-3.5 w-3.5 text-brand-500" />
                            {u.role}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-600">
                          {u.role === 'PHOTOGRAPHER' &&
                            (u.photographerProfile?.specialization || 'General Photography')}
                          {u.role === 'CUSTOMER' &&
                            (u.customerProfile?.address || 'Customer Account')}
                          {u.role === 'ADMIN' && 'Studio Owner / Receptionist / Accountant'}
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge status={u.isActive ? 'ACTIVE' : 'INACTIVE'} />
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              className="studio-btn-outline px-3 py-1.5 text-xs"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            {!isSelf && !isPrimaryAdmin && (
                              <button
                                type="button"
                                onClick={() => handleToggleActive(u)}
                                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                                  u.isActive
                                    ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                }`}
                              >
                                {u.isActive ? (
                                  <>
                                    <UserMinus className="h-3.5 w-3.5" />
                                    Deactivate
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="h-3.5 w-3.5" />
                                    Reactivate
                                  </>
                                )}
                              </button>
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
        title={editingUser ? `Edit User: ${editingUser.fullName}` : 'Create New Account'}
        subtitle="Only ADMIN, PHOTOGRAPHER, and CUSTOMER roles are supported."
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
                <option value="PHOTOGRAPHER">PHOTOGRAPHER</option>
                <option value="CUSTOMER">CUSTOMER</option>
                <option value="ADMIN">ADMIN</option>
              </select>
            </div>
          </div>

          {!editingUser && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Email *</label>
                <input type="email" className="studio-input mt-1" required {...register('email')} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Temporary Password *
                </label>
                <input
                  type="password"
                  className="studio-input mt-1"
                  required
                  minLength={8}
                  placeholder="Min 8 chars, upper/lower/digit"
                  {...register('password')}
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Phone</label>
            <input className="studio-input mt-1" {...register('phone')} />
          </div>

          {watchedRole === 'PHOTOGRAPHER' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-xs font-bold text-studio-navy">Photographer Profile</p>
              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Specialization
                </label>
                <input
                  className="studio-input mt-1"
                  placeholder="Weddings, Portraits, Events"
                  {...register('specialization')}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">Bio</label>
                <textarea rows={2} className="studio-input mt-1" {...register('bio')} />
              </div>
            </div>
          )}

          {watchedRole === 'CUSTOMER' && (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600">Address</label>
                <input className="studio-input mt-1" {...register('address')} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Preferred Contact
                </label>
                <select className="studio-input mt-1" {...register('preferredContactMethod')}>
                  <option value="EMAIL">EMAIL</option>
                  <option value="PHONE">PHONE</option>
                  <option value="WHATSAPP">WHATSAPP</option>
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
    </DashboardLayout>
  );
}
