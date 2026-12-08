import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, ChevronLeft, ChevronRight, Clock, Loader2, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import TelegramContactBadge from '../../components/common/TelegramContactBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import {
  deleteAdminAppointment,
  fetchAdminAppointments,
} from '../../services/booking.service';
import type { BookingSummary, StudioBlockedDate } from '../../types';

type ViewMode = 'month' | 'week' | 'day';

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export default function AdminAppointmentsPage() {
  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [anchorDate, setAnchorDate] = useState<Date>(() => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  });
  const [appointments, setAppointments] = useState<BookingSummary[]>([]);
  const [blockedDates, setBlockedDates] = useState<StudioBlockedDate[]>([]);
  const [hoursText, setHoursText] = useState('09:00 – 18:00');
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<BookingSummary | null>(null);

  const range = useMemo(() => {
    const y = anchorDate.getUTCFullYear();
    const m = anchorDate.getUTCMonth();
    const d = anchorDate.getUTCDate();

    if (viewMode === 'day') {
      const iso = toIsoDate(anchorDate);
      return { fromDate: iso, toDate: iso, label: iso };
    }
    if (viewMode === 'week') {
      const dow = anchorDate.getUTCDay();
      const start = new Date(Date.UTC(y, m, d - dow));
      const end = new Date(Date.UTC(y, m, d - dow + 6));
      return {
        fromDate: toIsoDate(start),
        toDate: toIsoDate(end),
        label: `${toIsoDate(start)} to ${toIsoDate(end)}`,
      };
    }
    const start = new Date(Date.UTC(y, m, 1));
    const end = new Date(Date.UTC(y, m + 1, 0));
    return {
      fromDate: toIsoDate(start),
      toDate: toIsoDate(end),
      label: anchorDate.toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }),
    };
  }, [anchorDate, viewMode]);

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminAppointments({
        fromDate: range.fromDate,
        toDate: range.toDate,
      });
      setAppointments(res.appointments);
      setBlockedDates(res.blockedDates);
      setHoursText(`${res.settings.workStartTime} – ${res.settings.workEndTime}`);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load studio appointments calendar.');
    } finally {
      setLoading(false);
    }
  }, [range.fromDate, range.toDate]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAdminAppointment(deleteTarget.id);
      toast.success(`Appointment for ${deleteTarget.bookingNumber} removed from calendar.`);
      setDeleteTarget(null);
      await loadCalendar();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  useEffect(() => {
    void loadCalendar();
  }, [loadCalendar]);

  const shiftRange = (dir: -1 | 1) => {
    setAnchorDate((prev) => {
      const next = new Date(prev);
      if (viewMode === 'day') next.setUTCDate(prev.getUTCDate() + dir);
      else if (viewMode === 'week') next.setUTCDate(prev.getUTCDate() + dir * 7);
      else next.setUTCMonth(prev.getUTCMonth() + dir);
      return next;
    });
  };

  const blockedMap = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const b of blockedDates) {
      map.set(new Date(b.blockedDate).toISOString().slice(0, 10), b.reason);
    }
    return map;
  }, [blockedDates]);

  const appointmentsByDay = useMemo(() => {
    const map = new Map<string, BookingSummary[]>();
    for (const a of appointments) {
      const key = new Date(a.requestedDate).toISOString().slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(a);
      map.set(key, list);
    }
    return map;
  }, [appointments]);

  const dayList = useMemo(() => {
    const days: string[] = [];
    const cur = new Date(`${range.fromDate}T00:00:00.000Z`);
    const end = new Date(`${range.toDate}T00:00:00.000Z`);
    while (cur <= end) {
      days.push(toIsoDate(cur));
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
    return days;
  }, [range.fromDate, range.toDate]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Schedule"
          title="Appointments Calendar"
          subtitle={`Daily, weekly, and monthly studio schedule · Studio hours ${hoursText}`}
          actions={
            <Link to="/admin/settings" className="studio-btn-outline">
              <Clock className="h-4 w-4" />
              Schedule &amp; Blocked Dates
            </Link>
          }
        />

        {/* Controls */}
        <div className="studio-card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => shiftRange(-1)}
              className="studio-btn-outline px-2.5 py-1.5"
              aria-label="Previous period"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[160px] text-center text-sm font-bold text-studio-navy">
              {range.label}
            </span>
            <button
              type="button"
              onClick={() => shiftRange(1)}
              className="studio-btn-outline px-2.5 py-1.5"
              aria-label="Next period"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {(['day', 'week', 'month'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                  viewMode === mode
                    ? 'bg-studio-navy text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading calendar schedule…
          </div>
        ) : viewMode === 'month' ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {dayList.map((day) => {
              const list = appointmentsByDay.get(day) ?? [];
              const blockedReason = blockedMap.get(day);
              return (
                <div
                  key={day}
                  className={`studio-card p-3 min-h-[130px] flex flex-col justify-between ${
                    blockedReason !== undefined ? 'border-rose-200 bg-rose-50/40' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                      <span>{day.slice(8)}</span>
                      <span className="text-[10px] font-normal text-slate-400">
                        {new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
                          weekday: 'short',
                          timeZone: 'UTC',
                        })}
                      </span>
                    </div>
                    {blockedReason !== undefined && (
                      <p className="mt-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                        Blocked: {blockedReason || 'Closed'}
                      </p>
                    )}
                    <div className="mt-2 space-y-1.5">
                      {list.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-lg border border-brand-200 bg-brand-50/70 p-1.5 text-[11px] flex items-start justify-between gap-1"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-studio-navy truncate">
                              {item.requestedStartTime
                                ? new Date(item.requestedStartTime).toISOString().slice(11, 16)
                                : 'TBD'}{' '}
                              · {item.customer?.user?.fullName ?? item.bookingNumber}
                            </p>
                            <p className="truncate text-slate-500">{item.service?.name}</p>
                          </div>
                          <button
                            type="button"
                            title="Delete appointment"
                            onClick={() => setDeleteTarget(item)}
                            className="shrink-0 rounded p-0.5 text-rose-600 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : appointments.length === 0 && blockedDates.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="No appointments in this range"
            description="No scheduled or active photography sessions fall inside the selected range."
          />
        ) : (
          <div className="space-y-3">
            {appointments.map((a) => (
              <div
                key={a.id}
                className="studio-card flex flex-wrap items-center justify-between gap-4 p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-studio-navy">{a.bookingNumber}</span>
                    <StatusBadge status={a.status} />
                  </div>
                  <p className="text-sm font-medium text-slate-800">
                    {a.service?.name}{' '}
                    {a.package ? `— ${a.package.name}` : '(Custom Request)'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {new Date(a.requestedDate).toLocaleDateString()} at{' '}
                    {a.requestedStartTime
                      ? new Date(a.requestedStartTime).toISOString().slice(11, 16)
                      : 'Time TBD'}{' '}
                    ({a.durationMinutes ?? 60} mins) · {a.location || 'Studio'}
                  </p>
                </div>

                <div className="flex flex-col items-end gap-1.5">
                  <span className="text-xs font-semibold text-slate-700">
                    {a.customer?.user?.fullName} ({a.customer?.user?.phone || 'No phone'})
                  </span>
                  <TelegramContactBadge
                    compact
                    username={
                      a.customer?.user?.telegramUsername ?? a.customer?.telegramUsername
                    }
                    telegramLink={
                      a.customer?.user?.telegramLink ?? a.customer?.telegramLink
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(a)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Appointment
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <DeleteConfirmationModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        recordName={deleteTarget?.bookingNumber ?? ''}
        recordType="Scheduled Appointment"
        details={
          deleteTarget
            ? [
                {
                  label: 'Date',
                  value: new Date(deleteTarget.requestedDate).toLocaleDateString(),
                },
                { label: 'Status', value: deleteTarget.status },
              ]
            : undefined
        }
        consequences="Removes the scheduled appointment slot from the studio calendar and sets booking status to CANCELLED without deleting financial history."
        confirmLabel="Remove Appointment"
      />
    </DashboardLayout>
  );
}
