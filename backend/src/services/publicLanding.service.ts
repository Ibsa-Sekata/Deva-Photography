import { BookingStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { serializeData } from '../utils/serializer';
import * as serviceService from './service.service';

export function formatPublicClientName(fullName?: string | null): string {
  const cleaned = (fullName ?? '').trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return 'Verified Client';
  }
  const parts = cleaned.split(' ');
  if (parts.length === 1) {
    return parts[0];
  }
  const lastInitial = parts[parts.length - 1].charAt(0).toUpperCase();
  return `${parts[0]} ${lastInitial}.`;
}

export async function getPublicLandingData() {
  const [settings, services, visibleFeedback, feedbackAggregates, completedBookingsCount] =
    await Promise.all([
      prisma.studioSetting.findFirst({
        orderBy: { id: 'asc' },
        select: {
          studioName: true,
          studioPhone: true,
          studioEmail: true,
          studioAddress: true,
          currencyCode: true,
          depositPercentage: true,
          includedRevisionRounds: true,
          workingDays: true,
          workStartTime: true,
          workEndTime: true,
          defaultAppointmentDurationMinutes: true,
        },
      }),
      serviceService.listPublicServices(),
      prisma.feedback.findMany({
        where: { isHidden: false },
        orderBy: [{ rating: 'desc' }, { createdAt: 'desc' }],
        take: 6,
        select: {
          id: true,
          rating: true,
          comment: true,
          adminResponse: true,
          reviewedAt: true,
          createdAt: true,
          booking: {
            select: {
              service: { select: { name: true } },
              package: { select: { name: true } },
            },
          },
          customer: {
            select: {
              user: { select: { fullName: true } },
            },
          },
        },
      }),
      prisma.feedback.aggregate({
        where: { isHidden: false },
        _avg: { rating: true },
        _count: { _all: true },
      }),
      prisma.booking.count({
        where: { status: BookingStatus.COMPLETED },
      }),
    ]);

  const activePackagesCount = (
    services as Array<{ packages?: unknown[] }>
  ).reduce((sum, s) => sum + (Array.isArray(s.packages) ? s.packages.length : 0), 0);

  const testimonials = visibleFeedback.map((item) => ({
    id: item.id,
    rating: item.rating,
    comment: item.comment,
    adminResponse: item.adminResponse ?? null,
    isReviewed: item.reviewedAt !== null,
    createdAt: item.createdAt,
    serviceName: item.booking?.service?.name ?? null,
    packageName: item.booking?.package?.name ?? null,
    clientName: formatPublicClientName(item.customer?.user?.fullName),
  }));

  return serializeData({
    studio: {
      studioName: settings?.studioName ?? 'Deva Photography Studio',
      currencyCode: settings?.currencyCode ?? 'ETB',
      depositPercentage: settings ? Number(settings.depositPercentage) : 30,
      includedRevisionRounds: settings?.includedRevisionRounds ?? 2,
    },
    services,
    testimonials,
    metrics: {
      activeServicesCount: services.length,
      activePackagesCount,
      completedBookingsCount,
      visibleTestimonialsCount: feedbackAggregates._count._all,
      averageRating:
        feedbackAggregates._avg.rating !== null
          ? Number(feedbackAggregates._avg.rating.toFixed(1))
          : null,
    },
  });
}
