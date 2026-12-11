/**
 * Zero-dependency deterministic PDF 1.4 report builder and RFC-4180 CSV helper.
 * Ensures clean multi-page PDF summaries and formula-injection-safe CSV exports.
 */

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Mitigate spreadsheet formula injection when opened in Excel/Sheets
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsvDocument(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return lines.join('\r\n');
}

export interface PdfReportSection {
  heading: string;
  lines: string[];
}

function escapePdfText(text: string): string {
  // Strip non-printable ASCII and escape PDF string delimiters
  const ascii = text.replace(/[^\x20-\x7E]/g, ' ');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars = 88): string[] {
  if (text.length <= maxChars) return [text];
  const words = text.split(/\s+/);
  const out: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      out.push(current);
      current = word;
    }
  }
  if (current) out.push(current);
  return out;
}

export function buildSummaryPdfBuffer(input: {
  studioName: string;
  title: string;
  subtitle: string;
  generatedAtIso: string;
  sections: PdfReportSection[];
}): Buffer {
  // Flatten into styled lines with page breaks (A4: 595 x 842 pt)
  interface StyledLine {
    text: string;
    bold?: boolean;
    size?: number;
    gapBefore?: number;
  }

  const styledLines: StyledLine[] = [
    { text: input.studioName.toUpperCase(), bold: true, size: 16 },
    { text: input.title, bold: true, size: 13, gapBefore: 4 },
    { text: input.subtitle, size: 9, gapBefore: 2 },
    { text: `Generated: ${input.generatedAtIso}`, size: 9, gapBefore: 2 },
    { text: '------------------------------------------------------------------------------------', size: 9, gapBefore: 6 },
  ];

  for (const section of input.sections) {
    styledLines.push({ text: section.heading, bold: true, size: 11, gapBefore: 12 });
    for (const rawLine of section.lines) {
      for (const wrapped of wrapText(rawLine, 88)) {
        styledLines.push({ text: wrapped, size: 9.5, gapBefore: 2 });
      }
    }
  }

  const pageTopY = 790;
  const pageBottomY = 55;
  const pages: string[][] = [];
  let commands: string[] = [];
  let cursorY = pageTopY;

  for (const item of styledLines) {
    const fontSize = item.size ?? 10;
    const step = fontSize + 4 + (item.gapBefore ?? 0);
    if (cursorY - step < pageBottomY && commands.length > 0) {
      pages.push(commands);
      commands = [];
      cursorY = pageTopY;
    } else {
      cursorY -= item.gapBefore ?? 0;
    }

    const fontName = item.bold ? '/F2' : '/F1';
    commands.push(
      `BT ${fontName} ${fontSize} Tf 48 ${cursorY.toFixed(1)} Td (${escapePdfText(item.text)}) Tj ET`
    );
    cursorY -= fontSize + 4;
  }
  if (commands.length > 0) {
    pages.push(commands);
  }
  if (pages.length === 0) {
    pages.push(['BT /F1 11 Tf 48 760 Td (No report data available.) Tj ET']);
  }

  // Assemble PDF objects:
  // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold
  // 5..(5 + pages.length - 1): Page objects
  // (5 + pages.length)..: Content stream objects
  const objects: string[] = [];
  const firstPageObjId = 5;
  const firstContentObjId = firstPageObjId + pages.length;

  const pageRefs = pages.map((_, idx) => `${firstPageObjId + idx} 0 R`).join(' ');
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${pageRefs}] /Count ${pages.length} >>\nendobj\n`);
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');

  pages.forEach((_, idx) => {
    const pageObjId = firstPageObjId + idx;
    const contentObjId = firstContentObjId + idx;
    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );
  });

  pages.forEach((cmds, idx) => {
    const contentObjId = firstContentObjId + idx;
    const streamBody = cmds.join('\n');
    const byteLen = Buffer.byteLength(streamBody, 'utf8');
    objects.push(
      `${contentObjId} 0 obj\n<< /Length ${byteLen} >>\nstream\n${streamBody}\nendstream\nendobj\n`
    );
  });

  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n', 'utf8')];
  const offsets: number[] = [0];
  let currentOffset = chunks[0].length;

  for (const objStr of objects) {
    offsets.push(currentOffset);
    const buf = Buffer.from(objStr, 'utf8');
    chunks.push(buf);
    currentOffset += buf.length;
  }

  const xrefOffset = currentOffset;
  const totalObjects = objects.length + 1;
  let xref = `xref\n0 ${totalObjects}\n0000000000 65535 f \n`;
  for (let i = 1; i < totalObjects; i += 1) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(Buffer.from(xref + trailer, 'utf8'));

  return Buffer.concat(chunks);
}

export interface BookingDocumentPdfInput {
  documentType: 'BOOKING STATEMENT' | 'QUOTATION' | 'INVOICE' | 'BOOKING SUMMARY';
  documentNumber: string;
  documentDateIso: string;
  documentStatus: string;
  studio: {
    name: string;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
  };
  customer: {
    fullName: string;
    phone?: string | null;
    telegramUsername?: string | null;
  };
  booking: {
    bookingNumber: string;
    serviceName: string;
    packageName?: string | null;
    appointmentDate: string;
    appointmentTime?: string | null;
    location?: string | null;
  };
  financials: {
    currencyCode: string;
    agreedAmount: string;
    depositRequired: string;
    paidAmount: string;
    remainingBalance: string;
    subtotal?: string;
    discountAmount?: string;
    taxAmount?: string;
    itemQuantity?: number | null;
    pricePerItem?: string | null;
    calculatedTotal?: string | null;
    priceAdjustmentReason?: string | null;
  };
  lineItems?: Array<{
    description: string;
    quantity: string;
    unitPrice: string;
    lineTotal: string;
  }>;
  terms?: string | null;
  notes?: string | null;
}

export function buildBookingDocumentPdfBuffer(input: BookingDocumentPdfInput): Buffer {
  const studioContactParts = [
    input.studio.phone ? `Phone: ${input.studio.phone}` : null,
    input.studio.email ? `Email: ${input.studio.email}` : null,
    input.studio.address ? `Address: ${input.studio.address}` : null,
  ].filter((part): part is string => Boolean(part));

  const sections: PdfReportSection[] = [
    {
      heading: 'Studio Contact',
      lines: studioContactParts.length > 0 ? studioContactParts : [input.studio.name],
    },
    {
      heading: 'Document Details',
      lines: [
        `Document Type: ${input.documentType}`,
        `Document Number: ${input.documentNumber}`,
        `Document Date: ${input.documentDateIso.slice(0, 10)}`,
        `Status: ${input.documentStatus}`,
      ],
    },
    {
      heading: 'Customer Details',
      lines: [
        `Full Name: ${input.customer.fullName}`,
        `Phone Number: ${input.customer.phone || 'Not provided'}`,
        ...(input.customer.telegramUsername
          ? [
              `Telegram: @${input.customer.telegramUsername} (https://t.me/${input.customer.telegramUsername})`,
            ]
          : []),
      ],
    },
    {
      heading: 'Booking & Appointment Details',
      lines: [
        `Booking Number: ${input.booking.bookingNumber}`,
        `Service / Package: ${input.booking.serviceName}${
          input.booking.packageName ? ` - ${input.booking.packageName}` : ' (Custom Request)'
        }`,
        `Appointment Date: ${input.booking.appointmentDate}`,
        `Appointment Time: ${input.booking.appointmentTime || 'Flexible / To be confirmed'}`,
        ...(input.booking.location ? [`Location: ${input.booking.location}`] : []),
      ],
    },
  ];

  if (input.lineItems && input.lineItems.length > 0) {
    sections.push({
      heading: 'Itemized Services',
      lines: input.lineItems.map(
        (item) =>
          `${item.description} x ${item.quantity} @ ${input.financials.currencyCode} ${item.unitPrice} = ${input.financials.currencyCode} ${item.lineTotal}`
      ),
    });
  }

  sections.push({
    heading: 'Financial Summary',
    lines: [
      ...(input.financials.itemQuantity !== undefined &&
      input.financials.itemQuantity !== null &&
      input.financials.pricePerItem
        ? [
            `Item Quantity: ${input.financials.itemQuantity}`,
            `Price Per Item: ${input.financials.currencyCode} ${input.financials.pricePerItem}`,
          ]
        : []),
      ...(input.financials.calculatedTotal
        ? [`Calculated Total: ${input.financials.currencyCode} ${input.financials.calculatedTotal}`]
        : []),
      ...(input.financials.priceAdjustmentReason
        ? [`Adjustment Reason: ${input.financials.priceAdjustmentReason}`]
        : []),
      ...(input.financials.subtotal !== undefined
        ? [`Subtotal: ${input.financials.currencyCode} ${input.financials.subtotal}`]
        : []),
      ...(input.financials.discountAmount && Number(input.financials.discountAmount) > 0
        ? [`Discount: -${input.financials.currencyCode} ${input.financials.discountAmount}`]
        : []),
      ...(input.financials.taxAmount && Number(input.financials.taxAmount) > 0
        ? [`Tax: ${input.financials.currencyCode} ${input.financials.taxAmount}`]
        : []),
      `Agreed Amount: ${input.financials.currencyCode} ${input.financials.agreedAmount}`,
      `Deposit Requirement: ${input.financials.currencyCode} ${input.financials.depositRequired}`,
      `Paid Amount: ${input.financials.currencyCode} ${input.financials.paidAmount}`,
      `Remaining Balance: ${input.financials.currencyCode} ${input.financials.remainingBalance}`,
    ],
  });

  if (input.terms) {
    sections.push({
      heading: 'Terms & Conditions',
      lines: input.terms.split(/\r?\n/).filter(Boolean),
    });
  }

  if (input.notes) {
    sections.push({
      heading: 'Notes',
      lines: input.notes.split(/\r?\n/).filter(Boolean),
    });
  }

  return buildSummaryPdfBuffer({
    studioName: input.studio.name,
    title: `${input.documentType} - ${input.documentNumber}`,
    subtitle: `Booking ${input.booking.bookingNumber} · ${input.customer.fullName}`,
    generatedAtIso: input.documentDateIso,
    sections,
  });
}
