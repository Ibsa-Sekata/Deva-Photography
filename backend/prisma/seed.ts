import 'dotenv/config';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { PrismaClient, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  console.log('Starting PSMS Phase 1 database seed...');

  // 1. Seed initial Studio Settings (idempotent: only create if none exists)
  const existingSettings = await prisma.studioSetting.findFirst();
  if (!existingSettings) {
    const settings = await prisma.studioSetting.create({
      data: {
        studioName: 'Deva Photography Studio',
        depositPercentage: 30.0,
        currencyCode: 'ETB',
        maxReceiptSizeMb: 10,
        acceptedReceiptFormats: ['JPG', 'PNG', 'PDF'],
        includedRevisionRounds: 2,
        paymentReviewTargetHours: 24,
      },
    });
    console.log(`Seeded default studio_settings (id=${settings.id.toString()}).`);
  } else {
    console.log(`studio_settings already exists (id=${existingSettings.id.toString()}), skipping.`);
  }

  // 2. Seed exactly one initial ADMIN user if no ADMIN account exists yet
  const existingAdmin = await prisma.user.findFirst({
    where: { role: UserRole.ADMIN },
    select: { id: true, email: true },
  });

  if (existingAdmin) {
    console.log(
      `Initial ADMIN already exists (id=${existingAdmin.id.toString()}, email=${existingAdmin.email}), skipping.`
    );
    return;
  }

  const adminName = process.env.SEED_ADMIN_NAME?.trim() || 'Studio Administrator';
  const adminEmail =
    process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase() || 'admin@devaphotography.local';

  let rawPassword = process.env.SEED_ADMIN_PASSWORD?.trim();
  let generatedRandomPassword = false;

  if (!rawPassword || rawPassword === 'change_this_before_seeding') {
    rawPassword = crypto.randomBytes(12).toString('base64url');
    generatedRandomPassword = true;
  }

  const passwordHash = await bcrypt.hash(rawPassword, 12);

  const adminUser = await prisma.user.create({
    data: {
      fullName: adminName,
      email: adminEmail,
      passwordHash,
      role: UserRole.ADMIN,
      isActive: true,
      mustChangePassword: true,
      emailVerifiedAt: new Date(),
    },
    select: {
      id: true,
      email: true,
      role: true,
    },
  });

  console.log(
    `Seeded initial ADMIN account (id=${adminUser.id.toString()}, email=${adminUser.email}, role=${adminUser.role}).`
  );
  if (generatedRandomPassword) {
    console.log(
      `Generated one-time initial ADMIN password (change after first login): ${rawPassword}`
    );
  } else {
    console.log('Used SEED_ADMIN_PASSWORD from environment.');
  }
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
