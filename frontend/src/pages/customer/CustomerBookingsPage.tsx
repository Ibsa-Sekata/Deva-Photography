import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Loader2,
  Plus,
  Receipt,
  Send,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { clearApiReadCache, getApiErrorMessage } from '../../services/api';
import { downloadDocumentPdf } from '../../services/billing.service';
import {
  cancelMyBooking,
  fetchMyBookingDetail,
  fetchMyBookings,
  respondToBookingProposal,
  respondToContract,
  respondToQuotation,
  submitMyBooking,
} from '../../services/booking.service';
import { fetchPublicLandingData } from '../../services/dashboard.service';
import type { BookingSummary, Quotation } from '../../types';

function formatAmount(value: string | number, currencyCode: string): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return `${currencyCode} ${value}`;
  }
  return `${currencyCode} ${numeric.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function isQuotationExpired(q: Quotation): boolean {
  if (q.status === 'EXPIRED') return true;
  if (q.status === 'SENT' && q.validUntil) {
    const expiry = new Date(q.validUntil).getTime();
    const todayUtc = new Date();
    todayUtc.setUTCHours(0, 0, 0, 0);
    return Number.isFinite(expiry) && expiry < todayUtc.getTime();
  }
  return false;
}

export default function CustomerBookingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [depositPercentage, setDepositPercentage] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<BookingSummary | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [acting, setActing] = useState(false);
  const [highlightedQuotationId, setHighlightedQuotationId] = useState<string | null>(() =>
    searchParams.get('quotationId'),
  );
  const [confirmQuoteAction, setConfirmQuoteAction] = useState<{
    quotationId: string;
    quotationNumber: string;
    decision: 'ACCEPT' | 'REJECT';
  } | null>(null);
  const [confirmContractAction, setConfirmContractAction] = useState<{
    contractId: string;
    contractNumber: string;
    decision: 'ACCEPT' | 'DECLINE';
  } | null>(null);
  const autoOpenedDeepLinkRef = useRef<string | null>(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const [bookingsRes, landingRes] = await Promise.allSettled([
        fetchMyBookings({ pageSize: 50 }),
        fetchPublicLandingData(),
      ]);

      if (bookingsRes.status === 'fulfilled') {
        setBookings(bookingsRes.value.items);
      } else {
        throw bookingsRes.reason;
      }

      if (landingRes.status === 'fulfilled') {
        const pct = Number(landingRes.value.studio?.depositPercentage);
        setDepositPercentage(Number.isFinite(pct) && pct > 0 ? pct : null);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load your bookings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const openDetail = useCallback(async (id: string, focusQuotationId?: string | null) => {
    setDetailLoading(true);
    setConfirmQuoteAction(null);
    setConfirmContractAction(null);
    if (focusQuotationId !== undefined) {
      setHighlightedQuotationId(focusQuotationId);
    }
    try {
      const detail = await fetchMyBookingDetail(id);
      setSelected(detail);
      return detail;
    } catch (err) {
      toast.error(getApiErrorMessage(err));
      return null;
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const bookingIdParam = searchParams.get('bookingId');
    const quotationIdParam = searchParams.get('quotationId');
    if (loading || !bookingIdParam) return;

    const deepLinkKey = `${bookingIdParam}:${quotationIdParam ?? ''}`;
    if (autoOpenedDeepLinkRef.current === deepLinkKey) return;
    autoOpenedDeepLinkRef.current = deepLinkKey;

    if (bookings.some((b) => b.id === bookingIdParam)) {
      void openDetail(bookingIdParam, quotationIdParam);
    }
  }, [bookings, loading, openDetail, searchParams]);

  const handleCloseModal = () => {
    setSelected(null);
    setConfirmQuoteAction(null);
    setConfirmContractAction(null);
    if (searchParams.has('bookingId') || searchParams.has('quotationId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('bookingId');
      next.delete('quotationId');
      setSearchParams(next, { replace: true });
    }
  };

  const handleQuoteDecision = async (quotationId: string, decision: 'ACCEPT' | 'REJECT') => {
    if (!selected) return;
    setActing(true);
    try {
      await respondToQuotation(quotationId, decision);
      clearApiReadCache();
      setConfirmQuoteAction(null);
      const updated = await openDetail(selected.id, quotationId);
      await loadBookings();

      if (decision === 'ACCEPT') {
        const hasIssuedInvoice = (updated?.invoices ?? []).some((inv) => inv.status !== 'VOID');
        const needsContract =
          updated?.contract &&
          updated.contract.status !== 'DRAFT' &&
          updated.contract.status !== 'ACCEPTED';
        if (hasIssuedInvoice) {
          toast.success('Quotation accepted and invoice generated.');
        } else if (needsContract) {
          toast.success('Quotation accepted. Please accept the contract below to generate your invoice.');
        } else {
          toast.success('Quotation accepted.');
        }
      } else {
        toast.success('Quotation rejected.');
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActing(false);
    }
  };

  const handleContractDecision = async (contractId: string, decision: 'ACCEPT' | 'DECLINE') => {
    if (!selected) return;
    setActing(true);
    try {
      await respondToContract(contractId, decision);
      clearApiReadCache();
      setConfirmContractAction(null);
      const updated = await openDetail(selected.id);
      await loadBookings();

      if (decision === 'ACCEPT') {
        const hasIssuedInvoice = (updated?.invoices ?? []).some((inv) => inv.status !== 'VOID');
        toast.success(
          hasIssuedInvoice
            ? 'Contract accepted and invoice generated.'
            : 'Contract accepted.',
        );
      } else {
        toast.success('Contract declined.');
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActing(false);
    }
  };

  const handleProposalResponse = async (bookingId: string, decision: 'ACCEPT' | 'DECLINE') => {
    setActing(true);
    try {
      await respondToBookingProposal(bookingId, { decision });
      clearApiReadCache();
      await openDetail(bookingId);
      await loadBookings();
      toast.success(
        decision === 'ACCEPT'
          ? 'Proposed studio date accepted!'
          : 'Proposed date declined; studio will follow up.'
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActing(false);
    }
  };

  const handleCancel = async (id: string) => {
    setActing(true);
    try {
      await cancelMyBooking(id, 'Cancelled by customer.');
      clearApiReadCache();
      toast.success('Booking cancelled.');
      handleCloseModal();
      await loadBookings();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActing(false);
    }
  };

  const handleSubmitDraft = async (id: string) => {
    setActing(true);
    try {
      await submitMyBooking(id);
      clearApiReadCache();
      toast.success('Booking submitted for Admin review.');
      await openDetail(id);
      await loadBookings();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActing(false);
    }
  };

  const customerQuotations = useMemo(() => {
    const items = bookings.flatMap((b) =>
      (b.quotations ?? [])
        .filter((q) => q.status !== 'DRAFT')
        .map((q) => ({ booking: b, quotation: q })),
    );
    return items.sort((a, b) => {
      const aActionable = a.quotation.status === 'SENT' && !isQuotationExpired(a.quotation) ? 0 : 1;
      const bActionable = b.quotation.status === 'SENT' && !isQuotationExpired(b.quotation) ? 0 : 1;
      if (aActionable !== bActionable) return aActionable - bActionable;
      return new Date(b.quotation.createdAt).getTime() - new Date(a.quotation.createdAt).getTime();
    });
  }, [bookings]);

  const activeInvoices = (selected?.invoices ?? []).filter((inv) => inv.status !== 'VOID');

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Self-Service"
          title="My Bookings, Quotations & Contracts"
          subtitle="Track booking approvals, review custom quotations, accept agreements, and proceed to invoicing."
          actions={
            <Link to="/customer/services" className="studio-btn-gold">
              <Plus className="h-4 w-4" />
              New Booking Request
            </Link>
          }
        />

        {!loading && customerQuotations.length > 0 && (
          <section className="studio-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-700">
                  Custom Quotations
                </p>
                <h2 className="font-serif text-lg font-bold text-studio-navy">
                  Your Quotations ({customerQuotations.length})
                </h2>
              </div>
              <Link to="/customer/invoices" className="studio-btn-outline px-3 py-1.5 text-xs">
                <Receipt className="h-3.5 w-3.5" />
                My Invoices
              </Link>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {customerQuotations.map(({ booking, quotation }) => {
                const expired = isQuotationExpired(quotation);
                const actionable = quotation.status === 'SENT' && !expired;
                const activeInvoice = (booking.invoices ?? []).find((inv) => inv.status !== 'VOID');
                return (
                  <div
                    key={quotation.id}
                    className={`rounded-xl border p-4 space-y-3 transition-colors ${
                      actionable
                        ? 'border-amber-200 bg-amber-50/40'
                        : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-bold text-studio-navy">
                          {quotation.quotationNumber}{' '}
                          <span className="text-xs font-medium text-slate-500">
                            (v{quotation.versionNumber})
                          </span>
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {booking.bookingNumber} · {booking.service?.name ?? 'Custom Request'}
                        </p>
                      </div>
                      <StatusBadge status={expired ? 'EXPIRED' : quotation.status} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span className="font-semibold text-studio-navy">
                        Total: {formatAmount(quotation.totalAmount, quotation.currencyCode)}
                      </span>
                      {quotation.validUntil && (
                        <span>
                          Valid until {new Date(quotation.validUntil).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5">
                      {activeInvoice ? (
                        <Link
                          to="/customer/invoices"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          View Invoice ({activeInvoice.invoiceNumber})
                        </Link>
                      ) : (
                        <span className="text-[11px] text-slate-500">
                          {actionable
                            ? 'Ready for your review and acceptance'
                            : expired
                              ? 'Quotation validity expired'
                              : quotation.status === 'ACCEPTED'
                                ? 'Quotation accepted'
                                : 'Quotation declined'}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => openDetail(booking.id, quotation.id)}
                        className={
                          actionable
                            ? 'studio-btn-gold px-3 py-1.5 text-xs'
                            : 'studio-btn-outline px-3 py-1.5 text-xs'
                        }
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {actionable ? 'Review Quotation' : 'View Details'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading your bookings…
          </div>
        ) : bookings.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="You have no bookings yet"
            description="Browse our photography services and packages to submit your first booking request."
            action={
              <Link to="/customer/services" className="studio-btn-gold">
                <Plus className="h-4 w-4" />
                Browse Services
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {bookings.map((b) => {
              const visibleQuotations = (b.quotations ?? []).filter((q) => q.status !== 'DRAFT');
              const latestQuotation = visibleQuotations[0] ?? null;
              const activeBookingInvoice = (b.invoices ?? []).find((inv) => inv.status !== 'VOID');

              return (
                <div key={b.id} className="studio-card p-6 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-studio-navy">{b.bookingNumber}</p>
                      <p className="text-sm text-slate-600">
                        {b.service?.name}{' '}
                        {b.package ? `· ${b.package.name}` : '· Custom Request'}
                      </p>
                    </div>
                    <StatusBadge status={b.status} />
                  </div>

                  <div className="text-xs text-slate-500 space-y-1">
                    <p>Requested Date: {new Date(b.requestedDate).toLocaleDateString()}</p>
                    {b.location && <p>Location: {b.location}</p>}
                    {latestQuotation && (
                      <p className="text-slate-700 font-medium">
                        Quotation: {latestQuotation.quotationNumber} (
                        {isQuotationExpired(latestQuotation) ? 'EXPIRED' : latestQuotation.status}) ·{' '}
                        {formatAmount(latestQuotation.totalAmount, latestQuotation.currencyCode)}
                      </p>
                    )}
                    {b.rejectionReason && (
                      <p className="text-rose-700 font-medium">Reason: {b.rejectionReason}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                    {activeBookingInvoice && (
                      <Link
                        to="/customer/invoices"
                        className="studio-btn-outline px-3 py-1.5 text-xs"
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        View Invoice
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => openDetail(b.id, latestQuotation?.id ?? null)}
                      className="studio-btn-outline px-3 py-1.5 text-xs"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Details, Quotes &amp; Contract
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(selected) || detailLoading}
        onClose={handleCloseModal}
        title={selected ? `Booking ${selected.bookingNumber}` : 'Loading booking…'}
        maxWidthClass="max-w-2xl"
      >
        {detailLoading || !selected ? (
          <div className="flex items-center justify-center py-10 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading…
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 p-4">
              <div>
                <p className="text-sm font-bold text-studio-navy">{selected.service?.name}</p>
                <p className="text-xs text-slate-500">
                  {selected.package?.name ?? 'Custom Request'} ·{' '}
                  {new Date(selected.requestedDate).toLocaleDateString()}
                </p>
              </div>
              <StatusBadge status={selected.status} />
            </div>

            {(selected.status === 'DRAFT' || selected.status === 'CHANGES_REQUESTED') && (
              <button
                type="button"
                disabled={acting}
                onClick={() => handleSubmitDraft(selected.id)}
                className="studio-btn-gold text-xs"
              >
                <Send className="h-4 w-4" />
                Submit for Admin Approval
              </button>
            )}

            {selected.proposedDate && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2.5 text-xs">
                <p className="font-bold text-amber-900">
                  Alternative Appointment Date Proposed by Studio
                </p>
                <p className="text-amber-800">
                  New proposed schedule:{' '}
                  <strong>{new Date(selected.proposedDate).toLocaleDateString()}</strong>
                  {selected.proposedStartTime
                    ? ` at ${new Date(selected.proposedStartTime).toISOString().slice(11, 16)}`
                    : ''}
                </p>
                {selected.proposalNotes && (
                  <p className="text-amber-800 italic">Note: {selected.proposalNotes}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => void handleProposalResponse(selected.id, 'ACCEPT')}
                    className="studio-btn-gold text-xs"
                  >
                    Accept Proposed Date
                  </button>
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => void handleProposalResponse(selected.id, 'DECLINE')}
                    className="studio-btn-outline text-xs"
                  >
                    Decline Proposal
                  </button>
                </div>
              </div>
            )}

            {/* Quotations */}
            {selected.quotations && selected.quotations.filter((q) => q.status !== 'DRAFT').length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Custom Quotations
                </p>
                {selected.quotations
                  .filter((q) => q.status !== 'DRAFT')
                  .map((q) => {
                    const expired = isQuotationExpired(q);
                    const isHighlighted = q.id === highlightedQuotationId;
                    const requiredDepositAmount =
                      depositPercentage !== null
                        ? (Number(q.totalAmount) * depositPercentage) / 100
                        : null;
                    const hasVisibleContract =
                      selected.contract && selected.contract.status !== 'DRAFT';
                    const contractRequiresAcceptance =
                      hasVisibleContract && selected.contract?.status !== 'ACCEPTED';
                    const isConfirmingThisQuote = confirmQuoteAction?.quotationId === q.id;

                    return (
                      <div
                        key={q.id}
                        className={`rounded-xl border p-4 space-y-3 text-sm ${
                          isHighlighted
                            ? 'border-brand-400 bg-brand-50/20 ring-1 ring-brand-300/60'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-studio-navy">
                              {q.quotationNumber} (v{q.versionNumber})
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Booking: {selected.bookingNumber} · Service:{' '}
                              {selected.service?.name ?? 'Custom Request'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void downloadDocumentPdf(
                                  'quotation',
                                  q.id,
                                  `${q.quotationNumber}.pdf`
                                )
                              }
                              className="studio-btn-outline px-2.5 py-1 text-[11px]"
                            >
                              <Download className="h-3 w-3" />
                              PDF
                            </button>
                            <StatusBadge status={expired ? 'EXPIRED' : q.status} />
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                          <span>Issued: {new Date(q.createdAt).toLocaleDateString()}</span>
                          <span>
                            Valid Until:{' '}
                            {q.validUntil
                              ? new Date(q.validUntil).toLocaleDateString()
                              : 'No fixed expiry'}
                          </span>
                          {q.respondedAt && (
                            <span>Responded: {new Date(q.respondedAt).toLocaleString()}</span>
                          )}
                        </div>

                        <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 space-y-1.5">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            Included Services &amp; Deliverables
                          </p>
                          <ul className="space-y-1.5 text-xs text-slate-700">
                            {q.items.map((it) => (
                              <li key={it.id} className="flex items-start justify-between gap-3">
                                <span>
                                  {it.description} × {it.quantity}{' '}
                                  <span className="text-slate-400">
                                    ({formatAmount(it.unitPrice, q.currencyCode)} each)
                                  </span>
                                </span>
                                <span className="font-medium text-studio-navy whitespace-nowrap">
                                  {formatAmount(it.lineTotal, q.currencyCode)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="rounded-lg border border-slate-200/80 bg-white p-3 space-y-1 text-xs">
                          <div className="flex justify-between text-slate-600">
                            <span>Subtotal</span>
                            <span>{formatAmount(q.subtotal, q.currencyCode)}</span>
                          </div>
                          {Number(q.discountAmount) > 0 && (
                            <div className="flex justify-between text-emerald-700">
                              <span>Discount</span>
                              <span>−{formatAmount(q.discountAmount, q.currencyCode)}</span>
                            </div>
                          )}
                          {Number(q.taxAmount) > 0 && (
                            <div className="flex justify-between text-slate-600">
                              <span>Tax</span>
                              <span>{formatAmount(q.taxAmount, q.currencyCode)}</span>
                            </div>
                          )}
                          <div className="flex justify-between border-t border-slate-100 pt-1.5 text-sm font-bold text-brand-700">
                            <span>Proposed Total</span>
                            <span>{formatAmount(q.totalAmount, q.currencyCode)}</span>
                          </div>
                          {requiredDepositAmount !== null && Number.isFinite(requiredDepositAmount) && (
                            <div className="flex justify-between pt-1 text-slate-600">
                              <span>Deposit Requirement ({depositPercentage}%)</span>
                              <span className="font-semibold text-studio-navy">
                                {formatAmount(requiredDepositAmount, q.currencyCode)}
                              </span>
                            </div>
                          )}
                        </div>

                        {q.terms && (
                          <div className="rounded-lg border border-slate-200/70 bg-slate-50 p-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                              Quotation Notes &amp; Terms
                            </p>
                            <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700">
                              {q.terms}
                            </p>
                          </div>
                        )}

                        {hasVisibleContract && (
                          <div
                            className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                              selected.contract?.status === 'ACCEPTED'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-amber-200 bg-amber-50 text-amber-800'
                            }`}
                          >
                            <FileCheck2 className="h-4 w-4 shrink-0 mt-0.5" />
                            <span>
                              {selected.contract?.status === 'ACCEPTED'
                                ? `Associated contract (${selected.contract.contractNumber}) has been accepted.`
                                : selected.contract?.status === 'DECLINED'
                                  ? `Associated contract (${selected.contract.contractNumber}) was declined.`
                                  : `Associated contract (${selected.contract?.contractNumber}) must also be reviewed and accepted below before invoicing can be completed.`}
                            </span>
                          </div>
                        )}

                        {q.status === 'SENT' && expired && (
                          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                            <span>
                              This quotation expired on{' '}
                              {q.validUntil
                                ? new Date(q.validUntil).toLocaleDateString()
                                : 'its validity date'}
                              . Acceptance and rejection actions are closed—please contact the studio for an updated quotation.
                            </span>
                          </div>
                        )}

                        {q.status === 'SENT' && !expired && !isConfirmingThisQuote && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              disabled={acting}
                              onClick={() =>
                                setConfirmQuoteAction({
                                  quotationId: q.id,
                                  quotationNumber: q.quotationNumber,
                                  decision: 'ACCEPT',
                                })
                              }
                              className="studio-btn-gold text-xs"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              Accept Quotation
                            </button>
                            <button
                              type="button"
                              disabled={acting}
                              onClick={() =>
                                setConfirmQuoteAction({
                                  quotationId: q.id,
                                  quotationNumber: q.quotationNumber,
                                  decision: 'REJECT',
                                })
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              <XCircle className="h-4 w-4" />
                              Reject Quotation
                            </button>
                          </div>
                        )}

                        {q.status === 'SENT' && !expired && isConfirmingThisQuote && (
                          <div className="rounded-xl border border-brand-200 bg-brand-50/40 p-3 space-y-2.5 text-xs">
                            <p className="font-semibold text-studio-navy">
                              {confirmQuoteAction.decision === 'ACCEPT'
                                ? `Confirm accepting ${confirmQuoteAction.quotationNumber}?`
                                : `Confirm rejecting ${confirmQuoteAction.quotationNumber}?`}
                            </p>
                            <p className="text-slate-600">
                              {confirmQuoteAction.decision === 'ACCEPT'
                                ? contractRequiresAcceptance
                                  ? 'Your quotation acceptance will be recorded immediately. You will also need to accept the contract below to generate your invoice.'
                                  : 'Your quotation acceptance will be recorded and your invoice will be issued immediately.'
                                : 'Rejecting this quotation declines the proposed pricing and prevents invoicing unless the studio issues a revised quotation.'}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={acting}
                                onClick={() =>
                                  handleQuoteDecision(q.id, confirmQuoteAction.decision)
                                }
                                className={
                                  confirmQuoteAction.decision === 'ACCEPT'
                                    ? 'studio-btn-gold px-3 py-1.5 text-xs'
                                    : 'inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50'
                                }
                              >
                                {acting ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : confirmQuoteAction.decision === 'ACCEPT' ? (
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                ) : (
                                  <XCircle className="h-3.5 w-3.5" />
                                )}
                                {confirmQuoteAction.decision === 'ACCEPT'
                                  ? 'Confirm Acceptance'
                                  : 'Confirm Rejection'}
                              </button>
                              <button
                                type="button"
                                disabled={acting}
                                onClick={() => setConfirmQuoteAction(null)}
                                className="studio-btn-outline px-3 py-1.5 text-xs"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}

            {/* Contract */}
            {selected.contract && selected.contract.status !== 'DRAFT' && (
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-studio-navy">
                    <FileText className="h-4 w-4 text-brand-500" />
                    Contract {selected.contract.contractNumber}
                  </span>
                  <StatusBadge status={selected.contract.status} />
                </div>
                <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700 bg-slate-50 rounded-lg p-3">
                  {selected.contract.contractText}
                </p>
                {selected.contract.acceptedByCustomerAt && (
                  <p className="text-xs text-emerald-700 font-medium">
                    Accepted on {new Date(selected.contract.acceptedByCustomerAt).toLocaleString()}
                  </p>
                )}
                {selected.contract.status === 'SENT' &&
                  confirmContractAction?.contractId !== selected.contract.id && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() =>
                          setConfirmContractAction({
                            contractId: selected.contract!.id,
                            contractNumber: selected.contract!.contractNumber,
                            decision: 'ACCEPT',
                          })
                        }
                        className="studio-btn-gold text-xs"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Accept Contract
                      </button>
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() =>
                          setConfirmContractAction({
                            contractId: selected.contract!.id,
                            contractNumber: selected.contract!.contractNumber,
                            decision: 'DECLINE',
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <XCircle className="h-4 w-4" />
                        Decline
                      </button>
                    </div>
                  )}

                {selected.contract.status === 'SENT' &&
                  confirmContractAction?.contractId === selected.contract.id && (
                    <div className="rounded-xl border border-brand-200 bg-brand-50/40 p-3 space-y-2.5 text-xs">
                      <p className="font-semibold text-studio-navy">
                        {confirmContractAction.decision === 'ACCEPT'
                          ? `Confirm accepting contract ${confirmContractAction.contractNumber}?`
                          : `Confirm declining contract ${confirmContractAction.contractNumber}?`}
                      </p>
                      <p className="text-slate-600">
                        {confirmContractAction.decision === 'ACCEPT'
                          ? 'Once both the quotation and contract are accepted, your invoice will be ready immediately.'
                          : 'Declining the contract stops invoicing until the studio issues a revised agreement.'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={acting}
                          onClick={() =>
                            handleContractDecision(
                              selected.contract!.id,
                              confirmContractAction.decision,
                            )
                          }
                          className={
                            confirmContractAction.decision === 'ACCEPT'
                              ? 'studio-btn-gold px-3 py-1.5 text-xs'
                              : 'inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50'
                          }
                        >
                          {acting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : confirmContractAction.decision === 'ACCEPT' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" />
                          )}
                          {confirmContractAction.decision === 'ACCEPT'
                            ? 'Confirm Acceptance'
                            : 'Confirm Decline'}
                        </button>
                        <button
                          type="button"
                          disabled={acting}
                          onClick={() => setConfirmContractAction(null)}
                          className="studio-btn-outline px-3 py-1.5 text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
              </div>
            )}

            {/* Issued Statements */}
            {selected.statements && selected.statements.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Booking Statements
                </p>
                {selected.statements.map((st) => (
                  <div
                    key={st.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs border border-slate-200"
                  >
                    <span>
                      <strong>{st.statementNumber}</strong> · Total{' '}
                      {formatAmount(st.agreedAmount, st.currencyCode)} · Due{' '}
                      {formatAmount(st.remainingBalance, st.currencyCode)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadDocumentPdf('statement', st.id, `${st.statementNumber}.pdf`)
                      }
                      className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Statement PDF
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* External Photo Delivery Status */}
            {selected.externalDelivery && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/60 p-4 text-xs">
                <div>
                  <p className="font-bold text-studio-navy">External Photo Delivery</p>
                  <p className="text-slate-600">
                    Channel: {selected.externalDelivery.channel}
                    {selected.externalDelivery.deliveredAt
                      ? ` · Sent ${new Date(selected.externalDelivery.deliveredAt).toLocaleDateString()}`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={selected.externalDelivery.status} />
                  <Link
                    to="/customer/deliveries"
                    className="font-semibold text-sky-700 hover:underline"
                  >
                    Manage Delivery →
                  </Link>
                </div>
              </div>
            )}

            {/* Issued Invoices */}
            {activeInvoices.length > 0 && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Issued Invoice{activeInvoices.length > 1 ? 's' : ''}
                  </p>
                  <Link
                    to="/customer/invoices"
                    className="studio-btn-gold px-3 py-1.5 text-xs"
                  >
                    View Invoice
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <div className="space-y-2">
                  {activeInvoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200/70 bg-white px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-studio-navy">{inv.invoiceNumber}</p>
                        <p className="text-slate-500">
                          Total: {formatAmount(inv.totalAmount, inv.currencyCode)} · Balance Due:{' '}
                          <span className="font-semibold text-studio-navy">
                            {formatAmount(inv.balanceDue, inv.currencyCode)}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void downloadDocumentPdf(
                              'invoice',
                              inv.id,
                              `${inv.invoiceNumber}.pdf`
                            )
                          }
                          className="studio-btn-outline px-2.5 py-1 text-[11px]"
                        >
                          <Download className="h-3 w-3" />
                          PDF
                        </button>
                        <StatusBadge status={inv.status} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {[
              'DRAFT',
              'PENDING_APPROVAL',
              'CHANGES_REQUESTED',
              'QUOTATION_SENT',
              'AWAITING_PAYMENT',
            ].includes(selected.status) && (
              <div className="flex justify-end border-t border-slate-100 pt-3">
                <button
                  type="button"
                  disabled={acting}
                  onClick={() => handleCancel(selected.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <XCircle className="h-4 w-4" />
                  Cancel Booking
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
