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
        studioPhone: '+251911000000',
        studioEmail: 'contact@devaphotography.local',
        studioAddress: 'Addis Ababa, Ethiopia',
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
  } else {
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

  // 3. Idempotently seed core studio photography services without inventing prices or duplicating existing records
  const defaultServices = [
    {
      name: 'Wedding Photography',
      description:
        'Professional coverage of weddings, ceremonies and receptions. Capture important moments, emotions and beautiful memories.',
    },
    {
      name: 'Engagement and Couple Photography',
      description:
        'Romantic photography sessions for couples and engagements. Creative poses and beautiful locations.',
    },
    {
      name: 'Graduation Photography',
      description:
        'Professional graduation portraits and group photography. Capture graduation celebrations and achievements.',
    },
    {
      name: 'Portrait Photography',
      description:
        'Individual portraits, professional headshots and creative personal photography. Carefully arranged lighting and professional editing.',
    },
    {
      name: 'Family Photography',
      description:
        'Beautiful family portraits and memorable family moments. Indoor and outdoor photography sessions.',
    },
    {
      name: 'Birthday and Event Photography',
      description:
        'Professional coverage of birthdays, celebrations and special events. Capture important moments and event highlights.',
    },
    {
      name: 'Commercial Photography',
      description:
        'Professional photography for businesses, brands and marketing campaigns. Suitable for promotional materials and business profiles.',
    },
    {
      name: 'Product Photography',
      description:
        'High-quality product photographs for catalogs, online shops and advertisements. Clean backgrounds and professional product presentation.',
    },
    {
      name: 'Studio Photography',
      description:
        'Professional indoor photography using studio lighting and backdrops. Suitable for portraits, couples, families and creative sessions.',
    },
    {
      name: 'Maternity and Newborn Photography',
      description:
        'Beautiful maternity portraits and newborn memories. Gentle, carefully planned photography sessions.',
    },
  ];

  for (const svc of defaultServices) {
    const existing = await prisma.service.findFirst({
      where: { name: { equals: svc.name, mode: 'insensitive' } },
      select: { id: true, name: true },
    });

    if (!existing) {
      const created = await prisma.service.create({
        data: {
          name: svc.name,
          description: svc.description,
          isActive: true,
        },
        select: { id: true, name: true },
      });
      console.log(`Seeded service "${created.name}" (id=${created.id.toString()}).`);
    } else {
      console.log(`Service "${existing.name}" already exists (id=${existing.id.toString()}), skipping.`);
    }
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
