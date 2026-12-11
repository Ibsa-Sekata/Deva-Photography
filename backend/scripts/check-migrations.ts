import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Full migration table
  const all = await prisma.$queryRawUnsafe<Array<{
    id: string;
    checksum: string;
    finished_at: Date | null;
    migration_name: string;
    logs: string | null;
    rolled_back_at: Date | null;
    started_at: Date;
    applied_steps_count: number;
  }>>(
    `SELECT id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count
     FROM _prisma_migrations
     ORDER BY started_at DESC`
  );

  console.log('\n=== ALL MIGRATIONS ===');
  for (const m of all) {
    const status = m.finished_at
      ? '✅ APPLIED'
      : m.rolled_back_at
        ? '❌ ROLLED_BACK'
        : '⚠️  PENDING/FAILED';
    console.log(`\n  Name:    ${m.migration_name}`);
    console.log(`  Status:  ${status}`);
    console.log(`  Started: ${m.started_at.toISOString()}`);
    console.log(`  Finished: ${m.finished_at?.toISOString() ?? 'NULL'}`);
    console.log(`  Steps applied: ${m.applied_steps_count}`);
    if (m.logs) {
      console.log(`  Logs: ${m.logs.slice(0, 300)}`);
    }
    if (m.rolled_back_at) {
      console.log(`  Rolled back at: ${m.rolled_back_at.toISOString()}`);
    }
  }

  // Check for duplicates
  const duplicates = await prisma.$queryRawUnsafe<Array<{ migration_name: string; cnt: string }>>(
    `SELECT migration_name, COUNT(*) as cnt FROM _prisma_migrations GROUP BY migration_name HAVING COUNT(*) > 1`
  );
  if (duplicates.length > 0) {
    console.log('\n⚠️  DUPLICATE MIGRATION NAMES FOUND:');
    for (const d of duplicates) {
      console.log(`  ${d.migration_name}: ${d.cnt} entries`);
    }
  } else {
    console.log('\n✅ No duplicate migration names.');
  }
}

main()
  .catch(e => { console.error('Error:', (e as Error).message); process.exit(1); })
  .finally(() => void prisma.$disconnect());
