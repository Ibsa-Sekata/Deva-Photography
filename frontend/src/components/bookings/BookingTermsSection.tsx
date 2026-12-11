import { useEffect, useState } from 'react';
import { CheckCircle2, FileCheck2, Loader2, Send, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import StatusBadge from '../common/StatusBadge';
import { getApiErrorMessage } from '../../services/api';
import {
  respondToContract,
  upsertAdminContract,
} from '../../services/booking.service';
import type { BookingSummary } from '../../types';

interface BookingTermsSectionProps {
  booking: BookingSummary;
  mode: 'ADMIN' | 'CUSTOMER';
  compact?: boolean;
  onUpdated: () => Promise<void> | void;
}

export default function BookingTermsSection({
  booking,
  mode,
  compact = false,
  onUpdated,
}: BookingTermsSectionProps) {
  const contract = booking.contract ?? null;
  const [termsText, setTermsText] = useState(contract?.contractText ?? '');
  const [saving, setSaving] = useState(false);
  const [confirmDecision, setConfirmDecision] = useState<'ACCEPT' | 'DECLINE' | null>(null);

  useEffect(() => {
    setTermsText(booking.contract?.contractText ?? '');
    setConfirmDecision(null);
  }, [booking.id, booking.contract?.contractText, booking.contract?.status]);

  const handleSaveTerms = async () => {
    const trimmed = termsText.trim();
    if (trimmed.length < 10) {
      toast.error('Please enter at least 10 characters for the booking terms.');
      return;
    }
    setSaving(true);
    try {
      await upsertAdminContract(booking.id, {
        contractText: trimmed,
        sendImmediately: true,
      });
      toast.success('Booking terms saved and sent to the customer.');
      await onUpdated();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCustomerDecision = async (decision: 'ACCEPT' | 'DECLINE') => {
    if (!contract) return;
    setSaving(true);
    try {
      await respondToContract(contract.id, decision);
      toast.success(
        decision === 'ACCEPT'
          ? 'Booking terms agreement confirmed.'
          : 'Booking terms declined.'
      );
      setConfirmDecision(null);
      await onUpdated();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // For Customer view, hide internal DRAFT terms if none have been sent yet.
  if (mode === 'CUSTOMER' && (!contract || contract.status === 'DRAFT')) {
    return null;
  }

  const isAccepted = contract?.status === 'ACCEPTED';
  const isSent = contract?.status === 'SENT';
  const isFinalBooking = booking.status === 'CANCELLED' || booking.status === 'REJECTED';

  return (
    <div
      className={
        compact
          ? 'space-y-2'
          : 'rounded-xl border border-slate-200 bg-white p-4 space-y-3'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <FileCheck2 className="h-3.5 w-3.5 text-brand-500" />
          <p
            className={
              compact
                ? 'text-[12px] font-semibold text-studio-navy'
                : 'text-xs font-bold uppercase tracking-wider text-studio-navy'
            }
          >
            Booking Terms &amp; Conditions
          </p>
        </div>
        {contract ? (
          <StatusBadge status={contract.status} />
        ) : (
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500">
            Optional
          </span>
        )}
      </div>

      {mode === 'ADMIN' ? (
        isAccepted && contract ? (
          <div className="space-y-1.5">
            <p className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] font-medium text-emerald-900">
              Customer confirmed agreement on{' '}
              {contract.acceptedByCustomerAt
                ? new Date(contract.acceptedByCustomerAt).toLocaleString()
                : 'recorded timestamp'}
              .
            </p>
            <p className="whitespace-pre-line rounded-lg bg-slate-50 px-2.5 py-2 text-[12px] leading-relaxed text-slate-700">
              {contract.contractText}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <textarea
              rows={compact ? 2 : 3}
              value={termsText}
              onChange={(e) => setTermsText(e.target.value)}
              disabled={saving || isFinalBooking}
              placeholder="Enter booking conditions, cancellation terms, or session notes…"
              className={`studio-input ${compact ? 'px-2.5 py-1.5 text-[12px]' : 'text-xs'}`}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500">
                {contract?.status === 'DECLINED'
                  ? 'Previously declined; update and re-send when ready.'
                  : contract?.status === 'SENT'
                    ? 'Awaiting customer agreement.'
                    : 'Optional booking conditions for customer agreement.'}
              </p>
              <button
                type="button"
                disabled={saving || isFinalBooking || termsText.trim().length < 10}
                onClick={() => void handleSaveTerms()}
                className={`studio-btn-gold ${compact ? 'px-2.5 py-1 text-[12px] gap-1.5 rounded-lg' : 'px-3 py-1.5 text-xs'}`}
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {contract ? 'Update & Send Terms' : 'Save & Send Terms'}
              </button>
            </div>
          </div>
        )
      ) : (
        contract && (
          <div className="space-y-3">
            <p className="whitespace-pre-line rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
              {contract.contractText}
            </p>

            {isAccepted && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Agreement confirmed on{' '}
                  {contract.acceptedByCustomerAt
                    ? new Date(contract.acceptedByCustomerAt).toLocaleString()
                    : 'file'}
                  .
                </span>
              </div>
            )}

            {isSent && !confirmDecision && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDecision('ACCEPT')}
                  className="studio-btn-gold px-3.5 py-2 text-xs"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Confirm Agreement
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDecision('DECLINE')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <XCircle className="h-4 w-4" />
                  Decline
                </button>
              </div>
            )}

            {isSent && confirmDecision && (
              <div className="rounded-xl border border-brand-200 bg-brand-50/40 p-3 space-y-2 text-xs">
                <p className="font-semibold text-studio-navy">
                  {confirmDecision === 'ACCEPT'
                    ? 'Confirm that you agree to these booking terms?'
                    : 'Confirm declining these booking terms?'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleCustomerDecision(confirmDecision)}
                    className={
                      confirmDecision === 'ACCEPT'
                        ? 'studio-btn-gold px-3 py-1.5 text-xs'
                        : 'inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50'
                    }
                  >
                    {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {confirmDecision === 'ACCEPT' ? 'Yes, I Agree' : 'Confirm Decline'}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDecision(null)}
                    className="studio-btn-outline px-3 py-1.5 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
