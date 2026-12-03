import { describe, it, expect } from 'vitest';
import { Prisma, UserRole } from '@prisma/client';
import { serializeData, toUserDto } from '../utils/serializer';

describe('BigInt and Decimal serialization utilities', () => {
  it('converts BigInt, Prisma.Decimal, and Date recursively', () => {
    const now = new Date('2026-12-03T12:00:00.000Z');
    const payload = {
      id: 9007199254740993n,
      amount: new Prisma.Decimal('12500.50'),
      createdAt: now,
      nested: [{ bookingId: 42n, deposit: new Prisma.Decimal('30.00') }],
    };

    const serialized = serializeData(payload);

    expect(serialized).toEqual({
      id: '9007199254740993',
      amount: '12500.5',
      createdAt: '2026-12-03T12:00:00.000Z',
      nested: [{ bookingId: '42', deposit: '30' }],
    });
  });

  it('strips sensitive fields such as passwordHash and tokenVersion in toUserDto', () => {
    const now = new Date('2026-12-03T12:00:00.000Z');
    const dbUser = {
      id: 7n,
      fullName: 'Test User',
      email: 'user@example.com',
      phone: '+251911000000',
      passwordHash: '$2a$12$secret_hash',
      tokenVersion: 3,
      role: UserRole.CUSTOMER,
      isActive: true,
      mustChangePassword: false,
      emailVerifiedAt: null,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now,
      customerProfile: {
        id: 11n,
        address: 'Addis Ababa',
        preferredContactMethod: 'PHONE',
        profileNotes: null,
        createdAt: now,
        updatedAt: now,
      },
    };

    const dto = toUserDto(dbUser) as unknown as Record<string, unknown>;

    expect(dto.id).toBe('7');
    expect(dto.passwordHash).toBeUndefined();
    expect(dto.tokenVersion).toBeUndefined();
    expect((dto.customerProfile as Record<string, unknown>).id).toBe('11');
  });
});
