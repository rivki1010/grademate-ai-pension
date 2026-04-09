import { ParsedPensionFile, PensionFileRecord, UnifiedYearRecord } from './types';

const HEADER_ALIASES: Record<keyof Omit<PensionFileRecord, 'year'> | 'year', string[]> = {
  year: ['year', 'שנה', 'שנת דיווח', 'report_year'],
  openingBalance: ['opening', 'opening_balance', 'openingbalance', 'יתרה פתיחה', 'יתרה בתחילת שנה', 'start_balance'],
  contributions: ['contributions', 'deposits', 'annual_deposit', 'הפקדות', 'הפרשות', 'סך הפקדות'],
  closingBalance: ['closing', 'closing_balance', 'closingbalance', 'יתרה סגירה', 'יתרה בסוף שנה', 'end_balance'],
  returnPercent: ['return', 'return_percent', 'annual_return', 'תשואה', 'תשואה שנתית', 'תשואה %'],
  managementFeePercent: ['management_fee', 'fee_percent', 'fees', 'דמי ניהול', 'דמי ניהול %']
};

const normalizeHeader = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/[%₪\s]/g, '')
    .replace(/[-]/g, '_');

const parseNumber = (value: string | number | undefined): number | undefined => {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;

  const cleaned = value
    .replace(/[₪,\s]/g, '')
    .replace('%', '')
    .trim();

  if (!cleaned) return undefined;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : undefined;
};

const parseYear = (value: string | number | undefined): number | undefined => {
  const n = parseNumber(value);
  if (!n) return undefined;
  const year = Math.trunc(n);
  return year > 1900 && year < 2200 ? year : undefined;
};

const inferReturnPercent = (record: PensionFileRecord): PensionFileRecord => {
  if (record.returnPercent !== undefined) return record;
  const { openingBalance, contributions = 0, closingBalance } = record;
  if (openingBalance === undefined || closingBalance === undefined) return record;

  const avgInvested = openingBalance + contributions / 2;
  if (avgInvested <= 0) return record;
  const gain = closingBalance - openingBalance - contributions;
  return {
    ...record,
    returnPercent: (gain / avgInvested) * 100
  };
};

const detectDelimiter = (content: string): string => {
  const sample = content.split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
  const candidates = [',', ';', '\t'];
  let best = ',';
  let bestCount = 0;
  for (const candidate of candidates) {
    const count = sample.split(candidate).length;
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
};

const mapHeaders = (headers: string[]): Record<string, number> => {
  const map: Record<string, number> = {};
  headers.forEach((header, index) => {
    const normalized = normalizeHeader(header);
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.some((alias) => normalizeHeader(alias) === normalized)) {
        map[field] = index;
      }
    }
  });
  return map;
};

const fromCsv = (content: string): { records: PensionFileRecord[]; warnings: string[] } => {
  const warnings: string[] = [];
  const delimiter = detectDelimiter(content);
  const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) {
    return { records: [], warnings: ['קובץ CSV לא מכיל מספיק שורות נתונים.'] };
  }

  const headers = lines[0].split(delimiter).map((v) => v.trim());
  const headerMap = mapHeaders(headers);
  if (headerMap.year === undefined) {
    warnings.push('לא נמצאה עמודת שנה. נדרש שדה כמו year/שנה.');
    return { records: [], warnings };
  }

  const records: PensionFileRecord[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i].split(delimiter).map((v) => v.trim());
    const year = parseYear(cells[headerMap.year]);
    if (!year) {
      warnings.push(`שורה ${i + 1}: שנה לא תקינה, השורה דולגה.`);
      continue;
    }
    const record: PensionFileRecord = {
      year,
      openingBalance: parseNumber(cells[headerMap.openingBalance]),
      contributions: parseNumber(cells[headerMap.contributions]),
      closingBalance: parseNumber(cells[headerMap.closingBalance]),
      returnPercent: parseNumber(cells[headerMap.returnPercent]),
      managementFeePercent: parseNumber(cells[headerMap.managementFeePercent])
    };
    records.push(inferReturnPercent(record));
  }

  return { records, warnings };
};

const normalizeObjectRecord = (row: Record<string, unknown>): PensionFileRecord | undefined => {
  const entries = Object.entries(row);
  const pick = (aliases: string[]): unknown => {
    const normalizedAliases = aliases.map((a) => normalizeHeader(a));
    const match = entries.find(([key]) => normalizedAliases.includes(normalizeHeader(key)));
    return match?.[1];
  };

  const year = parseYear(pick(HEADER_ALIASES.year));
  if (!year) return undefined;

  const record: PensionFileRecord = {
    year,
    openingBalance: parseNumber(pick(HEADER_ALIASES.openingBalance) as string | number | undefined),
    contributions: parseNumber(pick(HEADER_ALIASES.contributions) as string | number | undefined),
    closingBalance: parseNumber(pick(HEADER_ALIASES.closingBalance) as string | number | undefined),
    returnPercent: parseNumber(pick(HEADER_ALIASES.returnPercent) as string | number | undefined),
    managementFeePercent: parseNumber(pick(HEADER_ALIASES.managementFeePercent) as string | number | undefined)
  };
  return inferReturnPercent(record);
};

const fromJson = (content: string): { records: PensionFileRecord[]; warnings: string[] } => {
  const warnings: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return { records: [], warnings: ['JSON לא תקין.'] };
  }

  const rows: unknown[] = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { records?: unknown[] }).records)
      ? (parsed as { records: unknown[] }).records
      : [];

  if (rows.length === 0) {
    return { records: [], warnings: ['JSON לא מכיל מערך records.'] };
  }

  const records: PensionFileRecord[] = [];
  rows.forEach((row, index) => {
    if (typeof row !== 'object' || row === null) {
      warnings.push(`רשומה ${index + 1}: פורמט לא נתמך.`);
      return;
    }
    const normalized = normalizeObjectRecord(row as Record<string, unknown>);
    if (!normalized) {
      warnings.push(`רשומה ${index + 1}: חסרה שנה או פורמט שדות לא תקין.`);
      return;
    }
    records.push(normalized);
  });

  return { records, warnings };
};

export const parsePensionFile = async (file: File): Promise<ParsedPensionFile> => {
  const content = await file.text();
  const isJson = file.name.toLowerCase().endsWith('.json') || content.trim().startsWith('{') || content.trim().startsWith('[');
  const parsed = isJson ? fromJson(content) : fromCsv(content);
  return {
    fileName: file.name,
    records: parsed.records,
    warnings: parsed.warnings
  };
};

export const unifyRecords = (files: ParsedPensionFile[]): UnifiedYearRecord[] => {
  const byYear = new Map<number, UnifiedYearRecord>();

  for (const file of files) {
    for (const row of file.records) {
      const current = byYear.get(row.year) ?? { year: row.year, samples: 0 };
      current.samples += 1;

      const averageField = (field: keyof Omit<UnifiedYearRecord, 'year' | 'samples'>, value?: number) => {
        if (value === undefined) return;
        const prev = current[field];
        if (prev === undefined) {
          current[field] = value;
          return;
        }
        current[field] = (prev * (current.samples - 1) + value) / current.samples;
      };

      averageField('openingBalance', row.openingBalance);
      averageField('contributions', row.contributions);
      averageField('closingBalance', row.closingBalance);
      averageField('managementFeePercent', row.managementFeePercent);
      averageField('returnPercent', row.returnPercent);
      byYear.set(row.year, current);
    }
  }

  return Array.from(byYear.values()).sort((a, b) => a.year - b.year);
};

