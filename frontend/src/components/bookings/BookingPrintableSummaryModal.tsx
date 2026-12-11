import { Download, Printer } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import Modal from '../common/Modal';
import StatusBadge from '../common/StatusBadge';
import { getApiErrorMessage } from '../../services/api';
import { downloadDocumentPdf } from '../../services/billing.service';
import type { BookingSummary, PaymentSummary } from '../../types';

interface BookingPrintableSummaryModalProps {
  booking: BookingSummary | null;
  open: boolean;
  onClose: () => void;
}

function fmtMoney(val: string | number | null | undefined, currencyCode = 'ETB') {
  if (val === null || val === undefined || val === '') return 'Not set';
  const num = Number(val);
  if (!Number.isFinite(num)) return String(val);
  return `${currencyCode} ${num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function BookingPrintableSummaryModal({
  booking,
  open,
  onClose,
}: BookingPrintableSummaryModalProps) {
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  if (!booking) return null;

  const finance = booking.financeSummary;
  const currency = finance?.currencyCode ?? 'ETB';
  const payments: PaymentSummary[] = (booking.invoices ?? []).flatMap(
    (inv) => inv.payments ?? []
  );

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      await downloadDocumentPdf(
        'booking_summary',
        booking.id,
        `Booking-Summary-${booking.bookingNumber}.pdf`
      );
      toast.success('Booking Summary PDF downloaded.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Printable Booking Summary — ${booking.bookingNumber}`}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-5 text-sm text-slate-800">
        {/* Toolbar (hidden when printing via browser) */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-b border-slate-200 pb-3 print:hidden">
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={() => void handleDownloadPdf()}
            className="studio-btn-outline text-xs"
          >
            <Download className="h-4 w-4" />
            {downloadingPdf ? 'Generating PDF…' : 'Download PDF'}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="studio-btn-gold text-xs"
          >
            <Printer className="h-4 w-4" />
            Print Summary
          </button>
        </div>

        {/* Printable Document Sheet */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 print:border-0 print:p-0">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-700">
                Deva Photography Studio
              </p>
              <h2 className="font-serif text-2xl font-bold text-studio-navy">
                Booking Summary
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Reference: <strong className="text-studio-navy">{booking.bookingNumber}</strong> ·
                Printed {new Date().toLocaleDateString()}
              </p>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <StatusBadge status={booking.status} />
              {finance && <StatusBadge status={finance.paymentStatus} />}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 text-xs">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Customer Information
              </p>
              <p className="font-bold text-studio-navy text-sm">
                {booking.customer?.user?.fullName ?? 'Customer'}
              </p>
              <p className="text-slate-600">
                Phone: {booking.customer?.user?.phone || 'Not provided'}
              </p>
              {booking.customer?.telegramUsername && (
                <p className="text-slate-600">Telegram: @{booking.customer.telegramUsername}</p>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Session Details
              </p>
              <p className="font-bold text-studio-navy text-sm">
                {booking.service?.name ?? 'Photography Service'}
              </p>
              <p className="text-slate-600">
                Date: {new Date(booking.requestedDate).toLocaleDateString()}
                {booking.requestedStartTime
                  ? ` at ${new Date(booking.requestedStartTime).toISOString().slice(11, 16)}`
                  : ''}
              </p>
              {booking.location && <p className="text-slate-600">Location: {booking.location}</p>}
            </div>
          </div>

          {/* Pricing & Payment Summary */}
          <div className="rounded-lg border border-slate-200 p-4 space-y-2 text-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Agreed Price &amp; Payment Summary
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div>
                <p className="text-slate-500">Agreed Price</p>
                <p className="font-bold text-studio-navy text-sm">
                  {fmtMoney(finance?.totalPrice, currency)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">
                  Deposit ({finance ? Number(finance.depositPercentage) : 30}%)
                </p>
                <p className="font-semibold text-studio-navy text-sm">
                  {fmtMoney(finance?.depositRequired, currency)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Total Paid (Approved)</p>
                <p className="font-bold text-emerald-700 text-sm">
                  {fmtMoney(finance?.totalPaid ?? '0.00', currency)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Remaining Balance</p>
                <p className="font-bold text-studio-navy text-sm">
                  {fmtMoney(finance?.remainingBalance, currency)}
                </p>
              </div>
            </div>
          </div>

          {/* Booking Terms */}
          {booking.contract && (
            <div className="rounded-lg border border-slate-200 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Booking Terms &amp; Conditions
                </p>
                <span className="font-semibold text-studio-navy">{booking.contract.status}</span>
              </div>
              <p className="whitespace-pre-line text-slate-700 leading-relaxed">
                {booking.contract.contractText}
              </p>
              {booking.contract.acceptedByCustomerAt && (
                <p className="font-medium text-emerald-700">
                  Confirmed by customer on{' '}
                  {new Date(booking.contract.acceptedByCustomerAt).toLocaleString()}
                </p>
              )}
            </div>
          )}

          {/* Payment History */}
          <div className="space-y-2 text-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Payment History
            </p>
            {payments.length === 0 ? (
              <p className="text-slate-500 italic">No payment submissions recorded yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left">
                  <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Bank &amp; Reference</th>
                      <th className="px-3 py-2">Amount</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2 text-slate-600">
                          {new Date(p.transferDate).toLocaleDateString()}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          {p.bankName} · <span className="font-mono">{p.transactionReference}</span>
                        </td>
                        <td className="px-3 py-2 font-semibold text-studio-navy">
                          {fmtMoney(p.amount, p.currencyCode)}
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge status={p.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
