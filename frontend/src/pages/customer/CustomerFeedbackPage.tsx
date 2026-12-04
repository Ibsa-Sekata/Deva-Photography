import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Edit3,
  Loader2,
  MapPin,
  MessageSquareHeart,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StarRating from '../../components/common/StarRating';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage } from '../../services/api';
import {
  fetchMyFeedback,
  submitCustomerFeedback,
  updateCustomerFeedback,
} from '../../services/feedback.service';
import type { EligibleFeedbackBooking } from '../../types';

export default function CustomerFeedbackPage() {
  const [bookings, setBookings] = useState<EligibleFeedbackBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmationMsg, setConfirmationMsg] = useState<string | null>(null);

  const [activeBooking, setActiveBooking] = useState<EligibleFeedbackBooking | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchMyFeedback();
      setBookings(data.eligibleBookings);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load completed bookings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreateModal = (booking: EligibleFeedbackBooking) => {
    setActiveBooking(booking);
    setIsEditing(false);
    setRating(5);
    setComment('');
  };

  const openEditModal = (booking: EligibleFeedbackBooking) => {
    if (!booking.feedback) return;
    setActiveBooking(booking);
    setIsEditing(true);
    setRating(booking.feedback.rating);
    setComment(booking.feedback.comment ?? '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBooking) return;
    if (comment.trim().length < 5) {
      toast.error('Please write at least 5 characters in your feedback comment.');
      return;
    }

    setSubmitting(true);
    try {
      if (isEditing && activeBooking.feedback) {
        await updateCustomerFeedback(activeBooking.feedback.id, {
          rating,
          comment: comment.trim(),
        });
        setConfirmationMsg(
          `Your feedback for booking ${activeBooking.bookingNumber} has been updated.`
        );
        toast.success('Feedback updated.');
      } else {
        await submitCustomerFeedback({
          bookingId: activeBooking.id,
          rating,
          comment: comment.trim(),
        });
        setConfirmationMsg(
          `Thank you for rating booking ${activeBooking.bookingNumber}! Your feedback has been recorded.`
        );
        toast.success('Feedback submitted successfully.');
      }
      setActiveBooking(null);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const submittedCount = bookings.filter((b) => b.hasFeedback).length;
  const pendingCount = bookings.length - submittedCount;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Client Experience"
          title="Customer Feedback & Reviews"
          subtitle="Share your rating and thoughts on completed Deva Photography bookings."
        />

        {confirmationMsg && (
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold">Feedback Saved</p>
              <p className="text-xs text-emerald-800">{confirmationMsg}</p>
            </div>
          </div>
        )}

        {!loading && bookings.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="studio-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Completed Bookings
              </p>
              <p className="mt-1 font-serif text-2xl font-bold text-studio-navy">
                {bookings.length}
              </p>
            </div>
            <div className="studio-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Feedback Submitted
              </p>
              <p className="mt-1 font-serif text-2xl font-bold text-emerald-700">
                {submittedCount}
              </p>
            </div>
            <div className="studio-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Awaiting Your Review
              </p>
              <p className="mt-1 font-serif text-2xl font-bold text-brand-600">
                {pendingCount}
              </p>
            </div>
          </div>
        )}

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading your completed bookings…
          </div>
        ) : bookings.length === 0 ? (
          <EmptyState
            icon={MessageSquareHeart}
            title="No completed bookings eligible for feedback yet"
            description="You can submit a 1–5 star review once a photography booking has been marked COMPLETED."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {bookings.map((booking) => {
              const fb = booking.feedback;
              return (
                <div
                  key={booking.id}
                  className="studio-card flex flex-col justify-between p-6 space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-bold text-studio-navy">{booking.bookingNumber}</p>
                        <p className="text-sm font-medium text-slate-700">
                          {booking.service.name}
                          {booking.package ? ` · ${booking.package.name}` : ''}
                        </p>
                      </div>
                      <StatusBadge status={booking.status} />
                    </div>

                    <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {new Date(booking.requestedDate).toLocaleDateString()}
                      </span>
                      {booking.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {booking.location}
                        </span>
                      )}
                    </div>

                    {fb ? (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <StarRating value={fb.rating} readOnly size="sm" />
                          <span className="text-[11px] text-slate-500">
                            Submitted {new Date(fb.createdAt).toLocaleDateString()}
                          </span>
                        </div>

                        {fb.comment && (
                          <p className="text-sm text-slate-700 whitespace-pre-line">
                            {fb.comment}
                          </p>
                        )}

                        {fb.isHidden && (
                          <div className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 border border-amber-200">
                            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                            <span>Moderated by Studio Admin (locked from editing)</span>
                          </div>
                        )}

                        {fb.reviewedAt && !fb.isHidden && (
                          <p className="text-[11px] font-medium text-emerald-700">
                            Reviewed by studio team on{' '}
                            {new Date(fb.reviewedAt).toLocaleDateString()}
                          </p>
                        )}

                        {fb.adminResponse && (
                          <div className="rounded-xl border border-brand-200 bg-brand-50/50 p-3 text-xs space-y-1">
                            <p className="font-bold text-studio-navy">
                              Deva Photography Response
                            </p>
                            <p className="text-slate-700 whitespace-pre-line">
                              {fb.adminResponse}
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-brand-300 bg-brand-50/30 p-4 text-xs text-slate-600">
                        Your shoot is complete! Share how everything went with a 1–5 star
                        rating and review.
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end pt-1">
                    {!fb ? (
                      <button
                        type="button"
                        onClick={() => openCreateModal(booking)}
                        className="studio-btn-gold text-xs"
                      >
                        <MessageSquareHeart className="h-4 w-4" />
                        Leave Feedback
                      </button>
                    ) : fb.canEdit ? (
                      <button
                        type="button"
                        onClick={() => openEditModal(booking)}
                        className="studio-btn-outline text-xs"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit Feedback
                      </button>
                    ) : (
                      <span className="text-xs font-medium text-slate-400">
                        Locked after review
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(activeBooking)}
        onClose={() => setActiveBooking(null)}
        title={
          isEditing
            ? `Edit Feedback (${activeBooking?.bookingNumber})`
            : `Rate Your Experience (${activeBooking?.bookingNumber})`
        }
        subtitle={activeBooking?.service.name}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Your Rating ({rating} / 5 stars) *
            </label>
            <StarRating value={rating} onChange={setRating} size="lg" />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Your Experience &amp; Comments *
            </label>
            <textarea
              rows={4}
              required
              minLength={5}
              maxLength={2000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Tell us about the photography session, professionalism, communication, and final photos…"
              className="studio-input mt-1"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              {comment.trim().length} / 2000 characters (minimum 5 characters)
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setActiveBooking(null)}
              className="studio-btn-outline"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="studio-btn-gold">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? 'Update Feedback' : 'Submit Feedback'}
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
