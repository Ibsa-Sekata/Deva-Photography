import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Edit3, Image as ImageIcon, Loader2, Package, Plus, Power, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import {
  createAdminPackage,
  deleteAdminPackage,
  fetchAdminPackageDeleteSummary,
  fetchAdminServices,
  toggleAdminPackageStatus,
  updateAdminPackage,
  type PackageDeleteSummary,
} from '../../services/admin.service';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import type { ServiceItem, ServicePackage } from '../../types';

interface PackageFormValues {
  serviceId: string;
  name: string;
  description: string;
  price: string;
  includedPhotos: string;
  durationMinutes: string;
  isActive: boolean;
}

export default function AdminPackagesPage() {
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [serviceFilter, setServiceFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'ARCHIVED'>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPkg, setEditingPkg] = useState<ServicePackage | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<(ServicePackage & { serviceName: string }) | null>(null);
  const [deleteSummary, setDeleteSummary] = useState<PackageDeleteSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<PackageFormValues>();

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAdminServices();
      setServices(list);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load packages.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const allPackages = services
    .filter((s) => !serviceFilter || s.id === serviceFilter)
    .flatMap((s) =>
      s.packages.map((p) => ({
        ...p,
        serviceName: s.name,
      }))
    )
    .filter((p) => {
      if (statusFilter === 'ACTIVE') return p.isActive;
      if (statusFilter === 'ARCHIVED') return !p.isActive;
      return true;
    });

  const openCreate = () => {
    setEditingPkg(null);
    reset({
      serviceId: serviceFilter || services[0]?.id || '',
      name: '',
      description: '',
      price: '',
      includedPhotos: '',
      durationMinutes: '',
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (pkg: ServicePackage) => {
    setEditingPkg(pkg);
    reset({
      serviceId: pkg.serviceId,
      name: pkg.name,
      description: pkg.description ?? '',
      price: pkg.price,
      includedPhotos: pkg.includedPhotos !== null ? String(pkg.includedPhotos) : '',
      durationMinutes: pkg.durationMinutes !== null ? String(pkg.durationMinutes) : '',
      isActive: pkg.isActive,
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: PackageFormValues) => {
    try {
      const payload = {
        name: values.name.trim(),
        description: values.description.trim() || null,
        price: Number(values.price),
        includedPhotos: values.includedPhotos.trim()
          ? Number(values.includedPhotos)
          : null,
        durationMinutes: values.durationMinutes.trim()
          ? Number(values.durationMinutes)
          : null,
        isActive: values.isActive,
      };

      if (editingPkg) {
        await updateAdminPackage(editingPkg.id, payload);
        toast.success('Package updated.');
      } else {
        await createAdminPackage(values.serviceId, payload);
        toast.success('Package created.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save package.'));
    }
  };

  const handleToggle = async (pkg: ServicePackage) => {
    try {
      await toggleAdminPackageStatus(pkg.id, !pkg.isActive);
      toast.success(pkg.isActive ? 'Package archived.' : 'Package restored.');
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const openDeleteModal = async (pkg: ServicePackage & { serviceName: string }) => {
    setDeleteTarget(pkg);
    setDeleteSummary(null);
    setSummaryLoading(true);
    try {
      const summary = await fetchAdminPackageDeleteSummary(pkg.id);
      setDeleteSummary(summary);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load package dependencies.'));
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteAdminPackage(deleteTarget.id);
      toast.success(`Package "${deleteTarget.name}" deleted permanently.`);
      setDeleteTarget(null);
      setDeleteSummary(null);
      await loadData();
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
          eyebrow="Catalogue"
          title="Photography Packages"
          subtitle="Manage standard-priced packages, included photo counts, and session durations."
          actions={
            <button
              type="button"
              onClick={openCreate}
              disabled={services.length === 0}
              className="studio-btn-gold"
            >
              <Plus className="h-4 w-4" />
              Add Package
            </button>
          }
        />

        <div className="studio-card p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Filter by Service
            </label>
            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="studio-input w-56"
            >
              <option value="">All Services</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'ARCHIVED')}
              className="studio-input w-40"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active Only</option>
              <option value="ARCHIVED">Archived Only</option>
            </select>
          </div>
          <p className="text-xs font-medium text-slate-500">
            Showing {allPackages.length} packages
          </p>
        </div>

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading packages…
          </div>
        ) : allPackages.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No packages found"
            description="Create a service first if needed, then add standard packages with transparent ETB pricing."
          />
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {allPackages.map((pkg) => (
              <div key={pkg.id} className="studio-card flex flex-col justify-between p-6">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-brand-600">{pkg.serviceName}</p>
                      <h2 className="mt-0.5 font-serif text-lg font-bold text-studio-navy">
                        {pkg.name}
                      </h2>
                    </div>
                    <StatusBadge status={pkg.isActive ? 'ACTIVE' : 'INACTIVE'} />
                  </div>

                  <p className="mt-2 text-2xl font-bold text-studio-navy">ETB {pkg.price}</p>
                  <p className="mt-2 text-sm text-slate-600">
                    {pkg.description || 'No description provided.'}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-600">
                    {pkg.includedPhotos !== null && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-medium">
                        <ImageIcon className="h-3.5 w-3.5" />
                        {pkg.includedPhotos} edited photos
                      </span>
                    )}
                    {pkg.durationMinutes !== null && (
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium">
                        {pkg.durationMinutes} min
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => openEdit(pkg)}
                    className="studio-btn-outline px-3 py-1.5 text-xs"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggle(pkg)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      pkg.isActive
                        ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {pkg.isActive ? 'Archive' : 'Restore'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void openDeleteModal(pkg)}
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
        title={editingPkg ? `Edit Package: ${editingPkg.name}` : 'Create Package'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {!editingPkg && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Parent Service *
              </label>
              <select className="studio-input mt-1" required {...register('serviceId')}>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Package Name *</label>
            <input className="studio-input mt-1" required minLength={2} {...register('name')} />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Description</label>
            <textarea rows={2} className="studio-input mt-1" {...register('description')} />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Price (ETB) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                className="studio-input mt-1"
                {...register('price')}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Included Photos
              </label>
              <input
                type="number"
                min="0"
                className="studio-input mt-1"
                {...register('includedPhotos')}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Duration (min)</label>
              <input
                type="number"
                min="1"
                className="studio-input mt-1"
                {...register('durationMinutes')}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input type="checkbox" className="h-4 w-4 rounded" {...register('isActive')} />
            Active and selectable for bookings
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="studio-btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting} className="studio-btn-gold">
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingPkg ? 'Save Package' : 'Create Package'}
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
        onConfirm={handleDelete}
        loading={deleting}
        detailsLoading={summaryLoading}
        title="Permanently Delete Photography Package?"
        message="This will permanently delete this package. Any existing bookings referencing this package will simply have the optional package reference unlinked while preserving those bookings, invoices, payments, and customer records."
        recordType="Photography Package"
        recordName={
          deleteTarget ? `${deleteTarget.name} (${deleteTarget.serviceName})` : ''
        }
        details={
          deleteSummary
            ? [
                { label: 'Parent Service', value: deleteSummary.serviceName },
                { label: 'Linked Bookings', value: deleteSummary.counts.linkedBookings },
              ]
            : undefined
        }
        requireTypedDelete
        confirmLabel="Permanently Delete"
        consequences={[
          'Permanently removes this pricing package.',
          'Existing customer bookings and financial records remain intact.',
        ]}
      />
    </DashboardLayout>
  );
}
