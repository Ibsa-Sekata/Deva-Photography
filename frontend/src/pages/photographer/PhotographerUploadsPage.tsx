import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Images, Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import { ProtectedImage } from '../../components/common/ProtectedMedia';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage } from '../../services/api';
import {
  fetchJobPhotos,
  fetchPhotographerJobs,
  updateRevisionStatus,
  uploadJobPhoto,
} from '../../services/jobGallery.service';
import type { PhotoAsset, PhotographyJobSummary } from '../../types';

export default function PhotographerUploadsPage() {
  const [jobs, setJobs] = useState<PhotographyJobSummary[]>([]);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [assets, setAssets] = useState<PhotoAsset[]>([]);
  const [loading, setLoading] = useState(true);

  const [assetType, setAssetType] = useState<'ORIGINAL' | 'PREVIEW' | 'FINAL'>('PREVIEW');
  const [caption, setCaption] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    fetchPhotographerJobs()
      .then((list) => {
        setJobs(list);
        if (list.length > 0) setSelectedJobId(list[0].id);
      })
      .catch((err) => toast.error(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const loadAssets = useCallback(async (jobId: string) => {
    if (!jobId) return;
    try {
      const list = await fetchJobPhotos(jobId);
      setAssets(list);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    if (selectedJobId) void loadAssets(selectedJobId);
  }, [selectedJobId, loadAssets]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJobId || !file) {
      toast.error('Please select an image file (JPG, PNG, or WEBP).');
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('assetType', assetType);
      if (caption.trim()) fd.append('caption', caption.trim());
      fd.append('photo', file);

      await uploadJobPhoto(selectedJobId, fd);
      toast.success('Photo uploaded to private storage.');
      setFile(null);
      setCaption('');
      await loadAssets(selectedJobId);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleResolveRevision = async (
    revisionId: string,
    status: 'IN_PROGRESS' | 'COMPLETED' | 'DECLINED'
  ) => {
    try {
      await updateRevisionStatus(revisionId, status);
      toast.success(`Revision marked as ${status}.`);
      await loadAssets(selectedJobId);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Production & Editing"
          title="Photo Uploads & Revisions"
          subtitle="Upload original captures, edited previews, and final masters for your assigned jobs."
        />

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-studio-amethyst" />
            Loading assigned jobs…
          </div>
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={Images}
            title="No assigned jobs"
            description="You can upload photos once an Admin assigns a confirmed job to your account."
          />
        ) : (
          <div className="space-y-6">
            {/* Upload Form */}
            <form onSubmit={handleUpload} className="studio-card p-6 space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Assigned Job *
                  </label>
                  <select
                    value={selectedJobId}
                    onChange={(e) => setSelectedJobId(e.target.value)}
                    className="studio-input mt-1"
                  >
                    {jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.jobNumber} — {j.booking?.service?.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Asset Stage *
                  </label>
                  <select
                    value={assetType}
                    onChange={(e) =>
                      setAssetType(e.target.value as 'ORIGINAL' | 'PREVIEW' | 'FINAL')
                    }
                    className="studio-input mt-1"
                  >
                    <option value="ORIGINAL">ORIGINAL (Private)</option>
                    <option value="PREVIEW">PREVIEW (For Customer Review)</option>
                    <option value="FINAL">FINAL (Final Master)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Caption</label>
                  <input
                    type="text"
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Optional photo note"
                    className="studio-input mt-1"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="text-sm text-slate-600 file:mr-3 file:rounded-xl file:border-0 file:bg-purple-50 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-studio-amethyst hover:file:bg-purple-100"
                />
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-2 rounded-xl bg-studio-amethyst px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-700"
                >
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  Upload Photo
                </button>
              </div>
            </form>

            {/* Assets & Revision Requests */}
            <div className="studio-card p-6 space-y-4">
              <h2 className="font-serif text-lg font-bold text-studio-navy">
                Uploaded Assets ({assets.length})
              </h2>

              {assets.length === 0 ? (
                <p className="text-sm text-slate-500">No photos uploaded for this job yet.</p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {assets.map((asset) => (
                    <div
                      key={asset.id}
                      className="rounded-2xl border border-slate-200 p-3.5 space-y-3"
                    >
                      <ProtectedImage
                        url={`/photos/${asset.id}/download`}
                        alt={asset.originalFilename}
                        mimeType={asset.mimeType}
                        className="h-44 w-full rounded-xl object-cover"
                      />
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-studio-navy">{asset.assetType}</span>
                        <StatusBadge status={asset.isPublished ? 'PUBLISHED' : 'PRIVATE'} />
                      </div>
                      {asset.caption && (
                        <p className="text-xs text-slate-600">{asset.caption}</p>
                      )}

                      {asset.revisionRequests && asset.revisionRequests.length > 0 && (
                        <div className="space-y-2 border-t border-slate-100 pt-2">
                          <p className="text-[11px] font-bold uppercase text-amber-700">
                            Customer Revisions
                          </p>
                          {asset.revisionRequests.map((rev) => (
                            <div
                              key={rev.id}
                              className="rounded-lg bg-amber-50 p-2.5 text-xs space-y-1.5"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-semibold">Round {rev.roundNumber}</span>
                                <StatusBadge status={rev.status} />
                              </div>
                              <p className="text-slate-700">{rev.description}</p>
                              {rev.status !== 'COMPLETED' && rev.status !== 'DECLINED' && (
                                <button
                                  type="button"
                                  onClick={() => handleResolveRevision(rev.id, 'COMPLETED')}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  Mark Completed
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
