import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Loader2, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { getServiceEditorialVisual } from '../landing/landingUtils';
import { getApiErrorMessage } from '../../services/api';
import {
  removeAdminServiceImage,
  uploadAdminServiceImage,
} from '../../services/landingContent.service';
import type { ServiceItem } from '../../types';
import {
  formatBytesCompact,
  prepareLandingImageForUpload,
  type PreparedLandingImage,
} from '../../utils/imageOptimize';
import Modal from '../common/Modal';

interface ServiceImageModalProps {
  service: ServiceItem | null;
  serviceIndex?: number;
  open: boolean;
  onClose: () => void;
  onSaved: (updated: ServiceItem) => Promise<void> | void;
}

export default function ServiceImageModal({
  service,
  serviceIndex = 0,
  open,
  onClose,
  onSaved,
}: ServiceImageModalProps) {
  const [prepared, setPrepared] = useState<PreparedLandingImage | null>(null);
  const [altText, setAltText] = useState('');
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [preparing, setPreparing] = useState(false);

  useEffect(() => {
    setAltText(service?.imageAlt ?? service?.name ?? '');
    setPrepared((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  }, [service?.id, open]);

  useEffect(() => {
    return () => {
      if (prepared?.previewUrl) URL.revokeObjectURL(prepared.previewUrl);
    };
  }, [prepared]);

  if (!service) return null;

  const fallback = getServiceEditorialVisual(service.name, serviceIndex);
  const currentPreviewSrc = prepared?.previewUrl ?? service.imageUrl ?? fallback.src;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setPreparing(true);
    try {
      const next = await prepareLandingImageForUpload(picked);
      setPrepared((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return next;
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid image file.');
    } finally {
      setPreparing(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!prepared) {
      toast.error('Please choose a new JPG, PNG, or WebP image first.');
      return;
    }

    const fd = new FormData();
    fd.append('image', prepared.file);
    if (altText.trim()) {
      fd.append('imageAlt', altText.trim());
    }

    setSaving(true);
    try {
      const updated = await uploadAdminServiceImage(service.id, fd);
      toast.success(`Image updated for "${service.name}".`);
      await onSaved(updated);
      onClose();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to upload service image.'));
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveCustomImage = async () => {
    setRemoving(true);
    try {
      const updated = await removeAdminServiceImage(service.id);
      toast.success(`Custom image removed for "${service.name}". Default editorial photo restored.`);
      await onSaved(updated);
      onClose();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to remove service image.'));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Service Image — ${service.name}`}
      subtitle="Upload or replace the photo shown on the public Photography Services section. Service pricing and bookings are preserved."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
            <img
              src={currentPreviewSrc}
              alt={altText || service.name}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3.5 py-2 text-[11px] text-slate-600">
            <span>
              {prepared ? (
                <>
                  Preview ready ({prepared.width}×{prepared.height} ·{' '}
                  {formatBytesCompact(prepared.finalBytes)}
                  {prepared.wasCompressed
                    ? `, optimized from ${formatBytesCompact(prepared.originalBytes)}`
                    : ''}
                  )
                </>
              ) : service.imageUrl ? (
                'Showing current custom service image'
              ) : (
                'Showing default editorial visual (no custom image uploaded)'
              )}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                prepared
                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                  : service.imageUrl
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 text-slate-600'
              }`}
            >
              {prepared ? 'Ready to Save' : service.imageUrl ? 'Custom' : 'Default'}
            </span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Choose Image (JPG, JPEG, PNG, WebP · max 10 MB)
          </label>
          <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-amber-300 bg-amber-50/40 px-4 py-3 text-xs font-semibold text-studio-navy hover:bg-amber-50">
            {preparing ? (
              <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
            ) : (
              <ImagePlus className="h-4 w-4 text-brand-600" />
            )}
            <span>{preparing ? 'Optimizing preview…' : 'Select Photo from Computer'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Image Alt Text (optional)
          </label>
          <input
            type="text"
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            placeholder={service.name}
            className="studio-input mt-1 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          {service.imageUrl ? (
            <button
              type="button"
              disabled={removing || saving}
              onClick={() => void handleRemoveCustomImage()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
            >
              {removing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
              Remove Custom Image
            </button>
          ) : (
            <span />
          )}

          <div className="flex gap-2">
            <button
              type="button"
              disabled={saving || removing}
              onClick={onClose}
              className="studio-btn-outline text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || removing || !prepared}
              className="studio-btn-gold text-xs"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              Save Service Image
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
