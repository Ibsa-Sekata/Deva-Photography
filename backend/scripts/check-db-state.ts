import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function checkTable(name: string) {
  const rows = await prisma.$queryRawUnsafe<Array<{ exists: boolean }>>(
    `SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = $1) as exists`,
    name
  );
  return rows[0]?.exists ?? false;
}

async function checkColumn(table: string, column: string) {
  const rows = await prisma.$queryRawUnsafe<Array<{ exists: boolean }>>(
    `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = $1 AND column_name = $2) as exists`,
    table,
    column
  );
  return rows[0]?.exists ?? false;
}

async function checkEnum(enumName: string, value: string) {
  const rows = await prisma.$queryRawUnsafe<Array<{ exists: boolean }>>(
    `SELECT EXISTS (SELECT 1 FROM pg_type t JOIN pg_enum e ON t.oid = e.enumtypid WHERE t.typname = $1 AND e.enumlabel = $2) as exists`,
    enumName,
    value
  );
  return rows[0]?.exists ?? false;
}

async function main() {
  console.log('\n=== DATABASE STATE VERIFICATION ===\n');

  // Check tables created by phase11
  const tables = [
    'booking_statements',
    'external_deliveries',
    'studio_blocked_dates',
  ];
  for (const t of tables) {
    const exists = await checkTable(t);
    console.log(`  Table "${t}": ${exists ? '✅ EXISTS' : '❌ MISSING'}`);
  }

  // Check columns added to existing tables by phase11
  const columns = [
    ['users', 'phone'],
    ['customer_profiles', 'telegram_username'],
    ['studio_settings', 'studio_phone'],
    ['studio_settings', 'working_days'],
    ['studio_settings', 'work_start_time'],
    ['bookings', 'proposed_date'],
    ['bookings', 'internal_notes'],
    ['bookings', 'duration_minutes'],
  ];
  console.log('');
  for (const [table, col] of columns) {
    const exists = await checkColumn(table, col);
    console.log(`  Column "${table}.${col}": ${exists ? '✅ EXISTS' : '❌ MISSING'}`);
  }

  // Check enums
  const enums = [
    ['delivery_channel', 'TELEGRAM'],
    ['external_delivery_status', 'READY'],
    ['statement_status', 'ISSUED'],
    ['quotation_status', 'SUPERSEDED'],
    ['invoice_status', 'PAID'],
  ];
  console.log('');
  for (const [enumName, value] of enums) {
    const exists = await checkEnum(enumName, value);
    console.log(`  Enum "${enumName}.${value}": ${exists ? '✅ EXISTS' : '❌ MISSING'}`);
  }

  // Verify existing invoice record
  const invoices = await prisma.$queryRawUnsafe<Array<{
    invoice_number: string;
    total_amount: string;
    amount_paid: string;
    balance_due: string;
    status: string;
  }>>(
    `SELECT invoice_number, total_amount, amount_paid, balance_due, status FROM invoices`
  );
  console.log('\n=== EXISTING INVOICES ===');
  if (invoices.length === 0) {
    console.log('  (none)');
  } else {
    for (const inv of invoices) {
      console.log(`  ${inv.invoice_number}: total=${inv.total_amount} paid=${inv.amount_paid} due=${inv.balance_due} status=${inv.status}`);
    }
  }

  // Check users phone unique index
  const phoneIndex = await prisma.$queryRawUnsafe<Array<{ exists: boolean }>>(
    `SELECT EXISTS (SELECT 1 FROM pg_indexes WHERE tablename = 'users' AND indexname = 'users_phone_key') as exists`
  );
  console.log(`\n  Index "users_phone_key": ${phoneIndex[0]?.exists ? '✅ EXISTS' : '❌ MISSING'}`);
}

main()
  .catch(e => { console.error('Error:', (e as Error).message); process.exit(1); })
  .finally(() => void prisma.$disconnect());
