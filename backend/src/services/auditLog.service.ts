import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { serializeData } from '../utils/serializer';
import { ListAuditLogsQuery } from '../validators/auditLog.validator';
import { sanitizeAuditValue } from './audit.service';

interface RawAuditLogWithUser {
  id: bigint;
  userId: bigint | null;
  action: string;
  entityType: string;
  entityId: bigint | null;
  oldValues: Prisma.JsonValue | null;
  newValues: Prisma.JsonValue | null;
  ipAddress: string | null;
  createdAt: Date;
  user: {
    id: bigint;
    fullName: string;
    email: string | null;
    role: UserRole;
  } | null;
}

function extractUserAgent(
  newValues: Prisma.JsonValue | null,
  oldValues: Prisma.JsonValue | null
): string | null {
  for (const candidate of [newValues, oldValues]) {
    if (
      candidate &&
      typeof candidate === 'object' &&
      !Array.isArray(candidate) &&
      typeof (candidate as Record<string, unknown>).userAgent === 'string'
    ) {
      return (candidate as Record<string, unknown>).userAgent as string;
    }
  }
  return null;
}

function toSafeAuditLogDto(row: RawAuditLogWithUser) {
  const safeOld = row.oldValues !== null ? sanitizeAuditValue(row.oldValues) : null;
  const safeNew = row.newValues !== null ? sanitizeAuditValue(row.newValues) : null;

  return {
    id: row.id,
    userId: row.userId,
    actor: row.user
      ? {
          id: row.user.id,
          fullName: row.user.fullName,
          email: row.user.email,
          role: row.user.role,
        }
      : null,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    ipAddress: row.ipAddress,
    userAgent: extractUserAgent(row.newValues, row.oldValues),
    oldValues: safeOld,
    newValues: safeNew,
    createdAt: row.createdAt,
  };
}

export async function listAuditLogs(query: ListAuditLogsQuery) {
  const search = query.search?.trim();
  const isNumericSearch = Boolean(search && /^[1-9]\d*$/.test(search));

  const where: Prisma.AuditLogWhereInput = {
    ...(query.userId !== undefined && { userId: query.userId }),
    ...(query.action && { action: query.action }),
    ...(query.entityType && { entityType: query.entityType }),
    ...(query.entityId !== undefined && { entityId: query.entityId }),
    ...((query.fromDate || query.toDate) && {
      createdAt: {
        ...(query.fromDate && { gte: new Date(`${query.fromDate}T00:00:00.000Z`) }),
        ...(query.toDate && { lte: new Date(`${query.toDate}T23:59:59.999Z`) }),
      },
    }),
    ...(search && {
      OR: [
        { action: { contains: search, mode: 'insensitive' } },
        { entityType: { contains: search, mode: 'insensitive' } },
        { ipAddress: { contains: search, mode: 'insensitive' } },
        {
          user: {
            is: {
              OR: [
                { fullName: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
              ],
            },
          },
        },
        ...(isNumericSearch
          ? [{ entityId: BigInt(search!) }, { id: BigInt(search!) }]
          : []),
      ],
    }),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [rows, total, distinctActions, distinctEntities, actors] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: {
        user: {
          select: { id: true, fullName: true, email: true, role: true },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take: query.pageSize,
    }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      distinct: ['action'],
      select: { action: true },
      orderBy: { action: 'asc' },
    }),
    prisma.auditLog.findMany({
      distinct: ['entityType'],
      select: { entityType: true },
      orderBy: { entityType: 'asc' },
    }),
    prisma.user.findMany({
      select: { id: true, fullName: true, email: true, role: true },
      orderBy: { fullName: 'asc' },
      take: 100,
    }),
  ]);

  return serializeData({
    items: rows.map(toSafeAuditLogDto),
    facets: {
      actions: distinctActions.map((a) => a.action),
      entityTypes: distinctEntities.map((e) => e.entityType),
      users: actors,
    },
    pagination: {
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize) || 1,
    },
  });
}

export async function getAuditLogById(auditLogId: bigint) {
  const row = await prisma.auditLog.findUnique({
    where: { id: auditLogId },
    include: {
      user: {
        select: { id: true, fullName: true, email: true, role: true },
      },
    },
  });

  if (!row) {
    throw AppError.notFound('Audit log entry not found.', 'AUDIT_LOG_NOT_FOUND');
  }

  return serializeData(toSafeAuditLogDto(row));
}
