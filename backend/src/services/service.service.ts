import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { serializeData } from '../utils/serializer';
import { removePrivateFiles } from '../utils/upload';
import {
  CreateServiceInput,
  UpdateServiceInput,
} from '../validators/service.validator';
import { recordAuditLog } from './audit.service';
import { cleanupUnreferencedLandingMedia } from './landingContent.service';
import {
  deleteBookingSubtreesInTx,
  getServiceDeleteSummary,
} from './cascadeDelete.helpers';

function toDecimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value.toFixed(2));
}

export async function listPublicServices() {
  const services = await prisma.service.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
  });

  return serializeData(services);
}

export async function getPublicServiceById(serviceId: bigint) {
  const service = await prisma.service.findFirst({
    where: { id: serviceId, isActive: true },
  });

  if (!service) {
    throw AppError.notFound('Service not found.', 'SERVICE_NOT_FOUND');
  }

  return serializeData(service);
}

export async function listAdminServices(isActive?: boolean) {
  const services = await prisma.service.findMany({
    where: isActive !== undefined ? { isActive } : undefined,
    orderBy: { createdAt: 'desc' },
  });

  return serializeData(services);
}

export async function getAdminServiceById(serviceId: bigint) {
  const service = await prisma.service.findUnique({
    where: { id: serviceId },
  });

  if (!service) {
    throw AppError.notFound('Service not found.', 'SERVICE_NOT_FOUND');
  }

  return serializeData(service);
}

export async function createService(input: {
  adminUserId: bigint;
  data: CreateServiceInput;
  ipAddress?: string;
}) {
  const created = await prisma.$transaction(async (tx) => {
    const service = await tx.service.create({
      data: {
        name: input.data.name,
        description: input.data.description ?? null,
        basePrice:
          input.data.basePrice !== undefined && input.data.basePrice !== null
            ? toDecimal(input.data.basePrice)
            : null,
        durationMinutes: input.data.durationMinutes ?? null,
        isActive: input.data.isActive ?? true,
      },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'SERVICE_CREATED',
      entityType: 'services',
      entityId: service.id,
      newValues: input.data,
      ipAddress: input.ipAddress,
      tx,
    });

    return service;
  });

  return serializeData(created);
}

export async function updateService(input: {
  adminUserId: bigint;
  serviceId: bigint;
  data: UpdateServiceInput;
  ipAddress?: string;
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.service.findUnique({ where: { id: input.serviceId } });
    if (!existing) {
      throw AppError.notFound('Service not found.', 'SERVICE_NOT_FOUND');
    }

    const service = await tx.service.update({
      where: { id: input.serviceId },
      data: {
        ...(input.data.name !== undefined && { name: input.data.name }),
        ...(input.data.description !== undefined && { description: input.data.description }),
        ...(input.data.basePrice !== undefined && {
          basePrice:
            input.data.basePrice !== null ? toDecimal(input.data.basePrice) : null,
        }),
        ...(input.data.durationMinutes !== undefined && {
          durationMinutes: input.data.durationMinutes,
        }),
        ...(input.data.isActive !== undefined && { isActive: input.data.isActive }),
      },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'SERVICE_UPDATED',
      entityType: 'services',
      entityId: service.id,
      oldValues: {
        name: existing.name,
        basePrice: existing.basePrice,
        durationMinutes: existing.durationMinutes,
        isActive: existing.isActive,
      },
      newValues: input.data,
      ipAddress: input.ipAddress,
      tx,
    });

    return service;
  });

  return serializeData(updated);
}

export async function setServiceActiveStatus(input: {
  adminUserId: bigint;
  serviceId: bigint;
  isActive: boolean;
  ipAddress?: string;
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.service.findUnique({ where: { id: input.serviceId } });
    if (!existing) {
      throw AppError.notFound('Service not found.', 'SERVICE_NOT_FOUND');
    }

    const service = await tx.service.update({
      where: { id: input.serviceId },
      data: { isActive: input.isActive },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: input.isActive ? 'SERVICE_REACTIVATED' : 'SERVICE_DEACTIVATED',
      entityType: 'services',
      entityId: service.id,
      oldValues: { isActive: existing.isActive },
      newValues: { isActive: service.isActive },
      ipAddress: input.ipAddress,
      tx,
    });

    return service;
  });

  return serializeData(updated);
}

export { getServiceDeleteSummary };

export async function deleteServiceByAdmin(input: {
  adminUserId: bigint;
  serviceId: bigint;
  ipAddress?: string;
}) {
  const deleted = await prisma.$transaction(async (tx) => {
    const existing = await tx.service.findUnique({
      where: { id: input.serviceId },
    });
    if (!existing) {
      throw AppError.notFound('Service not found.', 'SERVICE_NOT_FOUND');
    }

    const dependentBookings = await tx.booking.findMany({
      where: {
        OR: [
          { serviceId: existing.id },
          { package: { serviceId: existing.id } },
        ],
      },
      select: { id: true },
    });

    const bookingRes = await deleteBookingSubtreesInTx(
      tx,
      dependentBookings.map((b) => b.id)
    );

    const removedPackages = await tx.servicePackage.deleteMany({
      where: { serviceId: existing.id },
    });
    await tx.service.delete({ where: { id: existing.id } });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'SERVICE_DELETED',
      entityType: 'services',
      entityId: existing.id,
      oldValues: {
        name: existing.name,
        basePrice: existing.basePrice,
        packagesRemovedCount: removedPackages.count,
        deletionType: 'CASCADING_PERMANENT_DELETE',
        deletedCounts: bookingRes.counts,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      deletedServiceId: existing.id,
      name: existing.name,
      deletedCounts: {
        ...bookingRes.counts,
        packages: removedPackages.count,
      },
      filePaths: bookingRes.filePaths,
      imageUrl: existing.imageUrl,
    };
  });

  if (deleted.filePaths.length > 0) {
    await removePrivateFiles(deleted.filePaths, {
      context: `delete-service:${deleted.deletedServiceId.toString()}`,
    });
  }
  if (deleted.imageUrl) {
    await cleanupUnreferencedLandingMedia(
      [deleted.imageUrl],
      `delete-service:${deleted.deletedServiceId.toString()}`
    );
  }

  return serializeData({
    deletedServiceId: deleted.deletedServiceId,
    name: deleted.name,
    deletedCounts: deleted.deletedCounts,
  });
}
