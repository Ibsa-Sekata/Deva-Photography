import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../components/common/DeleteConfirmationModal';
import PageHeader from '../components/common/PageHeader';
import ConversationListPanel from '../components/notifications/ConversationListPanel';
import ConversationThreadPanel from '../components/notifications/ConversationThreadPanel';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../services/api';
import {
  type ConversationCategoryFilter,
  type ConversationStatusFilter,
  deleteConversationNotifications,
  deleteMyNotification,
  fetchConversationDetail,
  fetchNotificationConversations,
  markAllNotificationsRead,
  markConversationRead,
  markNotificationRead,
  markNotificationUnread,
} from '../services/notification.service';
import type { NotificationConversationSummary, NotificationItem } from '../types';

export default function NotificationsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ConversationStatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<ConversationCategoryFilter>('ALL');

  const [conversations, setConversations] = useState<NotificationConversationSummary[]>([]);
  const [systemConversation, setSystemConversation] =
    useState<NotificationConversationSummary | null>(null);
  const [totalUnread, setTotalUnread] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedConversation, setSelectedConversation] =
    useState<NotificationConversationSummary | null>(null);
  const [threadMessages, setThreadMessages] = useState<NotificationItem[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [actingMessageId, setActingMessageId] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<'list' | 'thread'>('list');

  const [deleteMessageTarget, setDeleteMessageTarget] = useState<NotificationItem | null>(null);
  const [deleteThreadTarget, setDeleteThreadTarget] =
    useState<NotificationConversationSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeRequestKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadConversations = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) setListLoading(true);
      try {
        const res = await fetchNotificationConversations({
          ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
          status: statusFilter,
          category: categoryFilter,
          pageSize: 100,
        });
        setConversations(res.conversations);
        setSystemConversation(res.systemConversation);
        setTotalUnread(res.unreadCount);
      } catch (err) {
        notifyNavigationLoadError(err, 'Failed to load conversations.');
      } finally {
        if (!opts?.silent) setListLoading(false);
      }
    },
    [debouncedSearch, statusFilter, categoryFilter]
  );

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  const syncConversationUnreadInList = useCallback(
    (conversationKey: string, nextUnreadForConv: number) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.conversationKey === conversationKey ? { ...c, unreadCount: nextUnreadForConv } : c
        )
      );
      setSystemConversation((prev) =>
        prev && prev.conversationKey === conversationKey
          ? { ...prev, unreadCount: nextUnreadForConv }
          : prev
      );
      setSelectedConversation((prev) =>
        prev && prev.conversationKey === conversationKey
          ? { ...prev, unreadCount: nextUnreadForConv }
          : prev
      );
    },
    []
  );

  const loadConversationThread = useCallback(
    async (conversationKey: string, opts?: { autoMarkRead?: boolean }) => {
      activeRequestKeyRef.current = conversationKey;
      setThreadLoading(true);
      try {
        const res = await fetchConversationDetail(conversationKey, {
          ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
          status: statusFilter === 'read' ? 'read' : 'all',
          category: categoryFilter,
          pageSize: 200,
        });

        if (activeRequestKeyRef.current !== conversationKey) return;

        let loadedMessages = res.messages;
        setSelectedConversation(res.conversation);
        setTotalUnread(res.unreadCount);

        const unreadIds = loadedMessages.filter((m) => !m.readAt).map((m) => m.id);
        if (opts?.autoMarkRead && unreadIds.length > 0) {
          try {
            const readRes = await markConversationRead(conversationKey, unreadIds);
            if (activeRequestKeyRef.current !== conversationKey) return;
            const nowIso = new Date().toISOString();
            const markedSet = new Set(unreadIds);
            loadedMessages = loadedMessages.map((m) =>
              markedSet.has(m.id) ? { ...m, readAt: nowIso } : m
            );
            setTotalUnread(readRes.unreadCount);
            syncConversationUnreadInList(conversationKey, readRes.conversationUnreadCount);
          } catch {
            // Leave unread state intact if mark-read request fails
          }
        }

        setThreadMessages(loadedMessages);
      } catch (err) {
        if (activeRequestKeyRef.current === conversationKey) {
          toast.error(getApiErrorMessage(err, 'Failed to load conversation history.'));
        }
      } finally {
        if (activeRequestKeyRef.current === conversationKey) {
          setThreadLoading(false);
        }
      }
    },
    [debouncedSearch, statusFilter, categoryFilter, syncConversationUnreadInList]
  );

  // Refresh active thread when filters/search change without re-marking items read unexpectedly
  useEffect(() => {
    if (selectedKey) {
      void loadConversationThread(selectedKey, { autoMarkRead: false });
    }
  }, [selectedKey, debouncedSearch, statusFilter, categoryFilter, loadConversationThread]);

  const handleSelectConversation = (conv: NotificationConversationSummary) => {
    setSelectedKey(conv.conversationKey);
    setSelectedConversation(conv);
    setMobilePane('thread');
    void loadConversationThread(conv.conversationKey, { autoMarkRead: true });
  };

  const handleMarkAllGlobalRead = async () => {
    setMarkingAll(true);
    try {
      const res = await markAllNotificationsRead();
      const nowIso = new Date().toISOString();
      setTotalUnread(res.unreadCount);
      setConversations((prev) => prev.map((c) => ({ ...c, unreadCount: 0 })));
      setSystemConversation((prev) => (prev ? { ...prev, unreadCount: 0 } : null));
      setThreadMessages((prev) =>
        prev.map((m) => (m.readAt ? m : { ...m, readAt: nowIso }))
      );
      toast.success('All notifications marked as read.');
      await loadConversations({ silent: true });
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setMarkingAll(false);
    }
  };

  const handleMarkSelectedConversationRead = async () => {
    if (!selectedConversation) return;
    const unreadIds = threadMessages.filter((m) => !m.readAt).map((m) => m.id);
    if (unreadIds.length === 0) return;

    try {
      const res = await markConversationRead(selectedConversation.conversationKey, unreadIds);
      const nowIso = new Date().toISOString();
      const idSet = new Set(unreadIds);
      setThreadMessages((prev) =>
        prev.map((m) => (idSet.has(m.id) ? { ...m, readAt: nowIso } : m))
      );
      setTotalUnread(res.unreadCount);
      syncConversationUnreadInList(selectedConversation.conversationKey, res.conversationUnreadCount);
      toast.success('Conversation marked as read.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleToggleMessageRead = async (item: NotificationItem) => {
    if (!selectedConversation) return;
    setActingMessageId(item.id);
    try {
      if (item.readAt) {
        const res = await markNotificationUnread(item.id);
        setThreadMessages((prev) =>
          prev.map((m) => (m.id === item.id ? res.notification : m))
        );
        setTotalUnread(res.unreadCount);
        syncConversationUnreadInList(
          selectedConversation.conversationKey,
          selectedConversation.unreadCount + 1
        );
      } else {
        const res = await markNotificationRead(item.id);
        setThreadMessages((prev) =>
          prev.map((m) => (m.id === item.id ? res.notification : m))
        );
        setTotalUnread(res.unreadCount);
        syncConversationUnreadInList(
          selectedConversation.conversationKey,
          Math.max(0, selectedConversation.unreadCount - 1)
        );
      }
      await loadConversations({ silent: true });
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActingMessageId(null);
    }
  };

  const handleDeleteSingleMessage = async () => {
    if (!deleteMessageTarget || !selectedConversation) return;
    setDeleting(true);
    try {
      const res = await deleteMyNotification(deleteMessageTarget.id);
      setTotalUnread(res.unreadCount);
      setThreadMessages((prev) => prev.filter((m) => m.id !== deleteMessageTarget.id));
      toast.success('Notification deleted.');
      setDeleteMessageTarget(null);
      await loadConversations({ silent: true });
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteConversationThread = async () => {
    if (!deleteThreadTarget) return;
    setDeleting(true);
    try {
      const res = await deleteConversationNotifications(deleteThreadTarget.conversationKey);
      setTotalUnread(res.unreadCount);
      if (selectedKey === deleteThreadTarget.conversationKey) {
        setThreadMessages([]);
        setSelectedConversation((prev) =>
          prev ? { ...prev, unreadCount: 0, totalCount: 0, latestNotification: null } : null
        );
      }
      toast.success(`Cleared ${res.deletedCount} notification(s) from this conversation.`);
      setDeleteThreadTarget(null);
      await loadConversations({ silent: true });
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  if (!user) return null;

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <PageHeader
          eyebrow="Activity & Alerts"
          title={isAdmin ? 'Customer Notification Center' : 'Studio Notifications'}
          subtitle={
            isAdmin
              ? 'Customer-grouped studio notifications with chronological event timelines, read tracking, and Telegram contact shortcuts.'
              : 'Stay updated on your bookings, quotations, invoices, bank transfer verification, and photo deliveries.'
          }
        />

        {/* Two-panel Messaging Shell */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)]">
          <div className="grid h-[calc(100vh-13rem)] min-h-[540px] lg:grid-cols-[360px_1fr] xl:grid-cols-[390px_1fr]">
            {/* Left Panel: visible always on lg+, on mobile only when mobilePane === 'list' */}
            <div
              className={`h-full min-h-0 ${
                mobilePane === 'list' ? 'block' : 'hidden lg:block'
              }`}
            >
              <ConversationListPanel
                isAdmin={isAdmin}
                conversations={conversations}
                systemConversation={systemConversation}
                selectedKey={selectedKey}
                totalUnread={totalUnread}
                loading={listLoading}
                markingAll={markingAll}
                search={search}
                statusFilter={statusFilter}
                categoryFilter={categoryFilter}
                onSearchChange={setSearch}
                onStatusFilterChange={setStatusFilter}
                onCategoryFilterChange={setCategoryFilter}
                onSelectConversation={handleSelectConversation}
                onMarkAllRead={() => void handleMarkAllGlobalRead()}
              />
            </div>

            {/* Right Panel: visible on lg+ OR on mobile when mobilePane === 'thread' */}
            <div
              className={`h-full min-h-0 ${
                mobilePane === 'thread' ? 'block' : 'hidden lg:block'
              }`}
            >
              <ConversationThreadPanel
                userRole={user.role}
                conversation={selectedConversation}
                messages={threadMessages}
                loading={threadLoading}
                actingMessageId={actingMessageId}
                onBackMobile={() => setMobilePane('list')}
                onMarkConversationRead={() => void handleMarkSelectedConversationRead()}
                onRequestDeleteConversation={() =>
                  selectedConversation && setDeleteThreadTarget(selectedConversation)
                }
                onToggleMessageRead={(item) => void handleToggleMessageRead(item)}
                onRequestDeleteMessage={(item) => setDeleteMessageTarget(item)}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Delete individual notification */}
      <DeleteConfirmationModal
        open={Boolean(deleteMessageTarget)}
        onClose={() => setDeleteMessageTarget(null)}
        onConfirm={handleDeleteSingleMessage}
        loading={deleting}
        title="Delete Notification?"
        recordType="Notification"
        recordName={deleteMessageTarget?.title ?? ''}
        confirmLabel="Delete Notification"
        consequences={[
          'Removes this notification alert from your inbox.',
          'Underlying bookings, invoices, payments, and customer records remain unchanged.',
        ]}
      />

      {/* Delete all notifications in conversation */}
      <DeleteConfirmationModal
        open={Boolean(deleteThreadTarget)}
        onClose={() => setDeleteThreadTarget(null)}
        onConfirm={handleDeleteConversationThread}
        loading={deleting}
        title="Clear Conversation Notifications?"
        message="This will permanently delete all notifications in this conversation thread from your inbox. Underlying bookings, customers, and financial records are not affected."
        recordType="Conversation Thread"
        recordName={deleteThreadTarget?.title ?? ''}
        details={
          deleteThreadTarget
            ? [
                { label: 'Total Notifications', value: threadMessages.length },
                { label: 'Unread Notifications', value: threadMessages.filter((m) => !m.readAt).length },
              ]
            : undefined
        }
        confirmLabel="Delete All in Thread"
        consequences="Removes all notification alerts in this thread for your account while keeping customer and booking records intact."
      />
    </DashboardLayout>
  );
}
