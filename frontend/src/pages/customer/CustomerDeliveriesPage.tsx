import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Send } from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import TelegramContactBadge from '../../components/common/TelegramContactBadge';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import {
  confirmMyDeliveryReceipt,
  fetchMyDeliveries,
  reportMyDeliveryIssue,
} from '../../services/delivery.service';
import type { ExternalDelivery } from '../../types';

export default function CustomerDeliveriesPage() {
  const { user } = useAuth();
  const [deliveries, setDeliveries] = useState<ExternalDelivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);
  const [issueDelivery, setIssueDelivery] = useState<ExternalDelivery | null>(null);
  const [issueReason, setIssueReason] = useState('');

  const loadDeliveries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMyDeliveries({ pageSize: 50 });
      setDeliveries(res.items);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load delivery status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDeliveries();
  }, [loadDeliveries]);

  const handleConfirmReceipt = async (deliveryId: string) => {
    setActingId(deliveryId);
    try {
      await confirmMyDeliveryReceipt(deliveryId);
      toast.success('Thank you! Photo delivery receipt confirmed.');
      await loadDeliveries();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActingId(null);
    }
  };

  const handleReportIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueDelivery || !issueReason.trim()) return;
    setActingId(issueDelivery.id);
    try {
      await reportMyDeliveryIssue(issueDelivery.id, issueReason.trim());
      toast.info('Delivery issue reported to studio administrator.');
      setIssueDelivery(null);
      setIssueReason('');
      await loadDeliveries();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActingId(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Photo Delivery"
          title="My External Photo Delivery Status"
          subtitle="Finished photographs are sent directly to your Telegram or agreed social channel outside the website."
        />

        <div className="studio-card p-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div className="text-xs text-slate-600">
            <span className="font-semibold text-studio-navy">Your Telegram Delivery Handle:</span>
          </div>
          <TelegramContactBadge
            username={user?.telegramUsername ?? user?.customerProfile?.telegramUsername}
            telegramLink={user?.telegramLink ?? user?.customerProfile?.telegramLink}
          />
        </div>

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading delivery status…
          </div>
        ) : deliveries.length === 0 ? (
          <EmptyState
            icon={Send}
            title="No deliveries recorded yet"
            description="Once your photography session is completed and prepared, the studio will send your photos on Telegram and update tracking here."
          />
        ) : (
          <div className="space-y-4">
            {deliveries.map((d) => (
              <div key={d.id} className="studio-card p-6 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-serif text-lg font-bold text-studio-navy">
                        {d.booking?.bookingNumber ?? 'Booking'} ·{' '}
                        {d.booking?.service?.name ?? 'Session'}
                      </h3>
                      <StatusBadge status={d.channel} />
                      <StatusBadge status={d.status} />
                    </div>
                    {d.deliveredAt && (
                      <p className="mt-1 text-xs text-slate-500">
                        Sent on {new Date(d.deliveredAt).toLocaleString()}
                      </p>
                    )}
                    {d.deliveryNotes && (
                      <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                        {d.deliveryNotes}
                      </p>
                    )}
                    {d.failureReason && (
                      <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                        Issue reported: {d.failureReason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {(d.status === 'DELIVERED' || d.status === 'SENT') && (
                      <>
                        <button
                          type="button"
                          disabled={actingId === d.id}
                          onClick={() => void handleConfirmReceipt(d.id)}
                          className="studio-btn-gold text-xs"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Confirm Delivery Receipt
                        </button>
                        <button
                          type="button"
                          disabled={actingId === d.id}
                          onClick={() => setIssueDelivery(d)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <AlertCircle className="h-4 w-4" />
                          Report Not Received
                        </button>
                      </>
                    )}
                    {d.status === 'CUSTOMER_CONFIRMED' && d.customerConfirmedAt && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />
                        Confirmed on {new Date(d.customerConfirmedAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(issueDelivery)}
        onClose={() => setIssueDelivery(null)}
        title="Report Delivery Issue"
        subtitle="Let our studio team know if you did not receive your photos on Telegram."
      >
        <form onSubmit={handleReportIssue} className="space-y-4">
          <textarea
            rows={3}
            required
            value={issueReason}
            onChange={(e) => setIssueReason(e.target.value)}
            placeholder="Describe the issue (e.g. incorrect Telegram username, missing files)…"
            className="studio-input"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIssueDelivery(null)}
              className="studio-btn-outline"
            >
              Cancel
            </button>
            <button type="submit" disabled={Boolean(actingId)} className="studio-btn-gold">
              Submit Report
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
