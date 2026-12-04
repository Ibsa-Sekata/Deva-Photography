import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { BookingStatus, UserRole } from '@prisma/client';
import app from '../app';
import { prisma } from '../config/prisma';
import { hashPassword } from '../utils/crypto';
import { formatPublicClientName } from '../services/publicLanding.service';

const request = supertest(app);

const createdEmails: string[] = [];
let activeServiceId: bigint | null = null;
let inactiveServiceId: bigint | null = null;
let createdBookingIds: bigint[] = [];

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('GET /api/public/landing', () => {
  const visibleComment = `Visible luxury experience comment ${Date.now()}`;
  const hiddenComment = `Hidden moderated private comment ${Date.now()}`;
  const secretPhone = '+251999887766';

  beforeAll(async () => {
    const passwordHash = await hashPassword('PublicLanding123!');
    const customerEmail = uniqueEmail('landing.cust');

    const customerUser = await prisma.user.create({
      data: {
        fullName: 'Selamawit Tesfaye',
        email: customerEmail,
        phone: secretPhone,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: {} },
      },
      include: { customerProfile: true },
    });

    const activeService = await prisma.service.create({
      data: {
        name: `Landing Active Service ${Date.now()}`,
        description: 'Active editorial portrait session',
        basePrice: 4500,
        durationMinutes: 120,
        isActive: true,
        packages: {
          create: [
            {
              name: 'Landing Active Package',
              description: 'Active tier',
              price: 5500,
              includedPhotos: 25,
              durationMinutes: 120,
              isActive: true,
            },
            {
              name: 'Landing Inactive Package',
              description: 'Archived tier',
              price: 9900,
              includedPhotos: 60,
              durationMinutes: 240,
              isActive: false,
            },
          ],
        },
      },
      include: { packages: true },
    });
    activeServiceId = activeService.id;

    const inactiveService = await prisma.service.create({
      data: {
        name: `Landing Inactive Service ${Date.now()}`,
        description: 'Hidden service',
        basePrice: 1200,
        isActive: false,
      },
    });
    inactiveServiceId = inactiveService.id;

    const activePkg = activeService.packages.find((p) => p.isActive)!;

    const booking1 = await prisma.booking.create({
      data: {
        bookingNumber: `BK-PUB-1-${Date.now()}`,
        customerId: customerUser.customerProfile!.id,
        serviceId: activeService.id,
        packageId: activePkg.id,
        requestedDate: new Date('2026-06-15T10:00:00Z'),
        status: BookingStatus.COMPLETED,
      },
    });

    const booking2 = await prisma.booking.create({
      data: {
        bookingNumber: `BK-PUB-2-${Date.now()}`,
        customerId: customerUser.customerProfile!.id,
        serviceId: activeService.id,
        packageId: activePkg.id,
        requestedDate: new Date('2026-06-16T10:00:00Z'),
        status: BookingStatus.COMPLETED,
      },
    });

    createdBookingIds = [booking1.id, booking2.id];

    await prisma.feedback.create({
      data: {
        bookingId: booking1.id,
        customerId: customerUser.customerProfile!.id,
        rating: 5,
        comment: visibleComment,
        isHidden: false,
        reviewedAt: new Date(),
      },
    });

    await prisma.feedback.create({
      data: {
        bookingId: booking2.id,
        customerId: customerUser.customerProfile!.id,
        rating: 2,
        comment: hiddenComment,
        isHidden: true,
        moderationReason: 'Internal moderation note',
      },
    });
  });

  afterAll(async () => {
    if (createdBookingIds.length > 0) {
      await prisma.feedback.deleteMany({
        where: { bookingId: { in: createdBookingIds } },
      });
      await prisma.booking.deleteMany({
        where: { id: { in: createdBookingIds } },
      });
    }
    if (activeServiceId !== null || inactiveServiceId !== null) {
      const ids = [activeServiceId, inactiveServiceId].filter(
        (id): id is bigint => id !== null
      );
      await prisma.servicePackage.deleteMany({ where: { serviceId: { in: ids } } });
      await prisma.service.deleteMany({ where: { id: { in: ids } } });
    }
    if (createdEmails.length > 0) {
      const users = await prisma.user.findMany({
        where: { email: { in: createdEmails } },
        select: { id: true },
      });
      const userIds = users.map((u) => u.id);
      if (userIds.length > 0) {
        await prisma.customerProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }
    await prisma.$disconnect();
  });

  it('formats public client display names without leaking full last names or PII', () => {
    expect(formatPublicClientName('Selamawit Tesfaye')).toBe('Selamawit T.');
    expect(formatPublicClientName('Dawit')).toBe('Dawit');
    expect(formatPublicClientName('  ')).toBe('Verified Client');
  });

  it('returns public studio info, active services/packages, visible feedback only, and zero PII', async () => {
    const res = await request.get('/api/public/landing');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const payload = res.body.data;
    expect(payload.studio).toBeDefined();
    expect(typeof payload.studio.studioName).toBe('string');
    expect(typeof payload.studio.currencyCode).toBe('string');
    expect(payload.studio.updatedBy).toBeUndefined();
    expect(payload.bankAccounts).toBeUndefined();
    expect(payload.galleries).toBeUndefined();
    expect(payload.photoAssets).toBeUndefined();

    const services = payload.services as Array<{
      id: string;
      packages: Array<{ name: string; isActive: boolean }>;
    }>;
    expect(services.some((s) => s.id === activeServiceId!.toString())).toBe(true);
    expect(services.some((s) => s.id === inactiveServiceId!.toString())).toBe(false);

    const activeSvc = services.find((s) => s.id === activeServiceId!.toString())!;
    expect(activeSvc.packages.some((p) => p.name === 'Landing Active Package')).toBe(true);
    expect(activeSvc.packages.some((p) => p.name === 'Landing Inactive Package')).toBe(false);

    const testimonials = payload.testimonials as Array<{
      comment: string;
      clientName: string;
      bookingNumber?: string;
    }>;
    const foundVisible = testimonials.find((t) => t.comment === visibleComment);
    expect(foundVisible).toBeDefined();
    expect(foundVisible!.clientName).toBe('Selamawit T.');
    expect(foundVisible!.bookingNumber).toBeUndefined();

    expect(testimonials.some((t) => t.comment === hiddenComment)).toBe(false);

    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain(secretPhone);
    expect(serialized).not.toContain('@test.psms.local');
    expect(serialized).not.toContain('BK-PUB-');
  });
});
