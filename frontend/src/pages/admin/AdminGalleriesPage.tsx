import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Eye, Images, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import { ProtectedImage } from '../../components/common/ProtectedMedia';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import {
  fetchAdminJobs,
  publishAdminGallery,
} from '../../services/jobGallery.service';
import type { PhotographyJobSummary } from '../../types';

export default function AdminGalleriesPage() {
  const [jobs, setJobs] = useState<PhotographyJobSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [publishingId, setPublishingId] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAdminJobs();
      setJobs(list);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load galleries.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const handlePublish = async (jobId: string, mode: 'PREVIEW' | 'FINAL') => {
    setPublishingId(jobId);
    try {
      await publishAdminGallery(jobId, { mode });
      toast.success(
        mode === 'PREVIEW'
          ? 'Preview gallery published to customer.'
          : 'Final gallery published for customer download!'
      );
      await loadJobs();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setPublishingId(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Delivery & Control"
          title="Gallery Review & Publication"
          subtitle="Customers cannot view previews or download final images until Admin publishes them here."
        />

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading job galleries…
          </div>
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={Images}
            title="No job galleries yet"
            description="When photographers upload preview and final photos to assigned jobs, review and publish them here."
          />
        ) : (
          <div className="space-y-6">
            {jobs.map((job) => {
              const assets = job.photoAssets ?? [];
              const previewCount = assets.filter((a) => a.assetType === 'PREVIEW').length;
              const finalCount = assets.filter((a) => a.assetType === 'FINAL').length;

              return (
                <div key={job.id} className="studio-card p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h2 className="font-serif text-lg font-bold text-studio-navy">
                          {job.gallery?.title ?? job.jobNumber}
                        </h2>
                        <StatusBadge status={job.gallery?.status ?? 'DRAFT'} />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {job.jobNumber} · {job.booking?.customer?.user?.fullName} ·{' '}
                        {previewCount} previews, {finalCount} finals
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={publishingId === job.id || previewCount === 0}
                        onClick={() => handlePublish(job.id, 'PREVIEW')}
                        className="studio-btn-outline text-xs"
                      >
                        <Eye className="h-4 w-4" />
                        Publish Previews
                      </button>
                      <button
                        type="button"
                        disabled={publishingId === job.id || finalCount === 0}
                        onClick={() => handlePublish(job.id, 'FINAL')}
                        className="studio-btn-gold text-xs"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Publish Final Gallery
                      </button>
                    </div>
                  </div>

                  {assets.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No photos uploaded for this job yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                      {assets.slice(0, 6).map((asset) => (
                        <div key={asset.id} className="space-y-1">
                          <ProtectedImage
                            url={`/photos/${asset.id}/download`}
                            alt={asset.originalFilename}
                            mimeType={asset.mimeType}
                            className="h-28 w-full rounded-xl object-cover border border-slate-200"
                          />
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-slate-700">
                              {asset.assetType}
                            </span>
                            <span
                              className={
                                asset.isPublished
                                  ? 'text-emerald-600 font-semibold'
                                  : 'text-slate-400'
                              }
                            >
                              {asset.isPublished ? 'Published' : 'Private'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
