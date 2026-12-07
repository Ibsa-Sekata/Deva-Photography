import { Send } from 'lucide-react';

interface TelegramContactBadgeProps {
  username?: string | null;
  telegramLink?: string | null;
  compact?: boolean;
  showMissingText?: boolean;
}

export function normalizeTelegramHandle(username?: string | null): string | null {
  if (!username) return null;
  const trimmed = username.trim().replace(/^@+/, '').toLowerCase();
  if (!trimmed || !/^[a-z0-9_]{5,32}$/.test(trimmed)) return null;
  return trimmed;
}

export default function TelegramContactBadge({
  username,
  telegramLink,
  compact = false,
  showMissingText = true,
}: TelegramContactBadgeProps) {
  const handle = normalizeTelegramHandle(username);
  const href = telegramLink || (handle ? `https://t.me/${handle}` : null);

  if (!handle || !href) {
    if (!showMissingText) return null;
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-500">
        Telegram username not provided
      </span>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={`Open Telegram chat with @${handle}`}
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 text-sky-700 transition hover:border-sky-300 hover:bg-sky-100 hover:text-sky-800 ${
        compact ? 'px-2 py-0.5 text-xs font-medium' : 'px-2.5 py-1 text-xs font-semibold'
      }`}
    >
      <Send className="h-3 w-3 shrink-0" />
      <span>@{handle}</span>
    </a>
  );
}
