import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { buildTelegramLink } from '../utils/contact';
import { serializeData } from '../utils/serializer';
import {
  GetConversationDetailQuery,
  ListConversationsQuery,
  ListNotificationsQuery,
  NotificationCategoryFilter,
} from '../validators/notification.validator';

export type NotificationCategory =
  | 'BOOKING'
  | 'PAYMENT'
  | 'INVOICE'
  | 'APPOINTMENT'
  | 'DELIVERY'
  | 'ACCOUNT'
  | 'SYSTEM';

export interface ResolvedCustomerSummary {
  userId: bigint;
  customerProfileId: bigint | null;
  fullName: string;
  phone: string | null;
  email: string | null;
  telegramUsername: string | null;
  telegramLink: string | null;
  initials: string;
}

interface RawNotificationRow {
  id: bigint;
  userId: bigint;
  title: string;
  message: string;
  type: string;
  relatedEntityType: string | null;
  relatedEntityId: bigint | null;
  eventKey: string | null;
  readAt: Date | null;
  createdAt: Date;
}

function buildInitials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'CU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function deriveNotificationCategory(n: {
  type: string;
  relatedEntityType: string | null;
  title: string;
  message: string;
}): NotificationCategory {
  const upperType = (n.type || '').toUpperCase();
  const rel = (n.relatedEntityType || '').toLowerCase();
  const combined = `${n.title} ${n.message}`;

  if (upperType === 'INVOICE' || rel === 'invoices') {
    return 'INVOICE';
  }
  if (upperType === 'PAYMENT' || rel === 'payments') {
    return 'PAYMENT';
  }
  if (upperType === 'DELIVERY' || rel === 'external_deliveries' || rel === 'deliveries') {
    return 'DELIVERY';
  }
  if (upperType === 'USER' || upperType === 'ACCOUNT' || rel === 'users') {
    return 'ACCOUNT';
  }
  if (
    upperType === 'APPOINTMENT' ||
    (rel === 'bookings' &&
      /\b(appointment|reschedul|proposed\s+date|date\s+proposal|calendar\s+slot)\b/i.test(combined))
  ) {
    return 'APPOINTMENT';
  }
  if (
    upperType === 'BOOKING' ||
    upperType === 'QUOTATION' ||
    upperType === 'CONTRACT' ||
    upperType === 'STATEMENT' ||
    ['bookings', 'quotations', 'contracts', 'booking_statements', 'statements'].includes(rel)
  ) {
    return 'BOOKING';
  }
  return 'SYSTEM';
}

function toCustomerSummary(user: {
  id: bigint;
  fullName: string;
  phone: string | null;
  email: string | null;
  customerProfile?: { id: bigint; telegramUsername: string | null } | null;
}, profileIdFallback?: bigint): ResolvedCustomerSummary {
  const tg = user.customerProfile?.telegramUsername ?? null;
  return {
    userId: user.id,
    customerProfileId: user.customerProfile?.id ?? profileIdFallback ?? null,
    fullName: user.fullName,
    phone: user.phone,
    email: user.email,
    telegramUsername: tg,
    telegramLink: buildTelegramLink(tg),
    initials: buildInitials(user.fullName),
  };
}

/**
 * Batch-resolves customer metadata for a list of notifications with at most one
 * IN-query per distinct entity type (zero N+1 queries).
 */
async function batchResolveNotificationCustomers(
  notifications: RawNotificationRow[]
): Promise<Map<bigint, ResolvedCustomerSummary>> {
  const byType = new Map<string, Set<bigint>>();
  for (const n of notifications) {
    if (!n.relatedEntityType || n.relatedEntityId === null) continue;
    const key = n.relatedEntityType.toLowerCase();
    let set = byType.get(key);
    if (!set) {
      set = new Set<bigint>();
      byType.set(key, set);
    }
    set.add(n.relatedEntityId);
  }

  const mapByNotificationId = new Map<bigint, ResolvedCustomerSummary>();
  const lookupMaps: Record<string, Map<bigint, ResolvedCustomerSummary>> = {};

  const jobs: Array<Promise<void>> = [];

  const getIds = (key: string) => Array.from(byType.get(key) ?? []);

  const userIds = getIds('users');
  if (userIds.length > 0 && prisma.user?.findMany) {
    jobs.push(
      prisma.user
        .findMany({
          where: { id: { in: userIds }, role: UserRole.CUSTOMER },
          select: {
            id: true,
            fullName: true,
            phone: true,
            email: true,
            customerProfile: { select: { id: true, telegramUsername: true } },
          },
        })
        .then((rows) => {
          const m = new Map<bigint, ResolvedCustomerSummary>();
          for (const u of rows) m.set(u.id, toCustomerSummary(u));
          lookupMaps.users = m;
        })
    );
  }

  const bookingIds = getIds('bookings');
  if (bookingIds.length > 0 && prisma.booking?.findMany) {
    jobs.push(
      prisma.booking
        .findMany({
          where: { id: { in: bookingIds } },
          select: {
            id: true,
            customer: {
              select: {
                id: true,
                telegramUsername: true,
                user: { select: { id: true, fullName: true, phone: true, email: true } },
              },
            },
          },
        })
        .then((rows) => {
          const m = new Map<bigint, ResolvedCustomerSummary>();
          for (const r of rows) {
            if (r.customer?.user) {
              m.set(
                r.id,
                toCustomerSummary({ ...r.customer.user, customerProfile: r.customer }, r.customer.id)
              );
            }
          }
          lookupMaps.bookings = m;
        })
    );
  }

  const quotationIds = getIds('quotations');
  if (quotationIds.length > 0 && prisma.quotation?.findMany) {
    jobs.push(
      prisma.quotation
        .findMany({
          where: { id: { in: quotationIds } },
          select: {
            id: true,
            booking: {
              select: {
                customer: {
                  select: {
                    id: true,
                    telegramUsername: true,
                    user: { select: { id: true, fullName: true, phone: true, email: true } },
                  },
                },
              },
            },
          },
        })
        .then((rows) => {
          const m = new Map<bigint, ResolvedCustomerSummary>();
          for (const r of rows) {
            const c = r.booking?.customer;
            if (c?.user) {
              m.set(r.id, toCustomerSummary({ ...c.user, customerProfile: c }, c.id));
            }
          }
          lookupMaps.quotations = m;
        })
    );
  }

  const contractIds = getIds('contracts');
  if (contractIds.length > 0 && prisma.contract?.findMany) {
    jobs.push(
      prisma.contract
        .findMany({
          where: { id: { in: contractIds } },
          select: {
            id: true,
            booking: {
              select: {
                customer: {
                  select: {
                    id: true,
                    telegramUsername: true,
                    user: { select: { id: true, fullName: true, phone: true, email: true } },
                  },
                },
              },
            },
          },
        })
        .then((rows) => {
          const m = new Map<bigint, ResolvedCustomerSummary>();
          for (const r of rows) {
            const c = r.booking?.customer;
            if (c?.user) {
              m.set(r.id, toCustomerSummary({ ...c.user, customerProfile: c }, c.id));
            }
          }
          lookupMaps.contracts = m;
        })
    );
  }

  const statementIds = Array.from(
    new Set([...getIds('booking_statements'), ...getIds('statements')])
  );
  if (statementIds.length > 0 && prisma.bookingStatement?.findMany) {
    jobs.push(
      prisma.bookingStatement
        .findMany({
          where: { id: { in: statementIds } },
          select: {
            id: true,
            booking: {
              select: {
                customer: {
                  select: {
                    id: true,
                    telegramUsername: true,
                    user: { select: { id: true, fullName: true, phone: true, email: true } },
                  },
                },
              },
            },
          },
        })
        .then((rows) => {
          const m = new Map<bigint, ResolvedCustomerSummary>();
          for (const r of rows) {
            const c = r.booking?.customer;
            if (c?.user) {
              m.set(r.id, toCustomerSummary({ ...c.user, customerProfile: c }, c.id));
            }
          }
          lookupMaps.booking_statements = m;
          lookupMaps.statements = m;
        })
    );
  }

  const invoiceIds = getIds('invoices');
  if (invoiceIds.length > 0 && prisma.invoice?.findMany) {
    jobs.push(
      prisma.invoice
        .findMany({
          where: { id: { in: invoiceIds } },
          select: {
            id: true,
            booking: {
              select: {
                customer: {
                  select: {
                    id: true,
                    telegramUsername: true,
                    user: { select: { id: true, fullName: true, phone: true, email: true } },
                  },
                },
              },
            },
          },
        })
        .then((rows) => {
          const m = new Map<bigint, ResolvedCustomerSummary>();
          for (const r of rows) {
            const c = r.booking?.customer;
            if (c?.user) {
              m.set(r.id, toCustomerSummary({ ...c.user, customerProfile: c }, c.id));
            }
          }
          lookupMaps.invoices = m;
        })
    );
  }

  const paymentIds = getIds('payments');
  if (paymentIds.length > 0 && prisma.payment?.findMany) {
    jobs.push(
      prisma.payment
        .findMany({
          where: { id: { in: paymentIds } },
          select: {
            id: true,
            customer: {
              select: {
                id: true,
                telegramUsername: true,
                user: { select: { id: true, fullName: true, phone: true, email: true } },
              },
            },
          },
        })
        .then((rows) => {
          const m = new Map<bigint, ResolvedCustomerSummary>();
          for (const r of rows) {
            if (r.customer?.user) {
              m.set(
                r.id,
                toCustomerSummary({ ...r.customer.user, customerProfile: r.customer }, r.customer.id)
              );
            }
          }
          lookupMaps.payments = m;
        })
    );
  }

  const deliveryIds = Array.from(
    new Set([...getIds('external_deliveries'), ...getIds('deliveries')])
  );
  if (deliveryIds.length > 0 && prisma.externalDelivery?.findMany) {
    jobs.push(
      prisma.externalDelivery
        .findMany({
          where: { id: { in: deliveryIds } },
          select: {
            id: true,
            customer: {
              select: {
                id: true,
                telegramUsername: true,
                user: { select: { id: true, fullName: true, phone: true, email: true } },
              },
            },
          },
        })
        .then((rows) => {
          const m = new Map<bigint, ResolvedCustomerSummary>();
          for (const r of rows) {
            if (r.customer?.user) {
              m.set(
                r.id,
                toCustomerSummary({ ...r.customer.user, customerProfile: r.customer }, r.customer.id)
              );
            }
          }
          lookupMaps.external_deliveries = m;
          lookupMaps.deliveries = m;
        })
    );
  }

  const feedbackIds = getIds('feedback');
  if (feedbackIds.length > 0 && prisma.feedback?.findMany) {
    jobs.push(
      prisma.feedback
        .findMany({
          where: { id: { in: feedbackIds } },
          select: {
            id: true,
            customer: {
              select: {
                id: true,
                telegramUsername: true,
                user: { select: { id: true, fullName: true, phone: true, email: true } },
              },
            },
          },
        })
        .then((rows) => {
          const m = new Map<bigint, ResolvedCustomerSummary>();
          for (const r of rows) {
            if (r.customer?.user) {
              m.set(
                r.id,
                toCustomerSummary({ ...r.customer.user, customerProfile: r.customer }, r.customer.id)
              );
            }
          }
          lookupMaps.feedback = m;
        })
    );
  }

  await Promise.all(jobs);

  for (const n of notifications) {
    if (!n.relatedEntityType || n.relatedEntityId === null) continue;
    const typeMap = lookupMaps[n.relatedEntityType.toLowerCase()];
    const resolved = typeMap?.get(n.relatedEntityId);
    if (resolved) {
      mapByNotificationId.set(n.id, resolved);
    }
  }

  return mapByNotificationId;
}

function enrichNotificationDto(
  n: RawNotificationRow,
  customer?: ResolvedCustomerSummary | null
) {
  return {
    ...n,
    category: deriveNotificationCategory(n),
    senderSource: 'SYSTEM_GENERATED',
    customerUserId: customer ? customer.userId.toString() : null,
  };
}

function matchesSearchText(
  searchLower: string,
  n: RawNotificationRow,
  customer?: ResolvedCustomerSummary | null
): boolean {
  if (!searchLower) return true;
  if (
    n.title.toLowerCase().includes(searchLower) ||
    n.message.toLowerCase().includes(searchLower)
  ) {
    return true;
  }
  if (customer) {
    if (
      customer.fullName.toLowerCase().includes(searchLower) ||
      (customer.phone && customer.phone.toLowerCase().includes(searchLower)) ||
      (customer.email && customer.email.toLowerCase().includes(searchLower)) ||
      (customer.telegramUsername && customer.telegramUsername.toLowerCase().includes(searchLower))
    ) {
      return true;
    }
  }
  return false;
}

function matchesCustomerProfileSearch(searchLower: string, c: ResolvedCustomerSummary): boolean {
  if (!searchLower) return true;
  return (
    c.fullName.toLowerCase().includes(searchLower) ||
    (Boolean(c.phone) && c.phone!.toLowerCase().includes(searchLower)) ||
    (Boolean(c.email) && c.email!.toLowerCase().includes(searchLower)) ||
    (Boolean(c.telegramUsername) && c.telegramUsername!.toLowerCase().includes(searchLower))
  );
}

export async function listMyNotifications(userId: bigint, query: ListNotificationsQuery) {
  const where: Prisma.NotificationWhereInput = {
    userId,
    ...(query.unreadOnly && { readAt: null }),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);

  return serializeData({
    items: items.map((n) => enrichNotificationDto(n)),
    unreadCount,
    pagination: {
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize) || 1,
    },
  });
}

export async function listNotificationConversations(input: {
  userId: bigint;
  role: UserRole;
  query: ListConversationsQuery;
}) {
  const { userId, role, query } = input;
  const searchLower = query.search?.trim().toLowerCase() ?? '';
  const categoryFilter: NotificationCategoryFilter = query.category ?? 'ALL';

  const allNotifications = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });

  const totalUnreadCount = allNotifications.reduce((acc, n) => acc + (n.readAt ? 0 : 1), 0);

  if (role === UserRole.CUSTOMER) {
    // Strict customer isolation: never read other users or customer profiles
    const matching = allNotifications.filter((n) => {
      const cat = deriveNotificationCategory(n);
      if (categoryFilter !== 'ALL' && cat !== categoryFilter) return false;
      if (query.status === 'unread' && n.readAt !== null) return false;
      if (query.status === 'read' && n.readAt === null) return false;
      if (searchLower && !matchesSearchText(searchLower, n, null)) return false;
      return true;
    });

    const studioMsgs = matching.filter((n) => deriveNotificationCategory(n) !== 'SYSTEM');
    const systemMsgs = matching.filter((n) => deriveNotificationCategory(n) === 'SYSTEM');

    const studioUnread = allNotifications.filter(
      (n) => !n.readAt && deriveNotificationCategory(n) !== 'SYSTEM'
    ).length;
    const systemUnread = allNotifications.filter(
      (n) => !n.readAt && deriveNotificationCategory(n) === 'SYSTEM'
    ).length;

    const studioConversation = {
      conversationKey: 'studio',
      kind: 'STUDIO' as const,
      title: 'Deva Photography Studio',
      customer: null,
      latestNotification: studioMsgs[0] ? enrichNotificationDto(studioMsgs[0]) : null,
      lastActivityAt: studioMsgs[0]?.createdAt ?? null,
      unreadCount: studioUnread,
      totalCount: studioMsgs.length,
    };

    const systemConversation =
      systemMsgs.length > 0
        ? {
            conversationKey: 'system',
            kind: 'SYSTEM' as const,
            title: 'Account & System Notices',
            customer: null,
            latestNotification: enrichNotificationDto(systemMsgs[0]),
            lastActivityAt: systemMsgs[0].createdAt,
            unreadCount: systemUnread,
            totalCount: systemMsgs.length,
          }
        : null;

    const visibleConversations =
      studioMsgs.length > 0 || (query.status !== 'unread' && categoryFilter === 'ALL' && !searchLower)
        ? [studioConversation]
        : [];

    return serializeData({
      conversations: visibleConversations,
      systemConversation,
      unreadCount: totalUnreadCount,
      pagination: {
        total: visibleConversations.length,
        page: 1,
        pageSize: query.pageSize,
        totalPages: 1,
      },
    });
  }

  // ADMIN view: group notifications by associated customer + separate System Notifications bucket
  const [resolvedMap, activeCustomerProfiles] = await Promise.all([
    batchResolveNotificationCustomers(allNotifications),
    prisma.customerProfile?.findMany
      ? prisma.customerProfile.findMany({
          where: { user: { role: UserRole.CUSTOMER, isActive: true } },
          select: {
            id: true,
            telegramUsername: true,
            user: {
              select: { id: true, fullName: true, phone: true, email: true },
            },
          },
          orderBy: { user: { fullName: 'asc' } },
          take: 250,
        })
      : Promise.resolve([]),
  ]);

  type Bucket = {
    conversationKey: string;
    customer: ResolvedCustomerSummary;
    notifications: RawNotificationRow[];
    unreadTotal: number;
  };

  const customerBuckets = new Map<string, Bucket>();
  const systemNotificationsAll: RawNotificationRow[] = [];

  for (const profile of activeCustomerProfiles) {
    if (!profile.user) continue;
    const key = `customer:${profile.user.id.toString()}`;
    customerBuckets.set(key, {
      conversationKey: key,
      customer: toCustomerSummary({ ...profile.user, customerProfile: profile }, profile.id),
      notifications: [],
      unreadTotal: 0,
    });
  }

  for (const n of allNotifications) {
    const resolved = resolvedMap.get(n.id);
    if (!resolved) {
      systemNotificationsAll.push(n);
      continue;
    }

    const key = `customer:${resolved.userId.toString()}`;
    let bucket = customerBuckets.get(key);
    if (!bucket) {
      bucket = {
        conversationKey: key,
        customer: resolved,
        notifications: [],
        unreadTotal: 0,
      };
      customerBuckets.set(key, bucket);
    }
    bucket.notifications.push(n);
    if (!n.readAt) bucket.unreadTotal += 1;
  }

  const builtCustomerConversations = [];
  for (const bucket of customerBuckets.values()) {
    const filteredNotifications = bucket.notifications.filter((n) => {
      const cat = deriveNotificationCategory(n);
      if (categoryFilter !== 'ALL' && cat !== categoryFilter) return false;
      if (query.status === 'unread' && n.readAt !== null) return false;
      if (query.status === 'read' && n.readAt === null) return false;
      if (searchLower && !matchesSearchText(searchLower, n, bucket.customer)) return false;
      return true;
    });

    const isZeroNotificationCustomer = bucket.notifications.length === 0;
    const customerMatchesSearch = matchesCustomerProfileSearch(searchLower, bucket.customer);

    if (query.status === 'unread') {
      if (filteredNotifications.length === 0) continue;
    } else if (query.status === 'read') {
      if (filteredNotifications.length === 0) continue;
    } else if (query.status === 'recent') {
      if (filteredNotifications.length === 0) continue;
    } else {
      // 'all'
      if (isZeroNotificationCustomer) {
        if (categoryFilter !== 'ALL') continue;
        if (searchLower && !customerMatchesSearch) continue;
      } else if (filteredNotifications.length === 0) {
        continue;
      }
    }

    const latest = filteredNotifications[0] ?? null;
    builtCustomerConversations.push({
      conversationKey: bucket.conversationKey,
      kind: 'CUSTOMER' as const,
      title: bucket.customer.fullName,
      customer: {
        ...bucket.customer,
        userId: bucket.customer.userId.toString(),
        customerProfileId: bucket.customer.customerProfileId?.toString() ?? null,
      },
      latestNotification: latest ? enrichNotificationDto(latest, bucket.customer) : null,
      lastActivityAt: latest?.createdAt ?? null,
      unreadCount: bucket.notifications.filter(
        (n) =>
          !n.readAt &&
          (categoryFilter === 'ALL' || deriveNotificationCategory(n) === categoryFilter)
      ).length,
      totalCount: filteredNotifications.length,
    });
  }

  // Sort: newest activity first; empty customers (0 notifications) at bottom alphabetically
  builtCustomerConversations.sort((a, b) => {
    if (a.lastActivityAt && b.lastActivityAt) {
      return b.lastActivityAt.getTime() - a.lastActivityAt.getTime();
    }
    if (a.lastActivityAt && !b.lastActivityAt) return -1;
    if (!a.lastActivityAt && b.lastActivityAt) return 1;
    return a.title.localeCompare(b.title);
  });

  const filteredSystemNotifications = systemNotificationsAll.filter((n) => {
    const cat = deriveNotificationCategory(n);
    if (categoryFilter !== 'ALL' && cat !== categoryFilter) return false;
    if (query.status === 'unread' && n.readAt !== null) return false;
    if (query.status === 'read' && n.readAt === null) return false;
    if (searchLower && !matchesSearchText(searchLower, n, null)) return false;
    return true;
  });

  const systemUnreadCount = systemNotificationsAll.filter(
    (n) =>
      !n.readAt &&
      (categoryFilter === 'ALL' || deriveNotificationCategory(n) === categoryFilter)
  ).length;

  const systemConversation =
    filteredSystemNotifications.length > 0 ||
    (systemNotificationsAll.length > 0 && !searchLower && query.status === 'all' && categoryFilter === 'ALL')
      ? {
          conversationKey: 'system',
          kind: 'SYSTEM' as const,
          title: 'System Notifications',
          customer: null,
          latestNotification: filteredSystemNotifications[0]
            ? enrichNotificationDto(filteredSystemNotifications[0])
            : null,
          lastActivityAt: filteredSystemNotifications[0]?.createdAt ?? null,
          unreadCount: systemUnreadCount,
          totalCount: filteredSystemNotifications.length,
        }
      : null;

  const total = builtCustomerConversations.length;
  const skip = (query.page - 1) * query.pageSize;
  const pagedConversations = builtCustomerConversations.slice(skip, skip + query.pageSize);

  return serializeData({
    conversations: pagedConversations,
    systemConversation,
    unreadCount: totalUnreadCount,
    pagination: {
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize) || 1,
    },
  });
}

async function resolveConversationNotificationScope(input: {
  userId: bigint;
  role: UserRole;
  conversationKey: string;
}) {
  const { userId, role, conversationKey } = input;

  if (role === UserRole.CUSTOMER && conversationKey.startsWith('customer:')) {
    throw AppError.forbidden(
      'You do not have permission to access another customer conversation.',
      'FORBIDDEN'
    );
  }
  if (role === UserRole.ADMIN && conversationKey === 'studio') {
    throw AppError.badRequest('Invalid admin conversation key.', 'INVALID_CONVERSATION');
  }

  const allNotifications = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
  });

  if (role === UserRole.CUSTOMER) {
    const matched = allNotifications.filter((n) => {
      const cat = deriveNotificationCategory(n);
      return conversationKey === 'system' ? cat === 'SYSTEM' : cat !== 'SYSTEM';
    });

    return {
      conversation: {
        conversationKey,
        kind: conversationKey === 'system' ? ('SYSTEM' as const) : ('STUDIO' as const),
        title:
          conversationKey === 'system'
            ? 'Account & System Notices'
            : 'Deva Photography Studio',
        customer: null,
      },
      notifications: matched.map((n) => enrichNotificationDto(n)),
      rawNotifications: matched,
    };
  }

  const resolvedMap = await batchResolveNotificationCustomers(allNotifications);

  if (conversationKey === 'system') {
    const systemRows = allNotifications.filter((n) => !resolvedMap.has(n.id));
    return {
      conversation: {
        conversationKey: 'system',
        kind: 'SYSTEM' as const,
        title: 'System Notifications',
        customer: null,
      },
      notifications: systemRows.map((n) => enrichNotificationDto(n)),
      rawNotifications: systemRows,
    };
  }

  const targetCustomerUserId = BigInt(conversationKey.slice('customer:'.length));
  const customerRows = allNotifications.filter(
    (n) => resolvedMap.get(n.id)?.userId === targetCustomerUserId
  );

  let customer: ResolvedCustomerSummary | null =
    customerRows.length > 0 ? (resolvedMap.get(customerRows[0].id) ?? null) : null;

  if (!customer) {
    const userRow = await prisma.user.findUnique({
      where: { id: targetCustomerUserId },
      select: {
        id: true,
        fullName: true,
        phone: true,
        email: true,
        role: true,
        customerProfile: { select: { id: true, telegramUsername: true } },
      },
    });
    if (!userRow || userRow.role !== UserRole.CUSTOMER) {
      throw AppError.notFound('Customer conversation not found.', 'CONVERSATION_NOT_FOUND');
    }
    customer = toCustomerSummary(userRow);
  }

  return {
    conversation: {
      conversationKey,
      kind: 'CUSTOMER' as const,
      title: customer.fullName,
      customer: {
        ...customer,
        userId: customer.userId.toString(),
        customerProfileId: customer.customerProfileId?.toString() ?? null,
      },
    },
    notifications: customerRows.map((n) => enrichNotificationDto(n, customer)),
    rawNotifications: customerRows,
  };
}

export async function getConversationDetail(input: {
  userId: bigint;
  role: UserRole;
  conversationKey: string;
  query: GetConversationDetailQuery;
}) {
  const scope = await resolveConversationNotificationScope(input);
  const { query } = input;
  const searchLower = query.search?.trim().toLowerCase() ?? '';

  const filtered = scope.notifications.filter((n) => {
    if (query.category !== 'ALL' && n.category !== query.category) return false;
    if (query.status === 'unread' && n.readAt !== null) return false;
    if (query.status === 'read' && n.readAt === null) return false;
    if (
      searchLower &&
      !n.title.toLowerCase().includes(searchLower) &&
      !n.message.toLowerCase().includes(searchLower)
    ) {
      return false;
    }
    return true;
  });

  const total = filtered.length;
  const skip = (query.page - 1) * query.pageSize;
  const paged = filtered.slice(skip, skip + query.pageSize);
  const unreadInConversation = scope.rawNotifications.filter((n) => !n.readAt).length;
  const totalUnreadCount = await getMyUnreadNotificationCount(input.userId);

  return serializeData({
    conversation: {
      ...scope.conversation,
      unreadCount: unreadInConversation,
      totalCount: scope.rawNotifications.length,
    },
    messages: paged,
    unreadCount: totalUnreadCount,
    pagination: {
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize) || 1,
    },
  });
}

export async function markConversationAsRead(input: {
  userId: bigint;
  role: UserRole;
  conversationKey: string;
  notificationIds?: bigint[];
}) {
  const scope = await resolveConversationNotificationScope(input);
  const unreadIds = scope.rawNotifications
    .filter((n) => !n.readAt)
    .map((n) => n.id);

  const requestedSet = input.notificationIds
    ? new Set(input.notificationIds.map((id) => id.toString()))
    : null;

  const idsToMark = requestedSet
    ? unreadIds.filter((id) => requestedSet.has(id.toString()))
    : unreadIds;

  let updatedCount = 0;
  if (idsToMark.length > 0) {
    const res = await prisma.notification.updateMany({
      where: {
        userId: input.userId,
        id: { in: idsToMark },
        readAt: null,
      },
      data: { readAt: new Date() },
    });
    updatedCount = res.count;
  }

  const unreadCount = await getMyUnreadNotificationCount(input.userId);
  return {
    updatedCount,
    unreadCount,
    conversationUnreadCount: Math.max(0, unreadIds.length - updatedCount),
  };
}

export async function deleteConversationNotifications(input: {
  userId: bigint;
  role: UserRole;
  conversationKey: string;
}) {
  const scope = await resolveConversationNotificationScope(input);
  const ids = scope.rawNotifications.map((n) => n.id);

  let deletedCount = 0;
  if (ids.length > 0) {
    const res = await prisma.notification.deleteMany({
      where: {
        userId: input.userId,
        id: { in: ids },
      },
    });
    deletedCount = res.count;
  }

  const unreadCount = await getMyUnreadNotificationCount(input.userId);
  return {
    deletedCount,
    unreadCount,
  };
}

export async function getMyUnreadNotificationCount(userId: bigint): Promise<number> {
  return prisma.notification.count({
    where: { userId, readAt: null },
  });
}

export async function markNotificationAsRead(userId: bigint, notificationId: bigint) {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });

  if (!existing) {
    throw AppError.notFound('Notification not found.', 'NOTIFICATION_NOT_FOUND');
  }
  if (existing.userId !== userId) {
    throw AppError.forbidden(
      'You do not have permission to access this notification.',
      'FORBIDDEN'
    );
  }

  const notification = existing.readAt
    ? existing
    : await prisma.notification.update({
        where: { id: existing.id },
        data: { readAt: new Date() },
      });

  const unreadCount = await getMyUnreadNotificationCount(userId);

  return serializeData({
    notification: enrichNotificationDto(notification),
    unreadCount,
  });
}

export async function markNotificationAsUnread(userId: bigint, notificationId: bigint) {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });

  if (!existing) {
    throw AppError.notFound('Notification not found.', 'NOTIFICATION_NOT_FOUND');
  }
  if (existing.userId !== userId) {
    throw AppError.forbidden(
      'You do not have permission to modify this notification.',
      'FORBIDDEN'
    );
  }

  const notification = existing.readAt
    ? await prisma.notification.update({
        where: { id: existing.id },
        data: { readAt: null },
      })
    : existing;

  const unreadCount = await getMyUnreadNotificationCount(userId);

  return serializeData({
    notification: enrichNotificationDto(notification),
    unreadCount,
  });
}

export async function markAllNotificationsAsRead(userId: bigint) {
  const now = new Date();
  const result = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: now },
  });

  return {
    updatedCount: result.count,
    unreadCount: 0,
  };
}

export async function deleteMyNotification(userId: bigint, notificationId: bigint) {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });
  if (!existing) {
    throw AppError.notFound('Notification not found.', 'NOTIFICATION_NOT_FOUND');
  }
  if (existing.userId !== userId) {
    throw AppError.forbidden(
      'You do not have permission to delete this notification.',
      'FORBIDDEN'
    );
  }

  await prisma.notification.delete({ where: { id: existing.id } });
  const unreadCount = await getMyUnreadNotificationCount(userId);
  return { deletedNotificationId: existing.id.toString(), unreadCount };
}
