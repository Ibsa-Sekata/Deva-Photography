import { z } from 'zod';

export const NOTIFICATION_CATEGORY_VALUES = [
  'ALL',
  'BOOKING',
  'PAYMENT',
  'INVOICE',
  'APPOINTMENT',
  'DELIVERY',
  'ACCOUNT',
  'SYSTEM',
] as const;

export const listNotificationsQuerySchema = z.object({
  unreadOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .default('false'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const listConversationsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['all', 'unread', 'read', 'recent']).default('all'),
  category: z.enum(NOTIFICATION_CATEGORY_VALUES).default('ALL'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export const conversationKeyParamSchema = z.object({
  conversationKey: z
    .string()
    .trim()
    .regex(/^(system|studio|customer:\d+)$/, 'Invalid conversation key.'),
});

export const getConversationDetailQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['all', 'unread', 'read']).default('all'),
  category: z.enum(NOTIFICATION_CATEGORY_VALUES).default('ALL'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(100),
});

export const markConversationReadBodySchema = z
  .object({
    notificationIds: z.array(z.coerce.bigint().positive()).max(500).optional(),
  })
  .optional();

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;
export type ListConversationsQuery = z.infer<typeof listConversationsQuerySchema>;
export type GetConversationDetailQuery = z.infer<typeof getConversationDetailQuerySchema>;
export type MarkConversationReadBody = z.infer<typeof markConversationReadBodySchema>;
export type NotificationCategoryFilter = (typeof NOTIFICATION_CATEGORY_VALUES)[number];
