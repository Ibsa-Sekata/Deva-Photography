import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import { getServiceEditorialVisual } from '../../components/landing/landingUtils';
import ServiceImageModal from '../../components/services/ServiceImageModal';
import DashboardLayout from '../../layouts/DashboardLayout';
import { fetchAdminServices } from '../../services/admin.service';
import {
  clearApiReadCache,
  getApiErrorMessage,
  notifyNavigationLoadError,
} from '../../services/api';
import {
  createAdminPortfolioItem,
  deleteAdminPortfolioItem,
  fetchAdminPortfolio,
  removeAdminServiceImage,
  reorderAdminPortfolioItems,
  replaceAdminPortfolioImage,
  updateAdminPortfolioItem,
} from '../../services/landingContent.service';
import type { PortfolioCategory, PortfolioItem, ServiceItem } from '../../types';
import {
  formatBytesCompact,
  prepareLandingImageForUpload,
  type PreparedLandingImage,
} from '../../utils/imageOptimize';

const PORTFOLIO_CATEGORIES: PortfolioCategory[] = [
  'Weddings',
  'Couples',
  'Portraits',
  'Family',
  'Graduation',
  'Events',
  'Studio',
  'Creative',
];

export default function AdminWebsiteContentPage() {
  const [tab, setTab] = useState<'portfolio' | 'services'>('portfolio');
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add / Edit Portfolio Modal state
  const [portfolioModalOpen, setPortfolioModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PortfolioItem | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState<PortfolioCategory>('Studio');
  const [altText, setAltText] = useState('');
  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [displayOrder, setDisplayOrder] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [preparedUpload, setPreparedUpload] = useState<PreparedLandingImage | null>(null);
  const [preparingImage, setPreparingImage] = useState(false);
  const [savingPortfolio, setSavingPortfolio] = useState(false);

  // Replace Portfolio Image Modal state
  const [replaceTarget, setReplaceTarget] = useState<PortfolioItem | null>(null);
  const [replacePrepared, setReplacePrepared] = useState<PreparedLandingImage | null>(null);
  const [replacingImage, setReplacingImage] = useState(false);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<PortfolioItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Service Image Modal state
  const [serviceImageTarget, setServiceImageTarget] = useState<{
    service: ServiceItem;
    index: number;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [portfolioList, servicesList] = await Promise.all([
        fetchAdminPortfolio(),
        fetchAdminServices(),
      ]);
      setPortfolio(portfolioList);
      setServices(servicesList);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load landing page content.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    return () => {
      if (preparedUpload?.previewUrl) URL.revokeObjectURL(preparedUpload.previewUrl);
    };
  }, [preparedUpload]);

  useEffect(() => {
    return () => {
      if (replacePrepared?.previewUrl) URL.revokeObjectURL(replacePrepared.previewUrl);
    };
  }, [replacePrepared]);

  const openCreatePortfolio = () => {
    setEditingItem(null);
    setTitle('');
    setSubtitle('');
    setCategory('Studio');
    setAltText('');
    setOrientation('landscape');
    setDisplayOrder(String(portfolio.length + 1));
    setIsActive(true);
    setPreparedUpload((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    setPortfolioModalOpen(true);
  };

  const openEditPortfolio = (item: PortfolioItem) => {
    setEditingItem(item);
    setTitle(item.title);
    setSubtitle(item.subtitle ?? '');
    setCategory(item.category);
    setAltText(item.altText ?? '');
    setOrientation(item.naturalOrientation);
    setDisplayOrder(String(item.displayOrder));
    setIsActive(item.isActive);
    setPreparedUpload((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    setPortfolioModalOpen(true);
  };

  const handlePickPortfolioFile = async (
    e: ChangeEvent<HTMLInputElement>,
    target: 'create' | 'replace'
  ) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setPreparingImage(true);
    try {
      const next = await prepareLandingImageForUpload(picked);
      if (target === 'create') {
        setPreparedUpload((prev) => {
          if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
          return next;
        });
        if (!orientation) {
          setOrientation(next.height > next.width ? 'portrait' : 'landscape');
        } else if (!editingItem) {
          setOrientation(next.height > next.width ? 'portrait' : 'landscape');
        }
      } else {
        setReplacePrepared((prev) => {
          if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
          return next;
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid image file.');
    } finally {
      setPreparingImage(false);
    }
  };

  const handleSavePortfolio = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Please enter a title.');
      return;
    }

    setSavingPortfolio(true);
    try {
      if (editingItem) {
        await updateAdminPortfolioItem(editingItem.id, {
          title: title.trim(),
          subtitle: subtitle.trim() || null,
          category,
          altText: altText.trim() || null,
          naturalOrientation: orientation,
          ...(displayOrder.trim() !== '' && { displayOrder: Number(displayOrder) }),
          isActive,
        });
        toast.success('Portfolio item updated.');
      } else {
        if (!preparedUpload) {
          toast.error('Please select a JPG, PNG, or WebP image to upload.');
          setSavingPortfolio(false);
          return;
        }
        const fd = new FormData();
        fd.append('image', preparedUpload.file);
        fd.append('title', title.trim());
        if (subtitle.trim()) fd.append('subtitle', subtitle.trim());
        fd.append('category', category);
        if (altText.trim()) fd.append('altText', altText.trim());
        fd.append('naturalOrientation', orientation);
        if (displayOrder.trim() !== '') fd.append('displayOrder', displayOrder.trim());
        fd.append('isActive', String(isActive));

        await createAdminPortfolioItem(fd);
        toast.success('Portfolio image added to landing page.');
      }

      clearApiReadCache();
      setPortfolioModalOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save portfolio item.'));
    } finally {
      setSavingPortfolio(false);
    }
  };

  const handleReplaceImageSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!replaceTarget || !replacePrepared) {
      toast.error('Choose a replacement image first.');
      return;
    }

    const fd = new FormData();
    fd.append('image', replacePrepared.file);
    setReplacingImage(true);
    try {
      await replaceAdminPortfolioImage(replaceTarget.id, fd);
      clearApiReadCache();
      toast.success(`Replaced image for "${replaceTarget.title}".`);
      setReplaceTarget(null);
      setReplacePrepared(null);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to replace portfolio image.'));
    } finally {
      setReplacingImage(false);
    }
  };

  const handleTogglePortfolioActive = async (item: PortfolioItem) => {
    setBusyId(item.id);
    try {
      await updateAdminPortfolioItem(item.id, { isActive: !item.isActive });
      clearApiReadCache();
      toast.success(
        item.isActive
          ? `"${item.title}" hidden from landing page.`
          : `"${item.title}" activated on landing page.`
      );
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveOrder = async (index: number, direction: -1 | 1) => {
    const swapIndex = index + direction;
    if (swapIndex < 0 || swapIndex >= portfolio.length) return;
    const reordered = [...portfolio];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(swapIndex, 0, moved);
    setPortfolio(reordered);

    try {
      const saved = await reorderAdminPortfolioItems(reordered.map((p) => p.id));
      clearApiReadCache();
      setPortfolio(saved);
      toast.success('Display order saved.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update display order.'));
      await loadAll();
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteAdminPortfolioItem(deleteTarget.id);
      clearApiReadCache();
      toast.success(`Portfolio image "${deleteTarget.title}" deleted.`);
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleRemoveServiceImage = async (svc: ServiceItem) => {
    setBusyId(`svc-${svc.id}`);
    try {
      await removeAdminServiceImage(svc.id);
      clearApiReadCache();
      toast.success(`Removed custom image for "${svc.name}".`);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const activePortfolioCount = portfolio.filter((p) => p.isActive).length;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Website Content Management"
          title="Landing Page Management"
          subtitle="Manage the portfolio gallery and photography service showcase images displayed on the public Deva Photography Studio landing page."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                className="studio-btn-outline text-xs"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Preview Public Page
              </a>
              {tab === 'portfolio' && (
                <button
                  type="button"
                  onClick={openCreatePortfolio}
                  className="studio-btn-gold text-xs"
                >
                  <Plus className="h-4 w-4" />
                  Add Portfolio Image
                </button>
              )}
            </div>
          }
        />

        {/* Section Tabs */}
        <div className="studio-card p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('portfolio')}
              className={
                tab === 'portfolio'
                  ? 'studio-btn-gold px-4 py-2 text-xs'
                  : 'studio-btn-outline px-4 py-2 text-xs'
              }
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Portfolio Management ({portfolio.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('services')}
              className={
                tab === 'services'
                  ? 'studio-btn-gold px-4 py-2 text-xs'
                  : 'studio-btn-outline px-4 py-2 text-xs'
              }
            >
              <Camera className="h-3.5 w-3.5" />
              Photography Services Images ({services.length})
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500">
            {tab === 'portfolio' ? (
              <span>
                Active on landing: <strong className="text-studio-navy">{activePortfolioCount}</strong> ·
                Hidden: <strong className="text-studio-navy">{portfolio.length - activePortfolioCount}</strong>
              </span>
            ) : (
              <span>
                Custom service images:{' '}
                <strong className="text-studio-navy">
                  {services.filter((s) => Boolean(s.imageUrl)).length}
                </strong>{' '}
                / {services.length}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                clearApiReadCache();
                void loadAll();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className="h-3 w-3" />
              Refresh
            </button>
          </div>
        </div>

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading website images…
          </div>
        ) : tab === 'portfolio' ? (
          portfolio.length === 0 ? (
            <EmptyState
              icon={ImageIcon}
              title="No portfolio images yet"
              description="Upload your studio's finest photography works to display them in the public Creative Portfolio Gallery."
              action={
                <button type="button" onClick={openCreatePortfolio} className="studio-btn-gold">
                  <Plus className="h-4 w-4" />
                  Upload First Portfolio Image
                </button>
              }
            />
          ) : (
            <div className="studio-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Order</th>
                      <th className="px-4 py-3">Preview</th>
                      <th className="px-4 py-3">Title &amp; Description</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {portfolio.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-xs font-semibold text-studio-navy">
                              {idx + 1}
                            </span>
                            <div className="flex flex-col gap-0.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => void handleMoveOrder(idx, -1)}
                                title="Move up"
                                className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-studio-navy disabled:opacity-30"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === portfolio.length - 1}
                                onClick={() => void handleMoveOrder(idx, 1)}
                                title="Move down"
                                className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-studio-navy disabled:opacity-30"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="h-14 w-20 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                            <img
                              src={item.imageUrl}
                              alt={item.altText || item.title}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        </td>

                        <td className="px-4 py-3 max-w-xs">
                          <p className="font-semibold text-studio-navy truncate">{item.title}</p>
                          <p className="mt-0.5 text-xs text-slate-500 truncate">
                            {item.subtitle || 'No short description'}
                          </p>
                          <p className="mt-0.5 text-[11px] uppercase tracking-wider text-slate-400">
                            {item.naturalOrientation}
                          </p>
                        </td>

                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                            {item.category}
                          </span>
                        </td>

                        <td className="px-4 py-3">
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => void handleTogglePortfolioActive(item)}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                              item.isActive
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {item.isActive ? (
                              <>
                                <Eye className="h-3 w-3" /> Active
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3 w-3" /> Hidden
                              </>
                            )}
                          </button>
                        </td>

                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setReplaceTarget(item);
                              setReplacePrepared((prev) => {
                                if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
                                return null;
                              });
                            }}
                            className="studio-btn-outline px-2.5 py-1.5 text-xs"
                          >
                            <ImagePlus className="h-3.5 w-3.5" />
                            Replace
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditPortfolio(item)}
                            className="studio-btn-outline px-2.5 py-1.5 text-xs"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        ) : services.length === 0 ? (
          <EmptyState
            icon={Camera}
            title="No photography services found"
            description="Create photography services first under Services to manage their landing page showcase photos."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {services.map((svc, idx) => {
              const fallback = getServiceEditorialVisual(svc.name, idx);
              const displayedSrc = svc.imageUrl || fallback.src;
              const isBusy = busyId === `svc-${svc.id}`;

              return (
                <div key={svc.id} className="studio-card overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
                      <img
                        src={displayedSrc}
                        alt={svc.imageAlt || svc.name}
                        className={`h-full w-full object-cover ${svc.imageUrl ? '' : fallback.objectPosition}`}
                      />
                      <span
                        className={`absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider shadow-sm ${
                          svc.imageUrl
                            ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border border-slate-200 bg-white/90 text-slate-700'
                        }`}
                      >
                        {svc.imageUrl ? 'Custom Photo' : 'Default Visual'}
                      </span>
                    </div>

                    <div className="p-4 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-serif text-base font-bold text-studio-navy">
                          {svc.name}
                        </h3>
                        <StatusBadge status={svc.isActive ? 'ACTIVE' : 'INACTIVE'} />
                      </div>
                      <p className="text-xs text-slate-500 line-clamp-2">
                        {svc.description || 'Photography service category'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-4 py-3">
                    {svc.imageUrl && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRemoveServiceImage(svc)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setServiceImageTarget({ service: svc, index: idx })}
                      className="studio-btn-gold px-3 py-1.5 text-xs"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      {svc.imageUrl ? 'Replace Image' : 'Upload Image'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Portfolio Item Modal */}
      <Modal
        open={portfolioModalOpen}
        onClose={() => setPortfolioModalOpen(false)}
        title={editingItem ? `Edit Portfolio Item — ${editingItem.title}` : 'Add Portfolio Image'}
        subtitle={
          editingItem
            ? 'Update title, short description, category, or visibility on the public landing page.'
            : 'Upload a JPG, JPEG, PNG, or WebP photograph for the public portfolio gallery.'
        }
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSavePortfolio} className="space-y-3.5">
          {!editingItem && (
            <div className="space-y-2">
              {preparedUpload && (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  <div className="aspect-[16/10] w-full overflow-hidden">
                    <img
                      src={preparedUpload.previewUrl}
                      alt="Upload preview"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <p className="border-t border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-600">
                    Preview: {preparedUpload.width}×{preparedUpload.height} ·{' '}
                    {formatBytesCompact(preparedUpload.finalBytes)}
                    {preparedUpload.wasCompressed
                      ? ` (optimized from ${formatBytesCompact(preparedUpload.originalBytes)})`
                      : ''}
                  </p>
                </div>
              )}

              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-amber-300 bg-amber-50/40 px-4 py-3 text-xs font-semibold text-studio-navy hover:bg-amber-50">
                {preparingImage ? (
                  <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
                ) : (
                  <ImagePlus className="h-4 w-4 text-brand-600" />
                )}
                <span>
                  {preparingImage
                    ? 'Preparing preview…'
                    : preparedUpload
                      ? 'Choose Another Image'
                      : 'Select Photo (JPG, PNG, WebP · max 10 MB) *'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => void handlePickPortfolioFile(e, 'create')}
                  className="hidden"
                />
              </label>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Title *</label>
              <input
                type="text"
                required
                minLength={2}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Golden Hour Courtyard Vows"
                className="studio-input mt-1 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as PortfolioCategory)}
                className="studio-input mt-1 text-xs"
              >
                {PORTFOLIO_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Short Description / Subtitle
            </label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="e.g., Editorial Bridal & Ceremony Storytelling"
              className="studio-input mt-1 text-xs"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Orientation</label>
              <select
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as 'landscape' | 'portrait')}
                className="studio-input mt-1 text-xs"
              >
                <option value="landscape">Landscape</option>
                <option value="portrait">Portrait</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Display Order</label>
              <input
                type="number"
                min="0"
                value={displayOrder}
                onChange={(e) => setDisplayOrder(e.target.value)}
                className="studio-input mt-1 text-xs"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                Show on landing page
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Alt Text (optional)
            </label>
            <input
              type="text"
              value={altText}
              onChange={(e) => setAltText(e.target.value)}
              placeholder="Accessible image description"
              className="studio-input mt-1 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              disabled={savingPortfolio}
              onClick={() => setPortfolioModalOpen(false)}
              className="studio-btn-outline text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPortfolio}
              className="studio-btn-gold text-xs"
            >
              {savingPortfolio ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {editingItem ? 'Save Changes' : 'Upload & Publish'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Replace Portfolio Image Modal */}
      <Modal
        open={Boolean(replaceTarget)}
        onClose={() => setReplaceTarget(null)}
        title={replaceTarget ? `Replace Image — ${replaceTarget.title}` : ''}
        subtitle="Preview your replacement photo before saving it to the public portfolio."
        maxWidthClass="max-w-lg"
      >
        {replaceTarget && (
          <form onSubmit={handleReplaceImageSubmit} className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              <div className="aspect-[16/10] w-full overflow-hidden">
                <img
                  src={replacePrepared?.previewUrl ?? replaceTarget.imageUrl}
                  alt={replaceTarget.altText || replaceTarget.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <p className="border-t border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-600">
                {replacePrepared
                  ? `New preview ready (${replacePrepared.width}×${replacePrepared.height} · ${formatBytesCompact(replacePrepared.finalBytes)})`
                  : 'Currently displayed image'}
              </p>
            </div>

            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-amber-300 bg-amber-50/40 px-4 py-3 text-xs font-semibold text-studio-navy hover:bg-amber-50">
              {preparingImage ? (
                <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
              ) : (
                <ImagePlus className="h-4 w-4 text-brand-600" />
              )}
              <span>{preparingImage ? 'Optimizing preview…' : 'Choose New Image (JPG, PNG, WebP)'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                onChange={(e) => void handlePickPortfolioFile(e, 'replace')}
                className="hidden"
              />
            </label>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                disabled={replacingImage}
                onClick={() => setReplaceTarget(null)}
                className="studio-btn-outline text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={replacingImage || !replacePrepared}
                className="studio-btn-gold text-xs"
              >
                {replacingImage ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                Save Replacement Image
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Service Image Upload/Replace Modal */}
      <ServiceImageModal
        service={serviceImageTarget?.service ?? null}
        serviceIndex={serviceImageTarget?.index ?? 0}
        open={Boolean(serviceImageTarget)}
        onClose={() => setServiceImageTarget(null)}
        onSaved={async () => {
          clearApiReadCache();
          await loadAll();
        }}
      />

      {/* Delete Portfolio Item Confirmation */}
      <DeleteConfirmationModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Delete Portfolio Image?"
        message="Are you sure you want to delete this portfolio item from the landing page gallery? To temporarily hide it instead, toggle Status to Hidden."
        recordType="Portfolio Item"
        recordName={deleteTarget?.title ?? ''}
        consequences={[
          'Removes this item from the public Creative Portfolio Gallery immediately.',
          'Deletes its uploaded image file from storage if no other record references it.',
        ]}
        confirmLabel="Delete"
      />
    </DashboardLayout>
  );
}
