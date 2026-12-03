import { z } from 'zod';

const bigIntId = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^[1-9]\d*$/, `Invalid ${label}.`)
    .transform((val) => BigInt(val));

export const idParamSchema = z.object({ id: bigIntId('resource ID') });
export const serviceIdParamSchema = z.object({ serviceId: bigIntId('service ID') });
export const bookingIdParamSchema = z.object({ bookingId: bigIntId('booking ID') });
export const invoiceIdParamSchema = z.object({ invoiceId: bigIntId('invoice ID') });
export const jobIdParamSchema = z.object({ jobId: bigIntId('job ID') });
export const photoIdParamSchema = z.object({ photoId: bigIntId('photo ID') });

export const paymentReceiptParamsSchema = z.object({
  paymentId: bigIntId('payment ID'),
  receiptId: bigIntId('receipt ID'),
});
