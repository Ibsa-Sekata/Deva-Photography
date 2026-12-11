import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const invoiceCols = await prisma.$queryRaw`
    SELECT column_name, data_type, is_nullable, column_default
    FROM information_schema.columns
    WHERE table_name = 'invoices'
    ORDER BY ordinal_position
  `;

  const contractCols = await prisma.$queryRaw`
    SELECT column_name, data_type, is_nullable, column_default
    FROM information_schema.columns
    WHERE table_name = 'contracts'
    ORDER BY ordinal_position
  `;

  const bookingStatements = await prisma.$queryRaw`
    SELECT COUNT(*) as total,
           SUM(CASE WHEN status = 'ISSUED' THEN 1 ELSE 0 END) as issued
    FROM booking_statements
  `;

  const migrationStatus = await prisma.$queryRaw`
    SELECT migration_name, finished_at
    FROM _prisma_migrations
    ORDER BY started_at DESC
    LIMIT 10
  `;

  console.log('\n=== INVOICES TABLE COLUMNS ===');
  invoiceCols.forEach(r => console.log(' ', r.column_name, '|', r.data_type, '| nullable:', r.is_nullable));

  console.log('\n=== CONTRACTS TABLE COLUMNS ===');
  contractCols.forEach(r => console.log(' ', r.column_name, '|', r.data_type, '| nullable:', r.is_nullable));

  console.log('\n=== BOOKING STATEMENTS ===');
  bookingStatements.forEach(r => console.log('  total:', r.total, 'issued:', r.issued));

  console.log('\n=== MIGRATION HISTORY (last 10) ===');
  migrationStatus.forEach(r => console.log(' ', r.migration_name, '|', r.finished_at));
}

main()
  .catch(e => { console.error(e.message); process.exit(1); })
  .finally(() => prisma.$disconnect());
