import api from './api';
import type { ApiResponse, AuditLogItem, AuditLogsResponse } from '../types';

export interface AuditLogFilterParams {
  userId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export async function fetchAdminAuditLogs(
  params?: AuditLogFilterParams
): Promise<AuditLogsResponse> {
  const res = await api.get<ApiResponse<AuditLogsResponse>>('/admin/audit-logs', {
    params,
  });
  return res.data.data!;
}

export async function fetchAdminAuditLogDetail(id: string): Promise<AuditLogItem> {
  const res = await api.get<ApiResponse<{ auditLog: AuditLogItem }>>(
    `/admin/audit-logs/${id}`
  );
  return res.data.data!.auditLog;
}
