import {
  Bell,
  CalendarClock,
  CalendarDays,
  CreditCard,
  FileText,
  Send,
  Settings2,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import type { NotificationCategory, NotificationItem, UserRole } from '../../types';

export interface CategoryMeta {
  value: NotificationCategory;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  badgeClass: string;
  accentBorderClass: string;
}

export const CATEGORY_META: Record<NotificationCategory, CategoryMeta> = {
  BOOKING: {
    value: 'BOOKING',
    label: 'Booking',
    shortLabel: 'Booking',
    icon: CalendarDays,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    accentBorderClass: 'border-l-amber-500',
  },
  PAYMENT: {
    value: 'PAYMENT',
    label: 'Payment',
    shortLabel: 'Payment',
    icon: CreditCard,
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    accentBorderClass: 'border-l-emerald-500',
  },
  INVOICE: {
    value: 'INVOICE',
    label: 'Invoice',
    shortLabel: 'Invoice',
    icon: FileText,
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    accentBorderClass: 'border-l-sky-500',
  },
  APPOINTMENT: {
    value: 'APPOINTMENT',
    label: 'Appointment',
    shortLabel: 'Appointment',
    icon: CalendarClock,
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    accentBorderClass: 'border-l-indigo-500',
  },
  DELIVERY: {
    value: 'DELIVERY',
    label: 'Delivery',
    shortLabel: 'Delivery',
    icon: Send,
    badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
    accentBorderClass: 'border-l-violet-500',
  },
  ACCOUNT: {
    value: 'ACCOUNT',
    label: 'Account',
    shortLabel: 'Account',
    icon: UserCheck,
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    accentBorderClass: 'border-l-slate-500',
  },
  SYSTEM: {
    value: 'SYSTEM',
    label: 'System',
    shortLabel: 'System',
    icon: Settings2,
    badgeClass: 'bg-stone-100 text-stone-700 border-stone-200',
    accentBorderClass: 'border-l-stone-400',
  },
};

export const CATEGORY_FILTER_OPTIONS: Array<{
  value: 'ALL' | NotificationCategory;
  label: string;
}> = [
  { value: 'ALL', label: 'All Categories' },
  { value: 'BOOKING', label: 'Bookings' },
  { value: 'PAYMENT', label: 'Payments' },
  { value: 'INVOICE', label: 'Invoices' },
  { value: 'APPOINTMENT', label: 'Appointments' },
  { value: 'DELIVERY', label: 'Deliveries' },
  { value: 'ACCOUNT', label: 'Account' },
  { value: 'SYSTEM', label: 'System' },
];

export function resolveItemCategory(item: NotificationItem): NotificationCategory {
  if (item.category && CATEGORY_META[item.category]) {
    return item.category;
  }
  const upperType = (item.type || '').toUpperCase();
  const rel = (item.relatedEntityType || '').toLowerCase();
  const combined = `${item.title} ${item.message}`;
  if (upperType === 'INVOICE' || rel === 'invoices') return 'INVOICE';
  if (upperType === 'PAYMENT' || rel === 'payments') return 'PAYMENT';
  if (upperType === 'DELIVERY' || rel === 'external_deliveries' || rel === 'deliveries') {
    return 'DELIVERY';
  }
  if (upperType === 'USER' || upperType === 'ACCOUNT' || rel === 'users') return 'ACCOUNT';
  if (
    upperType === 'APPOINTMENT' ||
    (rel === 'bookings' &&
      /\b(appointment|reschedul|proposed\s+date|date\s+proposal|calendar\s+slot)\b/i.test(combined))
  ) {
    return 'APPOINTMENT';
  }
  if (
    upperType === 'BOOKING' ||
    upperType === 'QUOTATION' ||
    upperType === 'CONTRACT' ||
    upperType === 'STATEMENT' ||
    ['bookings', 'quotations', 'contracts', 'booking_statements', 'statements'].includes(rel)
  ) {
    return 'BOOKING';
  }
  return 'SYSTEM';
}

export function resolveNotificationTarget(
  role: UserRole,
  relatedEntityType: string | null
): { to: string; label: string } | null {
  if (!relatedEntityType) return null;

  if (role === 'ADMIN') {
    const map: Record<string, { to: string; label: string }> = {
      bookings: { to: '/admin/bookings', label: 'Open Booking' },
      quotations: { to: '/admin/quotations', label: 'Open Quotation' },
      booking_statements: { to: '/admin/statements', label: 'Open Statement' },
      statements: { to: '/admin/statements', label: 'Open Statement' },
      contracts: { to: '/admin/contracts', label: 'Open Contract' },
      invoices: { to: '/admin/invoices', label: 'Open Invoice' },
      payments: { to: '/admin/payments', label: 'Verify Payment' },
      external_deliveries: { to: '/admin/deliveries', label: 'Open Delivery' },
      deliveries: { to: '/admin/deliveries', label: 'Open Delivery' },
      feedback: { to: '/admin/feedback', label: 'Open Feedback' },
      users: { to: '/admin/customers', label: 'Open Customer' },
    };
    return map[relatedEntityType] ?? null;
  }

  const customerMap: Record<string, { to: string; label: string }> = {
    bookings: { to: '/customer/bookings', label: 'Open Booking' },
    quotations: { to: '/customer/bookings', label: 'Review Quotation' },
    booking_statements: { to: '/customer/statements', label: 'View Statement' },
    statements: { to: '/customer/statements', label: 'View Statement' },
    contracts: { to: '/customer/bookings', label: 'Review Contract' },
    invoices: { to: '/customer/invoices', label: 'Open Invoice' },
    payments: { to: '/customer/payments', label: 'View Payment' },
    external_deliveries: { to: '/customer/deliveries', label: 'View Delivery' },
    deliveries: { to: '/customer/deliveries', label: 'View Delivery' },
    feedback: { to: '/customer/feedback', label: 'Open Feedback' },
  };
  return customerMap[relatedEntityType] ?? null;
}

const AVATAR_TONES = [
  'bg-brand-100 text-brand-800 border border-brand-200',
  'bg-sky-100 text-sky-800 border border-sky-200',
  'bg-emerald-100 text-emerald-800 border border-emerald-200',
  'bg-amber-100 text-amber-900 border border-amber-200',
  'bg-indigo-100 text-indigo-800 border border-indigo-200',
  'bg-slate-200 text-slate-800 border border-slate-300',
];

export function getAvatarToneClass(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function formatConversationTimestamp(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const todayKey = now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (date.toDateString() === todayKey) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatDateDividerLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function getSystemIcon(): LucideIcon {
  return Bell;
}
