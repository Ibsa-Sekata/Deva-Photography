import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Heart,
  Images,
  Loader2,
  MessageSquarePlus,
} from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import {
  downloadProtectedFile,
  ProtectedImage,
} from '../../components/common/ProtectedMedia';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage } from '../../services/api';
import {
  addPhotoSelection,
  fetchMyGalleries,
  fetchMyGalleryDetail,
  removePhotoSelection,
  submitRevisionRequest,
} from '../../services/jobGallery.service';
import type { GallerySummary, PhotoAsset } from '../../types';

export default function CustomerGalleriesPage() {
  const [galleries, setGalleries] = useState<GallerySummary[]>([]);
  const [activeGallery, setActiveGallery] = useState<GallerySummary | null>(null);
  const [loading, setLoading] = useState(true);

  const [revAsset, setRevAsset] = useState<PhotoAsset | null>(null);
  const [revDescription, setRevDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadGalleries = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchMyGalleries();
      setGalleries(list);
      if (list.length > 0 && !activeGallery) {
        const detail = await fetchMyGalleryDetail(list[0].id);
        setActiveGallery(detail);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load galleries.'));
    } finally {
      setLoading(false);
    }
  }, [activeGallery]);

  useEffect(() => {
    void loadGalleries();
  }, [loadGalleries]);

  const selectGallery = async (id: string) => {
    try {
      const detail = await fetchMyGalleryDetail(id);
      setActiveGallery(detail);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleToggleSelection = async (
    asset: PhotoAsset,
    type: 'FAVORITE' | 'FINAL_APPROVAL'
  ) => {
    const already = asset.selections?.some((s) => s.selectionType === type);
    try {
      if (already) {
        await removePhotoSelection(asset.id, type);
      } else {
        await addPhotoSelection(asset.id, type);
      }
      if (activeGallery) {
        const refreshed = await fetchMyGalleryDetail(activeGallery.id);
        setActiveGallery(refreshed);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleRevisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revAsset) return;
    setSubmitting(true);
    try {
      await submitRevisionRequest(revAsset.id, revDescription.trim());
      toast.success('Revision request submitted to your photographer.');
      setRevAsset(null);
      setRevDescription('');
      if (activeGallery) {
        const refreshed = await fetchMyGalleryDetail(activeGallery.id);
        setActiveGallery(refreshed);
      }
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
          eyebrow="Private Delivery"
          title="My Photo Galleries"
          subtitle="Review published previews, select favorites, request permitted revisions, and download published final photos."
        />

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading your galleries…
          </div>
        ) : galleries.length === 0 ? (
          <EmptyState
            icon={Images}
            title="No published galleries yet"
            description="Once your photographer uploads previews or final images and Admin publishes them, your private gallery will appear here."
          />
        ) : (
          <div className="space-y-6">
            {/* Gallery Selector Tabs */}
            <div className="flex flex-wrap gap-2">
              {galleries.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => selectGallery(g.id)}
                  className={`rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                    activeGallery?.id === g.id
                      ? 'border-brand-500 bg-brand-500 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {g.title}
                </button>
              ))}
            </div>

            {activeGallery && (
              <div className="studio-card p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-xl font-bold text-studio-navy">
                      {activeGallery.title}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Job: {activeGallery.job?.jobNumber} ·{' '}
                      {activeGallery.photoAssets?.length ?? 0} published photos
                    </p>
                  </div>
                  <StatusBadge status={activeGallery.status} />
                </div>

                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {(activeGallery.photoAssets ?? []).map((asset) => {
                    const isFav = asset.selections?.some(
                      (s) => s.selectionType === 'FAVORITE'
                    );
                    const isApproved = asset.selections?.some(
                      (s) => s.selectionType === 'FINAL_APPROVAL'
                    );
                    const canDownloadFinal =
                      asset.assetType === 'FINAL' &&
                      activeGallery.status === 'PUBLISHED';

                    return (
                      <div
                        key={asset.id}
                        className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-sm"
                      >
                        <ProtectedImage
                          url={`/photos/${asset.id}/download`}
                          alt={asset.originalFilename}
                          mimeType={asset.mimeType}
                          className="h-56 w-full object-cover"
                        />
                        <div className="p-4 space-y-3">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-studio-navy">
                              {asset.assetType}
                            </span>
                            <span className="text-slate-400 truncate max-w-[160px]">
                              {asset.originalFilename}
                            </span>
                          </div>
                          {asset.caption && (
                            <p className="text-xs text-slate-600">{asset.caption}</p>
                          )}

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleSelection(asset, 'FAVORITE')}
                              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                                isFav
                                  ? 'border-rose-300 bg-rose-50 text-rose-700'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              <Heart className="h-3.5 w-3.5" />
                              Favorite
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleSelection(asset, 'FINAL_APPROVAL')}
                              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                                isApproved
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setRevAsset(asset);
                                setRevDescription('');
                              }}
                              className="studio-btn-outline px-2.5 py-1.5 text-xs"
                            >
                              <MessageSquarePlus className="h-3.5 w-3.5" />
                              Revision
                            </button>

                            {canDownloadFinal && (
                              <button
                                type="button"
                                onClick={() =>
                                  downloadProtectedFile(
                                    `/photos/${asset.id}/download`,
                                    asset.originalFilename
                                  )
                                }
                                className="studio-btn-gold px-2.5 py-1.5 text-xs"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Download
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(revAsset)}
        onClose={() => setRevAsset(null)}
        title="Request Photo Revision"
        subtitle={revAsset?.originalFilename}
      >
        <form onSubmit={handleRevisionSubmit} className="space-y-4">
          <textarea
            rows={4}
            required
            minLength={5}
            value={revDescription}
            onChange={(e) => setRevDescription(e.target.value)}
            placeholder="Describe the adjustments you would like your photographer to make…"
            className="studio-input"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRevAsset(null)} className="studio-btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="studio-btn-gold">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Submit Revision
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
