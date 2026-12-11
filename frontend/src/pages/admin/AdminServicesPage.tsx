import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Camera, Clock, Edit3, ImagePlus, Loader2, Plus, Power, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import { getServiceEditorialVisual } from '../../components/landing/landingUtils';
import ServiceImageModal from '../../components/services/ServiceImageModal';
import DashboardLayout from '../../layouts/DashboardLayout';
import {
  createAdminService,
  deleteAdminService,
  fetchAdminServiceDeleteSummary,
  fetchAdminServices,
  toggleAdminServiceStatus,
  updateAdminService,
  type ServiceDeleteSummary,
} from '../../services/admin.service';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import type { ServiceItem } from '../../types';

interface ServiceFormValues {
  name: string;
  description: string;
  basePrice: string;
  durationMinutes: string;
  isActive: boolean;
}

export default function AdminServicesPage() {
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceItem | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'ARCHIVED'>('ALL');
  const [deleteTarget, setDeleteTarget] = useState<ServiceItem | null>(null);
  const [deleteSummary, setDeleteSummary] = useState<ServiceDeleteSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [imageTarget, setImageTarget] = useState<{
    service: ServiceItem;
    index: number;
  } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<ServiceFormValues>();

  const loadServices = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAdminServices();
      setServices(list);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load services.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadServices();
  }, [loadServices]);

  const openCreate = () => {
    setEditing(null);
    reset({ name: '', description: '', basePrice: '', durationMinutes: '', isActive: true });
    setModalOpen(true);
  };

  const openEdit = (svc: ServiceItem) => {
    setEditing(svc);
    reset({
      name: svc.name,
      description: svc.description ?? '',
      basePrice: svc.basePrice ?? '',
      durationMinutes: svc.durationMinutes ? String(svc.durationMinutes) : '',
      isActive: svc.isActive,
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: ServiceFormValues) => {
    try {
      const payload = {
        name: values.name.trim(),
        description: values.description.trim() || null,
        basePrice: values.basePrice.trim() ? Number(values.basePrice) : null,
        durationMinutes: values.durationMinutes.trim()
          ? Number(values.durationMinutes)
          : null,
        isActive: values.isActive,
      };

      if (editing) {
        await updateAdminService(editing.id, payload);
        toast.success('Service updated.');
      } else {
        await createAdminService(payload);
        toast.success('Service created.');
      }
      setModalOpen(false);
      await loadServices();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save service.'));
    }
  };

  const handleToggle = async (svc: ServiceItem) => {
    try {
      await toggleAdminServiceStatus(svc.id, !svc.isActive);
      toast.success(svc.isActive ? 'Service archived.' : 'Service restored.');
      await loadServices();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const openDeleteModal = async (svc: ServiceItem) => {
    setDeleteTarget(svc);
    setDeleteSummary(null);
    setSummaryLoading(true);
    try {
      const summary = await fetchAdminServiceDeleteSummary(svc.id);
      setDeleteSummary(summary);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load service dependencies.'));
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteAdminService(deleteTarget.id);
      toast.success(`Service "${deleteTarget.name}" deleted permanently.`);
      setDeleteTarget(null);
      setDeleteSummary(null);
      await loadServices();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const visibleServices = services.filter((svc) => {
    if (statusFilter === 'ACTIVE') return svc.isActive;
    if (statusFilter === 'ARCHIVED') return !svc.isActive;
    return true;
  });

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Catalogue"
          title="Photography Services"
          subtitle="Create, edit, and activate studio photography service categories."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link to="/admin/website-content" className="studio-btn-outline">
                <ImagePlus className="h-4 w-4" />
                Landing Page Images
              </Link>
              <button type="button" onClick={openCreate} className="studio-btn-gold">
                <Plus className="h-4 w-4" />
                Add Service
              </button>
            </div>
          }
        />

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading services…
          </div>
        ) : services.length === 0 ? (
          <EmptyState
            icon={Camera}
            title="No services created yet"
            description="Start by adding photography services such as Wedding, Portrait, Event, or Commercial shoots."
            action={
              <button type="button" onClick={openCreate} className="studio-btn-gold">
                <Plus className="h-4 w-4" />
                Create First Service
              </button>
            }
          />
        ) : (
          <>
            <div className="studio-card p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStatusFilter('ALL')}
                  className={statusFilter === 'ALL' ? 'studio-btn-gold px-3 py-1.5 text-xs' : 'studio-btn-outline px-3 py-1.5 text-xs'}
                >
                  All ({services.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('ACTIVE')}
                  className={statusFilter === 'ACTIVE' ? 'studio-btn-gold px-3 py-1.5 text-xs' : 'studio-btn-outline px-3 py-1.5 text-xs'}
                >
                  Active ({services.filter((s) => s.isActive).length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('ARCHIVED')}
                  className={statusFilter === 'ARCHIVED' ? 'studio-btn-gold px-3 py-1.5 text-xs' : 'studio-btn-outline px-3 py-1.5 text-xs'}
                >
                  Archived ({services.filter((s) => !s.isActive).length})
                </button>
              </div>
              <span className="text-xs font-medium text-slate-500">
                Showing {visibleServices.length} service(s)
              </span>
            </div>

            {visibleServices.length === 0 ? (
              <EmptyState
                icon={Camera}
                title="No matching services"
                description="Try switching between Active and Archived filters."
              />
            ) : (
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {visibleServices.map((svc, idx) => {
                  const visual = getServiceEditorialVisual(svc.name, idx);
                  const previewImage = svc.imageUrl || visual.src;
                  return (
                  <div key={svc.id} className="studio-card flex flex-col justify-between p-6">
                    <div>
                      <div className="flex items-start gap-3">
                        <img
                          src={previewImage}
                          alt={svc.imageAlt || svc.name}
                          className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover bg-slate-100"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h2 className="font-serif text-lg font-bold text-studio-navy">
                              {svc.name}
                            </h2>
                            <StatusBadge status={svc.isActive ? 'ACTIVE' : 'INACTIVE'} />
                          </div>
                          <span
                            className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              svc.imageUrl
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {svc.imageUrl ? 'Custom landing image' : 'Default studio visual'}
                          </span>
                        </div>
                      </div>

                      <p className="mt-3 text-sm text-slate-600">
                        {svc.description || 'No description provided.'}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-2 text-xs">
                        <span className="rounded-lg bg-brand-50 px-2.5 py-1 font-semibold text-brand-700 border border-brand-200">
                          Base: {svc.basePrice ? `ETB ${svc.basePrice}` : 'Custom Quote'}
                        </span>
                        {svc.durationMinutes && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                            <Clock className="h-3.5 w-3.5" />
                            {svc.durationMinutes} min
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
                      <button
                        type="button"
                        onClick={() => setImageTarget({ service: svc, index: idx })}
                        className="studio-btn-outline px-3 py-1.5 text-xs"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        Image
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(svc)}
                        className="studio-btn-outline px-3 py-1.5 text-xs"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggle(svc)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                          svc.isActive
                            ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" />
                        {svc.isActive ? 'Archive' : 'Restore'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void openDeleteModal(svc)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Service: ${editing.name}` : 'Create Service'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Service Name *</label>
            <input className="studio-input mt-1" required minLength={2} {...register('name')} />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Description</label>
            <textarea rows={3} className="studio-input mt-1" {...register('description')} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Base Price (ETB)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="studio-input mt-1"
                placeholder="Optional"
                {...register('basePrice')}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Duration (Minutes)
              </label>
              <input
                type="number"
                min="1"
                className="studio-input mt-1"
                placeholder="e.g. 120"
                {...register('durationMinutes')}
              />
            </div>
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
              {editing ? 'Save Service' : 'Create Service'}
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
        title="Permanently Delete Photography Service?"
        message="This will permanently delete this service and any bookings (with their statements, invoices, payments, and receipts) that depend exclusively on this service. Customer accounts and bookings for other services are preserved."
        recordType="Photography Service"
        recordName={deleteTarget?.name ?? ''}
        details={
          deleteSummary
            ? [
                { label: 'Dependent Bookings', value: deleteSummary.counts.bookings },
                { label: 'Linked Invoices', value: deleteSummary.counts.invoices },
                { label: 'Linked Payments', value: deleteSummary.counts.payments },
              ]
            : undefined
        }
        requireTypedDelete
        confirmLabel="Permanently Delete"
        consequences={[
          'Deletes this service and dependent booking subtrees under this service.',
          'Preserves all customer user accounts and bookings belonging to other studio services.',
        ]}
      />
      <ServiceImageModal
        open={Boolean(imageTarget)}
        service={imageTarget?.service ?? null}
        serviceIndex={imageTarget?.index ?? 0}
        onClose={() => setImageTarget(null)}
        onSaved={(updated) => {
          setServices((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        }}
      />
    </DashboardLayout>
  );
}
