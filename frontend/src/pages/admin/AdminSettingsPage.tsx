import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { CalendarOff, Clock, Loader2, Plus, Save, Settings, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import DeleteConfirmationModal from '../../components/common/DeleteConfirmationModal';
import PageHeader from '../../components/common/PageHeader';
import DashboardLayout from '../../layouts/DashboardLayout';
import { fetchStudioSettings, updateStudioSettings } from '../../services/admin.service';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import {
  addAdminBlockedDate,
  fetchAdminBlockedDates,
  removeAdminBlockedDate,
} from '../../services/booking.service';
import type { StudioBlockedDate } from '../../types';

const FORMAT_OPTIONS = ['JPG', 'JPEG', 'PNG', 'PDF', 'WEBP'] as const;
const WEEKDAYS = [
  { value: 0, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
];

interface SettingsFormValues {
  studioName: string;
  studioPhone: string;
  studioEmail: string;
  studioAddress: string;
  depositPercentage: string;
  currencyCode: string;
  maxReceiptSizeMb: string;
  paymentReviewTargetHours: string;
  workStartTime: string;
  workEndTime: string;
  defaultAppointmentDurationMinutes: string;
  maxConcurrentBookings: string;
}

export default function AdminSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [formats, setFormats] = useState<string[]>(['JPG', 'PNG', 'PDF']);
  const [workingDays, setWorkingDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [blockedDates, setBlockedDates] = useState<StudioBlockedDate[]>([]);
  const [newBlockedDate, setNewBlockedDate] = useState('');
  const [newBlockedReason, setNewBlockedReason] = useState('');
  const [blockingSaving, setBlockingSaving] = useState(false);
  const [blockedDateToDelete, setBlockedDateToDelete] = useState<StudioBlockedDate | null>(null);
  const [removingBlockedDate, setRemovingBlockedDate] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<SettingsFormValues>();

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [s, blocked] = await Promise.all([fetchStudioSettings(), fetchAdminBlockedDates()]);
      reset({
        studioName: s.studioName,
        studioPhone: s.studioPhone ?? '',
        studioEmail: s.studioEmail ?? '',
        studioAddress: s.studioAddress ?? '',
        depositPercentage: s.depositPercentage,
        currencyCode: s.currencyCode,
        maxReceiptSizeMb: String(s.maxReceiptSizeMb),
        paymentReviewTargetHours: String(s.paymentReviewTargetHours),
        workStartTime: s.workStartTime ?? '09:00',
        workEndTime: s.workEndTime ?? '18:00',
        defaultAppointmentDurationMinutes: String(s.defaultAppointmentDurationMinutes ?? 60),
        maxConcurrentBookings: String(s.maxConcurrentBookings ?? 1),
      });
      setFormats(s.acceptedReceiptFormats);
      setWorkingDays(s.workingDays ?? [1, 2, 3, 4, 5, 6]);
      setBlockedDates(blocked);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load studio settings.');
    } finally {
      setLoading(false);
    }
  }, [reset]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const toggleFormat = (fmt: string) => {
    setFormats((prev) =>
      prev.includes(fmt) ? prev.filter((f) => f !== fmt) : [...prev, fmt]
    );
  };

  const toggleWorkingDay = (day: number) => {
    setWorkingDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
  };

  const onSubmit = async (values: SettingsFormValues) => {
    if (formats.length === 0) {
      toast.error('Select at least one accepted receipt file format.');
      return;
    }
    if (workingDays.length === 0) {
      toast.error('Select at least one studio working day.');
      return;
    }

    try {
      await updateStudioSettings({
        studioName: values.studioName.trim(),
        studioPhone: values.studioPhone.trim() || null,
        studioEmail: values.studioEmail.trim() || null,
        studioAddress: values.studioAddress.trim() || null,
        depositPercentage: Number(values.depositPercentage),
        currencyCode: values.currencyCode.trim().toUpperCase(),
        maxReceiptSizeMb: Number(values.maxReceiptSizeMb),
        acceptedReceiptFormats: formats,
        paymentReviewTargetHours: Number(values.paymentReviewTargetHours),
        workingDays,
        workStartTime: values.workStartTime,
        workEndTime: values.workEndTime,
        defaultAppointmentDurationMinutes: Number(values.defaultAppointmentDurationMinutes),
        maxConcurrentBookings: Number(values.maxConcurrentBookings),
      });
      toast.success('Studio settings & schedule saved.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save studio settings.'));
    }
  };

  const handleAddBlockedDate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBlockedDate) {
      toast.error('Choose a date to block.');
      return;
    }
    setBlockingSaving(true);
    try {
      const added = await addAdminBlockedDate({
        blockedDate: newBlockedDate,
        reason: newBlockedReason.trim() || null,
      });
      setBlockedDates((prev) => [...prev, added]);
      setNewBlockedDate('');
      setNewBlockedReason('');
      toast.success('Unavailable date added to studio calendar.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBlockingSaving(false);
    }
  };

  const handleRemoveBlockedDate = async () => {
    if (!blockedDateToDelete) return;
    setRemovingBlockedDate(true);
    try {
      await removeAdminBlockedDate(blockedDateToDelete.id);
      setBlockedDates((prev) => prev.filter((b) => b.id !== blockedDateToDelete.id));
      toast.success('Blocked date removed.');
      setBlockedDateToDelete(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setRemovingBlockedDate(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-4xl space-y-6">
        <PageHeader
          eyebrow="Configuration"
          title="Studio Settings & Availability"
          subtitle="Manage studio branding, contact details on PDFs, working hours, blocked dates, and deposit rules."
        />

        <div className="studio-card p-6 sm:p-8">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
              Loading studio settings…
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <Settings className="h-5 w-5 text-brand-500" />
                <h2 className="font-serif text-lg font-bold text-studio-navy">
                  Studio Identity & Contact (Shown on PDF Documents)
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Studio Name *</label>
                  <input className="studio-input mt-1" required {...register('studioName')} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Studio Phone</label>
                  <input className="studio-input mt-1" {...register('studioPhone')} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Studio Email</label>
                  <input type="email" className="studio-input mt-1" {...register('studioEmail')} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Studio Address</label>
                  <input className="studio-input mt-1" {...register('studioAddress')} />
                </div>
              </div>

              <div className="flex items-center gap-2.5 border-b border-slate-100 pt-2 pb-3">
                <Clock className="h-5 w-5 text-brand-500" />
                <h2 className="font-serif text-lg font-bold text-studio-navy">
                  Working Schedule & Double-Booking Guard
                </h2>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-slate-700">Studio Working Days *</p>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAYS.map((d) => {
                    const selected = workingDays.includes(d.value);
                    return (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() => toggleWorkingDay(d.value)}
                        className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                          selected
                            ? 'border-brand-500 bg-brand-50 text-brand-700'
                            : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Opens At *</label>
                  <input type="time" className="studio-input mt-1" required {...register('workStartTime')} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Closes At *</label>
                  <input type="time" className="studio-input mt-1" required {...register('workEndTime')} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Session Duration (mins) *
                  </label>
                  <input
                    type="number"
                    min="15"
                    max="720"
                    className="studio-input mt-1"
                    required
                    {...register('defaultAppointmentDurationMinutes')}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Max Concurrent Sessions *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    className="studio-input mt-1"
                    required
                    {...register('maxConcurrentBookings')}
                  />
                </div>
              </div>

              <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Currency *</label>
                  <input
                    className="studio-input mt-1 uppercase"
                    maxLength={3}
                    required
                    {...register('currencyCode')}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Deposit (%) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    required
                    className="studio-input mt-1"
                    {...register('depositPercentage')}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Receipt Limit (MB) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    required
                    className="studio-input mt-1"
                    {...register('maxReceiptSizeMb')}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Review SLA (Hours) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="720"
                    required
                    className="studio-input mt-1"
                    {...register('paymentReviewTargetHours')}
                  />
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-slate-700">Accepted Receipt Formats *</p>
                <div className="flex flex-wrap gap-2">
                  {FORMAT_OPTIONS.map((fmt) => {
                    const selected = formats.includes(fmt);
                    return (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => toggleFormat(fmt)}
                        className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                          selected
                            ? 'border-brand-500 bg-brand-50 text-brand-700'
                            : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        {fmt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <button type="submit" disabled={isSubmitting} className="studio-btn-gold">
                  {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save Studio Settings
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Blocked / Holiday Dates */}
        <div className="studio-card p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <CalendarOff className="h-5 w-5 text-rose-500" />
            <div>
              <h2 className="font-serif text-lg font-bold text-studio-navy">
                Blocked &amp; Holiday Dates
              </h2>
              <p className="text-xs text-slate-500">
                Customers cannot book sessions on blocked dates.
              </p>
            </div>
          </div>

          <form onSubmit={handleAddBlockedDate} className="grid gap-3 sm:grid-cols-4">
            <input
              type="date"
              value={newBlockedDate}
              onChange={(e) => setNewBlockedDate(e.target.value)}
              className="studio-input"
              required
            />
            <input
              type="text"
              value={newBlockedReason}
              onChange={(e) => setNewBlockedReason(e.target.value)}
              placeholder="Reason (e.g. Public Holiday / Maintenance)"
              className="studio-input sm:col-span-2"
            />
            <button type="submit" disabled={blockingSaving} className="studio-btn-navy">
              {blockingSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Block Date
            </button>
          </form>

          {blockedDates.length === 0 ? (
            <p className="text-xs text-slate-500">No blocked dates configured.</p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {blockedDates.map((b) => (
                <div key={b.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <div>
                    <span className="font-semibold text-studio-navy">
                      {new Date(b.blockedDate).toISOString().slice(0, 10)}
                    </span>
                    {b.reason && <span className="ml-2 text-xs text-slate-500">— {b.reason}</span>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setBlockedDateToDelete(b)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <DeleteConfirmationModal
        open={Boolean(blockedDateToDelete)}
        onClose={() => setBlockedDateToDelete(null)}
        onConfirm={handleRemoveBlockedDate}
        loading={removingBlockedDate}
        title="Delete Blocked Date?"
        recordType="Studio Blocked Date"
        recordName={
          blockedDateToDelete
            ? `${new Date(blockedDateToDelete.blockedDate).toISOString().slice(0, 10)}${
                blockedDateToDelete.reason ? ` (${blockedDateToDelete.reason})` : ''
              }`
            : ''
        }
        confirmLabel="Delete Blocked Date"
        consequences={[
          'Removes this holiday / unavailability override from the studio calendar.',
          'Customers will immediately be able to request bookings on this date if it is a working day.',
        ]}
      />
    </DashboardLayout>
  );
}
