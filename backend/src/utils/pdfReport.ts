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
