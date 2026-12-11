/**
 * String-safe Decimal currency helpers.
 * Never performs JavaScript floating-point arithmetic on monetary strings.
 */

export function normalizeDecimalString(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const match = trimmed.match(/^(-?)(\d+)(?:\.(\d+))?$/);
  if (!match) return null;
  const sign = match[1];
  const intPart = match[2].replace(/^0+(?=\d)/, '');
  const fracRaw = match[3] ?? '';
  const fracPart = (fracRaw + '00').slice(0, 2);
  return `${sign}${intPart}.${fracPart}`;
}

export function formatDecimalCurrency(
  raw: string | null | undefined,
  currencyCode = 'ETB',
  emptyLabel = 'Pending pricing'
): string {
  const normalized = normalizeDecimalString(raw);
  if (!normalized) return emptyLabel;
  const neg = normalized.startsWith('-');
  const unsigned = neg ? normalized.slice(1) : normalized;
  const [intPart, fracPart] = unsigned.split('.');
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${neg ? '-' : ''}${currencyCode} ${withCommas}.${fracPart}`;
}

export function isPositiveDecimal(raw: string | null | undefined): boolean {
  const normalized = normalizeDecimalString(raw);
  if (!normalized || normalized.startsWith('-')) return false;
  return /[1-9]/.test(normalized);
}

/**
 * Computes integer quantity * decimal unit price using exact BigInt scaled cents
 * so preview totals never suffer IEEE-754 floating-point drift.
 */
export function multiplyIntegerByDecimalString(
  qtyRaw: string | number,
  unitPriceRaw: string
): string | null {
  const qtyStr = String(qtyRaw).trim();
  if (!/^\d+$/.test(qtyStr)) return null;
  const qty = BigInt(qtyStr);
  if (qty <= 0n) return null;

  const normalizedPrice = normalizeDecimalString(unitPriceRaw);
  if (!normalizedPrice || normalizedPrice.startsWith('-')) return null;

  const [intPart, fracPart] = normalizedPrice.split('.');
  const priceCents = BigInt(intPart) * 100n + BigInt(fracPart);
  const totalCents = priceCents * qty;
  const totalInt = totalCents / 100n;
  const totalFrac = (totalCents % 100n).toString().padStart(2, '0');
  return `${totalInt.toString()}.${totalFrac}`;
}

export type SimplifiedPaymentLabel = 'Unpaid' | 'Partially Paid' | 'Fully Paid';

export function getSimplifiedPaymentStatusMeta(
  status: string | null | undefined
): { label: SimplifiedPaymentLabel; badgeClass: string } {
  switch (status) {
    case 'PAID':
      return {
        label: 'Fully Paid',
        badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      };
    case 'PARTIALLY_PAID':
      return {
        label: 'Partially Paid',
        badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
      };
    default:
      return {
        label: 'Unpaid',
        badgeClass: 'border-rose-200 bg-rose-50 text-rose-800',
      };
  }
}
