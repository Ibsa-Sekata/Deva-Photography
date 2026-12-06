import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  History,
  Loader2,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage, notifyNavigationLoadError } from '../../services/api';
import {
  fetchAdminAuditLogDetail,
  fetchAdminAuditLogs,
} from '../../services/auditLog.service';
import type { AuditLogActor, AuditLogItem } from '../../types';

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [entityTypes, setEntityTypes] = useState<string[]>([]);
  const [users, setUsers] = useState<AuditLogActor[]>([]);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  const [entityTypeFilter, setEntityTypeFilter] = useState('');
  const [userIdFilter, setUserIdFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selected, setSelected] = useState<AuditLogItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadLogs = useCallback(async () => {
    if (fromDate && toDate && fromDate > toDate) {
      setErrorMsg('From Date must be on or before To Date.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminAuditLogs({
        ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
        ...(actionFilter && { action: actionFilter }),
        ...(entityTypeFilter && { entityType: entityTypeFilter }),
        ...(userIdFilter && { userId: userIdFilter }),
        ...(fromDate && { fromDate }),
        ...(toDate && { toDate }),
        page,
        pageSize: 20,
      });
      setLogs(res.items);
      setActions(res.facets.actions);
      setEntityTypes(res.facets.entityTypes);
      setUsers(res.facets.users);
      setTotalPages(res.pagination.totalPages);
      setTotalCount(res.pagination.total);
    } catch (err) {
      const msg = notifyNavigationLoadError(err, 'Failed to load audit logs.');
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, actionFilter, entityTypeFilter, userIdFilter, fromDate, toDate, page]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const detail = await fetchAdminAuditLogDetail(id);
      setSelected(detail);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load audit log detail.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setActionFilter('');
    setEntityTypeFilter('');
    setUserIdFilter('');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Security & Governance"
          title="System Audit Log Viewer"
          subtitle="Read-only trail of authentication events, commercial decisions, payment verifications, job assignments, and financial changes."
        />

        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 text-brand-600" />
          <span>
            Audit logs are strictly <strong>read-only</strong> and automatically redact
            sensitive fields (passwords, tokens, secrets, and credentials).
          </span>
        </div>

        {/* Filters */}
        <div className="studio-card p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search action, entity, IP, user…"
            className="studio-input"
          />

          <select
            value={actionFilter}
            onChange={(e) => {
              setPage(1);
              setActionFilter(e.target.value);
            }}
            className="studio-input"
            aria-label="Filter by action"
          >
            <option value="">All Actions</option>
            {actions.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>

          <select
            value={entityTypeFilter}
            onChange={(e) => {
              setPage(1);
              setEntityTypeFilter(e.target.value);
            }}
            className="studio-input"
            aria-label="Filter by entity type"
          >
            <option value="">All Entity Types</option>
            {entityTypes.map((ent) => (
              <option key={ent} value={ent}>
                {ent}
              </option>
            ))}
          </select>

          <select
            value={userIdFilter}
            onChange={(e) => {
              setPage(1);
              setUserIdFilter(e.target.value);
            }}
            className="studio-input"
            aria-label="Filter by user"
          >
            <option value="">All Users</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName} ({u.role})
              </option>
            ))}
          </select>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setPage(1);
              setFromDate(e.target.value);
            }}
            className="studio-input"
            aria-label="From date"
          />

          <div className="flex gap-2">
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setPage(1);
                setToDate(e.target.value);
              }}
              className="studio-input flex-1"
              aria-label="To date"
            />
            <button
              type="button"
              onClick={clearFilters}
              className="studio-btn-outline px-2.5"
              title="Clear filters"
              aria-label="Clear filters"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {errorMsg ? (
          <div className="studio-card border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
            {errorMsg}
          </div>
        ) : loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading audit trail…
          </div>
        ) : logs.length === 0 ? (
          <EmptyState
            icon={History}
            title="No audit log entries match your filters"
            description="Adjust the date range, action, entity type, or search text to view recorded studio events."
            action={
              <button type="button" onClick={clearFilters} className="studio-btn-outline">
                Clear Filters
              </button>
            }
          />
        ) : (
          <div className="studio-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Timestamp</th>
                    <th className="px-5 py-3.5">Actor</th>
                    <th className="px-5 py-3.5">Action</th>
                    <th className="px-5 py-3.5">Entity</th>
                    <th className="px-5 py-3.5">IP Address</th>
                    <th className="px-5 py-3.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        {log.actor ? (
                          <div>
                            <p className="font-semibold text-studio-navy">
                              {log.actor.fullName}
                            </p>
                            <p className="text-slate-500">
                              {log.actor.email} · {log.actor.role}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">
                            {log.userId ? `Deleted User (#${log.userId})` : 'System / Anonymous'}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-studio-navy">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-700">
                        <span className="font-medium">{log.entityType}</span>
                        {log.entityId && (
                          <span className="ml-1 font-mono text-slate-500">
                            #{log.entityId}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-500">
                        {log.ipAddress ?? '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openDetail(log.id)}
                          disabled={detailLoading}
                          className="studio-btn-outline px-3 py-1.5 text-xs"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3.5 text-xs text-slate-500">
              <span>
                Page {page} of {totalPages} · {totalCount} total log entry(ies)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="studio-btn-outline px-2.5 py-1 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="studio-btn-outline px-2.5 py-1 text-xs"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Audit Detail Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Audit Log #${selected.id}` : ''}
        subtitle={selected ? `${selected.action} · ${selected.entityType}` : undefined}
        maxWidthClass="max-w-2xl"
      >
        {selected && (
          <div className="space-y-4">
            <dl className="grid gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Timestamp</dt>
                <dd className="mt-1 font-semibold text-studio-navy">
                  {new Date(selected.createdAt).toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Actor</dt>
                <dd className="mt-1 font-semibold text-studio-navy">
                  {selected.actor
                    ? `${selected.actor.fullName} (${selected.actor.email})`
                    : selected.userId
                      ? `Missing User #${selected.userId}`
                      : 'System / Anonymous'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Entity</dt>
                <dd className="mt-1 font-mono text-studio-navy">
                  {selected.entityType}
                  {selected.entityId ? ` #${selected.entityId}` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">IP Address</dt>
                <dd className="mt-1 font-mono text-studio-navy">
                  {selected.ipAddress ?? '—'}
                </dd>
              </div>
              {selected.userAgent && (
                <div className="sm:col-span-2">
                  <dt className="text-slate-500">User Agent</dt>
                  <dd className="mt-1 break-all font-mono text-[11px] text-slate-700">
                    {selected.userAgent}
                  </dd>
                </div>
              )}
            </dl>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Before (oldValues)
                </p>
                <pre className="max-h-60 overflow-auto rounded-xl border border-slate-200 bg-slate-950 p-3 text-[11px] text-slate-100">
                  {selected.oldValues
                    ? JSON.stringify(selected.oldValues, null, 2)
                    : '—'}
                </pre>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  After / Metadata (newValues)
                </p>
                <pre className="max-h-60 overflow-auto rounded-xl border border-slate-200 bg-slate-950 p-3 text-[11px] text-slate-100">
                  {selected.newValues
                    ? JSON.stringify(selected.newValues, null, 2)
                    : '—'}
                </pre>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
