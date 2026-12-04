import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { serializeData } from '../utils/serializer';

const SENSITIVE_KEY_PATTERNS = [
  'password',
  'passwd',
  'token',
  'secret',
  'jwt',
  'authorization',
  'apikey',
  'api_key',
  'privatekey',
  'private_key',
  'credential',
  'cookie',
  'session',
  'pin',
  'cvv',
];

function isSensitiveKey(key: string): boolean {
  const lower = key.toLowerCase();
  return SENSITIVE_KEY_PATTERNS.some((pattern) => lower.includes(pattern));
}

function redactStringValue(val: string): string {
  if (/^bearer\s+[a-z0-9._-]+$/i.test(val.trim())) {
    return '[REDACTED]';
  }
  if (/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(val.trim())) {
    return '[REDACTED]';
  }
  return val;
}

export function sanitizeAuditValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    return redactStringValue(value);
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeAuditValue);
  }
  if (typeof value === 'object' && !(value instanceof Date) && !Prisma.Decimal.isDecimal(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (isSensitiveKey(k)) {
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
