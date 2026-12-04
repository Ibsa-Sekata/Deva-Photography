import {
  AssetType,
  AssignmentStatus,
  BookingStatus,
  GalleryStatus,
  JobStatus,
  Prisma,
  RevisionStatus,
  SelectionType,
  UserRole,
} from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { generateReferenceCode } from '../utils/refCode';
import { serializeData } from '../utils/serializer';
import { removePrivateFile, saveValidatedPhotoFile } from '../utils/upload';
import {
  AssignPhotographerInput,
  CreateJobInput,
  CreateRevisionRequestInput,
  PublishGalleryInput,
  UpdateJobProgressInput,
  UpdateRevisionStatusInput,
  UploadPhotoBodyInput,
} from '../validators/jobGallery.validator';
import { recordAuditLog } from './audit.service';
import {
  notifyActiveAdmins,
  notifyActiveJobPhotographer,
  requireCustomerProfileId,
  requirePhotographerProfileId,
  safeDispatchNotifications,
} from './domainHelpers';

const ACTIVE_ASSIGNMENT_STATUSES: AssignmentStatus[] = [
  AssignmentStatus.ASSIGNED,
  AssignmentStatus.ACCEPTED,
];

const jobDetailInclude = {
  booking: {
    select: {
      id: true,
      bookingNumber: true,
      requestedDate: true,
      requestedStartTime: true,
      location: true,
      customerRequirements: true,
      status: true,
      service: { select: { id: true, name: true } },
      package: { select: { id: true, name: true, includedPhotos: true } },
      customer: {
        select: {
          id: true,
          user: { select: { id: true, fullName: true, phone: true } },
        },
      },
    },
  },
  assignments: {
    include: {
      photographer: {
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true } },
        },
      },
    },
    orderBy: { assignedAt: 'desc' as const },
  },
  gallery: true,
  photoAssets: {
    include: {
      selections: true,
      revisionRequests: { orderBy: { createdAt: 'desc' as const } },
    },
    orderBy: { uploadedAt: 'desc' as const },
  },
};

export async function createJobForBooking(input: {
  adminUserId: bigint;
  bookingId: bigint;
  data: CreateJobInput;
  ipAddress?: string;
}) {
  const created = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: {
        service: true,
        photographyJob: true,
        customer: true,
      },
    });

    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }
    if (booking.photographyJob) {
      throw AppError.conflict(
        'A photography job already exists for this booking.',
        'JOB_ALREADY_EXISTS'
      );
    }
    if (
      booking.status !== BookingStatus.CONFIRMED &&
      booking.status !== BookingStatus.IN_PROGRESS
    ) {
      throw AppError.badRequest(
        'A photography job can only be created from a CONFIRMED booking.',
        'BOOKING_NOT_CONFIRMED'
      );
    }

    if (input.data.photographerProfileId) {
      const photographer = await tx.photographerProfile.findUnique({
        where: { id: input.data.photographerProfileId },
        include: { user: { select: { isActive: true, role: true } } },
      });
      if (
        !photographer ||
        !photographer.user.isActive ||
        photographer.user.role !== UserRole.PHOTOGRAPHER
      ) {
        throw AppError.notFound(
          'Active photographer profile not found.',
          'PHOTOGRAPHER_NOT_FOUND'
        );
      }
    }

    const job = await tx.photographyJob.create({
      data: {
        bookingId: booking.id,
        jobNumber: generateReferenceCode('JOB'),
        scheduledAt: input.data.scheduledAt ? new Date(input.data.scheduledAt) : null,
        status: input.data.photographerProfileId
          ? JobStatus.SCHEDULED
          : JobStatus.NOT_STARTED,
        shootNotes: input.data.shootNotes ?? null,
        createdBy: input.adminUserId,
        gallery: {
          create: {
            customerId: booking.customerId,
            title: `${booking.service.name} — ${booking.bookingNumber}`,
            status: GalleryStatus.DRAFT,
          },
        },
        ...(input.data.photographerProfileId && {
          assignments: {
            create: {
              photographerId: input.data.photographerProfileId,
              assignedBy: input.adminUserId,
              assignmentStatus: AssignmentStatus.ASSIGNED,
            },
          },
        }),
      },
      include: jobDetailInclude,
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'PHOTOGRAPHY_JOB_CREATED',
      entityType: 'photography_jobs',
      entityId: job.id,
      newValues: {
        bookingId: booking.id,
        jobNumber: job.jobNumber,
        photographerProfileId: input.data.photographerProfileId ?? null,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return job;
  });

  const activeAssignee = created.assignments.find((a) =>
    ACTIVE_ASSIGNMENT_STATUSES.includes(a.assignmentStatus)
  );
  if (activeAssignee?.photographer?.user?.id) {
    await safeDispatchNotifications([
      {
        userId: activeAssignee.photographer.user.id,
        title: `New Job Assignment: ${created.jobNumber}`,
        message: `You have been assigned to photography job ${created.jobNumber} (${created.booking.service.name}).`,
        type: 'JOB',
        relatedEntityType: 'photography_jobs',
        relatedEntityId: created.id,
        eventKey: `PHOTO_JOB_ASSIGNED:${created.id}:${activeAssignee.photographer.user.id}:${activeAssignee.assignedAt.getTime()}`,
      },
    ]);
  }

  return serializeData(created);
}

export async function assignPhotographerToJob(input: {
  adminUserId: bigint;
  jobId: bigint;
  data: AssignPhotographerInput;
  ipAddress?: string;
}) {
  const result = await prisma.$transaction(async (tx) => {
    const job = await tx.photographyJob.findUnique({
      where: { id: input.jobId },
      include: {
        assignments: {
          include: {
            photographer: { select: { userId: true } },
          },
        },
      },
    });
    if (!job) {
      throw AppError.notFound('Photography job not found.', 'JOB_NOT_FOUND');
    }

    const photographer = await tx.photographerProfile.findUnique({
      where: { id: input.data.photographerProfileId },
      include: { user: { select: { id: true, isActive: true, role: true } } },
    });
    if (
      !photographer ||
      !photographer.user.isActive ||
      photographer.user.role !== UserRole.PHOTOGRAPHER
    ) {
      throw AppError.notFound(
        'Active photographer profile not found.',
        'PHOTOGRAPHER_NOT_FOUND'
      );
    }

    const existingActive = job.assignments.find((a) =>
      ACTIVE_ASSIGNMENT_STATUSES.includes(a.assignmentStatus)
    );
    let previousPhotographerUserId: bigint | null = null;

    if (
      existingActive &&
      existingActive.photographerId !== input.data.photographerProfileId
    ) {
      if (!input.data.replaceExisting) {
        throw AppError.conflict(
          'This job already has an active photographer assignment. Pass replaceExisting: true to reassign.',
          'ACTIVE_ASSIGNMENT_EXISTS'
        );
      }

      previousPhotographerUserId = existingActive.photographer.userId;

      await tx.jobAssignment.update({
        where: { id: existingActive.id },
        data: { assignmentStatus: AssignmentStatus.REMOVED },
      });
    } else if (
      existingActive &&
      existingActive.photographerId === input.data.photographerProfileId
    ) {
      throw AppError.conflict(
        'This photographer is already actively assigned to the job.',
        'ALREADY_ASSIGNED'
      );
    }

    const saved = await tx.jobAssignment.upsert({
      where: {
        jobId_photographerId: {
          jobId: job.id,
          photographerId: input.data.photographerProfileId,
        },
      },
      update: {
        assignmentStatus: AssignmentStatus.ASSIGNED,
        assignedBy: input.adminUserId,
        assignedAt: new Date(),
      },
      create: {
        jobId: job.id,
        photographerId: input.data.photographerProfileId,
        assignedBy: input.adminUserId,
        assignmentStatus: AssignmentStatus.ASSIGNED,
      },
      include: {
        photographer: {
          include: { user: { select: { id: true, fullName: true, email: true } } },
        },
      },
    });

    if (job.status === JobStatus.NOT_STARTED) {
      await tx.photographyJob.update({
        where: { id: job.id },
        data: { status: JobStatus.SCHEDULED },
      });
    }

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'PHOTOGRAPHER_ASSIGNED',
      entityType: 'job_assignments',
      entityId: saved.id,
      newValues: {
        jobId: job.id,
        photographerId: input.data.photographerProfileId,
        replaceExisting: input.data.replaceExisting,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      saved,
      jobId: job.id,
      jobNumber: job.jobNumber,
      newPhotographerUserId: photographer.user.id,
      previousPhotographerUserId,
    };
  });

  const toSend = [
    {
      userId: result.newPhotographerUserId,
      title: result.previousPhotographerUserId
        ? `Job Assignment Changed: ${result.jobNumber}`
        : `New Job Assignment: ${result.jobNumber}`,
      message: `You have been assigned to photography job ${result.jobNumber}.`,
      type: 'JOB',
      relatedEntityType: 'photography_jobs',
      relatedEntityId: result.jobId,
      eventKey: `PHOTO_JOB_ASSIGNED:${result.jobId}:${result.newPhotographerUserId}:${result.saved.assignedAt.getTime()}`,
    },
  ];

  if (result.previousPhotographerUserId) {
    toSend.push({
      userId: result.previousPhotographerUserId,
      title: `Job Reassigned: ${result.jobNumber}`,
      message: `Your assignment on photography job ${result.jobNumber} has been reassigned to another photographer.`,
      type: 'JOB',
      relatedEntityType: 'photography_jobs',
      relatedEntityId: result.jobId,
      eventKey: `PHOTO_JOB_REASSIGNED:${result.jobId}:${result.previousPhotographerUserId}:${result.saved.assignedAt.getTime()}`,
    });
  }

  await safeDispatchNotifications(toSend);

  return serializeData(result.saved);
}

export async function listAdminJobs() {
  const jobs = await prisma.photographyJob.findMany({
    include: jobDetailInclude,
    orderBy: { createdAt: 'desc' },
  });
  return serializeData(jobs);
}

export async function getAdminJobById(jobId: bigint) {
  const job = await prisma.photographyJob.findUnique({
    where: { id: jobId },
    include: jobDetailInclude,
  });
  if (!job) {
    throw AppError.notFound('Photography job not found.', 'JOB_NOT_FOUND');
  }
  return serializeData(job);
}

async function assertPhotographerAssignedToJob(
  userId: bigint,
  jobId: bigint,
  requireActiveOnly = false
): Promise<{ photographerProfileId: bigint; assignmentId: bigint }> {
  const photographerProfileId = await requirePhotographerProfileId(userId);
  const allowedStatuses = requireActiveOnly
    ? ACTIVE_ASSIGNMENT_STATUSES
    : [AssignmentStatus.ASSIGNED, AssignmentStatus.ACCEPTED, AssignmentStatus.COMPLETED];

  const assignment = await prisma.jobAssignment.findFirst({
    where: {
      jobId,
      photographerId: photographerProfileId,
      assignmentStatus: { in: allowedStatuses },
    },
    select: { id: true },
  });

  if (!assignment) {
    throw AppError.forbidden(
      'You are not assigned to this photography job.',
      'JOB_ACCESS_DENIED'
    );
  }

  return { photographerProfileId, assignmentId: assignment.id };
}

export async function listPhotographerJobs(userId: bigint) {
  const photographerProfileId = await requirePhotographerProfileId(userId);

  const jobs = await prisma.photographyJob.findMany({
    where: {
      assignments: {
        some: {
          photographerId: photographerProfileId,
          assignmentStatus: {
            in: [AssignmentStatus.ASSIGNED, AssignmentStatus.ACCEPTED, AssignmentStatus.COMPLETED],
          },
        },
      },
    },
    include: jobDetailInclude,
    orderBy: { createdAt: 'desc' },
  });

  return serializeData(jobs);
}

export async function getPhotographerJobById(userId: bigint, jobId: bigint) {
  await assertPhotographerAssignedToJob(userId, jobId);

  const job = await prisma.photographyJob.findUnique({
    where: { id: jobId },
    include: jobDetailInclude,
  });
  if (!job) {
    throw AppError.notFound('Photography job not found.', 'JOB_NOT_FOUND');
  }
  return serializeData(job);
}

export async function updateJobProgressByPhotographer(input: {
  userId: bigint;
  jobId: bigint;
  data: UpdateJobProgressInput;
  ipAddress?: string;
}) {
  const { assignmentId } = await assertPhotographerAssignedToJob(
    input.userId,
    input.jobId,
    true
  );

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.photographyJob.findUnique({
      where: { id: input.jobId },
      include: { booking: true },
    });
    if (!existing) {
      throw AppError.notFound('Photography job not found.', 'JOB_NOT_FOUND');
    }

    const nextAssignmentStatus =
      input.data.status === JobStatus.COMPLETED
        ? AssignmentStatus.COMPLETED
        : AssignmentStatus.ACCEPTED;

    await tx.jobAssignment.update({
      where: { id: assignmentId },
      data: { assignmentStatus: nextAssignmentStatus },
    });

    const job = await tx.photographyJob.update({
      where: { id: input.jobId },
      data: {
        status: input.data.status,
        ...(input.data.shootNotes !== undefined && { shootNotes: input.data.shootNotes }),
      },
      include: jobDetailInclude,
    });

    if (
      (input.data.status === JobStatus.IN_PROGRESS ||
        input.data.status === JobStatus.EDITING) &&
      existing.booking.status === BookingStatus.CONFIRMED
    ) {
      await tx.booking.update({
        where: { id: existing.bookingId },
        data: { status: BookingStatus.IN_PROGRESS },
      });
    } else if (input.data.status === JobStatus.COMPLETED) {
      await tx.booking.update({
        where: { id: existing.bookingId },
        data: { status: BookingStatus.READY_FOR_PUBLICATION },
      });
    }

    await recordAuditLog({
      userId: input.userId,
      action: 'JOB_PROGRESS_UPDATED',
      entityType: 'photography_jobs',
      entityId: job.id,
      oldValues: { status: existing.status },
      newValues: { status: job.status },
      ipAddress: input.ipAddress,
      tx,
    });

    return job;
  });

  const progressLabels: Partial<Record<JobStatus, string>> = {
    IN_PROGRESS: 'Your photography session is now in progress.',
    EDITING: 'Your photos are currently in post-production editing.',
    CUSTOMER_REVIEW: 'Your photography job is ready for your review.',
    COMPLETED: 'Your photography job production has been completed.',
  };

  if (updated.booking?.customer?.user?.id && progressLabels[updated.status]) {
    await safeDispatchNotifications([
      {
        userId: updated.booking.customer.user.id,
        title: `Shoot Progress: ${updated.booking.bookingNumber}`,
        message: progressLabels[updated.status]!,
        type: 'JOB',
        relatedEntityType: 'photography_jobs',
        relatedEntityId: updated.id,
        eventKey: `JOB_PROGRESS_CUSTOMER:${updated.id}:${updated.status}:${updated.updatedAt.getTime()}`,
      },
    ]);
  }

  return serializeData(updated);
}

export async function uploadJobPhoto(input: {
  userId: bigint;
  role: UserRole;
  jobId: bigint;
  data: UploadPhotoBodyInput;
  file?: Express.Multer.File;
  ipAddress?: string;
}) {
  if (!input.file) {
    throw AppError.badRequest('Photo file is required.', 'PHOTO_FILE_REQUIRED');
  }

  if (input.role === UserRole.PHOTOGRAPHER) {
    await assertPhotographerAssignedToJob(input.userId, input.jobId, true);
  } else if (input.role !== UserRole.ADMIN) {
    throw AppError.forbidden('Only assigned photographers or admins may upload job photos.', 'FORBIDDEN');
  }

  const job = await prisma.photographyJob.findUnique({
    where: { id: input.jobId },
    include: { gallery: true, booking: { include: { service: true } } },
  });
  if (!job) {
    throw AppError.notFound('Photography job not found.', 'JOB_NOT_FOUND');
  }

  const savedFile = await saveValidatedPhotoFile({
    file: input.file,
    jobId: job.id,
  });

  try {
    const asset = await prisma.$transaction(async (tx) => {
      let galleryId = job.gallery?.id ?? null;

      if (
        !galleryId &&
        (input.data.assetType === AssetType.PREVIEW ||
          input.data.assetType === AssetType.FINAL)
      ) {
        const createdGallery = await tx.gallery.create({
          data: {
            jobId: job.id,
            customerId: job.booking.customerId,
            title: `${job.booking.service.name} — ${job.booking.bookingNumber}`,
            status: GalleryStatus.DRAFT,
          },
        });
        galleryId = createdGallery.id;
      }

      const createdAsset = await tx.photoAsset.create({
        data: {
          jobId: job.id,
          galleryId,
          uploadedBy: input.userId,
          assetType: input.data.assetType,
          filePath: savedFile.relativePath,
          originalFilename: savedFile.originalFilename,
          mimeType: savedFile.mimeType,
          fileSizeBytes: savedFile.fileSizeBytes,
          caption: input.data.caption ?? null,
          isPublished: false,
        },
      });

      await recordAuditLog({
        userId: input.userId,
        action: 'PHOTO_ASSET_UPLOADED',
        entityType: 'photo_assets',
        entityId: createdAsset.id,
        newValues: {
          jobId: job.id,
          assetType: createdAsset.assetType,
          originalFilename: createdAsset.originalFilename,
        },
        ipAddress: input.ipAddress,
        tx,
      });

      return createdAsset;
    });

    return serializeData(asset);
  } catch (err) {
    await removePrivateFile(savedFile.relativePath);
    throw err;
  }
}

export async function listJobPhotos(input: {
  userId: bigint;
  role: UserRole;
  jobId: bigint;
}) {
  if (input.role === UserRole.PHOTOGRAPHER) {
    await assertPhotographerAssignedToJob(input.userId, input.jobId);
  } else if (input.role !== UserRole.ADMIN) {
    throw AppError.forbidden('You do not have permission to list raw job assets.', 'FORBIDDEN');
  }

  const job = await prisma.photographyJob.findUnique({
    where: { id: input.jobId },
    select: { id: true },
  });
  if (!job) {
    throw AppError.notFound('Photography job not found.', 'JOB_NOT_FOUND');
  }

  const assets = await prisma.photoAsset.findMany({
    where: { jobId: job.id },
    include: {
      selections: true,
      revisionRequests: { orderBy: { createdAt: 'desc' } },
    },
    orderBy: { uploadedAt: 'desc' },
  });

  return serializeData(assets);
}

export async function publishJobGalleryByAdmin(input: {
  adminUserId: bigint;
  jobId: bigint;
  data: PublishGalleryInput;
  ipAddress?: string;
}) {
  const result = await prisma.$transaction(async (tx) => {
    const job = await tx.photographyJob.findUnique({
      where: { id: input.jobId },
      include: {
        gallery: true,
        booking: { include: { service: true, customer: true } },
        photoAssets: true,
      },
    });
    if (!job) {
      throw AppError.notFound('Photography job not found.', 'JOB_NOT_FOUND');
    }

    const targetAssetType =
      input.data.mode === 'PREVIEW' ? AssetType.PREVIEW : AssetType.FINAL;
    const matchingAssets = job.photoAssets.filter((a) => a.assetType === targetAssetType);
    if (matchingAssets.length === 0) {
      throw AppError.badRequest(
        `Cannot publish ${input.data.mode} gallery because no ${targetAssetType} assets exist for this job.`,
        'NO_ASSETS_TO_PUBLISH'
      );
    }

    const gallery = job.gallery
      ? await tx.gallery.update({
          where: { id: job.gallery.id },
          data: {
            ...(input.data.title && { title: input.data.title }),
            status:
              input.data.mode === 'PREVIEW'
                ? GalleryStatus.READY
                : GalleryStatus.PUBLISHED,
            ...(input.data.mode === 'FINAL' && {
              publishedAt: new Date(),
              publishedBy: input.adminUserId,
            }),
          },
        })
      : await tx.gallery.create({
          data: {
            jobId: job.id,
            customerId: job.booking.customerId,
            title:
              input.data.title ?? `${job.booking.service.name} — ${job.booking.bookingNumber}`,
            status:
              input.data.mode === 'PREVIEW'
                ? GalleryStatus.READY
                : GalleryStatus.PUBLISHED,
            ...(input.data.mode === 'FINAL' && {
              publishedAt: new Date(),
              publishedBy: input.adminUserId,
            }),
          },
        });

    await tx.photoAsset.updateMany({
      where: { jobId: job.id, assetType: targetAssetType },
      data: { isPublished: true, galleryId: gallery.id },
    });

    await tx.photographyJob.update({
      where: { id: job.id },
      data: {
        status:
          input.data.mode === 'PREVIEW'
            ? JobStatus.CUSTOMER_REVIEW
            : JobStatus.COMPLETED,
      },
    });

    await tx.booking.update({
      where: { id: job.bookingId },
      data: {
        status:
          input.data.mode === 'PREVIEW'
            ? BookingStatus.AWAITING_CUSTOMER_REVIEW
            : BookingStatus.COMPLETED,
      },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action:
        input.data.mode === 'PREVIEW'
          ? 'GALLERY_PREVIEWS_PUBLISHED'
          : 'GALLERY_FINAL_PUBLISHED',
      entityType: 'galleries',
      entityId: gallery.id,
      newValues: {
        jobId: job.id,
        mode: input.data.mode,
        publishedAssetCount: matchingAssets.length,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    const updatedGallery = await tx.gallery.findUnique({
      where: { id: gallery.id },
      include: {
        photoAssets: { where: { isPublished: true }, orderBy: { uploadedAt: 'asc' } },
      },
    });

    return {
      gallery: updatedGallery!,
      customerUserId: job.booking.customer.userId,
    };
  });

  await safeDispatchNotifications([
    {
      userId: result.customerUserId,
      title:
        input.data.mode === 'PREVIEW'
          ? `Preview Gallery Ready: ${result.gallery.title}`
          : `Final Gallery Published: ${result.gallery.title}`,
      message:
        input.data.mode === 'PREVIEW'
          ? 'Your preview photos are ready for selection and review.'
          : 'Your final edited photographs are now published for download.',
      type: 'GALLERY',
      relatedEntityType: 'galleries',
      relatedEntityId: result.gallery.id,
      eventKey: `GALLERY_PUBLISHED:${result.gallery.id}:${input.data.mode}:${result.gallery.updatedAt.getTime()}`,
    },
  ]);

  return serializeData(result.gallery);
}

export async function listCustomerGalleries(userId: bigint) {
  const customerId = await requireCustomerProfileId(userId);
  const galleries = await prisma.gallery.findMany({
    where: {
      customerId,
      status: { in: [GalleryStatus.READY, GalleryStatus.PUBLISHED] },
    },
    include: {
      job: { select: { id: true, jobNumber: true, status: true } },
      photoAssets: {
        where: { isPublished: true },
        orderBy: { uploadedAt: 'asc' },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });
  return serializeData(galleries);
}

export async function getCustomerGalleryById(userId: bigint, galleryId: bigint) {
  const customerId = await requireCustomerProfileId(userId);
  const gallery = await prisma.gallery.findUnique({
    where: { id: galleryId },
    include: {
      job: { select: { id: true, jobNumber: true, status: true } },
      photoAssets: {
        where: { isPublished: true },
        include: {
          selections: { where: { customerId } },
          revisionRequests: {
            where: { customerId },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { uploadedAt: 'asc' },
      },
    },
  });

  if (!gallery) {
    throw AppError.notFound('Gallery not found.', 'GALLERY_NOT_FOUND');
  }
  if (gallery.customerId !== customerId) {
    throw AppError.forbidden('You do not have access to this gallery.', 'FORBIDDEN');
  }
  if (
    gallery.status !== GalleryStatus.READY &&
    gallery.status !== GalleryStatus.PUBLISHED
  ) {
    throw AppError.notFound('Gallery is not yet published.', 'GALLERY_NOT_PUBLISHED');
  }

  return serializeData(gallery);
}

export async function addPhotoSelection(input: {
  userId: bigint;
  photoAssetId: bigint;
  selectionType: SelectionType;
}) {
  const customerId = await requireCustomerProfileId(input.userId);
  const asset = await prisma.photoAsset.findUnique({
    where: { id: input.photoAssetId },
    include: { job: { include: { booking: true } } },
  });

  if (!asset) {
    throw AppError.notFound('Photo asset not found.', 'PHOTO_NOT_FOUND');
  }
  if (asset.job.booking.customerId !== customerId) {
    throw AppError.forbidden('You do not have access to this photo.', 'FORBIDDEN');
  }
  if (!asset.isPublished || asset.assetType === AssetType.ORIGINAL) {
    throw AppError.badRequest(
      'Selections can only be made on published preview or final photos.',
      'PHOTO_NOT_SELECTABLE'
    );
  }

  const selection = await prisma.photoSelection.upsert({
    where: {
      photoAssetId_customerId_selectionType: {
        photoAssetId: asset.id,
        customerId,
        selectionType: input.selectionType,
      },
    },
    update: {},
    create: {
      photoAssetId: asset.id,
      customerId,
      selectionType: input.selectionType,
    },
  });

  if (input.selectionType === SelectionType.FINAL_APPROVAL) {
    await notifyActiveAdmins({
      title: `Customer Final Photo Approval`,
      message: `Customer approved final photo ${asset.originalFilename} for booking ${asset.job.booking.bookingNumber}.`,
      type: 'GALLERY',
      relatedEntityType: 'galleries',
      relatedEntityId: asset.galleryId ?? asset.jobId,
      eventKey: `ADMIN_FINAL_APPROVAL:${asset.id}:${customerId}`,
    });
  }

  return serializeData(selection);
}

export async function removePhotoSelection(input: {
  userId: bigint;
  photoAssetId: bigint;
  selectionType: SelectionType;
}) {
  const customerId = await requireCustomerProfileId(input.userId);
  await prisma.photoSelection.deleteMany({
    where: {
      photoAssetId: input.photoAssetId,
      customerId,
      selectionType: input.selectionType,
    },
  });
}

export async function createRevisionRequest(input: {
  userId: bigint;
  photoAssetId: bigint;
  data: CreateRevisionRequestInput;
  ipAddress?: string;
}) {
  const customerId = await requireCustomerProfileId(input.userId);

  const created = await prisma.$transaction(async (tx) => {
    const asset = await tx.photoAsset.findUnique({
      where: { id: input.photoAssetId },
      include: { job: { include: { booking: true } } },
    });

    if (!asset) {
      throw AppError.notFound('Photo asset not found.', 'PHOTO_NOT_FOUND');
    }
    if (asset.job.booking.customerId !== customerId) {
      throw AppError.forbidden('You do not have access to this photo.', 'FORBIDDEN');
    }
    if (!asset.isPublished) {
      throw AppError.badRequest(
        'Revisions can only be requested on published photos.',
        'PHOTO_NOT_PUBLISHED'
      );
    }

    const settings = await tx.studioSetting.findFirst({ orderBy: { id: 'asc' } });
    const maxRounds = settings?.includedRevisionRounds ?? 2;

    const existingCount = await tx.revisionRequest.count({
      where: { photoAssetId: asset.id, customerId },
    });
    const nextRound = existingCount + 1;
    if (nextRound > maxRounds) {
      throw AppError.badRequest(
        `Maximum included revision rounds (${maxRounds}) reached for this photo.`,
        'REVISION_LIMIT_EXCEEDED'
      );
    }

    const revision = await tx.revisionRequest.create({
      data: {
        photoAssetId: asset.id,
        customerId,
        roundNumber: nextRound,
        description: input.data.description,
        status: RevisionStatus.OPEN,
      },
    });

    await tx.photographyJob.update({
      where: { id: asset.jobId },
      data: { status: JobStatus.REVISION },
    });

    await tx.booking.update({
      where: { id: asset.job.bookingId },
      data: { status: BookingStatus.REVISION_REQUESTED },
    });

    await recordAuditLog({
      userId: input.userId,
      action: 'REVISION_REQUEST_CREATED',
      entityType: 'revision_requests',
      entityId: revision.id,
      newValues: {
        photoAssetId: asset.id,
        roundNumber: nextRound,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      revision,
      jobId: asset.jobId,
      jobNumber: asset.job.jobNumber,
      galleryId: asset.galleryId,
      bookingNumber: asset.job.booking.bookingNumber,
      filename: asset.originalFilename,
    };
  });

  await notifyActiveAdmins({
    title: `Revision Request Submitted`,
    message: `Customer requested revision round ${created.revision.roundNumber} on ${created.filename} (Booking ${created.bookingNumber}).`,
    type: 'REVISION',
    relatedEntityType: 'galleries',
    relatedEntityId: created.galleryId ?? created.jobId,
    eventKey: `ADMIN_REVISION_CREATED:${created.revision.id}`,
  });

  await notifyActiveJobPhotographer({
    jobId: created.jobId,
    title: `Customer Revision Request: ${created.jobNumber}`,
    message: `Round ${created.revision.roundNumber} revision requested on ${created.filename} for job ${created.jobNumber}.`,
    type: 'REVISION',
    relatedEntityType: 'photography_jobs',
    relatedEntityId: created.jobId,
    eventKey: `PHOTO_REVISION_CREATED:${created.revision.id}`,
  });

  return serializeData(created.revision);
}

export async function updateRevisionStatus(input: {
  userId: bigint;
  role: UserRole;
  revisionId: bigint;
  data: UpdateRevisionStatusInput;
  ipAddress?: string;
}) {
  const revision = await prisma.revisionRequest.findUnique({
    where: { id: input.revisionId },
    include: {
      photoAsset: { select: { jobId: true, galleryId: true, originalFilename: true } },
      customer: { select: { userId: true } },
    },
  });
  if (!revision) {
    throw AppError.notFound('Revision request not found.', 'REVISION_NOT_FOUND');
  }

  if (input.role === UserRole.PHOTOGRAPHER) {
    await assertPhotographerAssignedToJob(
      input.userId,
      revision.photoAsset.jobId,
      true
    );
  } else if (input.role !== UserRole.ADMIN) {
    throw AppError.forbidden('You do not have permission to update revision requests.', 'FORBIDDEN');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.revisionRequest.update({
      where: { id: revision.id },
      data: {
        status: input.data.status,
        handledBy: input.userId,
        ...(input.data.status === RevisionStatus.COMPLETED ||
        input.data.status === RevisionStatus.DECLINED
          ? { resolvedAt: new Date() }
          : {}),
      },
    });

    await recordAuditLog({
      userId: input.userId,
      action: 'REVISION_STATUS_UPDATED',
      entityType: 'revision_requests',
      entityId: revision.id,
      oldValues: { status: revision.status },
      newValues: { status: saved.status },
      ipAddress: input.ipAddress,
      tx,
    });

    return saved;
  });

  await safeDispatchNotifications([
    {
      userId: revision.customer.userId,
      title: `Revision Request ${updated.status}`,
      message: `Your revision request for ${revision.photoAsset.originalFilename} is now ${updated.status}.`,
      type: 'GALLERY',
      relatedEntityType: 'galleries',
      relatedEntityId: revision.photoAsset.galleryId ?? revision.photoAsset.jobId,
      eventKey: `REVISION_UPDATED:${updated.id}:${updated.status}:${Date.now()}`,
    },
  ]);

  return serializeData(updated);
}

export async function getAuthorizedPhotoForDownload(input: {
  userId: bigint;
  role: UserRole;
  photoId: bigint;
}) {
  const asset = await prisma.photoAsset.findUnique({
    where: { id: input.photoId },
    include: {
      gallery: true,
      job: { include: { booking: true } },
    },
  });

  if (!asset) {
    throw AppError.notFound('Photo asset not found.', 'PHOTO_NOT_FOUND');
  }

  if (input.role === UserRole.ADMIN) {
    return {
      relativePath: asset.filePath,
      mimeType: asset.mimeType,
      originalFilename: asset.originalFilename,
    };
  }

  if (input.role === UserRole.PHOTOGRAPHER) {
    await assertPhotographerAssignedToJob(input.userId, asset.jobId);
    return {
      relativePath: asset.filePath,
      mimeType: asset.mimeType,
      originalFilename: asset.originalFilename,
    };
  }

  // CUSTOMER strict ownership & publication enforcement (BR-20 / AT-11)
  const customerId = await requireCustomerProfileId(input.userId);
  if (asset.job.booking.customerId !== customerId) {
    throw AppError.forbidden('You do not have access to this photo.', 'FORBIDDEN');
  }

  if (!asset.isPublished || asset.assetType === AssetType.ORIGINAL) {
    throw AppError.forbidden(
      'This photo is not published for customer access.',
      'PHOTO_NOT_PUBLISHED'
    );
  }

  if (
    asset.assetType === AssetType.FINAL &&
    asset.gallery?.status !== GalleryStatus.PUBLISHED
  ) {
    throw AppError.forbidden(
      'Final photographs cannot be downloaded until Admin publishes the final gallery.',
      'FINAL_GALLERY_NOT_PUBLISHED'
    );
  }

  return {
    relativePath: asset.filePath,
    mimeType: asset.mimeType,
    originalFilename: asset.originalFilename,
  };
}
