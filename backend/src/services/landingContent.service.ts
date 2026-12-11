import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { serializeData } from '../utils/serializer';
import {
  extractLandingMediaRelativePath,
  removePrivateFile,
  saveValidatedLandingImageFile,
} from '../utils/upload';
import {
  CreatePortfolioItemInput,
  ReorderPortfolioInput,
  UpdatePortfolioItemInput,
  UpdateServiceImageMetaInput,
} from '../validators/landingContent.validator';
import { recordAuditLog } from './audit.service';

export async function cleanupUnreferencedLandingMedia(
  imageUrls: Array<string | null | undefined>,
  context = 'landing-media-cleanup'
): Promise<void> {
  const uniqueUrls = Array.from(
    new Set(imageUrls.filter((u): u is string => typeof u === 'string' && u.trim().length > 0))
  );

  for (const imageUrl of uniqueUrls) {
    const relativePath = extractLandingMediaRelativePath(imageUrl);
    if (!relativePath) continue;

    const [portfolioRefs, serviceRefs] = await Promise.all([
      prisma.portfolioItem.count({ where: { imageUrl } }),
      prisma.service.count({ where: { imageUrl } }),
    ]);

    if (portfolioRefs === 0 && serviceRefs === 0) {
      await removePrivateFile(relativePath, { context });
    }
  }
}

export async function listPublicPortfolioItems() {
  const items = await prisma.portfolioItem.findMany({
    where: { isActive: true },
    orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
  });
  return serializeData(items);
}

export async function listAdminPortfolioItems() {
  const items = await prisma.portfolioItem.findMany({
    orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
  });
  return serializeData(items);
}

export async function createPortfolioItemByAdmin(input: {
  adminUserId: bigint;
  data: CreatePortfolioItemInput;
  file?: Express.Multer.File;
  ipAddress?: string;
}) {
  if (!input.file) {
    throw AppError.badRequest('Please upload a JPG, PNG, or WEBP portfolio image.', 'IMAGE_FILE_REQUIRED');
  }

  const savedFile = await saveValidatedLandingImageFile({
    file: input.file,
    folder: 'portfolio',
  });

  try {
    const created = await prisma.$transaction(async (tx) => {
      let resolvedOrder = input.data.displayOrder;
      if (resolvedOrder === undefined) {
        const maxOrder = await tx.portfolioItem.aggregate({
          _max: { displayOrder: true },
        });
        resolvedOrder = (maxOrder._max.displayOrder ?? 0) + 1;
      }

      const item = await tx.portfolioItem.create({
        data: {
          title: input.data.title,
          subtitle: input.data.subtitle ?? null,
          category: input.data.category,
          imageUrl: savedFile.publicUrl,
          altText: input.data.altText ?? input.data.title,
          objectPosition: input.data.objectPosition,
          naturalOrientation: input.data.naturalOrientation,
          displayOrder: resolvedOrder,
          isActive: input.data.isActive,
          createdBy: input.adminUserId,
        },
      });

      await recordAuditLog({
        userId: input.adminUserId,
        action: 'PORTFOLIO_ITEM_CREATED',
        entityType: 'portfolio_items',
        entityId: item.id,
        newValues: {
          title: item.title,
          category: item.category,
          displayOrder: item.displayOrder,
          isActive: item.isActive,
          imageUrl: item.imageUrl,
        },
        ipAddress: input.ipAddress,
        tx,
      });

      return item;
    });

    return serializeData(created);
  } catch (err) {
    await removePrivateFile(savedFile.relativePath, { context: 'portfolio-create-rollback' });
    throw err;
  }
}

export async function updatePortfolioItemByAdmin(input: {
  adminUserId: bigint;
  itemId: bigint;
  data: UpdatePortfolioItemInput;
  ipAddress?: string;
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.portfolioItem.findUnique({ where: { id: input.itemId } });
    if (!existing) {
      throw AppError.notFound('Portfolio item not found.', 'PORTFOLIO_ITEM_NOT_FOUND');
    }

    const item = await tx.portfolioItem.update({
      where: { id: input.itemId },
      data: {
        ...(input.data.title !== undefined && { title: input.data.title }),
        ...(input.data.subtitle !== undefined && { subtitle: input.data.subtitle }),
        ...(input.data.category !== undefined && { category: input.data.category }),
        ...(input.data.altText !== undefined && { altText: input.data.altText }),
        ...(input.data.objectPosition !== undefined && { objectPosition: input.data.objectPosition }),
        ...(input.data.naturalOrientation !== undefined && {
          naturalOrientation: input.data.naturalOrientation,
        }),
        ...(input.data.displayOrder !== undefined && { displayOrder: input.data.displayOrder }),
        ...(input.data.isActive !== undefined && { isActive: input.data.isActive }),
      },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'PORTFOLIO_ITEM_UPDATED',
      entityType: 'portfolio_items',
      entityId: item.id,
      oldValues: {
        title: existing.title,
        subtitle: existing.subtitle,
        category: existing.category,
        displayOrder: existing.displayOrder,
        isActive: existing.isActive,
      },
      newValues: {
        title: item.title,
        subtitle: item.subtitle,
        category: item.category,
        displayOrder: item.displayOrder,
        isActive: item.isActive,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return item;
  });

  return serializeData(updated);
}

export async function replacePortfolioItemImageByAdmin(input: {
  adminUserId: bigint;
  itemId: bigint;
  file?: Express.Multer.File;
  ipAddress?: string;
}) {
  if (!input.file) {
    throw AppError.badRequest('Please select an image file to upload.', 'IMAGE_FILE_REQUIRED');
  }

  const existing = await prisma.portfolioItem.findUnique({ where: { id: input.itemId } });
  if (!existing) {
    throw AppError.notFound('Portfolio item not found.', 'PORTFOLIO_ITEM_NOT_FOUND');
  }

  const savedFile = await saveValidatedLandingImageFile({
    file: input.file,
    folder: 'portfolio',
  });

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const item = await tx.portfolioItem.update({
        where: { id: input.itemId },
        data: {
          imageUrl: savedFile.publicUrl,
        },
      });

      await recordAuditLog({
        userId: input.adminUserId,
        action: 'PORTFOLIO_IMAGE_REPLACED',
        entityType: 'portfolio_items',
        entityId: item.id,
        oldValues: { imageUrl: existing.imageUrl },
        newValues: { imageUrl: item.imageUrl },
        ipAddress: input.ipAddress,
        tx,
      });

      return item;
    });

    if (existing.imageUrl !== savedFile.publicUrl) {
      await cleanupUnreferencedLandingMedia([existing.imageUrl], `portfolio-replace:${existing.id}`);
    }

    return serializeData(updated);
  } catch (err) {
    await removePrivateFile(savedFile.relativePath, { context: 'portfolio-replace-rollback' });
    throw err;
  }
}

export async function reorderPortfolioItemsByAdmin(input: {
  adminUserId: bigint;
  data: ReorderPortfolioInput;
  ipAddress?: string;
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const uniqueIds = Array.from(new Set(input.data.orderedIds));
    const existingRows = await tx.portfolioItem.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true },
    });
    if (existingRows.length !== uniqueIds.length) {
      throw AppError.badRequest(
        'One or more portfolio items in the reorder request do not exist.',
        'PORTFOLIO_ITEM_NOT_FOUND'
      );
    }

    for (let i = 0; i < uniqueIds.length; i += 1) {
      await tx.portfolioItem.update({
        where: { id: uniqueIds[i] },
        data: { displayOrder: i + 1 },
      });
    }

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'PORTFOLIO_REORDERED',
      entityType: 'portfolio_items',
      newValues: { orderedIds: uniqueIds },
      ipAddress: input.ipAddress,
      tx,
    });

    return tx.portfolioItem.findMany({
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
    });
  });

  return serializeData(updated);
}

export async function deletePortfolioItemByAdmin(input: {
  adminUserId: bigint;
  itemId: bigint;
  ipAddress?: string;
}) {
  const deleted = await prisma.$transaction(async (tx) => {
    const existing = await tx.portfolioItem.findUnique({ where: { id: input.itemId } });
    if (!existing) {
      throw AppError.notFound('Portfolio item not found.', 'PORTFOLIO_ITEM_NOT_FOUND');
    }

    await tx.portfolioItem.delete({ where: { id: input.itemId } });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'PORTFOLIO_ITEM_DELETED',
      entityType: 'portfolio_items',
      entityId: existing.id,
      oldValues: {
        title: existing.title,
        category: existing.category,
        imageUrl: existing.imageUrl,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return existing;
  });

  await cleanupUnreferencedLandingMedia([deleted.imageUrl], `portfolio-delete:${deleted.id}`);

  return serializeData({ deletedId: deleted.id, title: deleted.title });
}

export async function setServiceImageByAdmin(input: {
  adminUserId: bigint;
  serviceId: bigint;
  file?: Express.Multer.File;
  data: UpdateServiceImageMetaInput;
  ipAddress?: string;
}) {
  if (!input.file) {
    throw AppError.badRequest('Please select a JPG, PNG, or WEBP service image.', 'IMAGE_FILE_REQUIRED');
  }

  const existing = await prisma.service.findUnique({ where: { id: input.serviceId } });
  if (!existing) {
    throw AppError.notFound('Service not found.', 'SERVICE_NOT_FOUND');
  }

  const savedFile = await saveValidatedLandingImageFile({
    file: input.file,
    folder: 'services',
  });

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const service = await tx.service.update({
        where: { id: input.serviceId },
        data: {
          imageUrl: savedFile.publicUrl,
          imageAlt:
            input.data.imageAlt !== undefined
              ? input.data.imageAlt
              : existing.imageAlt ?? existing.name,
        },
      });

      await recordAuditLog({
        userId: input.adminUserId,
        action: 'SERVICE_IMAGE_UPDATED',
        entityType: 'services',
        entityId: service.id,
        oldValues: { imageUrl: existing.imageUrl, imageAlt: existing.imageAlt },
        newValues: { imageUrl: service.imageUrl, imageAlt: service.imageAlt },
        ipAddress: input.ipAddress,
        tx,
      });

      return service;
    });

    if (existing.imageUrl && existing.imageUrl !== savedFile.publicUrl) {
      await cleanupUnreferencedLandingMedia([existing.imageUrl], `service-image-replace:${existing.id}`);
    }

    return serializeData(updated);
  } catch (err) {
    await removePrivateFile(savedFile.relativePath, { context: 'service-image-rollback' });
    throw err;
  }
}

export async function removeServiceImageByAdmin(input: {
  adminUserId: bigint;
  serviceId: bigint;
  ipAddress?: string;
}) {
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.service.findUnique({ where: { id: input.serviceId } });
    if (!existing) {
      throw AppError.notFound('Service not found.', 'SERVICE_NOT_FOUND');
    }

    const service = await tx.service.update({
      where: { id: input.serviceId },
      data: {
        imageUrl: null,
        imageAlt: null,
      },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'SERVICE_IMAGE_REMOVED',
      entityType: 'services',
      entityId: service.id,
      oldValues: { imageUrl: existing.imageUrl, imageAlt: existing.imageAlt },
      newValues: { imageUrl: null, imageAlt: null },
      ipAddress: input.ipAddress,
      tx,
    });

    return { service, oldImageUrl: existing.imageUrl };
  });

  if (result.oldImageUrl) {
    await cleanupUnreferencedLandingMedia([result.oldImageUrl], `service-image-remove:${result.service.id}`);
  }

  return serializeData(result.service);
}
