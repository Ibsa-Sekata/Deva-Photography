import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../app';
import { prisma } from '../config/prisma';
import { hashPassword } from '../utils/crypto';
import { removePrivateFile } from '../utils/upload';

const request = supertest(app);

const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const createdEmails: string[] = [];
const createdExpenseIds: bigint[] = [];
const uploadedReceiptPaths: string[] = [];

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('Phase 6 — Expenses Management & Financial Integrity', () => {
  let adminToken = '';
  let custToken = '';
  let photoToken = '';
  let invoiceCountBefore = 0;
  let paymentCountBefore = 0;

  beforeAll(async () => {
    const password = 'ExpenseTest123!';
    const passwordHash = await hashPassword(password);

    const adminEmail = uniqueEmail('p6.admin');
    const custEmail = uniqueEmail('p6.cust');
    const photoEmail = uniqueEmail('p6.photo');

    await prisma.user.create({
      data: {
        fullName: 'Phase 6 Admin',
        email: adminEmail,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
        mustChangePassword: false,
      },
    });

    await prisma.user.create({
      data: {
        fullName: 'Phase 6 Customer',
        email: custEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: {} },
      },
    });

    await prisma.user.create({
      data: {
        fullName: 'Phase 6 Photographer',
        email: photoEmail,
        passwordHash,
        role: UserRole.PHOTOGRAPHER,
        isActive: true,
        photographerProfile: { create: { specialization: 'Commercial' } },
      },
    });

    const [aLogin, cLogin, pLogin] = await Promise.all([
      request.post('/api/auth/login').send({ email: adminEmail, password }),
      request.post('/api/auth/login').send({ email: custEmail, password }),
      request.post('/api/auth/login').send({ email: photoEmail, password }),
    ]);

    adminToken = aLogin.body.data.token;
    custToken = cLogin.body.data.token;
    photoToken = pLogin.body.data.token;

    invoiceCountBefore = await prisma.invoice.count();
    paymentCountBefore = await prisma.payment.count();
  });

  afterAll(async () => {
    for (const rel of uploadedReceiptPaths) {
      await removePrivateFile(rel);
    }

    if (createdExpenseIds.length > 0) {
      await prisma.expense.deleteMany({ where: { id: { in: createdExpenseIds } } });
    }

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

    await prisma.$disconnect();
  });

  it('enforces ADMIN-only expense permissions, validation, private receipts, filtering, and void integrity', async () => {
    // 1. Role & auth barriers
    const unauth = await request.get('/api/admin/expenses');
    const custDenied = await request
      .get('/api/admin/expenses')
      .set('Authorization', `Bearer ${custToken}`);
    const photoDenied = await request
      .get('/api/admin/expenses')
      .set('Authorization', `Bearer ${photoToken}`);
    const photoCreateDenied = await request
      .post('/api/admin/expenses')
      .set('Authorization', `Bearer ${photoToken}`)
      .send({
        title: 'Unauthorized',
        category: 'Other expenses',
        amount: '100',
        expenseDate: '2026-12-04',
        paymentMethod: 'CASH',
      });
    expect(unauth.status).toBe(401);
    expect(custDenied.status).toBe(403);
    expect(photoDenied.status).toBe(403);
    expect(photoCreateDenied.status).toBe(403);

    // 2. Amount, category, payment method, and magic-byte receipt validations
    const negativeAmount = await request
      .post('/api/admin/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Invalid Negative Expense',
        category: 'Equipment purchases',
        amount: '-150',
        expenseDate: '2026-12-04',
        paymentMethod: 'CASH',
      });
    expect(negativeAmount.status).toBe(400);

    const zeroAmount = await request
      .post('/api/admin/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Invalid Zero Expense',
        category: 'Equipment purchases',
        amount: '0',
        expenseDate: '2026-12-04',
        paymentMethod: 'CASH',
      });
    expect(zeroAmount.status).toBe(400);

    const invalidCat = await request
      .post('/api/admin/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Invalid Category',
        category: 'Nonexistent Category',
        amount: '100',
        expenseDate: '2026-12-04',
        paymentMethod: 'CASH',
      });
    expect(invalidCat.status).toBe(400);

    const spoofedReceipt = await request
      .post('/api/admin/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Spoofed File')
      .field('category', 'Equipment purchases')
      .field('amount', '500')
      .field('expenseDate', '2026-12-04')
      .field('paymentMethod', 'BANK_TRANSFER')
      .attach('receipt', Buffer.from('not-a-real-png'), 'fake.png');
    expect(spoofedReceipt.status).toBe(400);
    expect(spoofedReceipt.body.code).toBe('INVALID_FILE_TYPE');

    // 3. Create Expense 1 with valid PNG receipt attachment
    const create1 = await request
      .post('/api/admin/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Phase 6 Softbox Kit')
      .field('category', 'Equipment purchases')
      .field('amount', '4500.50')
      .field('expenseDate', '2026-12-04')
      .field('paymentMethod', 'BANK_TRANSFER')
      .field('referenceNumber', 'EXP-REF-9001')
      .field('vendor', 'Addis Gear Supply')
      .field('description', 'Dual studio softbox lighting set')
      .attach('receipt', VALID_PNG_BUFFER, 'softbox_receipt.png');

    expect(create1.status).toBe(201);
    const exp1 = create1.body.data.expense;
    createdExpenseIds.push(BigInt(exp1.id));
    if (exp1.receiptFilePath) uploadedReceiptPaths.push(exp1.receiptFilePath);
    expect(exp1.status).toBe('ACTIVE');
    expect(exp1.amount).toBe('4500.5');
    expect(exp1.currencyCode).toBe('ETB');

    // Create Expense 2 without receipt
    const create2 = await request
      .post('/api/admin/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Phase 6 Studio Rent December',
        category: 'Studio rent',
        amount: 12000,
        expenseDate: '2026-12-01',
        paymentMethod: 'CASH',
        vendor: 'Bole Property Management',
      });
    expect(create2.status).toBe(201);
    const exp2 = create2.body.data.expense;
    createdExpenseIds.push(BigInt(exp2.id));

    // 4. Protected receipt download: ADMIN allowed, PHOTOGRAPHER & CUSTOMER blocked
    const dlAdmin = await request
      .get(`/api/admin/expenses/${exp1.id}/receipt/download`)
      .set('Authorization', `Bearer ${adminToken}`);
    const dlPhoto = await request
      .get(`/api/admin/expenses/${exp1.id}/receipt/download`)
      .set('Authorization', `Bearer ${photoToken}`);
    const dlCust = await request
      .get(`/api/admin/expenses/${exp1.id}/receipt/download`)
      .set('Authorization', `Bearer ${custToken}`);
    expect(dlAdmin.status).toBe(200);
    expect(dlAdmin.headers['content-type']).toContain('image/png');
    expect(dlPhoto.status).toBe(403);
    expect(dlCust.status).toBe(403);

    // 5. Filtering & searching
    const filterCat = await request
      .get('/api/admin/expenses?category=Equipment%20purchases&paymentMethod=BANK_TRANSFER')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(filterCat.status).toBe(200);
    expect(filterCat.body.data.items.some((e: any) => e.id === exp1.id)).toBe(true);
    expect(filterCat.body.data.items.some((e: any) => e.id === exp2.id)).toBe(false);

    const searchVendor = await request
      .get('/api/admin/expenses?search=Bole%20Property')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(searchVendor.status).toBe(200);
    expect(searchVendor.body.data.items.some((e: any) => e.id === exp2.id)).toBe(true);

    // 6. Edit Expense 1
    const editRes = await request
      .patch(`/api/admin/expenses/${exp1.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Phase 6 Softbox Kit Pro',
        amount: 4800,
      });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.expense.title).toBe('Phase 6 Softbox Kit Pro');
    expect(editRes.body.data.expense.amount).toBe('4800');

    // 7. Void Expense 2 -> requires reason, excludes from active totals, locks editing, keeps history
    const badVoid = await request
      .patch(`/api/admin/expenses/${exp2.id}/void`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ voidReason: 'no' });
    expect(badVoid.status).toBe(400);

    const voidRes = await request
      .patch(`/api/admin/expenses/${exp2.id}/void`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ voidReason: 'Duplicate December rent voucher entry' });
    expect(voidRes.status).toBe(200);
    expect(voidRes.body.data.expense.status).toBe('VOIDED');

    const editVoided = await request
      .patch(`/api/admin/expenses/${exp2.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Should Fail' });
    expect(editVoided.status).toBe(400);
    expect(editVoided.body.code).toBe('EXPENSE_VOIDED_LOCKED');

    const detailVoided = await request
      .get(`/api/admin/expenses/${exp2.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(detailVoided.status).toBe(200);
    expect(detailVoided.body.data.expense.voidReason).toBe(
      'Duplicate December rent voucher entry'
    );

    // 8. Financial isolation: expenses never create or alter customer invoices or payments
    const invoiceCountAfter = await prisma.invoice.count();
    const paymentCountAfter = await prisma.payment.count();
    expect(invoiceCountAfter).toBe(invoiceCountBefore);
    expect(paymentCountAfter).toBe(paymentCountBefore);
  });
});
