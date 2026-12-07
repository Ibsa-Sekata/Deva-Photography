import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { PhotoAsset } from '../../types';
import { ProtectedImage } from './ProtectedMedia';
import StatusBadge from './StatusBadge';

interface PhotoLightboxModalProps {
  assets: PhotoAsset[];
  activeIndex: number | null;
  onClose: () => void;
  onSelectIndex: (nextIndex: number) => void;
  onDownload?: (asset: PhotoAsset) => void;
  canDownload?: (asset: PhotoAsset) => boolean;
}

export default function PhotoLightboxModal({
  assets,
  activeIndex,
  onClose,
  onSelectIndex,
  onDownload,
  canDownload,
}: PhotoLightboxModalProps) {
  const [zoom, setZoom] = useState(1);

  const asset =
    activeIndex !== null && activeIndex >= 0 && activeIndex < assets.length
      ? assets[activeIndex]
      : null;

  useEffect(() => {
    setZoom(1);
  }, [activeIndex]);

  useEffect(() => {
    if (!asset) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && activeIndex !== null && activeIndex < assets.length - 1) {
        onSelectIndex(activeIndex + 1);
      }
      if (e.key === 'ArrowLeft' && activeIndex !== null && activeIndex > 0) {
        onSelectIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [asset, activeIndex, assets.length, onClose, onSelectIndex]);

  if (!asset || activeIndex === null) return null;

  const sizeKb = Math.max(1, Math.round(Number(asset.fileSizeBytes || 0) / 1024));
  const downloadable = Boolean(onDownload && (!canDownload || canDownload(asset)));

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/92 backdrop-blur-sm text-white"
      role="dialog"
      aria-modal="true"
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-semibold">{asset.originalFilename}</span>
            <StatusBadge status={asset.stage ?? asset.assetType} />
            {asset.reviewStatus && asset.assetType !== 'ORIGINAL' && (
              <StatusBadge status={asset.reviewStatus} />
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-300">
            {asset.assetType}
            {asset.currentVersionNumber ? ` · v${asset.currentVersionNumber}` : ''}
            {asset.width && asset.height ? ` · ${asset.width}×${asset.height}px` : ''}
            {` · ${sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`}`}
            {asset.category ? ` · ${asset.category}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
            disabled={zoom <= 1}
            className="rounded-lg border border-white/20 bg-white/10 p-2 text-xs hover:bg-white/20 disabled:opacity-40"
            title="Zoom Out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[46px] text-center text-xs font-semibold">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
            disabled={zoom >= 3}
            className="rounded-lg border border-white/20 bg-white/10 p-2 text-xs hover:bg-white/20 disabled:opacity-40"
            title="Zoom In"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            disabled={zoom === 1}
            className="rounded-lg border border-white/20 bg-white/10 p-2 text-xs hover:bg-white/20 disabled:opacity-40"
            title="Reset Zoom"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          {downloadable && onDownload && (
            <button
              type="button"
              onClick={() => onDownload(asset)}
              className="studio-btn-gold px-3 py-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/20 bg-white/10 p-2 text-white hover:bg-white/20"
            title="Close Preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Viewport */}
      <div className="relative flex-1 overflow-auto flex items-center justify-center p-6">
        {activeIndex > 0 && (
          <button
            type="button"
            onClick={() => onSelectIndex(activeIndex - 1)}
            className="fixed left-4 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/20 bg-slate-900/70 p-2.5 text-white hover:bg-slate-800"
            title="Previous Photo"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <div
          className="transition-transform duration-150 ease-out"
          style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
        >
          <ProtectedImage
            url={`/photos/${asset.id}/preview`}
            alt={asset.originalFilename}
            mimeType={asset.mimeType}
            className="max-h-[78vh] max-w-[88vw] rounded-xl object-contain shadow-2xl"
          />
        </div>

        {activeIndex < assets.length - 1 && (
          <button
            type="button"
            onClick={() => onSelectIndex(activeIndex + 1)}
            className="fixed right-4 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/20 bg-slate-900/70 p-2.5 text-white hover:bg-slate-800"
            title="Next Photo"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {(asset.caption || asset.reviewNotes) && (
        <div className="border-t border-white/10 bg-slate-900/80 px-5 py-2.5 text-xs text-slate-200 flex flex-wrap gap-4 justify-between">
          {asset.caption && <span>Caption: {asset.caption}</span>}
          {asset.reviewNotes && (
            <span className="text-amber-300">Review Note: {asset.reviewNotes}</span>
          )}
        </div>
      )}
    </div>
  );
}
