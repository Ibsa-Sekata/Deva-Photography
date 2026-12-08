import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Trash2 } from 'lucide-react';
import Modal from './Modal';

export interface DeleteConfirmationDetailItem {
  label: string;
  value: string | number;
}

export interface DeleteConfirmationModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason?: string) => Promise<void> | void;
  title?: string;
  message?: string;
  recordName: string;
  recordType: string;
  details?: DeleteConfirmationDetailItem[];
  detailsLoading?: boolean;
  consequences?: string | string[];
  confirmLabel?: string;
  requireTypedDelete?: boolean;
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  loading?: boolean;
}

export default function DeleteConfirmationModal({
  open,
  onClose,
  onConfirm,
  title = 'Delete Record?',
  message = 'Are you sure you want to delete this record? This action may affect related information and cannot always be reversed.',
  recordName,
  recordType,
  details,
  detailsLoading = false,
  consequences,
  confirmLabel = 'Confirm Delete',
  requireTypedDelete = false,
  requireReason = false,
  reasonLabel = 'Audit Reason',
  reasonPlaceholder = 'Enter reason for this action…',
  loading = false,
}: DeleteConfirmationModalProps) {
  const [typedText, setTypedText] = useState('');
  const [reason, setReason] = useState('');
  const [localBusy, setLocalBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setTypedText('');
      setReason('');
      setLocalBusy(false);
    }
  }, [open]);

  const busy = loading || localBusy;
  const deleteKeywordValid = !requireTypedDelete || typedText.trim().toUpperCase() === 'DELETE';
  const reasonValid = !requireReason || reason.trim().length >= 3;
  const canConfirm = deleteKeywordValid && reasonValid && !busy && !detailsLoading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfirm) return;
    setLocalBusy(true);
    try {
      await onConfirm(reason.trim() || undefined);
    } finally {
      setLocalBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={busy ? () => {} : onClose} title={title} maxWidthClass="max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs text-rose-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <p className="leading-relaxed">{message}</p>
        </div>

        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-500">Record Type</span>
            <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-studio-navy border border-slate-200">
              {recordType}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-500">Record Identifier</span>
            <span className="font-bold text-studio-navy truncate max-w-[220px]">{recordName}</span>
          </div>
          {detailsLoading && (
            <div className="flex items-center gap-2 border-t border-slate-200/80 pt-2 text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-500" />
              <span>Checking associated records…</span>
            </div>
          )}
          {!detailsLoading && details && details.length > 0 && (
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-slate-200/80 pt-2">
              {details.map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-1.5">
                  <span className="text-slate-500 truncate">{item.label}</span>
                  <span className="font-semibold text-studio-navy shrink-0">{item.value}</span>
                </div>
              ))}
            </div>
          )}
          {consequences && (
            <div className="border-t border-slate-200/80 pt-2 text-slate-600">
              <span className="font-semibold text-slate-700">Impact: </span>
              {Array.isArray(consequences) ? (
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {consequences.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              ) : (
                consequences
              )}
            </div>
          )}
        </div>

        {requireReason && (
          <div>
            <label
              htmlFor="delete-reason-input"
              className="block text-xs font-semibold text-slate-700"
            >
              {reasonLabel} *
            </label>
            <textarea
              id="delete-reason-input"
              rows={2}
              required
              minLength={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
              className="studio-input mt-1 text-xs"
            />
          </div>
        )}

        {requireTypedDelete && (
          <div>
            <label
              htmlFor="confirm-typed-delete"
              className="block text-xs font-semibold text-slate-700"
            >
              Type <span className="font-mono font-bold text-rose-700">DELETE</span> to confirm *
            </label>
            <input
              id="confirm-typed-delete"
              type="text"
              autoComplete="off"
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              placeholder="DELETE"
              className="studio-input mt-1 font-mono text-xs uppercase"
            />
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="studio-btn-outline text-xs"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canConfirm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            {busy ? 'Processing…' : confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
