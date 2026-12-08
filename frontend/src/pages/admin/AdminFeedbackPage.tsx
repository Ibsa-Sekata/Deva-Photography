import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  MessageSquareReply,
  RotateCcw,
  ShieldAlert,
  Star,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StarRating from '../../components/common/StarRating';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import {
  deleteAdminFeedback,
  fetchAdminFeedback,
  moderateAdminFeedback,
  reviewAdminFeedback,
} from '../../services/feedback.service';
import type { FeedbackItem, FeedbackStats } from '../../types';

export default function AdminFeedbackPage() {
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [stats, setStats] = useState<FeedbackStats | null>(null);
  const [loading, setLoading] = useState(true);

  const [ratingFilter, setRatingFilter] = useState('');
  const [bookingSearch, setBookingSearch] = useState('');
  const [debouncedBookingSearch, setDebouncedBookingSearch] = useState('');
  const [fromDate, setFromDate] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedBookingSearch(bookingSearch), 300);
    return () => window.clearTimeout(timer);
  }, [bookingSearch]);
  const [toDate, setToDate] = useState('');
  const [reviewedFilter, setReviewedFilter] = useState<'' | 'true' | 'false'>('');
  const [hiddenFilter, setHiddenFilter] = useState<'' | 'true' | 'false'>('');

  const [reviewTarget, setReviewTarget] = useState<FeedbackItem | null>(null);
  const [adminResponse, setAdminResponse] = useState('');
  const [moderateTarget, setModerateTarget] = useState<FeedbackItem | null>(null);
  const [moderationReason, setModerationReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<FeedbackItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminFeedback({
        ...(ratingFilter && { rating: Number(ratingFilter) }),
        ...(debouncedBookingSearch.trim() && { bookingNumber: debouncedBookingSearch.trim() }),
        ...(fromDate && { fromDate }),
        ...(toDate && { toDate }),
        ...(reviewedFilter && { reviewed: reviewedFilter }),
        ...(hiddenFilter && { hidden: hiddenFilter }),
        pageSize: 50,
      });
      setItems(res.items);
      setStats(res.stats);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load customer feedback.');
    } finally {
      setLoading(false);
    }
  }, [ratingFilter, debouncedBookingSearch, fromDate, toDate, reviewedFilter, hiddenFilter]);

  useEffect(() => {
    void loadFeedback();
  }, [loadFeedback]);

  const openReviewModal = (item: FeedbackItem) => {
    setReviewTarget(item);
    setAdminResponse(item.adminResponse ?? '');
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmitting(true);
    try {
      await reviewAdminFeedback(reviewTarget.id, {
        markReviewed: true,
        adminResponse: adminResponse.trim() ? adminResponse.trim() : null,
      });
      toast.success('Feedback marked reviewed.');
      setReviewTarget(null);
      await loadFeedback();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickMarkReviewed = async (item: FeedbackItem) => {
    try {
      await reviewAdminFeedback(item.id, { markReviewed: true });
      toast.success('Feedback marked as reviewed.');
      await loadFeedback();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const openModerateModal = (item: FeedbackItem) => {
    setModerateTarget(item);
    setModerationReason(item.moderationReason ?? '');
  };

  const handleModerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moderateTarget) return;
    const nextHidden = !moderateTarget.isHidden;
    setSubmitting(true);
    try {
      await moderateAdminFeedback(moderateTarget.id, {
        isHidden: nextHidden,
        ...(nextHidden ? { moderationReason: moderationReason.trim() } : { moderationReason: null }),
      });
      toast.success(
        nextHidden
          ? 'Feedback hidden while preserving audit history.'
          : 'Feedback restored to visible status.'
      );
      setModerateTarget(null);
      await loadFeedback();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const clearFilters = () => {
    setRatingFilter('');
    setBookingSearch('');
    setFromDate('');
    setToDate('');
    setReviewedFilter('');
    setHiddenFilter('');
  };

  const handleDeleteFeedback = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteAdminFeedback(deleteTarget.id);
      toast.success('Customer feedback deleted.');
      setDeleteTarget(null);
      await loadFeedback();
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
          eyebrow="Quality & Moderation"
          title="Customer Feedback & Ratings"
          subtitle="Monitor verified client ratings, respond to reviews, and moderate inappropriate comments without erasing audit trails."
        />

        {/* Genuine Aggregate Stats from PostgreSQL */}
        {stats && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="studio-card p-5 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Average Visible Rating
              </p>
              <div className="flex items-center gap-3">
                <p className="font-serif text-3xl font-bold text-studio-navy">
                  {stats.averageRating !== null ? stats.averageRating.toFixed(2) : '—'}
                </p>
                {stats.averageRating !== null && (
                  <StarRating
                    value={Math.round(stats.averageRating)}
                    readOnly
                    size="sm"
                  />
                )}
              </div>
              <p className="text-xs text-slate-500">
                Across {stats.visibleCount} visible reviews
              </p>
            </div>

            <div className="studio-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Submissions
              </p>
              <p className="mt-1 font-serif text-3xl font-bold text-studio-navy">
                {stats.totalCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {stats.reviewedCount} reviewed · {stats.pendingReviewCount} pending
              </p>
            </div>

            <div className="studio-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Moderated / Hidden
              </p>
              <p className="mt-1 font-serif text-3xl font-bold text-amber-700">
                {stats.hiddenCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Preserved in database &amp; audit logs
              </p>
            </div>

            <div className="studio-card p-5 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Star Distribution
              </p>
              {[5, 4, 3, 2, 1].map((s) => {
                const count = stats.ratingBreakdown[s] ?? 0;
                const pct =
                  stats.visibleCount > 0 ? Math.round((count / stats.visibleCount) * 100) : 0;
                return (
                  <div key={s} className="flex items-center gap-2 text-xs">
                    <span className="w-6 font-semibold text-slate-600">{s}★</span>
                    <div className="h-2 flex-1 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-6 text-right text-slate-500">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="studio-card p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <select
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
            className="studio-input"
            aria-label="Filter by rating"
          >
            <option value="">All Ratings</option>
            <option value="5">5 Stars</option>
            <option value="4">4 Stars</option>
            <option value="3">3 Stars</option>
            <option value="2">2 Stars</option>
            <option value="1">1 Star</option>
          </select>

          <input
            type="text"
            value={bookingSearch}
            onChange={(e) => setBookingSearch(e.target.value)}
            placeholder="Booking # (e.g. BK-...)"
            className="studio-input"
          />

          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="studio-input"
            aria-label="From date"
          />

          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="studio-input"
            aria-label="To date"
          />

          <select
            value={reviewedFilter}
            onChange={(e) => setReviewedFilter(e.target.value as '' | 'true' | 'false')}
            className="studio-input"
          >
            <option value="">All Review States</option>
            <option value="false">Pending Review</option>
            <option value="true">Reviewed</option>
          </select>

          <div className="flex gap-2">
            <select
              value={hiddenFilter}
              onChange={(e) => setHiddenFilter(e.target.value as '' | 'true' | 'false')}
              className="studio-input flex-1"
            >
              <option value="">All Visibility</option>
              <option value="false">Visible</option>
              <option value="true">Hidden</option>
            </select>
            <button
              type="button"
              onClick={clearFilters}
              className="studio-btn-outline px-2.5 text-xs"
              title="Reset filters"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Feedback List */}
        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading customer feedback…
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Star}
            title="No customer feedback matches these filters"
            description="Completed bookings rated by customers will appear here for Admin review and moderation."
          />
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <div
                key={item.id}
                className={`studio-card p-6 space-y-4 ${
                  item.isHidden ? 'border-amber-300 bg-amber-50/20' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <StarRating value={item.rating} readOnly size="sm" />
                      <span className="font-bold text-studio-navy">
                        {item.customer?.user?.fullName ?? 'Customer'}
                      </span>
                      <span className="text-xs text-slate-500">
                        {item.customer?.user?.email}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Booking{' '}
                      <span className="font-semibold text-studio-navy">
                        {item.booking?.bookingNumber}
                      </span>{' '}
                      · {item.booking?.service?.name}
                      {item.booking?.package ? ` (${item.booking.package.name})` : ''} ·
                      Submitted {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={item.reviewedAt ? 'APPROVED' : 'PENDING_APPROVAL'} />
                    {item.isHidden && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                        <EyeOff className="h-3 w-3" />
                        Moderated / Hidden
                      </span>
                    )}
                  </div>
                </div>

                {item.comment && (
                  <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700 whitespace-pre-line">
                    {item.comment}
                  </p>
                )}

                {item.adminResponse && (
                  <div className="rounded-xl border border-brand-200 bg-brand-50/40 p-3.5 text-xs space-y-1">
                    <p className="font-bold text-studio-navy">
                      Admin Response
                      {item.respondedAt && (
                        <span className="ml-2 font-normal text-slate-500">
                          ({new Date(item.respondedAt).toLocaleString()})
                        </span>
                      )}
                    </p>
                    <p className="text-slate-700 whitespace-pre-line">{item.adminResponse}</p>
                  </div>
                )}

                {item.isHidden && item.moderationReason && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/60 p-3 text-xs text-rose-800">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <span className="font-semibold">Moderation Reason:</span>{' '}
                      {item.moderationReason}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  {!item.reviewedAt && (
                    <button
                      type="button"
                      onClick={() => handleQuickMarkReviewed(item)}
                      className="studio-btn-outline text-xs"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark Reviewed
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openReviewModal(item)}
                    className="studio-btn-gold text-xs"
                  >
                    <MessageSquareReply className="h-3.5 w-3.5" />
                    {item.adminResponse ? 'Edit Response' : 'Review & Respond'}
                  </button>

                      <button
                        type="button"
                        onClick={() => openModerateModal(item)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                          item.isHidden
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        }`}
                      >
                        {item.isHidden ? (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            Restore Visibility
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            Moderate / Hide
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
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

      {/* Review & Respond Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`Review Feedback (${reviewTarget?.booking?.bookingNumber ?? ''})`}
        subtitle={reviewTarget?.customer?.user?.fullName}
      >
        <form onSubmit={handleSaveReview} className="space-y-4">
          {reviewTarget && (
            <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1.5">
              <StarRating value={reviewTarget.rating} readOnly size="sm" />
              <p className="text-slate-700">{reviewTarget.comment}</p>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Studio Response to Customer (optional)
            </label>
            <textarea
              rows={4}
              maxLength={2000}
              value={adminResponse}
              onChange={(e) => setAdminResponse(e.target.value)}
              placeholder="Write a polite studio reply (leave blank to simply mark as reviewed)…"
              className="studio-input mt-1"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReviewTarget(null)}
              className="studio-btn-outline"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="studio-btn-gold">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Review
            </button>
          </div>
        </form>
      </Modal>

      {/* Moderate Modal */}
      <Modal
        open={Boolean(moderateTarget)}
        onClose={() => setModerateTarget(null)}
        title={
          moderateTarget?.isHidden
            ? 'Restore Feedback Visibility'
            : 'Moderate & Hide Inappropriate Feedback'
        }
        subtitle="Original feedback and audit logs are preserved permanently."
      >
        <form onSubmit={handleModerate} className="space-y-4">
          {!moderateTarget?.isHidden ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Moderation Reason *
              </label>
              <textarea
                rows={3}
                required
                minLength={3}
                maxLength={1000}
                value={moderationReason}
                onChange={(e) => setModerationReason(e.target.value)}
                placeholder="Explain why this feedback is being hidden (recorded in audit logs)…"
                className="studio-input mt-1"
              />
            </div>
          ) : (
            <p className="text-sm text-slate-600">
              Restoring this feedback will include it again in visible ratings and aggregates.
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModerateTarget(null)}
              className="studio-btn-outline"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="studio-btn-gold">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {moderateTarget?.isHidden ? 'Restore Feedback' : 'Confirm Moderation'}
            </button>
          </div>
        </form>
      </Modal>

      <DeleteConfirmationModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteFeedback}
        loading={deleting}
        title="Delete Customer Feedback?"
        recordType="Customer Feedback"
        recordName={
          deleteTarget
            ? `${deleteTarget.booking?.bookingNumber ?? `Feedback #${deleteTarget.id}`} (${deleteTarget.rating}★)`
            : ''
        }
        confirmLabel="Delete Feedback"
        consequences={[
          'Permanently deletes this customer feedback record.',
          'Deletes are logged in the immutable audit trail (FEEDBACK_DELETED). Use Moderate / Hide instead if you want to retain the feedback text privately.',
        ]}
      />
    </DashboardLayout>
  );
}
