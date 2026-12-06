import { useCallback, useEffect, useState } from 'react';
import { Briefcase, Loader2, Plus, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { fetchAdminUsers } from '../../services/admin.service';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import { fetchAdminBookings } from '../../services/booking.service';
import {
  assignPhotographerToJob,
  createAdminJob,
  fetchAdminJobs,
} from '../../services/jobGallery.service';
import type { BookingSummary, PhotographyJobSummary, User } from '../../types';

export default function AdminJobsPage() {
  const [jobs, setJobs] = useState<PhotographyJobSummary[]>([]);
  const [confirmedBookings, setConfirmedBookings] = useState<BookingSummary[]>([]);
  const [photographers, setPhotographers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [bookingId, setBookingId] = useState('');
  const [shootNotes, setShootNotes] = useState('');
  const [initialPhotographerId, setInitialPhotographerId] = useState('');

  const [assignJob, setAssignJob] = useState<PhotographyJobSummary | null>(null);
  const [selectedPhotographerId, setSelectedPhotographerId] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [jobsList, bkRes, staffRes] = await Promise.all([
        fetchAdminJobs(),
        fetchAdminBookings({ status: 'CONFIRMED', pageSize: 50 }),
        fetchAdminUsers({ role: 'PHOTOGRAPHER', isActive: true, pageSize: 50 }),
      ]);
      setJobs(jobsList);
      const withoutJob = bkRes.items.filter((b) => !b.photographyJob);
      setConfirmedBookings(withoutJob);
      if (withoutJob.length > 0) setBookingId(withoutJob[0].id);
      setPhotographers(staffRes.items);
      if (staffRes.items.length > 0 && staffRes.items[0].photographerProfile) {
        setSelectedPhotographerId(staffRes.items[0].photographerProfile.id);
      }
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load jobs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingId) return;
    setSubmitting(true);
    try {
      await createAdminJob(bookingId, {
        ...(shootNotes.trim() && { shootNotes: shootNotes.trim() }),
        ...(initialPhotographerId && { photographerProfileId: initialPhotographerId }),
      });
      toast.success('Photography job created.');
      setCreateOpen(false);
      setShootNotes('');
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignJob || !selectedPhotographerId) return;
    setSubmitting(true);
    try {
      await assignPhotographerToJob(assignJob.id, {
        photographerProfileId: selectedPhotographerId,
        replaceExisting,
      });
      toast.success('Photographer assigned.');
      setAssignJob(null);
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
          eyebrow="Production"
          title="Photography Jobs & Assignments"
          subtitle="Create jobs from confirmed bookings and assign one active photographer per job."
          actions={
            <button
              type="button"
              disabled={confirmedBookings.length === 0}
              onClick={() => setCreateOpen(true)}
              className="studio-btn-gold"
            >
              <Plus className="h-4 w-4" />
              Create Job ({confirmedBookings.length} Confirmed)
            </button>
          }
        />

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading photography jobs…
          </div>
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No photography jobs created yet"
            description="Once a booking is confirmed (with approved deposit), create a job here and assign a photographer."
          />
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {jobs.map((job) => {
              const activeAssign = job.assignments?.find(
                (a) => a.assignmentStatus === 'ASSIGNED' || a.assignmentStatus === 'ACCEPTED'
              );
              return (
                <div key={job.id} className="studio-card p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-studio-navy">{job.jobNumber}</p>
                      <p className="text-xs text-slate-500">
                        {job.booking?.bookingNumber} · {job.booking?.service?.name}
                      </p>
                    </div>
                    <StatusBadge status={job.status} />
                  </div>

                  <div className="rounded-xl bg-slate-50 p-3.5 text-xs space-y-1">
                    <p className="text-slate-600">
                      Customer:{' '}
                      <span className="font-semibold text-studio-navy">
                        {job.booking?.customer?.user?.fullName ?? '—'}
                      </span>
                    </p>
                    <p className="text-slate-600">
                      Active Photographer:{' '}
                      <span className="font-semibold text-studio-navy">
                        {activeAssign?.photographer?.user?.fullName ?? 'Unassigned'}
                      </span>
                    </p>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setAssignJob(job);
                        setReplaceExisting(Boolean(activeAssign));
                      }}
                      className="studio-btn-outline px-3 py-1.5 text-xs"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      {activeAssign ? 'Reassign Photographer' : 'Assign Photographer'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Job Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Photography Job"
      >
        <form onSubmit={handleCreateJob} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Confirmed Booking *
            </label>
            <select
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
              className="studio-input mt-1"
            >
              {confirmedBookings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bookingNumber} — {b.customer?.user?.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Initial Photographer (optional)
            </label>
            <select
              value={initialPhotographerId}
              onChange={(e) => setInitialPhotographerId(e.target.value)}
              className="studio-input mt-1"
            >
              <option value="">Assign later</option>
              {photographers.map((p) => (
                <option key={p.id} value={p.photographerProfile?.id ?? ''}>
                  {p.fullName} ({p.photographerProfile?.specialization || 'General'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Shoot Notes</label>
            <textarea
              rows={3}
              value={shootNotes}
              onChange={(e) => setShootNotes(e.target.value)}
              className="studio-input mt-1"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="studio-btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="studio-btn-gold">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Job
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign Photographer Modal */}
      <Modal
        open={Boolean(assignJob)}
        onClose={() => setAssignJob(null)}
        title={`Assign Photographer — ${assignJob?.jobNumber ?? ''}`}
        subtitle="Only one active photographer assignment is allowed per job."
      >
        <form onSubmit={handleAssign} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Active Photographer *
            </label>
            <select
              value={selectedPhotographerId}
              onChange={(e) => setSelectedPhotographerId(e.target.value)}
              required
              className="studio-input mt-1"
            >
              {photographers.map((p) => (
                <option key={p.id} value={p.photographerProfile?.id ?? ''}>
                  {p.fullName} ({p.photographerProfile?.specialization || 'General'})
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
              className="h-4 w-4 rounded"
            />
            Replace existing active assignment (marks previous assignment REMOVED)
          </label>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAssignJob(null)} className="studio-btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="studio-btn-gold">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Assign Photographer
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
