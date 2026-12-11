import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  try {
    const invoiceCols = await prisma.$queryRawUnsafe<Array<{column_name:string;data_type:string;is_nullable:string}>>(
      `SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name = 'invoices' ORDER BY ordinal_position`
    );
    console.log('\n=== INVOICES TABLE COLUMNS ===');
    for (const r of invoiceCols) {
      console.log(' ', r.column_name, '|', r.data_type, '| nullable:', r.is_nullable);
    }

    const contractCols = await prisma.$queryRawUnsafe<Array<{column_name:string;data_type:string;is_nullable:string}>>(
      `SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name = 'contracts' ORDER BY ordinal_position`
    );
    console.log('\n=== CONTRACTS TABLE COLUMNS ===');
    for (const r of contractCols) {
      console.log(' ', r.column_name, '|', r.data_type, '| nullable:', r.is_nullable);
    }

    const migrations = await prisma.$queryRawUnsafe<Array<{migration_name:string;finished_at:Date|null}>>(
      `SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY started_at DESC LIMIT 10`
    );
    console.log('\n=== MIGRATION HISTORY (last 10) ===');
    for (const m of migrations) {
      console.log(' ', m.migration_name, '|', m.finished_at);
    }

    const invoiceCount = await prisma.$queryRawUnsafe<Array<{total:string;paid_count:string}>>(
      `SELECT COUNT(*) as total, SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END) as paid_count FROM invoices`
    );
    console.log('\n=== INVOICE COUNTS ===');
    for (const r of invoiceCount) {
      console.log('  total:', r.total, 'paid:', r.paid_count);
    }

  } catch (e) {
    console.error('Error:', (e as Error).message);
    process.exit(1);
  }
}

main().finally(() => { void prisma.$disconnect(); });
