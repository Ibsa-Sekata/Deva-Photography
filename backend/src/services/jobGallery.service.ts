import {
  AssetType,
  AssignmentStatus,
  BookingStatus,
  GalleryStatus,
  JobStatus,
  PhotoReviewStatus,
  PhotoStage,
  Prisma,
  RevisionStatus,
  SelectionType,
  UserRole,
} from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { generateReferenceCode } from '../utils/refCode';
import { serializeData } from '../utils/serializer';
import {
  readPrivateFileBuffer,
  removePrivateFile,
  saveValidatedPhotoFile,
} from '../utils/upload';
import { buildZipArchive } from '../utils/zip';
import {
  AdminReviewPhotoInput,
  AssignPhotographerInput,
  CreateJobInput,
  CreateRevisionRequestInput,
  DeliverGalleryInput,
  PublishGalleryInput,
  UpdateJobProgressInput,
  UpdatePhotoStageInput,
  UpdateRevisionStatusInput,
  UploadEditedVersionBodyInput,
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
  gallery: {
    include: {
      publishedByUser: { select: { id: true, fullName: true } },
      deliveredByUser: { select: { id: true, fullName: true } },
    },
  },
  photoAssets: {
    include: {
      uploadedByUser: { select: { id: true, fullName: true } },
      reviewedByUser: { select: { id: true, fullName: true } },
      parentAsset: {
        select: { id: true, originalFilename: true, assetType: true, stage: true },
      },
      versions: {
        include: {
          uploadedByUser: { select: { id: true, fullName: true } },
          reviewedByUser: { select: { id: true, fullName: true } },
        },
        orderBy: { versionNumber: 'desc' as const },
      },
      selections: true,
      revisionRequests: { orderBy: { createdAt: 'desc' as const } },
    },
    orderBy: { uploadedAt: 'desc' as const },
  },
};

async function resolveMaxPhotoSizeMb(): Promise<number> {
  const setting = await prisma.studioSetting.findFirst({
    orderBy: { id: 'asc' },
    select: { maxPhotoSizeMb: true },
  });
  return setting?.maxPhotoSizeMb ?? env.MAX_PHOTO_SIZE_MB;
}

function resolveInitialStageAndReview(input: {
  assetType: AssetType;
  role: UserRole;
  requestedStage?: PhotoStage;
}): { stage: PhotoStage; reviewStatus: PhotoReviewStatus } {
  if (input.assetType === AssetType.ORIGINAL) {
    return {
      stage: PhotoStage.ORIGINAL_UPLOADED,
      reviewStatus: PhotoReviewStatus.APPROVED,
    };
  }
  if (input.assetType === AssetType.FINAL) {
    if (input.role === UserRole.ADMIN) {
      return {
        stage:
          input.requestedStage === PhotoStage.DELIVERED
            ? PhotoStage.DELIVERED
            : PhotoStage.FINAL_APPROVED,
        reviewStatus: PhotoReviewStatus.APPROVED,
      };
    }
    return {
      stage:
        input.requestedStage === PhotoStage.EDITED_UPLOADED
          ? PhotoStage.EDITED_UPLOADED
          : PhotoStage.ADMIN_REVIEW,
      reviewStatus: PhotoReviewStatus.PENDING,
    };
  }
  // PREVIEW
  return {
    stage:
      input.requestedStage &&
      input.requestedStage !== PhotoStage.FINAL_APPROVED &&
      input.requestedStage !== PhotoStage.DELIVERED
        ? input.requestedStage
        : PhotoStage.EDITED_UPLOADED,
    reviewStatus:
      input.role === UserRole.ADMIN
        ? PhotoReviewStatus.APPROVED
        : PhotoReviewStatus.PENDING,
  };
}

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

interface SavedPhotoFileMeta {
  relativePath: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: bigint;
  fileHash: string;
  width: number | null;
  height: number | null;
}

async function persistNewPhotoAssetInTx(
  tx: Prisma.TransactionClient,
  input: {
    userId: bigint;
    role: UserRole;
    job: {
      id: bigint;
      bookingId: bigint;
      jobNumber: string;
      status: JobStatus;
      gallery: { id: bigint; status: GalleryStatus } | null;
      booking: { customerId: bigint; bookingNumber: string; service: { name: string }; customer: { userId: bigint } };
    };
    data: UploadPhotoBodyInput;
    savedFile: SavedPhotoFileMeta;
    ipAddress?: string;
  }
) {
  let galleryId = input.job.gallery?.id ?? null;

  if (
    !galleryId &&
    (input.data.assetType === AssetType.PREVIEW ||
      input.data.assetType === AssetType.FINAL)
  ) {
    const createdGallery = await tx.gallery.create({
      data: {
        jobId: input.job.id,
        customerId: input.job.booking.customerId,
        title: `${input.job.booking.service.name} — ${input.job.booking.bookingNumber}`,
        status: GalleryStatus.DRAFT,
      },
    });
    galleryId = createdGallery.id;
  }

  let validatedParentId: bigint | null = null;
  if (input.data.parentAssetId) {
    const parent = await tx.photoAsset.findUnique({
      where: { id: input.data.parentAssetId },
      select: { id: true, jobId: true },
    });
    if (!parent || parent.jobId !== input.job.id) {
      throw AppError.badRequest(
        'Parent photo asset does not belong to this job.',
        'INVALID_PARENT_ASSET'
      );
    }
    validatedParentId = parent.id;
  }

  let resolvedRevisionId: bigint | null = null;
  if (input.data.revisionRequestId) {
    const rev = await tx.revisionRequest.findUnique({
      where: { id: input.data.revisionRequestId },
      include: { photoAsset: { select: { jobId: true } } },
    });
    if (!rev || rev.photoAsset.jobId !== input.job.id) {
      throw AppError.badRequest(
        'Revision request does not belong to this job.',
        'INVALID_REVISION_REQUEST'
      );
    }
    resolvedRevisionId = rev.id;
    if (rev.status === RevisionStatus.OPEN || rev.status === RevisionStatus.IN_PROGRESS) {
      await tx.revisionRequest.update({
        where: { id: rev.id },
        data: {
          status: RevisionStatus.COMPLETED,
          handledBy: input.userId,
          resolvedAt: new Date(),
        },
      });
    }
  }

  const { stage, reviewStatus } = resolveInitialStageAndReview({
    assetType: input.data.assetType,
    role: input.role,
    requestedStage: input.data.stage,
  });

  const createdAsset = await tx.photoAsset.create({
    data: {
      jobId: input.job.id,
      galleryId,
      uploadedBy: input.userId,
      assetType: input.data.assetType,
      stage,
      reviewStatus,
      ...(input.role === UserRole.ADMIN &&
        reviewStatus === PhotoReviewStatus.APPROVED && {
          reviewedBy: input.userId,
          reviewedAt: new Date(),
        }),
      filePath: input.savedFile.relativePath,
      originalFilename: input.savedFile.originalFilename,
      mimeType: input.savedFile.mimeType,
      fileSizeBytes: input.savedFile.fileSizeBytes,
      fileHash: input.savedFile.fileHash,
      width: input.savedFile.width,
      height: input.savedFile.height,
      category: input.data.category ?? null,
      caption: input.data.caption ?? null,
      currentVersionNumber: 1,
      parentAssetId: validatedParentId,
      revisionRequestId: resolvedRevisionId,
      isPublished: false,
      versions: {
        create: {
          versionNumber: 1,
          assetType: input.data.assetType,
          stage,
          reviewStatus,
          filePath: input.savedFile.relativePath,
          originalFilename: input.savedFile.originalFilename,
          mimeType: input.savedFile.mimeType,
          fileSizeBytes: input.savedFile.fileSizeBytes,
          fileHash: input.savedFile.fileHash,
          width: input.savedFile.width,
          height: input.savedFile.height,
          editingNotes: input.data.editingNotes ?? input.data.caption ?? null,
          uploadedBy: input.userId,
          ...(input.role === UserRole.ADMIN &&
            reviewStatus === PhotoReviewStatus.APPROVED && {
              reviewedBy: input.userId,
              reviewedAt: new Date(),
            }),
          revisionRequestId: resolvedRevisionId,
          isCurrent: true,
        },
      },
    },
    include: {
      uploadedByUser: { select: { id: true, fullName: true } },
      reviewedByUser: { select: { id: true, fullName: true } },
      parentAsset: { select: { id: true, originalFilename: true, assetType: true, stage: true } },
      versions: { orderBy: { versionNumber: 'desc' } },
      selections: true,
      revisionRequests: { orderBy: { createdAt: 'desc' } },
    },
  });

  if (
    validatedParentId &&
    (input.data.assetType === AssetType.PREVIEW || input.data.assetType === AssetType.FINAL)
  ) {
    await tx.photoAsset.updateMany({
      where: {
        id: validatedParentId,
        assetType: AssetType.ORIGINAL,
        stage: PhotoStage.ORIGINAL_UPLOADED,
      },
      data: { stage: PhotoStage.EDITING_IN_PROGRESS },
    });
  }

  await recordAuditLog({
    userId: input.userId,
    action: 'PHOTO_ASSET_UPLOADED',
    entityType: 'photo_assets',
    entityId: createdAsset.id,
    newValues: {
      jobId: input.job.id,
      assetType: createdAsset.assetType,
      stage: createdAsset.stage,
      category: createdAsset.category,
      width: createdAsset.width,
      height: createdAsset.height,
      originalFilename: createdAsset.originalFilename,
    },
    ipAddress: input.ipAddress,
    tx,
  });

  return { createdAsset, resolvedRevisionId };
}

async function emitPostUploadNotifications(input: {
  role: UserRole;
  job: {
    id: bigint;
    jobNumber: string;
    gallery: { id: bigint } | null;
    booking: { customer: { userId: bigint } };
  };
  assets: Array<{ id: bigint; assetType: AssetType; stage: PhotoStage; originalFilename: string }>;
  resolvedRevisionId: bigint | null;
}) {
  if (input.assets.length === 0) return;

  const hasOriginals = input.assets.some((a) => a.assetType === AssetType.ORIGINAL);
  const hasEditedForReview = input.assets.some(
    (a) =>
      a.assetType !== AssetType.ORIGINAL &&
      (a.stage === PhotoStage.ADMIN_REVIEW || a.stage === PhotoStage.EDITED_UPLOADED)
  );

  if (input.role === UserRole.PHOTOGRAPHER && hasOriginals) {
    await notifyActiveAdmins({
      title: `Original Photos Uploaded: ${input.job.jobNumber}`,
      message: `${input.assets.filter((a) => a.assetType === AssetType.ORIGINAL).length} original photograph(s) uploaded for job ${input.job.jobNumber}.`,
      type: 'JOB',
      relatedEntityType: 'photography_jobs',
      relatedEntityId: input.job.id,
      eventKey: `PHOTO_ORIGINALS_UPLOADED:${input.job.id}:${input.assets[0].id}`,
    });
  }

  if (input.role === UserRole.PHOTOGRAPHER && hasEditedForReview) {
    await notifyActiveAdmins({
      title: `Edited Photos Ready for Review: ${input.job.jobNumber}`,
      message: `${input.assets.filter((a) => a.assetType !== AssetType.ORIGINAL).length} edited photograph(s) uploaded for admin review on job ${input.job.jobNumber}.`,
      type: 'GALLERY',
      relatedEntityType: 'photography_jobs',
      relatedEntityId: input.job.id,
      eventKey: `PHOTO_ADMIN_REVIEW_READY:${input.job.id}:${input.assets[0].id}`,
    });
  }

  if (input.resolvedRevisionId) {
    await safeDispatchNotifications([
      {
        userId: input.job.booking.customer.userId,
        title: `Revised Photo Uploaded: ${input.job.jobNumber}`,
        message: `A revised photograph has been uploaded in response to your revision request.`,
        type: 'GALLERY',
        relatedEntityType: 'galleries',
        relatedEntityId: input.job.gallery?.id ?? input.job.id,
        eventKey: `REVISED_PHOTO_UPLOADED:${input.resolvedRevisionId}:${input.assets[0].id}`,
      },
    ]);
  }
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
    include: {
      gallery: true,
      booking: { include: { service: true, customer: true } },
    },
  });
  if (!job) {
    throw AppError.notFound('Photography job not found.', 'JOB_NOT_FOUND');
  }

  const maxSizeMb = await resolveMaxPhotoSizeMb();
  const savedFile = await saveValidatedPhotoFile({
    file: input.file,
    jobId: job.id,
    maxSizeMb,
  });

  try {
    const result = await prisma.$transaction((tx) =>
      persistNewPhotoAssetInTx(tx, {
        userId: input.userId,
        role: input.role,
        job,
        data: input.data,
        savedFile,
        ipAddress: input.ipAddress,
      })
    );

    await emitPostUploadNotifications({
      role: input.role,
      job,
      assets: [result.createdAsset],
      resolvedRevisionId: result.resolvedRevisionId,
    });

    return serializeData(result.createdAsset);
  } catch (err) {
    await removePrivateFile(savedFile.relativePath);
    throw err;
  }
}

export async function uploadJobPhotosBatch(input: {
  userId: bigint;
  role: UserRole;
  jobId: bigint;
  data: UploadPhotoBodyInput;
  files?: Express.Multer.File[];
  ipAddress?: string;
}) {
  const files = input.files ?? [];
  if (files.length === 0) {
    throw AppError.badRequest('At least one photograph file is required.', 'PHOTO_FILE_REQUIRED');
  }

  if (input.role === UserRole.PHOTOGRAPHER) {
    await assertPhotographerAssignedToJob(input.userId, input.jobId, true);
  } else if (input.role !== UserRole.ADMIN) {
    throw AppError.forbidden('Only assigned photographers or admins may upload job photos.', 'FORBIDDEN');
  }

  const job = await prisma.photographyJob.findUnique({
    where: { id: input.jobId },
    include: {
      gallery: true,
      booking: { include: { service: true, customer: true } },
    },
  });
  if (!job) {
    throw AppError.notFound('Photography job not found.', 'JOB_NOT_FOUND');
  }

  const maxSizeMb = await resolveMaxPhotoSizeMb();
  const succeeded: Array<Record<string, unknown>> = [];
  const createdRaw: Array<{ id: bigint; assetType: AssetType; stage: PhotoStage; originalFilename: string }> = [];
  const failed: Array<{ filename: string; sizeBytes: number; code: string; message: string }> = [];
  let lastRevisionId: bigint | null = null;

  for (const file of files) {
    let savedFile: SavedPhotoFileMeta | null = null;
    try {
      savedFile = await saveValidatedPhotoFile({
        file,
        jobId: job.id,
        maxSizeMb,
      });

      const refreshedGallery =
        job.gallery ??
        (await prisma.gallery.findUnique({ where: { jobId: job.id } }));

      const txRes = await prisma.$transaction((tx) =>
        persistNewPhotoAssetInTx(tx, {
          userId: input.userId,
          role: input.role,
          job: { ...job, gallery: refreshedGallery },
          data: input.data,
          savedFile: savedFile!,
          ipAddress: input.ipAddress,
        })
      );

      createdRaw.push(txRes.createdAsset);
      if (txRes.resolvedRevisionId) {
        lastRevisionId = txRes.resolvedRevisionId;
      }
      succeeded.push(serializeData(txRes.createdAsset));
    } catch (err) {
      if (savedFile) {
        await removePrivateFile(savedFile.relativePath);
      }
      const appErr = err instanceof AppError ? err : null;
      failed.push({
        filename: file.originalname || 'unknown',
        sizeBytes: file.size || 0,
        code: appErr?.code ?? 'UPLOAD_FAILED',
        message: appErr?.message ?? (err instanceof Error ? err.message : 'Upload failed.'),
      });
    }
  }

  await emitPostUploadNotifications({
    role: input.role,
    job,
    assets: createdRaw,
    resolvedRevisionId: lastRevisionId,
  });

  return serializeData({
    uploadedCount: succeeded.length,
    failedCount: failed.length,
    succeeded,
    failed,
  });
}

export async function uploadEditedPhotoVersion(input: {
  userId: bigint;
  role: UserRole;
  photoId: bigint;
  data: UploadEditedVersionBodyInput;
  file?: Express.Multer.File;
  ipAddress?: string;
}) {
  if (!input.file) {
    throw AppError.badRequest('Edited photo file is required.', 'PHOTO_FILE_REQUIRED');
  }

  const sourceAsset = await prisma.photoAsset.findUnique({
    where: { id: input.photoId },
    include: {
      job: {
        include: {
          gallery: true,
          booking: { include: { service: true, customer: true } },
        },
      },
    },
  });
  if (!sourceAsset) {
    throw AppError.notFound('Source photograph not found.', 'PHOTO_NOT_FOUND');
  }

  if (input.role === UserRole.PHOTOGRAPHER) {
    await assertPhotographerAssignedToJob(input.userId, sourceAsset.jobId, true);
  } else if (input.role !== UserRole.ADMIN) {
    throw AppError.forbidden('Only assigned photographers or admins may upload edited versions.', 'FORBIDDEN');
  }

  const maxSizeMb = await resolveMaxPhotoSizeMb();
  const savedFile = await saveValidatedPhotoFile({
    file: input.file,
    jobId: sourceAsset.jobId,
    maxSizeMb,
  });

  try {
    // Never overwrite an ORIGINAL photograph: create or append to a linked edited child asset instead.
    if (sourceAsset.assetType === AssetType.ORIGINAL) {
      const existingChild = await prisma.photoAsset.findFirst({
        where: {
          parentAssetId: sourceAsset.id,
          assetType: input.data.assetType,
        },
        orderBy: { uploadedAt: 'desc' },
      });

      if (!existingChild) {
        const createdRes = await prisma.$transaction((tx) =>
          persistNewPhotoAssetInTx(tx, {
            userId: input.userId,
            role: input.role,
            job: sourceAsset.job,
            data: {
              assetType: input.data.assetType,
              caption: input.data.caption ?? sourceAsset.caption,
              category: input.data.category ?? sourceAsset.category,
              stage: input.data.stage ?? PhotoStage.EDITED_UPLOADED,
              parentAssetId: sourceAsset.id,
              revisionRequestId: input.data.revisionRequestId,
              editingNotes: input.data.editingNotes ?? null,
            },
            savedFile,
            ipAddress: input.ipAddress,
          })
        );

        await emitPostUploadNotifications({
          role: input.role,
          job: sourceAsset.job,
          assets: [createdRes.createdAsset],
          resolvedRevisionId: createdRes.resolvedRevisionId,
        });

        return serializeData(createdRes.createdAsset);
      }

      // Append a new version onto the existing edited child asset
      input.photoId = existingChild.id;
    }

    const updatedRes = await prisma.$transaction(async (tx) => {
      const target = await tx.photoAsset.findUnique({
        where: { id: input.photoId },
        include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
      });
      if (!target) {
        throw AppError.notFound('Target photograph not found.', 'PHOTO_NOT_FOUND');
      }

      let resolvedRevisionId: bigint | null = null;
      if (input.data.revisionRequestId) {
        const rev = await tx.revisionRequest.findUnique({
          where: { id: input.data.revisionRequestId },
          include: { photoAsset: { select: { jobId: true } } },
        });
        if (!rev || rev.photoAsset.jobId !== target.jobId) {
          throw AppError.badRequest(
            'Revision request does not belong to this job.',
            'INVALID_REVISION_REQUEST'
          );
        }
        resolvedRevisionId = rev.id;
        await tx.revisionRequest.update({
          where: { id: rev.id },
          data: {
            status: RevisionStatus.COMPLETED,
            handledBy: input.userId,
            resolvedAt: new Date(),
          },
        });
      }

      const maxVersion = Math.max(
        target.currentVersionNumber,
        target.versions[0]?.versionNumber ?? 0
      );
      const nextVersionNumber = maxVersion + 1;

      const { stage, reviewStatus } = resolveInitialStageAndReview({
        assetType: input.data.assetType,
        role: input.role,
        requestedStage: input.data.stage ?? PhotoStage.ADMIN_REVIEW,
      });

      await tx.photoVersion.updateMany({
        where: { photoAssetId: target.id, isCurrent: true },
        data: { isCurrent: false },
      });

      await tx.photoVersion.create({
        data: {
          photoAssetId: target.id,
          versionNumber: nextVersionNumber,
          assetType: input.data.assetType,
          stage,
          reviewStatus,
          filePath: savedFile.relativePath,
          originalFilename: savedFile.originalFilename,
          mimeType: savedFile.mimeType,
          fileSizeBytes: savedFile.fileSizeBytes,
          fileHash: savedFile.fileHash,
          width: savedFile.width,
          height: savedFile.height,
          editingNotes: input.data.editingNotes ?? null,
          uploadedBy: input.userId,
          ...(input.role === UserRole.ADMIN &&
            reviewStatus === PhotoReviewStatus.APPROVED && {
              reviewedBy: input.userId,
              reviewedAt: new Date(),
            }),
          revisionRequestId: resolvedRevisionId,
          isCurrent: true,
        },
      });

      const saved = await tx.photoAsset.update({
        where: { id: target.id },
        data: {
          assetType: input.data.assetType,
          stage,
          reviewStatus,
          reviewNotes: null,
          reviewedBy: input.role === UserRole.ADMIN ? input.userId : null,
          reviewedAt: input.role === UserRole.ADMIN ? new Date() : null,
          filePath: savedFile.relativePath,
          originalFilename: savedFile.originalFilename,
          mimeType: savedFile.mimeType,
          fileSizeBytes: savedFile.fileSizeBytes,
          fileHash: savedFile.fileHash,
          width: savedFile.width,
          height: savedFile.height,
          currentVersionNumber: nextVersionNumber,
          isPublished: false,
          ...(input.data.caption !== undefined && { caption: input.data.caption }),
          ...(input.data.category !== undefined && { category: input.data.category }),
          ...(resolvedRevisionId && { revisionRequestId: resolvedRevisionId }),
        },
        include: {
          uploadedByUser: { select: { id: true, fullName: true } },
          reviewedByUser: { select: { id: true, fullName: true } },
          parentAsset: { select: { id: true, originalFilename: true, assetType: true, stage: true } },
          versions: {
            include: {
              uploadedByUser: { select: { id: true, fullName: true } },
              reviewedByUser: { select: { id: true, fullName: true } },
            },
            orderBy: { versionNumber: 'desc' },
          },
          selections: true,
          revisionRequests: { orderBy: { createdAt: 'desc' } },
        },
      });

      await recordAuditLog({
        userId: input.userId,
        action: 'PHOTO_VERSION_UPLOADED',
        entityType: 'photo_assets',
        entityId: saved.id,
        newValues: {
          versionNumber: nextVersionNumber,
          assetType: saved.assetType,
          stage: saved.stage,
          revisionRequestId: resolvedRevisionId,
        },
        ipAddress: input.ipAddress,
        tx,
      });

      return { saved, nextVersionNumber, resolvedRevisionId };
    });

    await emitPostUploadNotifications({
      role: input.role,
      job: sourceAsset.job,
      assets: [updatedRes.saved],
      resolvedRevisionId: updatedRes.resolvedRevisionId,
    });

    return serializeData(updatedRes.saved);
  } catch (err) {
    await removePrivateFile(savedFile.relativePath);
    throw err;
  }
}

export async function updatePhotoStage(input: {
  userId: bigint;
  role: UserRole;
  photoId: bigint;
  data: UpdatePhotoStageInput;
  ipAddress?: string;
}) {
  const asset = await prisma.photoAsset.findUnique({
    where: { id: input.photoId },
    include: { job: true },
  });
  if (!asset) {
    throw AppError.notFound('Photo asset not found.', 'PHOTO_NOT_FOUND');
  }

  if (input.role === UserRole.PHOTOGRAPHER) {
    await assertPhotographerAssignedToJob(input.userId, asset.jobId, true);
    if (
      input.data.stage === PhotoStage.FINAL_APPROVED ||
      input.data.stage === PhotoStage.DELIVERED ||
      input.data.stage === PhotoStage.CUSTOMER_REVIEW
    ) {
      throw AppError.forbidden(
        'Only Studio Admins can mark photographs as approved for customers or delivered.',
        'FORBIDDEN'
      );
    }
  } else if (input.role !== UserRole.ADMIN) {
    throw AppError.forbidden('You do not have permission to update photograph stages.', 'FORBIDDEN');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.photoAsset.update({
      where: { id: asset.id },
      data: {
        stage: input.data.stage,
        ...(input.data.caption !== undefined && { caption: input.data.caption }),
        ...(input.data.category !== undefined && { category: input.data.category }),
      },
      include: {
        versions: { orderBy: { versionNumber: 'desc' } },
      },
    });

    await tx.photoVersion.updateMany({
      where: { photoAssetId: asset.id, isCurrent: true },
      data: {
        stage: input.data.stage,
        ...(input.data.editingNotes !== undefined && { editingNotes: input.data.editingNotes }),
      },
    });

    await recordAuditLog({
      userId: input.userId,
      action: 'PHOTO_STAGE_UPDATED',
      entityType: 'photo_assets',
      entityId: asset.id,
      oldValues: { stage: asset.stage },
      newValues: { stage: input.data.stage },
      ipAddress: input.ipAddress,
      tx,
    });

    return saved;
  });

  if (input.role === UserRole.PHOTOGRAPHER && input.data.stage === PhotoStage.ADMIN_REVIEW) {
    await notifyActiveAdmins({
      title: `Photo Submitted for Admin Review: ${asset.job.jobNumber}`,
      message: `${asset.originalFilename} has been marked ready for Admin Review on job ${asset.job.jobNumber}.`,
      type: 'GALLERY',
      relatedEntityType: 'photography_jobs',
      relatedEntityId: asset.jobId,
      eventKey: `PHOTO_ADMIN_REVIEW_SUBMITTED:${asset.id}:${Date.now()}`,
    });
  }

  return serializeData(updated);
}

export async function listPhotoVersions(input: {
  userId: bigint;
  role: UserRole;
  photoId: bigint;
}) {
  const asset = await prisma.photoAsset.findUnique({
    where: { id: input.photoId },
    select: { id: true, jobId: true },
  });
  if (!asset) {
    throw AppError.notFound('Photo asset not found.', 'PHOTO_NOT_FOUND');
  }

  if (input.role === UserRole.PHOTOGRAPHER) {
    await assertPhotographerAssignedToJob(input.userId, asset.jobId);
  } else if (input.role !== UserRole.ADMIN) {
    throw AppError.forbidden(
      'Version history is restricted to authorized studio staff.',
      'FORBIDDEN'
    );
  }

  const versions = await prisma.photoVersion.findMany({
    where: { photoAssetId: asset.id },
    include: {
      uploadedByUser: { select: { id: true, fullName: true } },
      reviewedByUser: { select: { id: true, fullName: true } },
      revisionRequest: { select: { id: true, roundNumber: true, description: true, status: true } },
    },
    orderBy: { versionNumber: 'desc' },
  });

  return serializeData(versions);
}

export async function getAuthorizedVersionForDownload(input: {
  userId: bigint;
  role: UserRole;
  photoId: bigint;
  versionId: bigint;
}) {
  const version = await prisma.photoVersion.findFirst({
    where: { id: input.versionId, photoAssetId: input.photoId },
    include: { photoAsset: { select: { jobId: true } } },
  });
  if (!version) {
    throw AppError.notFound('Photo version not found.', 'PHOTO_VERSION_NOT_FOUND');
  }

  if (input.role === UserRole.PHOTOGRAPHER) {
    await assertPhotographerAssignedToJob(input.userId, version.photoAsset.jobId);
  } else if (input.role !== UserRole.ADMIN) {
    throw AppError.forbidden(
      'Customers cannot download historical or internal image versions.',
      'FORBIDDEN'
    );
  }

  return {
    relativePath: version.filePath,
    mimeType: version.mimeType,
    originalFilename: `v${version.versionNumber}_${version.originalFilename}`,
  };
}

export async function reviewPhotoByAdmin(input: {
  adminUserId: bigint;
  photoId: bigint;
  data: AdminReviewPhotoInput;
  ipAddress?: string;
}) {
  const asset = await prisma.photoAsset.findUnique({
    where: { id: input.photoId },
    include: {
      job: {
        include: {
          gallery: true,
          booking: { include: { customer: true } },
        },
      },
    },
  });
  if (!asset) {
    throw AppError.notFound('Photo asset not found.', 'PHOTO_NOT_FOUND');
  }

  if (asset.assetType === AssetType.ORIGINAL && input.data.decision !== 'APPROVE') {
    throw AppError.badRequest(
      'Original raw photographs are preserved as historical source files and cannot be rejected or overwritten.',
      'CANNOT_REJECT_ORIGINAL'
    );
  }

  const isApprove = input.data.decision === 'APPROVE';
  const nextAssetType =
    isApprove && (input.data.promoteToFinal || asset.assetType === AssetType.FINAL)
      ? AssetType.FINAL
      : asset.assetType;

  let nextStage: PhotoStage;
  if (!isApprove) {
    nextStage = PhotoStage.REVISION_REQUESTED;
  } else if (nextAssetType === AssetType.FINAL) {
    nextStage = PhotoStage.FINAL_APPROVED;
  } else if (asset.assetType === AssetType.ORIGINAL) {
    nextStage = PhotoStage.ORIGINAL_UPLOADED;
  } else if (asset.job.gallery?.status === GalleryStatus.READY) {
    nextStage = PhotoStage.CUSTOMER_REVIEW;
  } else {
    nextStage = PhotoStage.ADMIN_REVIEW;
  }

  const nextReviewStatus = isApprove
    ? PhotoReviewStatus.APPROVED
    : PhotoReviewStatus.REJECTED;

  const shouldPublishOnApprove =
    isApprove &&
    ((nextAssetType === AssetType.PREVIEW &&
      asset.job.gallery?.status === GalleryStatus.READY) ||
      (nextAssetType === AssetType.FINAL &&
        asset.job.gallery?.status === GalleryStatus.PUBLISHED));

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.photoAsset.update({
      where: { id: asset.id },
      data: {
        assetType: nextAssetType,
        stage: nextStage,
        reviewStatus: nextReviewStatus,
        reviewNotes: input.data.reviewNotes ?? null,
        reviewedBy: input.adminUserId,
        reviewedAt: new Date(),
        isPublished: isApprove ? shouldPublishOnApprove || asset.isPublished : false,
      },
      include: {
        uploadedByUser: { select: { id: true, fullName: true } },
        reviewedByUser: { select: { id: true, fullName: true } },
        versions: { orderBy: { versionNumber: 'desc' } },
      },
    });

    await tx.photoVersion.updateMany({
      where: { photoAssetId: asset.id, isCurrent: true },
      data: {
        assetType: nextAssetType,
        stage: nextStage,
        reviewStatus: nextReviewStatus,
        reviewNotes: input.data.reviewNotes ?? null,
        reviewedBy: input.adminUserId,
        reviewedAt: new Date(),
      },
    });

    if (!isApprove) {
      await tx.photographyJob.update({
        where: { id: asset.jobId },
        data: { status: JobStatus.EDITING },
      });
    }

    await recordAuditLog({
      userId: input.adminUserId,
      action: isApprove ? 'PHOTO_ADMIN_APPROVED' : 'PHOTO_ADMIN_REJECTED',
      entityType: 'photo_assets',
      entityId: asset.id,
      oldValues: {
        stage: asset.stage,
        reviewStatus: asset.reviewStatus,
        assetType: asset.assetType,
      },
      newValues: {
        stage: saved.stage,
        reviewStatus: saved.reviewStatus,
        assetType: saved.assetType,
        reviewNotes: saved.reviewNotes,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return saved;
  });

  if (!isApprove) {
    await notifyActiveJobPhotographer({
      jobId: asset.jobId,
      title: `Photo Correction Requested: ${asset.job.jobNumber}`,
      message: `Admin ${input.data.decision === 'REJECT' ? 'rejected' : 'requested corrections on'} ${asset.originalFilename}: ${input.data.reviewNotes}`,
      type: 'REVISION',
      relatedEntityType: 'photography_jobs',
      relatedEntityId: asset.jobId,
      eventKey: `PHOTO_CORRECTION_REQUESTED:${asset.id}:${Date.now()}`,
    });
  }

  return serializeData(updated);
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
      uploadedByUser: { select: { id: true, fullName: true } },
      reviewedByUser: { select: { id: true, fullName: true } },
      parentAsset: { select: { id: true, originalFilename: true, assetType: true, stage: true } },
      versions: {
        include: {
          uploadedByUser: { select: { id: true, fullName: true } },
          reviewedByUser: { select: { id: true, fullName: true } },
        },
        orderBy: { versionNumber: 'desc' },
      },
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
    const matchingAssets = job.photoAssets.filter(
      (a) => a.assetType === targetAssetType && a.reviewStatus !== PhotoReviewStatus.REJECTED
    );
    if (matchingAssets.length === 0) {
      throw AppError.badRequest(
        `Cannot publish ${input.data.mode} gallery because no non-rejected ${targetAssetType} assets exist for this job.`,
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

    const targetStage =
      input.data.mode === 'PREVIEW' ? PhotoStage.CUSTOMER_REVIEW : PhotoStage.FINAL_APPROVED;
    const targetAssetIds = matchingAssets.map((a) => a.id);

    await tx.photoAsset.updateMany({
      where: { id: { in: targetAssetIds } },
      data: {
        isPublished: true,
        galleryId: gallery.id,
        stage: targetStage,
        reviewStatus: PhotoReviewStatus.APPROVED,
        reviewedBy: input.adminUserId,
        reviewedAt: new Date(),
      },
    });

    await tx.photoVersion.updateMany({
      where: { photoAssetId: { in: targetAssetIds }, isCurrent: true },
      data: {
        stage: targetStage,
        reviewStatus: PhotoReviewStatus.APPROVED,
        reviewedBy: input.adminUserId,
        reviewedAt: new Date(),
      },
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
          : `Final Gallery Approved & Published: ${result.gallery.title}`,
      message:
        input.data.mode === 'PREVIEW'
          ? 'Your preview photos are ready for selection and review.'
          : 'Your final edited photographs are now approved and published for download.',
      type: 'GALLERY',
      relatedEntityType: 'galleries',
      relatedEntityId: result.gallery.id,
      eventKey: `GALLERY_PUBLISHED:${result.gallery.id}:${input.data.mode}:${result.gallery.updatedAt.getTime()}`,
    },
  ]);

  return serializeData(result.gallery);
}

export async function deliverGalleryByAdmin(input: {
  adminUserId: bigint;
  jobId: bigint;
  data: DeliverGalleryInput;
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

    const finalAssets = job.photoAssets.filter(
      (a) => a.assetType === AssetType.FINAL && a.reviewStatus !== PhotoReviewStatus.REJECTED
    );
    if (finalAssets.length === 0) {
      throw AppError.badRequest(
        'Cannot mark gallery delivered because no approved FINAL photographs exist for this job.',
        'NO_FINAL_ASSETS_TO_DELIVER'
      );
    }

    const now = new Date();
    const gallery = job.gallery
      ? await tx.gallery.update({
          where: { id: job.gallery.id },
          data: {
            status: GalleryStatus.PUBLISHED,
            publishedAt: job.gallery.publishedAt ?? now,
            publishedBy: job.gallery.publishedBy ?? input.adminUserId,
            deliveredAt: now,
            deliveredBy: input.adminUserId,
            deliveryNotes: input.data.deliveryNotes ?? job.gallery.deliveryNotes ?? null,
          },
        })
      : await tx.gallery.create({
          data: {
            jobId: job.id,
            customerId: job.booking.customerId,
            title: `${job.booking.service.name} — ${job.booking.bookingNumber}`,
            status: GalleryStatus.PUBLISHED,
            publishedAt: now,
            publishedBy: input.adminUserId,
            deliveredAt: now,
            deliveredBy: input.adminUserId,
            deliveryNotes: input.data.deliveryNotes ?? null,
          },
        });

    const finalAssetIds = finalAssets.map((a) => a.id);
    await tx.photoAsset.updateMany({
      where: { id: { in: finalAssetIds } },
      data: {
        isPublished: true,
        galleryId: gallery.id,
        stage: PhotoStage.DELIVERED,
        reviewStatus: PhotoReviewStatus.APPROVED,
        deliveredAt: now,
        reviewedBy: input.adminUserId,
        reviewedAt: now,
      },
    });

    await tx.photoVersion.updateMany({
      where: { photoAssetId: { in: finalAssetIds }, isCurrent: true },
      data: {
        stage: PhotoStage.DELIVERED,
        reviewStatus: PhotoReviewStatus.APPROVED,
        reviewedBy: input.adminUserId,
        reviewedAt: now,
      },
    });

    await tx.photographyJob.update({
      where: { id: job.id },
      data: { status: JobStatus.COMPLETED },
    });

    await tx.booking.update({
      where: { id: job.bookingId },
      data: { status: BookingStatus.COMPLETED },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'GALLERY_DELIVERED',
      entityType: 'galleries',
      entityId: gallery.id,
      newValues: {
        jobId: job.id,
        deliveredAssetCount: finalAssets.length,
        deliveredAt: now.toISOString(),
      },
      ipAddress: input.ipAddress,
      tx,
    });

    const updatedGallery = await tx.gallery.findUnique({
      where: { id: gallery.id },
      include: {
        deliveredByUser: { select: { id: true, fullName: true } },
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
      title: `Final Gallery Delivered: ${result.gallery.title}`,
      message:
        'Your final photographs are delivered and ready for individual or ZIP download in My Galleries.',
      type: 'GALLERY',
      relatedEntityType: 'galleries',
      relatedEntityId: result.gallery.id,
      eventKey: `GALLERY_DELIVERED:${result.gallery.id}:${Date.now()}`,
    },
  ]);

  return serializeData(result.gallery);
}

export async function listCustomerGalleries(userId: bigint) {
  const customerId = await requireCustomerProfileId(userId);
  const [galleries, setting] = await Promise.all([
    prisma.gallery.findMany({
      where: {
        customerId,
        status: { in: [GalleryStatus.READY, GalleryStatus.PUBLISHED] },
      },
      include: {
        job: {
          select: {
            id: true,
            jobNumber: true,
            status: true,
            booking: {
              select: {
                bookingNumber: true,
                requestedDate: true,
                service: { select: { id: true, name: true } },
                package: { select: { id: true, name: true, includedPhotos: true } },
              },
            },
          },
        },
        photoAssets: {
          where: {
            isPublished: true,
            assetType: { not: AssetType.ORIGINAL },
            reviewStatus: { not: PhotoReviewStatus.REJECTED },
          },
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
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.studioSetting.findFirst({
      orderBy: { id: 'asc' },
      select: { includedRevisionRounds: true },
    }),
  ]);

  const includedRevisionRounds = setting?.includedRevisionRounds ?? 2;
  return serializeData(
    galleries.map((g) => ({
      ...g,
      includedRevisionRounds,
    }))
  );
}

export async function getCustomerGalleryById(userId: bigint, galleryId: bigint) {
  const customerId = await requireCustomerProfileId(userId);
  const [gallery, setting] = await Promise.all([
    prisma.gallery.findUnique({
      where: { id: galleryId },
      include: {
        job: {
          select: {
            id: true,
            jobNumber: true,
            status: true,
            booking: {
              select: {
                bookingNumber: true,
                requestedDate: true,
                service: { select: { id: true, name: true } },
                package: { select: { id: true, name: true, includedPhotos: true } },
              },
            },
          },
        },
        photoAssets: {
          where: {
            isPublished: true,
            assetType: { not: AssetType.ORIGINAL },
            reviewStatus: { not: PhotoReviewStatus.REJECTED },
          },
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
    }),
    prisma.studioSetting.findFirst({
      orderBy: { id: 'asc' },
      select: { includedRevisionRounds: true },
    }),
  ]);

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

  return serializeData({
    ...gallery,
    includedRevisionRounds: setting?.includedRevisionRounds ?? 2,
  });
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
  if (
    !asset.isPublished ||
    asset.assetType === AssetType.ORIGINAL ||
    asset.reviewStatus === PhotoReviewStatus.REJECTED
  ) {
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

export async function submitCustomerSelections(input: {
  userId: bigint;
  galleryId: bigint;
  ipAddress?: string;
}) {
  const customerId = await requireCustomerProfileId(input.userId);
  const gallery = await prisma.gallery.findUnique({
    where: { id: input.galleryId },
    include: {
      job: {
        include: {
          booking: true,
        },
      },
    },
  });

  if (!gallery) {
    throw AppError.notFound('Gallery not found.', 'GALLERY_NOT_FOUND');
  }
  if (gallery.customerId !== customerId) {
    throw AppError.forbidden('You do not have access to this gallery.', 'FORBIDDEN');
  }
  if (gallery.status !== GalleryStatus.READY && gallery.status !== GalleryStatus.PUBLISHED) {
    throw AppError.badRequest('Gallery must be published before submitting selections.', 'GALLERY_NOT_PUBLISHED');
  }

  const selections = await prisma.photoSelection.findMany({
    where: {
      customerId,
      photoAsset: { galleryId: gallery.id, isPublished: true },
    },
    select: { selectionType: true },
  });

  const favoritesCount = selections.filter(
    (s) => s.selectionType === SelectionType.FAVORITE
  ).length;
  const approvedCount = selections.filter(
    (s) => s.selectionType === SelectionType.FINAL_APPROVAL
  ).length;

  if (favoritesCount === 0 && approvedCount === 0) {
    throw AppError.badRequest(
      'Select at least one favorite or approved photograph before submitting.',
      'NO_SELECTIONS_MADE'
    );
  }

  await recordAuditLog({
    userId: input.userId,
    action: 'CUSTOMER_SELECTIONS_SUBMITTED',
    entityType: 'galleries',
    entityId: gallery.id,
    newValues: {
      galleryId: gallery.id,
      favoritesCount,
      approvedCount,
    },
    ipAddress: input.ipAddress,
  });

  const summaryMsg = `Customer submitted ${favoritesCount} favorite(s) and ${approvedCount} approval(s) for ${gallery.title} (${gallery.job.jobNumber}).`;

  await notifyActiveJobPhotographer({
    jobId: gallery.jobId,
    title: `Customer Photo Selections Submitted: ${gallery.job.jobNumber}`,
    message: summaryMsg,
    type: 'GALLERY',
    relatedEntityType: 'photography_jobs',
    relatedEntityId: gallery.jobId,
    eventKey: `PHOTO_SELECTIONS_SUBMITTED:${gallery.id}:${Date.now()}`,
  });

  await notifyActiveAdmins({
    title: `Customer Photo Selections Submitted`,
    message: summaryMsg,
    type: 'GALLERY',
    relatedEntityType: 'galleries',
    relatedEntityId: gallery.id,
    eventKey: `ADMIN_SELECTIONS_SUBMITTED:${gallery.id}:${Date.now()}`,
  });

  return serializeData({
    galleryId: gallery.id,
    favoritesCount,
    approvedCount,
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
    if (
      !asset.isPublished ||
      asset.assetType === AssetType.ORIGINAL ||
      asset.reviewStatus === PhotoReviewStatus.REJECTED
    ) {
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

    await tx.photoAsset.update({
      where: { id: asset.id },
      data: { stage: PhotoStage.REVISION_REQUESTED },
    });

    await tx.photoVersion.updateMany({
      where: { photoAssetId: asset.id, isCurrent: true },
      data: { stage: PhotoStage.REVISION_REQUESTED },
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

    if (
      input.data.status === RevisionStatus.COMPLETED ||
      input.data.status === RevisionStatus.DECLINED
    ) {
      const remainingOpenCount = await tx.revisionRequest.count({
        where: {
          photoAsset: { jobId: revision.photoAsset.jobId },
          status: { in: [RevisionStatus.OPEN, RevisionStatus.IN_PROGRESS] },
        },
      });
      if (remainingOpenCount === 0) {
        await tx.photographyJob.updateMany({
          where: { id: revision.photoAsset.jobId, status: JobStatus.REVISION },
          data: { status: JobStatus.EDITING },
        });
      }
    }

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
  mode?: 'preview' | 'download';
  ipAddress?: string;
}) {
  const mode = input.mode ?? 'download';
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

  if (
    !asset.isPublished ||
    asset.assetType === AssetType.ORIGINAL ||
    asset.reviewStatus === PhotoReviewStatus.REJECTED
  ) {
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
      'Final photographs cannot be accessed until Admin publishes the final gallery.',
      'FINAL_GALLERY_NOT_PUBLISHED'
    );
  }

  if (mode === 'download') {
    if (
      asset.assetType !== AssetType.FINAL ||
      (asset.stage !== PhotoStage.FINAL_APPROVED && asset.stage !== PhotoStage.DELIVERED)
    ) {
      throw AppError.forbidden(
        'Only approved final deliverables can be downloaded as final photographs.',
        'FINAL_DELIVERABLE_REQUIRED'
      );
    }

    await recordAuditLog({
      userId: input.userId,
      action: 'PHOTO_FINAL_DOWNLOADED',
      entityType: 'photo_assets',
      entityId: asset.id,
      newValues: {
        galleryId: asset.galleryId,
        filename: asset.originalFilename,
      },
      ipAddress: input.ipAddress,
    });
  }

  return {
    relativePath: asset.filePath,
    mimeType: asset.mimeType,
    originalFilename: asset.originalFilename,
  };
}

export async function getAuthorizedGalleryZipDownload(input: {
  userId: bigint;
  role: UserRole;
  galleryId: bigint;
  ipAddress?: string;
}) {
  const gallery = await prisma.gallery.findUnique({
    where: { id: input.galleryId },
    include: {
      job: { select: { id: true, jobNumber: true } },
      photoAssets: {
        where: {
          assetType: AssetType.FINAL,
          isPublished: true,
          reviewStatus: { not: PhotoReviewStatus.REJECTED },
          stage: { in: [PhotoStage.FINAL_APPROVED, PhotoStage.DELIVERED] },
        },
        orderBy: { uploadedAt: 'asc' },
      },
    },
  });

  if (!gallery) {
    throw AppError.notFound('Gallery not found.', 'GALLERY_NOT_FOUND');
  }

  if (input.role === UserRole.CUSTOMER) {
    const customerId = await requireCustomerProfileId(input.userId);
    if (gallery.customerId !== customerId) {
      throw AppError.forbidden('You do not have access to this gallery.', 'FORBIDDEN');
    }
    if (gallery.status !== GalleryStatus.PUBLISHED) {
      throw AppError.forbidden(
        'Final gallery ZIP downloads are available only after the final gallery is published.',
        'FINAL_GALLERY_NOT_PUBLISHED'
      );
    }
  } else if (input.role !== UserRole.ADMIN) {
    throw AppError.forbidden(
      'You do not have permission to download full customer gallery archives.',
      'FORBIDDEN'
    );
  }

  if (gallery.photoAssets.length === 0) {
    throw AppError.badRequest(
      'No approved final photographs are available for ZIP download in this gallery.',
      'NO_FINAL_FILES_AVAILABLE'
    );
  }

  const zipEntries = await Promise.all(
    gallery.photoAssets.map(async (asset) => ({
      filename: asset.originalFilename,
      data: await readPrivateFileBuffer(asset.filePath),
      mtime: asset.uploadedAt,
    }))
  );

  const zipBuffer = buildZipArchive(zipEntries);

  await recordAuditLog({
    userId: input.userId,
    action: 'GALLERY_ZIP_DOWNLOADED',
    entityType: 'galleries',
    entityId: gallery.id,
    newValues: {
      galleryId: gallery.id,
      fileCount: zipEntries.length,
      zipSizeBytes: zipBuffer.length,
    },
    ipAddress: input.ipAddress,
  });

  return {
    filename: `${gallery.job.jobNumber}_final_gallery.zip`,
    buffer: zipBuffer,
    fileCount: zipEntries.length,
  };
}
