import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '@prisma/client';

const { mockPrisma } = vi.hoisted(() => {
  const prismaObj = {
    user: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    revokedToken: {
      findUnique: vi.fn(),
    },
    customerProfile: {
      findMany: vi.fn(),
    },
    booking: {
      findMany: vi.fn(),
    },
    quotation: {
      findMany: vi.fn(),
    },
    contract: {
      findMany: vi.fn(),
    },
    bookingStatement: {
      findMany: vi.fn(),
    },
    invoice: {
      findMany: vi.fn(),
    },
    payment: {
      findMany: vi.fn(),
    },
    externalDelivery: {
      findMany: vi.fn(),
    },
    feedback: {
      findMany: vi.fn(),
    },
    notification: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
  };

  return { mockPrisma: prismaObj };
});

vi.mock('../config/prisma', () => ({ prisma: mockPrisma }));

import app from '../app';
import { signAccessToken } from '../utils/jwt';

async function dispatchApp(input: {
  method: string;
  url: string;
  token?: string;
  body?: unknown;
}): Promise<{ status: number; body: any }> {
  const payload = input.body !== undefined ? Buffer.from(JSON.stringify(input.body)) : null;
  let cursor = 0;

  const socket = new Duplex({
    read() {
      if (payload && cursor < payload.length) {
        const chunk = payload.subarray(cursor);
        cursor = payload.length;
        this.push(chunk);
      } else {
        this.push(null);
      }
    },
    write(_chunk, _enc, cb) {
      cb();
    },
  }) as Duplex & { remoteAddress?: string };
  socket.remoteAddress = '127.0.0.1';

  const req = new IncomingMessage(socket as never);
  req.method = input.method;
  req.url = input.url;
  req.headers = {
    host: 'localhost',
    ...(input.token ? { authorization: `Bearer ${input.token}` } : {}),
    ...(payload
      ? {
          'content-type': 'application/json',
          'content-length': String(payload.length),
        }
      : {}),
  };
  if (payload) req.push(payload);
  req.push(null);

  const res = new ServerResponse(req);
  const chunks: Buffer[] = [];

  return new Promise((resolve, reject) => {
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = ((chunk: unknown, encoding?: BufferEncoding, cb?: () => void) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), encoding));
      }
      return origWrite(chunk as never, encoding as never, cb as never);
    }) as typeof res.write;

    res.end = ((chunk?: unknown, encoding?: BufferEncoding, cb?: () => void) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), encoding));
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      let parsed: unknown = raw;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        parsed = raw;
      }
      const result = origEnd(chunk as never, encoding as never, cb as never);
      resolve({ status: res.statusCode, body: parsed });
      return result;
    }) as typeof res.end;

    res.on('error', reject);
    app(req as never, res as never);
  });
}

describe('Customer Conversation Notification Center (Unit)', () => {
  const adminId = 1n;
  const custAUserId = 101n;
  const custBUserId = 102n;
  const custCUserId = 103n;

  let adminToken: string;
  let custAToken: string;

  const custASummary = {
    id: 201n,
    telegramUsername: 'selam_tg',
    user: {
      id: custAUserId,
      fullName: 'Selamawit Bekele',
      phone: '+251911223344',
      email: 'selam@deva.test',
    },
  };
  const custBSummary = {
    id: 202n,
    telegramUsername: 'dawit_tg',
    user: {
      id: custBUserId,
      fullName: 'Dawit Tadesse',
      phone: '+251922334455',
      email: 'dawit@deva.test',
    },
  };
  const custCSummary = {
    id: 203n,
    telegramUsername: null,
    user: {
      id: custCUserId,
      fullName: 'Empty Customer',
      phone: '+251933445566',
      email: null,
    },
  };

  const t1 = new Date('2026-12-08T08:00:00Z');
  const t2 = new Date('2026-12-08T09:00:00Z');
  const t3 = new Date('2026-12-08T10:00:00Z');
  const t4 = new Date('2026-12-08T11:00:00Z');
  const t5 = new Date('2026-12-08T12:00:00Z');

  const adminNotifications = [
    // Most recent first in findMany(desc):
    // 5: Customer A - delivery (unread)
    {
      id: 5n,
      userId: adminId,
      title: 'Delivery Confirmed by Customer',
      message: 'Selamawit confirmed Telegram delivery for BK-1.',
      type: 'DELIVERY',
      relatedEntityType: 'external_deliveries',
      relatedEntityId: 801n,
      eventKey: 'k5',
      readAt: null,
      createdAt: t5,
    },
    // 4: System notification (no customer relation, unread)
    {
      id: 4n,
      userId: adminId,
      title: 'Scheduled Studio Maintenance',
      message: 'Routine backup completed tonight.',
      type: 'SYSTEM',
      relatedEntityType: null,
      relatedEntityId: null,
      eventKey: 'k4',
      readAt: null,
      createdAt: t4,
    },
    // 3: Customer B - booking appointment (read)
    {
      id: 3n,
      userId: adminId,
      title: 'Customer Accepted Date Proposal',
      message: 'Dawit accepted proposed appointment date for BK-2.',
      type: 'BOOKING',
      relatedEntityType: 'bookings',
      relatedEntityId: 502n,
      eventKey: 'k3',
      readAt: t4,
      createdAt: t3,
    },
    // 2: Customer A - payment receipt (unread)
    {
      id: 2n,
      userId: adminId,
      title: 'Receipt Awaiting Verification',
      message: 'Bank transfer receipt submitted for INV-100.',
      type: 'PAYMENT',
      relatedEntityType: 'payments',
      relatedEntityId: 701n,
      eventKey: 'k2',
      readAt: null,
      createdAt: t2,
    },
    // 1: Customer A - booking request (read)
    {
      id: 1n,
      userId: adminId,
      title: 'New Booking Request BK-1',
      message: 'Selamawit submitted a STANDARD booking request.',
      type: 'BOOKING',
      relatedEntityType: 'bookings',
      relatedEntityId: 501n,
      eventKey: 'k1',
      readAt: t2,
      createdAt: t1,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();

    adminToken = signAccessToken({
      userId: adminId,
      role: UserRole.ADMIN,
      tokenVersion: 1,
    }).token;
    custAToken = signAccessToken({
      userId: custAUserId,
      role: UserRole.CUSTOMER,
      tokenVersion: 1,
    }).token;

    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);

    mockPrisma.user.findUnique.mockImplementation(async ({ where }: { where: { id?: bigint } }) => {
      if (where?.id === adminId) {
        return {
          id: adminId,
          fullName: 'Studio Admin',
          phone: '+251911000001',
          email: 'admin@deva.test',
          role: UserRole.ADMIN,
          isActive: true,
          mustChangePassword: false,
          tokenVersion: 1,
        };
      }
      if (where?.id === custAUserId) {
        return {
          id: custAUserId,
          fullName: custASummary.user.fullName,
          phone: custASummary.user.phone,
          email: custASummary.user.email,
          role: UserRole.CUSTOMER,
          isActive: true,
          mustChangePassword: false,
          tokenVersion: 1,
          customerProfile: { id: 201n, telegramUsername: 'selam_tg' },
        };
      }
      if (where?.id === custCUserId) {
        return {
          id: custCUserId,
          fullName: custCSummary.user.fullName,
          phone: custCSummary.user.phone,
          email: custCSummary.user.email,
          role: UserRole.CUSTOMER,
          isActive: true,
          mustChangePassword: false,
          tokenVersion: 1,
          customerProfile: { id: 203n, telegramUsername: null },
        };
      }
      return null;
    });

    mockPrisma.user.findMany.mockResolvedValue([]);
    mockPrisma.customerProfile.findMany.mockResolvedValue([
      custASummary,
      custBSummary,
      custCSummary,
    ]);
    mockPrisma.booking.findMany.mockResolvedValue([
      { id: 501n, customer: custASummary },
      { id: 502n, customer: custBSummary },
    ]);
    mockPrisma.payment.findMany.mockResolvedValue([{ id: 701n, customer: custASummary }]);
    mockPrisma.externalDelivery.findMany.mockResolvedValue([
      { id: 801n, customer: custASummary },
    ]);
    mockPrisma.quotation.findMany.mockResolvedValue([]);
    mockPrisma.contract.findMany.mockResolvedValue([]);
    mockPrisma.bookingStatement.findMany.mockResolvedValue([]);
    mockPrisma.invoice.findMany.mockResolvedValue([]);
    mockPrisma.feedback.findMany.mockResolvedValue([]);

    mockPrisma.notification.findMany.mockImplementation(
      async ({ where, orderBy }: { where: { userId: bigint }; orderBy?: { createdAt: 'asc' | 'desc' } }) => {
        if (where.userId === adminId) {
          const rows = [...adminNotifications];
          if (orderBy?.createdAt === 'asc') {
            return rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
          }
          return rows;
        }
        if (where.userId === custAUserId) {
          return [
            {
              id: 91n,
              userId: custAUserId,
              title: 'Booking BK-1 Approved',
              message: 'Your studio booking BK-1 was approved.',
              type: 'BOOKING',
              relatedEntityType: 'bookings',
              relatedEntityId: 501n,
              eventKey: 'ck1',
              readAt: null,
              createdAt: t2,
            },
          ];
        }
        return [];
      }
    );
    mockPrisma.notification.count.mockResolvedValue(3);
  });

  it('groups Admin notifications by associated customer, keeps System Notifications separate, includes zero-notification customers under status=all, and does NOT auto-mark read on list', async () => {
    const res = await dispatchApp({
      method: 'GET',
      url: '/api/notifications/conversations?status=all',
      token: adminToken,
    });

    expect(res.status).toBe(200);
    const { conversations, systemConversation, unreadCount } = res.body.data;

    expect(unreadCount).toBe(3);
    // 3 unique customers appear ONCE each: Selamawit (newest t5), Dawit (t3), Empty Customer (0 notifications)
    expect(conversations).toHaveLength(3);
    expect(conversations[0].conversationKey).toBe('customer:101');
    expect(conversations[0].customer.fullName).toBe('Selamawit Bekele');
    expect(conversations[0].customer.telegramLink).toBe('https://t.me/selam_tg');
    expect(conversations[0].totalCount).toBe(3);
    expect(conversations[0].unreadCount).toBe(2);
    expect(conversations[0].latestNotification.id).toBe('5');

    expect(conversations[1].conversationKey).toBe('customer:102');
    expect(conversations[1].totalCount).toBe(1);
    expect(conversations[1].unreadCount).toBe(0);

    expect(conversations[2].conversationKey).toBe('customer:103');
    expect(conversations[2].totalCount).toBe(0);
    expect(conversations[2].latestNotification).toBeNull();

    // System notification sits strictly in systemConversation
    expect(systemConversation).not.toBeNull();
    expect(systemConversation.conversationKey).toBe('system');
    expect(systemConversation.totalCount).toBe(1);
    expect(systemConversation.unreadCount).toBe(1);

    // Listing must never mutate readAt
    expect(mockPrisma.notification.updateMany).not.toHaveBeenCalled();
  });

  it('filters conversations by search (name/phone/content), status (unread/read/recent), and category (APPOINTMENT/PAYMENT/DELIVERY)', async () => {
    const byPhone = await dispatchApp({
      method: 'GET',
      url: '/api/notifications/conversations?search=%2B251922334455&status=all',
      token: adminToken,
    });
    expect(byPhone.status).toBe(200);
    expect(byPhone.body.data.conversations).toHaveLength(1);
    expect(byPhone.body.data.conversations[0].conversationKey).toBe('customer:102');

    const unreadOnly = await dispatchApp({
      method: 'GET',
      url: '/api/notifications/conversations?status=unread',
      token: adminToken,
    });
    expect(unreadOnly.status).toBe(200);
    expect(unreadOnly.body.data.conversations).toHaveLength(1);
    expect(unreadOnly.body.data.conversations[0].conversationKey).toBe('customer:101');
    expect(unreadOnly.body.data.systemConversation.conversationKey).toBe('system');

    const byApptCategory = await dispatchApp({
      method: 'GET',
      url: '/api/notifications/conversations?category=APPOINTMENT',
      token: adminToken,
    });
    expect(byApptCategory.status).toBe(200);
    expect(byApptCategory.body.data.conversations).toHaveLength(1);
    expect(byApptCategory.body.data.conversations[0].conversationKey).toBe('customer:102');
  });

  it('returns conversation messages chronologically (oldest to newest) including customers with no notifications, and supports Mark Conversation Read + Mark Individual Unread', async () => {
    const detail = await dispatchApp({
      method: 'GET',
      url: '/api/notifications/conversations/customer:101',
      token: adminToken,
    });
    expect(detail.status).toBe(200);
    expect(detail.body.data.messages.map((m: { id: string }) => m.id)).toEqual(['1', '2', '5']);
    expect(detail.body.data.messages[0].senderSource).toBe('SYSTEM_GENERATED');
    expect(detail.body.data.messages[2].category).toBe('DELIVERY');

    // Customer with 0 notifications opens cleanly with empty timeline
    const emptyDetail = await dispatchApp({
      method: 'GET',
      url: '/api/notifications/conversations/customer:103',
      token: adminToken,
    });
    expect(emptyDetail.status).toBe(200);
    expect(emptyDetail.body.data.messages).toEqual([]);

    // Opening conversation marks its unread messages read
    mockPrisma.notification.updateMany.mockResolvedValueOnce({ count: 2 });
    mockPrisma.notification.count.mockResolvedValueOnce(1);
    const markConv = await dispatchApp({
      method: 'PATCH',
      url: '/api/notifications/conversations/customer:101/read',
      token: adminToken,
      body: { notificationIds: ['2', '5'] },
    });
    expect(markConv.status).toBe(200);
    expect(markConv.body.data.updatedCount).toBe(2);
    expect(markConv.body.data.unreadCount).toBe(1);

    // Mark as unread reverts readAt to null
    mockPrisma.notification.findUnique.mockResolvedValueOnce({
      ...adminNotifications[0],
      readAt: t5,
    });
    mockPrisma.notification.update.mockResolvedValueOnce({
      ...adminNotifications[0],
      readAt: null,
    });
    mockPrisma.notification.count.mockResolvedValueOnce(2);
    const unreadRes = await dispatchApp({
      method: 'PATCH',
      url: '/api/notifications/5/unread',
      token: adminToken,
    });
    expect(unreadRes.status).toBe(200);
    expect(unreadRes.body.data.notification.readAt).toBeNull();
    expect(unreadRes.body.data.unreadCount).toBe(2);
  });

  it('enforces strict customer isolation and deletes individual or whole-conversation notifications cleanly', async () => {
    // Customer listing only reads their own notifications, never customerProfile.findMany
    const custList = await dispatchApp({
      method: 'GET',
      url: '/api/notifications/conversations',
      token: custAToken,
    });
    expect(custList.status).toBe(200);
    expect(custList.body.data.conversations[0].conversationKey).toBe('studio');
    expect(mockPrisma.customerProfile.findMany).not.toHaveBeenCalled();

    // Customer blocked from accessing Admin's customer conversation endpoint
    const custCrossAccess = await dispatchApp({
      method: 'GET',
      url: '/api/notifications/conversations/customer:101',
      token: custAToken,
    });
    expect(custCrossAccess.status).toBe(403);

    // Customer blocked from deleting Admin's notification
    mockPrisma.notification.findUnique.mockResolvedValueOnce(adminNotifications[0]);
    const custDelForbidden = await dispatchApp({
      method: 'DELETE',
      url: '/api/notifications/5',
      token: custAToken,
    });
    expect(custDelForbidden.status).toBe(403);

    // Admin deletes entire customer:101 conversation
    mockPrisma.notification.deleteMany.mockResolvedValueOnce({ count: 3 });
    mockPrisma.notification.count.mockResolvedValueOnce(1);
    const delConv = await dispatchApp({
      method: 'DELETE',
      url: '/api/notifications/conversations/customer:101',
      token: adminToken,
    });
    expect(delConv.status).toBe(200);
    expect(delConv.body.data.deletedCount).toBe(3);
    expect(mockPrisma.notification.deleteMany).toHaveBeenCalledWith({
      where: {
        userId: adminId,
        id: { in: [1n, 2n, 5n] },
      },
    });
  });
});
