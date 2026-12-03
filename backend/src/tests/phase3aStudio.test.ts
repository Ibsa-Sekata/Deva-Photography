import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import supertest from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../app';
import { prisma } from '../config/prisma';
import { hashPassword } from '../utils/crypto';

const request = supertest(app);
const createdEmails: string[] = [];
const createdBankAccountIds: bigint[] = [];

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('Phase 3A — Studio Settings and Bank Accounts', () => {
  let adminToken = '';
  let customerToken = '';
  let photographerToken = '';
  let originalSettings: {
    id: bigint;
    studioName: string;
    depositPercentage: unknown;
    currencyCode: string;
    maxReceiptSizeMb: number;
    acceptedReceiptFormats: string[];
    includedRevisionRounds: number;
    paymentReviewTargetHours: number;
    updatedBy: bigint | null;
  } | null = null;

  beforeAll(async () => {
    originalSettings = await prisma.studioSetting.findFirst({
      orderBy: { id: 'asc' },
    });

    const password = 'StudioTest123!';
    const passwordHash = await hashPassword(password);

    const adminEmail = uniqueEmail('studio.admin');
    const custEmail = uniqueEmail('studio.cust');
    const photoEmail = uniqueEmail('studio.photo');

    await prisma.user.create({
      data: {
        fullName: 'Studio Admin',
        email: adminEmail,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
        mustChangePassword: false,
      },
    });
    await prisma.user.create({
      data: {
        fullName: 'Studio Customer',
        email: custEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: {} },
      },
    });
    await prisma.user.create({
      data: {
        fullName: 'Studio Photographer',
        email: photoEmail,
        passwordHash,
        role: UserRole.PHOTOGRAPHER,
        isActive: true,
        photographerProfile: { create: {} },
      },
    });

    const [aRes, cRes, pRes] = await Promise.all([
      request.post('/api/auth/login').send({ email: adminEmail, password }),
      request.post('/api/auth/login').send({ email: custEmail, password }),
      request.post('/api/auth/login').send({ email: photoEmail, password }),
    ]);

    adminToken = aRes.body.data.token;
    customerToken = cRes.body.data.token;
    photographerToken = pRes.body.data.token;
  });

  afterAll(async () => {
    // Restore original Phase 1 studio_settings cleanly
    if (originalSettings) {
      await prisma.studioSetting.update({
        where: { id: originalSettings.id },
        data: {
          studioName: originalSettings.studioName,
          depositPercentage: originalSettings.depositPercentage as never,
          currencyCode: originalSettings.currencyCode,
          maxReceiptSizeMb: originalSettings.maxReceiptSizeMb,
          acceptedReceiptFormats: originalSettings.acceptedReceiptFormats,
          includedRevisionRounds: originalSettings.includedRevisionRounds,
          paymentReviewTargetHours: originalSettings.paymentReviewTargetHours,
          updatedBy: originalSettings.updatedBy,
        },
      });
    }

    if (createdBankAccountIds.length > 0) {
      await prisma.studioBankAccount.deleteMany({
        where: { id: { in: createdBankAccountIds } },
      });
    }

    if (createdEmails.length > 0) {
      const users = await prisma.user.findMany({
        where: { email: { in: createdEmails } },
        select: { id: true },
      });
      const userIds = users.map((u) => u.id);
      if (userIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.customerProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.photographerProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }

    await prisma.$disconnect();
  });

  it('allows ADMIN to read and update studio settings while blocking non-ADMINs', async () => {
    const custGet = await request
      .get('/api/admin/settings')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custGet.status).toBe(403);

    const adminGet = await request
      .get('/api/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminGet.status).toBe(200);
    expect(adminGet.body.data.settings.currencyCode).toBe('ETB');

    const invalidPct = await request
      .patch('/api/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ depositPercentage: 150 });
    expect(invalidPct.status).toBe(400);

    const adminUpdate = await request
      .patch('/api/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        depositPercentage: 40,
        includedRevisionRounds: 3,
      });
    expect(adminUpdate.status).toBe(200);
    expect(adminUpdate.body.data.settings.depositPercentage).toBe('40');
    expect(adminUpdate.body.data.settings.includedRevisionRounds).toBe(3);
  });

  it('allows ADMIN to manage bank accounts and restricts transfer view to active accounts for CUSTOMER/ADMIN', async () => {
    const createRes = await request
      .post('/api/admin/bank-accounts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        bankName: 'Commercial Bank of Ethiopia',
        accountHolder: 'Deva Photography Studio PLC',
        accountNumber: '1000123456789',
        branchName: 'Bole Branch',
        instructions: 'Include your invoice number in the transfer reference.',
      });

    expect(createRes.status).toBe(201);
    const bankId = createRes.body.data.bankAccount.id as string;
    createdBankAccountIds.push(BigInt(bankId));

    // Customer can view active bank accounts (with safe transfer fields only)
    const custView = await request
      .get('/api/bank-accounts')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custView.status).toBe(200);
    const found = custView.body.data.bankAccounts.find(
      (b: { id: string }) => b.id === bankId
    );
    expect(found).toBeDefined();
    expect(found.isActive).toBeUndefined();
    expect(found.createdAt).toBeUndefined();

    // Photographer and unauthenticated users cannot view bank accounts
    const photoView = await request
      .get('/api/bank-accounts')
      .set('Authorization', `Bearer ${photographerToken}`);
    expect(photoView.status).toBe(403);

    const unauthView = await request.get('/api/bank-accounts');
    expect(unauthView.status).toBe(401);

    // Admin updates and deactivates bank account -> hidden from Customer, still visible to Admin
    const updateRes = await request
      .patch(`/api/admin/bank-accounts/${bankId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ branchName: 'Piassa Branch' });
    expect(updateRes.status).toBe(200);

    const deactRes = await request
      .patch(`/api/admin/bank-accounts/${bankId}/deactivate`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deactRes.status).toBe(200);
    expect(deactRes.body.data.bankAccount.isActive).toBe(false);

    const custAfterDeact = await request
      .get('/api/bank-accounts')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custAfterDeact.status).toBe(200);
    expect(
      custAfterDeact.body.data.bankAccounts.some((b: { id: string }) => b.id === bankId)
    ).toBe(false);

    const adminList = await request
      .get('/api/admin/bank-accounts')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(
      adminList.body.data.bankAccounts.some((b: { id: string }) => b.id === bankId)
    ).toBe(true);
  });
});
