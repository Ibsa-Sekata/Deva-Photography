import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Loader2,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../components/common/DeleteConfirmationModal';
import EmptyState from '../components/common/EmptyState';
import PageHeader from '../components/common/PageHeader';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../services/api';
import {
  deleteMyNotification,
  fetchMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notification.service';
import type { NotificationItem, UserRole } from '../types';

function resolveNotificationTarget(
  role: UserRole,
  relatedEntityType: string | null
): string | null {
  if (!relatedEntityType) return null;

  if (role === 'ADMIN') {
    const map: Record<string, string> = {
      bookings: '/admin/bookings',
      quotations: '/admin/quotations',
      booking_statements: '/admin/statements',
      statements: '/admin/statements',
      contracts: '/admin/contracts',
      invoices: '/admin/invoices',
      payments: '/admin/payments',
      external_deliveries: '/admin/deliveries',
      deliveries: '/admin/deliveries',
      feedback: '/admin/feedback',
      users: '/admin/customers',
    };
    return map[relatedEntityType] ?? null;
  }

  const customerMap: Record<string, string> = {
    bookings: '/customer/bookings',
    quotations: '/customer/bookings',
    booking_statements: '/customer/statements',
    statements: '/customer/statements',
    contracts: '/customer/bookings',
    invoices: '/customer/invoices',
    payments: '/customer/payments',
    external_deliveries: '/customer/deliveries',
    deliveries: '/customer/deliveries',
    feedback: '/customer/feedback',
  };
  return customerMap[relatedEntityType] ?? null;
}

export default function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<NotificationItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMyNotifications({ unreadOnly, pageSize: 50 });
      setNotifications(res.items);
      setUnreadCount(res.unreadCount);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleMarkOne = async (item: NotificationItem) => {
    if (item.readAt) return;
    setActingId(item.id);
    try {
      const res = await markNotificationRead(item.id);
      setUnreadCount(res.unreadCount);
      setNotifications((prev) =>
        unreadOnly
          ? prev.filter((n) => n.id !== item.id)
          : prev.map((n) => (n.id === item.id ? res.notification : n))
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActingId(null);
    }
  };

  const handleMarkAll = async () => {
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      toast.success('All notifications marked as read.');
      await loadNotifications();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setMarkingAll(false);
    }
  };

  const handleOpenRelated = async (item: NotificationItem) => {
    if (!user) return;
    const target = resolveNotificationTarget(user.role, item.relatedEntityType);
    if (!target) return;

    if (!item.readAt) {
      try {
        await markNotificationRead(item.id);
      } catch {
        // Proceed with navigation even if read toggle fails
      }
    }
    navigate(target);
  };

  const handleDeleteNotification = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await deleteMyNotification(deleteTarget.id);
      setUnreadCount(res.unreadCount);
      setNotifications((prev) => prev.filter((n) => n.id !== deleteTarget.id));
      toast.success('Notification deleted.');
      setDeleteTarget(null);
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
          eyebrow="Activity & Alerts"
          title="Notifications Center"
          subtitle="Stay updated on your bookings, payments, shoot assignments, galleries, and feedback."
          actions={
            unreadCount > 0 ? (
              <button
                type="button"
                disabled={markingAll}
                onClick={handleMarkAll}
                className="studio-btn-gold text-xs"
              >
                {markingAll ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCheck className="h-4 w-4" />
                )}
                Mark All Read ({unreadCount})
              </button>
            ) : undefined
          }
        />

        {/* Filter Tabs */}
        <div className="studio-card p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setUnreadOnly(false)}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                !unreadOnly
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Notifications
            </button>
            <button
              type="button"
              onClick={() => setUnreadOnly(true)}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                unreadOnly
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>
          <span className="text-xs text-slate-500">
            Showing {notifications.length} notification(s)
          </span>
        </div>

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading notifications…
          </div>
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={Bell}
            title={unreadOnly ? 'No unread notifications' : 'Your notifications inbox is empty'}
            description={
              unreadOnly
                ? 'You have caught up on all unread updates.'
                : 'Real-time updates for your bookings, payments, jobs, and galleries will appear here.'
            }
          />
        ) : (
          <div className="space-y-3">
            {notifications.map((item) => {
              const isUnread = !item.readAt;
              const targetUrl = user
                ? resolveNotificationTarget(user.role, item.relatedEntityType)
                : null;

              return (
                <div
                  key={item.id}
                  className={`studio-card p-5 transition ${
                    isUnread
                      ? 'border-l-4 border-l-brand-500 bg-brand-50/20'
                      : 'opacity-90'
                  }`}
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {isUnread && (
                          <span
                            className="h-2.5 w-2.5 rounded-full bg-brand-500"
                            title="Unread"
                          />
                        )}
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                          {item.type}
                        </span>
                        <h3 className="text-sm font-bold text-studio-navy">
                          {item.title}
                        </h3>
                      </div>

                      <p className="text-sm text-slate-700">{item.message}</p>

                      <p className="text-xs text-slate-400">
                        {new Date(item.createdAt).toLocaleString()}
                        {item.readAt && (
                          <span className="ml-2 text-emerald-600">
                            · Read {new Date(item.readAt).toLocaleString()}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {isUnread && (
                        <button
                          type="button"
                          disabled={actingId === item.id}
                          onClick={() => handleMarkOne(item)}
                          className="studio-btn-outline px-3 py-1.5 text-xs"
                        >
                          {actingId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          Mark Read
                        </button>
                      )}

                      {targetUrl && (
                        <button
                          type="button"
                          onClick={() => handleOpenRelated(item)}
                          className="studio-btn-gold px-3 py-1.5 text-xs"
                        >
                          View Details
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <DeleteConfirmationModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteNotification}
        loading={deleting}
        title="Delete Notification?"
        recordType="Notification"
        recordName={deleteTarget?.title ?? ''}
        confirmLabel="Delete Notification"
        consequences={[
          'Removes this notification alert from your inbox.',
          'Does not affect underlying bookings, payments, or invoices.',
        ]}
      />
    </DashboardLayout>
  );
}
