import { Bell, CheckCheck, Search, Shield, UserCheck, X } from 'lucide-react';
import type {
  ConversationCategoryFilter,
  ConversationStatusFilter,
} from '../../services/notification.service';
import type { NotificationConversationSummary } from '../../types';
import {
  CATEGORY_FILTER_OPTIONS,
  CATEGORY_META,
  formatConversationTimestamp,
  getAvatarToneClass,
  resolveItemCategory,
} from './notificationMeta';

interface ConversationListPanelProps {
  isAdmin: boolean;
  conversations: NotificationConversationSummary[];
  systemConversation: NotificationConversationSummary | null;
  selectedKey: string | null;
  totalUnread: number;
  loading: boolean;
  markingAll: boolean;
  search: string;
  statusFilter: ConversationStatusFilter;
  categoryFilter: ConversationCategoryFilter;
  onSearchChange: (val: string) => void;
  onStatusFilterChange: (val: ConversationStatusFilter) => void;
  onCategoryFilterChange: (val: ConversationCategoryFilter) => void;
  onSelectConversation: (conv: NotificationConversationSummary) => void;
  onMarkAllRead: () => void;
}

const STATUS_TABS: Array<{ value: ConversationStatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'read', label: 'Read' },
  { value: 'recent', label: 'Recent' },
];

export default function ConversationListPanel({
  isAdmin,
  conversations,
  systemConversation,
  selectedKey,
  totalUnread,
  loading,
  markingAll,
  search,
  statusFilter,
  categoryFilter,
  onSearchChange,
  onStatusFilterChange,
  onCategoryFilterChange,
  onSelectConversation,
  onMarkAllRead,
}: ConversationListPanelProps) {
  const renderConversationRow = (conv: NotificationConversationSummary) => {
    const isSelected = selectedKey === conv.conversationKey;
    const isUnread = conv.unreadCount > 0;
    const latest = conv.latestNotification;
    const catMeta = latest ? CATEGORY_META[resolveItemCategory(latest)] : null;
    const previewText = latest
      ? `${latest.title} — ${latest.message}`
      : 'No system notifications yet';

    return (
      <button
        key={conv.conversationKey}
        type="button"
        onClick={() => onSelectConversation(conv)}
        className={`w-full text-left px-3.5 py-3 rounded-xl border transition-all duration-150 flex items-start gap-3 ${
          isSelected
            ? 'border-brand-300 bg-brand-50/75 shadow-sm'
            : isUnread
              ? 'border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/80'
              : 'border-transparent bg-white/70 hover:border-slate-200/80 hover:bg-white'
        }`}
      >
        <div className="relative shrink-0 mt-0.5">
          {conv.kind === 'CUSTOMER' && conv.customer ? (
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-full text-xs font-bold shadow-sm ${getAvatarToneClass(
                conv.customer.userId
              )}`}
            >
              {conv.customer.initials}
            </div>
          ) : conv.kind === 'STUDIO' ? (
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-brand-200 bg-brand-500 text-white shadow-sm">
              <UserCheck className="h-5 w-5" />
            </div>
          ) : (
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-700 shadow-sm">
              <Shield className="h-5 w-5" />
            </div>
          )}

          {isUnread && (
            <span
              className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-brand-500"
              aria-label="Unread notifications"
            />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p
              className={`truncate text-sm ${
                isUnread ? 'font-bold text-slate-900' : 'font-semibold text-slate-800'
              }`}
            >
              {conv.title}
            </p>
            <span
              className={`shrink-0 text-[11px] ${
                isUnread ? 'font-semibold text-brand-700' : 'text-slate-400'
              }`}
            >
              {formatConversationTimestamp(conv.lastActivityAt)}
            </span>
          </div>

          {conv.customer?.phone && (
            <p className="truncate text-[11px] text-slate-500">
              {conv.customer.phone}
              {conv.customer.telegramUsername ? ` · @${conv.customer.telegramUsername}` : ''}
            </p>
          )}

          <div className="flex items-center justify-between gap-2">
            <p
              className={`truncate text-xs ${
                isUnread ? 'font-medium text-slate-700' : 'text-slate-500'
              }`}
            >
              {catMeta && (
                <span className="mr-1 font-semibold text-slate-600">
                  [{catMeta.shortLabel}]
                </span>
              )}
              {previewText}
            </p>

            {isUnread && (
              <span className="inline-flex min-w-[20px] shrink-0 items-center justify-center rounded-full bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
                {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
              </span>
            )}
          </div>
        </div>
      </button>
    );
  };

  return (
    <aside className="flex h-full flex-col border-r border-slate-200/80 bg-slate-50/60">
      {/* Left Header */}
      <div className="border-b border-slate-200/80 bg-white px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="font-serif text-base font-bold text-studio-navy truncate">
              {isAdmin ? 'Customer Conversations' : 'Studio Inbox'}
            </h2>
            {totalUnread > 0 && (
              <span className="rounded-full border border-brand-200 bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700">
                {totalUnread} unread
              </span>
            )}
          </div>
          {totalUnread > 0 && (
            <button
              type="button"
              disabled={markingAll}
              onClick={onMarkAllRead}
              className="studio-btn-outline px-2.5 py-1 text-[11px]"
              title="Mark all notifications as read"
            >
              <CheckCheck className="h-3.5 w-3.5 text-brand-600" />
              Mark All Read
            </button>
          )}
        </div>

        {/* Search box matching Admin Dashboard input styling */}
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              isAdmin
                ? 'Search customer name, phone, or message…'
                : 'Search notification content…'
            }
            aria-label="Search notifications and conversations"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2 pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Status Tabs + Category Filter */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => onStatusFilterChange(tab.value)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-brand-500 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mt-2">
          <select
            value={categoryFilter}
            onChange={(e) =>
              onCategoryFilterChange(e.target.value as ConversationCategoryFilter)
            }
            aria-label="Filter by notification category"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          >
            {CATEGORY_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Conversations List Body */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {loading ? (
          <div className="space-y-2 p-1" aria-label="Loading conversations">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="flex animate-pulse items-center gap-3 rounded-xl border border-slate-200/70 bg-white p-3"
              >
                <div className="h-11 w-11 shrink-0 rounded-full bg-slate-200" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-2/3 rounded bg-slate-200" />
                  <div className="h-3 w-4/5 rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            {conversations.length === 0 && !systemConversation ? (
              <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-400 shadow-sm">
                  <Bell className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-700">
                  No matching conversations
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Adjust your search or filters to view customer updates and alerts.
                </p>
              </div>
            ) : (
              <>
                {conversations.length > 0 && (
                  <div className="space-y-1">
                    {conversations.map((conv) => renderConversationRow(conv))}
                  </div>
                )}

                {systemConversation && (
                  <div className="pt-2 border-t border-slate-200/80">
                    <p className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      System Notifications
                    </p>
                    {renderConversationRow(systemConversation)}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
