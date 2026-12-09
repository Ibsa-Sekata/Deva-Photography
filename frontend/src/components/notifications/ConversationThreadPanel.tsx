import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  CircleDot,
  ExternalLink,
  Info,
  MailOpen,
  Phone,
  Shield,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  NotificationConversationSummary,
  NotificationItem,
  UserRole,
} from '../../types';
import {
  CATEGORY_META,
  formatDateDividerLabel,
  formatMessageTime,
  getAvatarToneClass,
  resolveItemCategory,
  resolveNotificationTarget,
} from './notificationMeta';

interface ConversationThreadPanelProps {
  userRole: UserRole;
  conversation: NotificationConversationSummary | null;
  messages: NotificationItem[];
  loading: boolean;
  actingMessageId: string | null;
  onBackMobile: () => void;
  onMarkConversationRead: () => void;
  onRequestDeleteConversation: () => void;
  onToggleMessageRead: (item: NotificationItem) => void;
  onRequestDeleteMessage: (item: NotificationItem) => void;
}

export default function ConversationThreadPanel({
  userRole,
  conversation,
  messages,
  loading,
  actingMessageId,
  onBackMobile,
  onMarkConversationRead,
  onRequestDeleteConversation,
  onToggleMessageRead,
  onRequestDeleteMessage,
}: ConversationThreadPanelProps) {
  if (!conversation) {
    return (
      <section className="hidden lg:flex h-full flex-col items-center justify-center bg-white p-8 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200/80 bg-slate-50 text-brand-500 shadow-sm">
          <Bell className="h-7 w-7" />
        </div>
        <h3 className="mt-4 font-serif text-xl font-bold text-studio-navy">
          Select a conversation
        </h3>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
          Choose a customer or the System Notifications thread on the left to inspect all
          grouped events chronologically, review payment or booking links, or contact them via
          Telegram.
        </p>
      </section>
    );
  }

  const customer = conversation.customer;
  const unreadInThread = messages.filter((m) => !m.readAt).length;

  let lastDateKey = '';

  return (
    <section className="flex h-full flex-col bg-slate-50/40">
      {/* Right Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="Back to conversations"
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          {conversation.kind === 'CUSTOMER' && customer ? (
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xs font-bold shadow-sm ${getAvatarToneClass(
                customer.userId
              )}`}
            >
              {customer.initials}
            </div>
          ) : conversation.kind === 'STUDIO' ? (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-brand-200 bg-brand-500 text-white shadow-sm">
              <UserCheck className="h-5 w-5" />
            </div>
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-700 shadow-sm">
              <Shield className="h-5 w-5" />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate font-serif text-lg font-bold text-studio-navy">
                {conversation.title}
              </h2>
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                {conversation.kind === 'CUSTOMER'
                  ? 'Customer Event Timeline'
                  : conversation.kind === 'STUDIO'
                    ? 'Studio Updates'
                    : 'System Notifications'}
              </span>
            </div>

            {customer ? (
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                {customer.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3 w-3 text-slate-400" />
                    {customer.phone}
                  </span>
                )}
                {customer.telegramUsername ? (
                  <span className="font-medium text-sky-700">
                    @{customer.telegramUsername}
                  </span>
                ) : (
                  <span className="text-slate-400">No Telegram handle set</span>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                {conversation.kind === 'STUDIO'
                  ? 'Automated updates from Deva Photography Studio regarding your bookings & payments'
                  : 'General system alerts not tied to a single customer profile'}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {customer?.telegramLink && (
            <a
              href={customer.telegramLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-100"
            >
              Open Telegram
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}

          {unreadInThread > 0 && (
            <button
              type="button"
              onClick={onMarkConversationRead}
              className="studio-btn-outline px-3 py-1.5 text-xs"
            >
              <CheckCheck className="h-3.5 w-3.5 text-brand-600" />
              Mark Read ({unreadInThread})
            </button>
          )}

          {messages.length > 0 && (
            <button
              type="button"
              onClick={onRequestDeleteConversation}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Thread
            </button>
          )}
        </div>
      </header>

      {/* Honest System Attribution Banner */}
      <div className="flex items-center gap-2 border-b border-slate-200/70 bg-slate-50 px-4 py-2 text-[11px] text-slate-600 sm:px-5">
        <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        <span>
          Events below are system-generated PSMS notifications grouped chronologically (oldest to
          newest). External Telegram chats are handled directly in Telegram.
        </span>
      </div>

      {/* Chronological Timeline */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="max-w-xl animate-pulse rounded-2xl border border-slate-200/80 bg-white p-4 space-y-2 shadow-sm"
              >
                <div className="h-3 w-24 rounded bg-slate-200" />
                <div className="h-4 w-2/3 rounded bg-slate-200" />
                <div className="h-3 w-full rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center px-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-400 shadow-sm">
              <Bell className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-700">
              No notifications in this view
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              {conversation.kind === 'CUSTOMER'
                ? 'No system notifications match your current filters for this customer yet.'
                : 'No system notifications match the selected filters.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4 max-w-3xl">
            {messages.map((item) => {
              const dateKey = new Date(item.createdAt).toDateString();
              const showDateDivider = dateKey !== lastDateKey;
              lastDateKey = dateKey;

              const isUnread = !item.readAt;
              const category = resolveItemCategory(item);
              const meta = CATEGORY_META[category];
              const CategoryIcon = meta.icon;
              const related = resolveNotificationTarget(userRole, item.relatedEntityType);
              const isBusy = actingMessageId === item.id;

              return (
                <Fragment key={item.id}>
                  {showDateDivider && (
                    <div className="flex items-center justify-center py-1">
                      <span className="rounded-full border border-slate-200 bg-white px-3 py-0.5 text-[11px] font-semibold text-slate-500 shadow-sm">
                        {formatDateDividerLabel(item.createdAt)}
                      </span>
                    </div>
                  )}

                  <article
                    className={`rounded-2xl border border-l-4 p-4 transition ${
                      meta.accentBorderClass
                    } ${
                      isUnread
                        ? 'border-brand-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(212,150,42,0.16)] ring-1 ring-brand-200/60'
                        : 'border-slate-200/80 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${meta.badgeClass}`}
                        >
                          <CategoryIcon className="h-3 w-3" />
                          {meta.label}
                        </span>
                        <span className="rounded-md border border-slate-200/80 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                          System Event
                        </span>
                        {isUnread && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-800">
                            <CircleDot className="h-2.5 w-2.5 text-brand-600" />
                            Unread
                          </span>
                        )}
                      </div>

                      <time
                        dateTime={item.createdAt}
                        className="text-[11px] font-medium text-slate-400"
                        title={new Date(item.createdAt).toLocaleString()}
                      >
                        {formatMessageTime(item.createdAt)}
                      </time>
                    </div>

                    <h4 className="mt-2 text-sm font-bold text-studio-navy">
                      {item.title}
                    </h4>
                    <p className="mt-1 text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                      {item.message}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {related && (
                          <Link
                            to={related.to}
                            className="inline-flex items-center gap-1 rounded-lg border border-brand-200/70 bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 transition hover:bg-brand-100"
                          >
                            {related.label}
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onToggleMessageRead(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                        >
                          {isUnread ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              Mark as Read
                            </>
                          ) : (
                            <>
                              <MailOpen className="h-3.5 w-3.5 text-slate-500" />
                              Mark as Unread
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onRequestDeleteMessage(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                </Fragment>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
