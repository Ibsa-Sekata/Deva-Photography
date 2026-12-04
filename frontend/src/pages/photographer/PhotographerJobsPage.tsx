import { useCallback, useEffect, useState } from 'react';
import { Briefcase, Calendar, Loader2, MapPin, Save } from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage } from '../../services/api';
import {
  fetchPhotographerJobs,
  updatePhotographerJobProgress,
} from '../../services/jobGallery.service';
import type { PhotographyJobSummary } from '../../types';

const PERMITTED_STATUSES = [
  'SCHEDULED',
  'IN_PROGRESS',
  'EDITING',
  'CUSTOMER_REVIEW',
  'REVISION',
  'COMPLETED',
];

export default function PhotographerJobsPage() {
  const [jobs, setJobs] = useState<PhotographyJobSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingJob, setEditingJob] = useState<PhotographyJobSummary | null>(null);
  const [status, setStatus] = useState('IN_PROGRESS');
  const [shootNotes, setShootNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchPhotographerJobs();
      setJobs(list);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load assigned jobs.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const openUpdate = (job: PhotographyJobSummary) => {
    setEditingJob(job);
    setStatus(job.status === 'NOT_STARTED' ? 'SCHEDULED' : job.status);
    setShootNotes(job.shootNotes ?? '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJob) return;
    setSubmitting(true);
    try {
      await updatePhotographerJobProgress(editingJob.id, {
        status,
        shootNotes: shootNotes.trim() || null,
      });
      toast.success('Job progress updated.');
      setEditingJob(null);
      await loadJobs();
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
          eyebrow="Photographer Workspace"
          title="Assigned Photography Jobs"
          subtitle="View shoot requirements for your assigned jobs and update production progress."
        />

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-studio-amethyst" />
            Loading assigned jobs…
          </div>
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No assigned jobs yet"
            description="When an Admin assigns a confirmed photography booking to you, it will appear here."
          />
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {jobs.map((job) => (
              <div key={job.id} className="studio-card p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-lg font-bold text-studio-navy">
                      {job.jobNumber}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {job.booking?.service?.name} ·{' '}
                      {job.booking?.package?.name ?? 'Custom Shoot'}
                    </p>
                  </div>
                  <StatusBadge status={job.status} />
                </div>

                <div className="rounded-xl bg-slate-50 p-3.5 text-xs space-y-1.5 text-slate-600">
                  <p className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-studio-amethyst" />
                    Shoot Date:{' '}
                    {job.booking?.requestedDate
                      ? new Date(job.booking.requestedDate).toLocaleDateString()
                      : '—'}
                  </p>
                  {job.booking?.location && (
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-studio-amethyst" />
                      {job.booking.location}
                    </p>
                  )}
                  {job.booking?.customerRequirements && (
                    <p className="pt-1 text-slate-700">
                      <strong>Requirements:</strong> {job.booking.customerRequirements}
                    </p>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => openUpdate(job)}
                    className="inline-flex items-center gap-2 rounded-xl bg-studio-amethyst px-4 py-2 text-xs font-semibold text-white hover:bg-purple-700 transition"
                  >
                    Update Progress
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(editingJob)}
        onClose={() => setEditingJob(null)}
        title={`Update Progress — ${editingJob?.jobNumber ?? ''}`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Job Status *</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="studio-input mt-1"
            >
              {PERMITTED_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st.replace(/_/g, ' ')}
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
            <button type="button" onClick={() => setEditingJob(null)} className="studio-btn-outline">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-studio-amethyst px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-700"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Progress
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
