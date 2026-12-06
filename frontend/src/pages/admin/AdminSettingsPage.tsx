import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Loader2, Save, Settings } from 'lucide-react';
import { toast } from 'sonner';
import PageHeader from '../../components/common/PageHeader';
import DashboardLayout from '../../layouts/DashboardLayout';
import { fetchStudioSettings, updateStudioSettings } from '../../services/admin.service';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';

const FORMAT_OPTIONS = ['JPG', 'JPEG', 'PNG', 'PDF', 'WEBP'] as const;

interface SettingsFormValues {
  studioName: string;
  depositPercentage: string;
  currencyCode: string;
  maxReceiptSizeMb: string;
  includedRevisionRounds: string;
  paymentReviewTargetHours: string;
}

export default function AdminSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [formats, setFormats] = useState<string[]>(['JPG', 'PNG', 'PDF']);

  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<SettingsFormValues>();

  useEffect(() => {
    fetchStudioSettings()
      .then((s) => {
        reset({
          studioName: s.studioName,
          depositPercentage: s.depositPercentage,
          currencyCode: s.currencyCode,
          maxReceiptSizeMb: String(s.maxReceiptSizeMb),
          includedRevisionRounds: String(s.includedRevisionRounds),
          paymentReviewTargetHours: String(s.paymentReviewTargetHours),
        });
        setFormats(s.acceptedReceiptFormats);
      })
      .catch((err) => notifyNavigationLoadError(err, 'Failed to load settings.'))
      .finally(() => setLoading(false));
  }, [reset]);

  const toggleFormat = (fmt: string) => {
    setFormats((prev) =>
      prev.includes(fmt) ? prev.filter((f) => f !== fmt) : [...prev, fmt]
    );
  };

  const onSubmit = async (values: SettingsFormValues) => {
    if (formats.length === 0) {
      toast.error('Select at least one accepted receipt file format.');
      return;
    }

    try {
      await updateStudioSettings({
        studioName: values.studioName.trim(),
        depositPercentage: Number(values.depositPercentage),
        currencyCode: values.currencyCode.trim().toUpperCase(),
        maxReceiptSizeMb: Number(values.maxReceiptSizeMb),
        acceptedReceiptFormats: formats,
        includedRevisionRounds: Number(values.includedRevisionRounds),
        paymentReviewTargetHours: Number(values.paymentReviewTargetHours),
      });
      toast.success('Studio settings updated and audited.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save studio settings.'));
    }
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader
          eyebrow="Configuration"
          title="Studio Settings"
          subtitle="Configure deposit requirements, currency, receipt upload limits, and revision allowances."
        />

        <div className="studio-card p-6 sm:p-8">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
              Loading studio settings…
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
                <Settings className="h-5 w-5 text-brand-500" />
                <h2 className="font-serif text-lg font-bold text-studio-navy">
                  Operational &amp; Financial Rules
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Studio Name *
                  </label>
                  <input className="studio-input mt-1" required {...register('studioName')} />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Currency Code (3-letter ISO) *
                  </label>
                  <input
                    className="studio-input mt-1 uppercase"
                    maxLength={3}
                    required
                    {...register('currencyCode')}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Required Deposit Percentage (%) *
                  </label>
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
                    Payment Review Target (Hours) *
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

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Max Receipt Size (MB) *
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
                    Included Revision Rounds *
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    required
                    className="studio-input mt-1"
                    {...register('includedRevisionRounds')}
                  />
                </div>
              </div>

              <div>
                <p className="block text-xs font-semibold text-slate-700 mb-2">
                  Accepted Receipt Formats *
                </p>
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

              <div className="pt-2">
                <button type="submit" disabled={isSubmitting} className="studio-btn-gold">
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save Studio Settings
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
