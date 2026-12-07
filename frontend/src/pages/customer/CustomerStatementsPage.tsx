import { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Loader2 } from 'lucide-react';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { notifyNavigationLoadError } from '../../services/api';
import { downloadDocumentPdf, fetchMyStatements } from '../../services/billing.service';
import type { BookingStatement } from '../../types';

export default function CustomerStatementsPage() {
  const [statements, setStatements] = useState<BookingStatement[]>([]);
  const [loading, setLoading] = useState(true);

  const loadStatements = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMyStatements({ pageSize: 50 });
      setStatements(res.items);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load booking statements.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatements();
  }, [loadStatements]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Financial Documents"
          title="My Booking Statements"
          subtitle="Download official studio statements summarizing your photography schedule, deposit requirement, and payment balance."
        />

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading statements…
          </div>
        ) : statements.length === 0 ? (
          <EmptyState
            icon={FileSpreadsheet}
            title="No statements issued yet"
            description="Booking statements issued by the studio administrator will appear here with downloadable PDFs."
          />
        ) : (
          <div className="space-y-4">
            {statements.map((st) => (
              <div
                key={st.id}
                className="studio-card flex flex-wrap items-center justify-between gap-4 p-5"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <h3 className="font-serif text-lg font-bold text-studio-navy">
                      {st.statementNumber}
                    </h3>
                    <StatusBadge status={st.status} />
                  </div>
                  <p className="text-xs text-slate-600">
                    Booking: <strong>{st.booking?.bookingNumber}</strong> ·{' '}
                    {st.booking?.service?.name}
                    {st.booking?.package ? ` (${st.booking.package.name})` : ''}
                  </p>
                  <p className="text-xs text-slate-500">
                    Issued {new Date(st.issuedAt).toLocaleDateString()} · Total:{' '}
                    <strong>
                      {st.currencyCode} {st.agreedAmount}
                    </strong>{' '}
                    · Paid: {st.currencyCode} {st.paidAmount} · Balance Due: {st.currencyCode}{' '}
                    {st.remainingBalance}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    void downloadDocumentPdf('statement', st.id, `${st.statementNumber}.pdf`)
                  }
                  className="studio-btn-gold text-xs"
                >
                  <Download className="h-4 w-4" />
                  Download Statement PDF
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
