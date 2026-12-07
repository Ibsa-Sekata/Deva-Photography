import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CreditCard, Loader2 } from 'lucide-react';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import DashboardLayout from '../../layouts/DashboardLayout';
import { notifyNavigationLoadError } from '../../services/api';
import { fetchMyPayments } from '../../services/billing.service';
import type { PaymentSummary } from '../../types';

export default function CustomerPaymentsPage() {
  const [payments, setPayments] = useState<PaymentSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMyPayments({ pageSize: 50 });
      setPayments(res.items);
    } catch (err) {
      notifyNavigationLoadError(err, 'Failed to load payment history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Bank Transfers"
          title="My Payments & Verification Status"
          subtitle="Track every manual bank-transfer receipt submission and Admin verification decision."
          actions={
            <Link to="/customer/invoices" className="studio-btn-gold text-xs">
              Pay an Open Invoice
              <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading your payment submissions…
          </div>
        ) : payments.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title="No payment claims submitted yet"
            description="Visit My Invoices to view bank account instructions and upload your bank transfer receipt."
          />
        ) : (
          <div className="studio-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Invoice / Booking</th>
                    <th className="px-5 py-3.5">Bank &amp; Reference</th>
                    <th className="px-5 py-3.5">Amount</th>
                    <th className="px-5 py-3.5">Transfer Date</th>
                    <th className="px-5 py-3.5">Verification Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-studio-navy">
                          {p.invoice?.invoiceNumber ?? `Invoice #${p.invoiceId}`}
                        </p>
                        {p.invoice?.booking && (
                          <p className="text-xs text-slate-500">
                            {p.invoice.booking.bookingNumber} · {p.invoice.booking.service?.name}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-slate-800">{p.bankName}</p>
                        <p className="font-mono text-xs text-slate-500">
                          Ref: {p.transactionReference}
                        </p>
                      </td>
                      <td className="px-5 py-4 font-bold text-studio-navy">
                        {p.currencyCode} {p.amount}
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-600">
                        {new Date(p.transferDate).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-4 space-y-1">
                        <StatusBadge status={p.status} />
                        {p.rejectionReason && (
                          <p className="text-xs text-rose-600">{p.rejectionReason}</p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
