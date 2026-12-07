const STATUS_STYLES: Record<string, string> = {
  CONFIRMED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CUSTOMER_CONFIRMED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SENT: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PUBLISHED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  FINAL_APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DELIVERED: 'bg-teal-50 text-teal-700 border-teal-200',

  PENDING_APPROVAL: 'bg-amber-50 text-amber-700 border-amber-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  UNDER_VERIFICATION: 'bg-amber-50 text-amber-700 border-amber-200',
  PARTIALLY_PAID: 'bg-amber-50 text-amber-700 border-amber-200',
  AWAITING_PAYMENT: 'bg-amber-50 text-amber-700 border-amber-200',
  ADMIN_REVIEW: 'bg-amber-50 text-amber-700 border-amber-200',
  REVISION_REQUESTED: 'bg-amber-50 text-amber-700 border-amber-200',
  REVISION: 'bg-amber-50 text-amber-700 border-amber-200',
  OPEN: 'bg-amber-50 text-amber-700 border-amber-200',

  IN_PROGRESS: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  EDITING_IN_PROGRESS: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  EDITING: 'bg-purple-50 text-purple-700 border-purple-200',
  EDITED_UPLOADED: 'bg-purple-50 text-purple-700 border-purple-200',
  READY: 'bg-sky-50 text-sky-700 border-sky-200',
  ISSUED: 'bg-sky-50 text-sky-700 border-sky-200',
  SCHEDULED: 'bg-sky-50 text-sky-700 border-sky-200',
  CUSTOMER_REVIEW: 'bg-sky-50 text-sky-700 border-sky-200',
  ORIGINAL_UPLOADED: 'bg-slate-100 text-slate-700 border-slate-200',
  NOT_STARTED: 'bg-slate-100 text-slate-600 border-slate-200',
  DRAFT: 'bg-slate-100 text-slate-600 border-slate-200',
  SUPERSEDED: 'bg-slate-100 text-slate-500 border-slate-200',
  RETRYING: 'bg-amber-50 text-amber-700 border-amber-200',
  TELEGRAM: 'bg-sky-50 text-sky-700 border-sky-200',

  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
  FAILED: 'bg-rose-50 text-rose-700 border-rose-200',
  DECLINED: 'bg-rose-50 text-rose-700 border-rose-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
  OVERDUE: 'bg-rose-50 text-rose-700 border-rose-200',
  VOIDED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function StatusBadge({ status }: { status: string }) {
  const style =
    STATUS_STYLES[status] ?? 'bg-slate-100 text-slate-700 border-slate-200';
  const label = status.replace(/_/g, ' ');

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${style}`}
    >
      {label.toLowerCase()}
    </span>
  );
}
