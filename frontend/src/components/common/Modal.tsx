import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  compact?: boolean;
  children: React.ReactNode;
}

export default function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  compact = false,
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-studio-navy/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className={`relative z-10 w-full ${maxWidthClass} max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl`}
      >
        <div
          className={`sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-100 bg-white ${
            compact ? 'px-4 py-3' : 'px-6 py-4'
          }`}
        >
          <div>
            <h2
              className={`font-serif font-bold text-studio-navy ${
                compact ? 'text-[18px] leading-snug' : 'text-lg'
              }`}
            >
              {title}
            </h2>
            {subtitle && (
              <p className={`mt-0.5 text-slate-500 ${compact ? 'text-[11px]' : 'text-xs'}`}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
          </button>
        </div>
        <div className={compact ? 'p-4' : 'p-6'}>{children}</div>
      </div>
    </div>
  );
}
