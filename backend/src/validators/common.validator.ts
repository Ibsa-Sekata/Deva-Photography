import { z } from 'zod';

export const idParamSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[1-9]\d*$/, 'Invalid resource ID.')
    .transform((val) => BigInt(val)),
});

export const serviceIdParamSchema = z.object({
  serviceId: z
    .string()
    .trim()
    .regex(/^[1-9]\d*$/, 'Invalid service ID.')
    .transform((val) => BigInt(val)),
});
