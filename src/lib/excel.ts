import * as XLSX from 'xlsx';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function sanitizeSheetName(name: string): string {
  const cleaned = String(name || 'Data')
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'Data').slice(0, 31);
}

function normalizeHeaderKey(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
}

function normalizeCellForExport(value: unknown): string | number | boolean {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? value : '';
  if (typeof value === 'boolean') return value;
  return String(value);
}

export function buildExcelWorkbook(
  headers: string[],
  rows: unknown[][],
  sheetName = 'Data',
): XLSX.WorkBook {
  const safeHeaders = headers.map((h) => String(h ?? ''));
  const normalizedRows = rows.map((row) =>
    safeHeaders.map((_, idx) => normalizeCellForExport(row[idx])),
  );
  const aoa = [safeHeaders, ...normalizedRows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Auto-size columns reasonably so numbers and text display cleanly in Excel.
  ws['!cols'] = safeHeaders.map((header, colIdx) => {
    let maxLen = header.length;
    for (let r = 0; r < normalizedRows.length; r++) {
      const len = String(normalizedRows[r][colIdx] ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(48, Math.max(10, maxLen + 3)) };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(sheetName));
  return wb;
}

export function buildExcelBuffer(
  headers: string[],
  rows: unknown[][],
  sheetName = 'Data',
): Uint8Array {
  const wb = buildExcelWorkbook(headers, rows, sheetName);
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(out);
}

export function downloadExcel(
  filename: string,
  headers: string[],
  rows: unknown[][],
  sheetName = 'Data',
): string {
  const base = String(filename || 'data').replace(/\.csv$/i, '');
  const withExt = /\.xlsx$/i.test(base) ? base : `${base}.xlsx`;
  const safe = withExt.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'data.xlsx';
  const bytes = buildExcelBuffer(headers, rows, sheetName);
  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: XLSX_MIME,
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safe;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return safe;
}

export function parseExcelBuffer(
  input: ArrayBuffer | Uint8Array,
): { headers: string[]; data: Record<string, string>[] } {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const wb = XLSX.read(bytes, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return { headers: [], data: [] };

  const ws = wb.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: '',
    raw: false,
  });
  if (!rawRows.length) return { headers: [], data: [] };

  const headers = (rawRows[0] || []).map(normalizeHeaderKey);
  if (!headers.some(Boolean)) return { headers: [], data: [] };

  const data: Record<string, string>[] = [];
  for (let i = 1; i < rawRows.length; i++) {
    const row = rawRows[i] || [];
    const obj: Record<string, string> = {};
    let hasValue = false;
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      const val = String(row[c] ?? '').trim();
      obj[key] = val;
      if (val !== '') hasValue = true;
    }
    if (hasValue) data.push(obj);
  }
  return { headers, data };
}

export async function parseExcelFile(
  file: File,
): Promise<{ headers: string[]; data: Record<string, string>[] }> {
  const buf = await file.arrayBuffer();
  return parseExcelBuffer(buf);
}
