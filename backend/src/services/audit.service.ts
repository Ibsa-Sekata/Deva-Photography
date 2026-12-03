import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { serializeData } from '../utils/serializer';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'currentpassword',
  'newpassword',
  'token',
  'tokenhash',
  'secret',
  'jwt',
  'authorization',
]);

function sanitizeAuditValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeAuditValue);
  }
  if (typeof value === 'object' && !(value instanceof Date) && !Prisma.Decimal.isDecimal(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeAuditValue(v);
      }
    }
    return out;
  }
  return serializeData(value);
}

export interface RecordAuditInput {
  userId?: bigint | null;
  action: string;
  entityType: string;
  entityId?: bigint | null;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  ipAddress?: string | null;
  tx?: Prisma.TransactionClient;
}

export async function recordAuditLog(input: RecordAuditInput): Promise<void> {
  const client = input.tx ?? prisma;

  await client.auditLog.create({
    data: {
      userId: input.userId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      oldValues: input.oldValues
        ? (sanitizeAuditValue(input.oldValues) as Prisma.InputJsonValue)
        : undefined,
      newValues: input.newValues
        ? (sanitizeAuditValue(input.newValues) as Prisma.InputJsonValue)
        : undefined,
      ipAddress: input.ipAddress ?? null,
    },
  });
}
