import { ParsedPensionFile, PensionFileRecord, PensionProfile, UnifiedYearRecord } from './types';
import { extractPdfText } from './pdfText';

type RecordField = keyof Omit<PensionFileRecord, 'year'> | 'year';
type ProfileField = keyof PensionProfile;

const HEB = {
  YEAR: '\u05e9\u05e0\u05d4',
  OPENING: '\u05d9\u05ea\u05e8\u05d4 \u05e4\u05ea\u05d9\u05d7\u05d4',
  CONTRIBUTIONS: '\u05d4\u05e4\u05e7\u05d3\u05d5\u05ea',
  CLOSING: '\u05d9\u05ea\u05e8\u05d4 \u05e1\u05d2\u05d9\u05e8\u05d4',
  RETURN: '\u05ea\u05e9\u05d5\u05d0\u05d4',
  FEE: '\u05d3\u05de\u05d9 \u05e0\u05d9\u05d4\u05d5\u05dc',
  MONTHLY_CONTRIBUTION: '\u05d4\u05e4\u05e7\u05d3\u05d4 \u05d7\u05d5\u05d3\u05e9\u05d9\u05ea',
  AGE: '\u05d2\u05d9\u05dc',
  GENDER: '\u05de\u05d9\u05df',
  CURRENT_BALANCE: '\u05d9\u05ea\u05e8\u05d4 \u05e0\u05d5\u05db\u05d7\u05d9\u05ea',
  FEMALE: '\u05e0\u05e7\u05d1\u05d4',
  MALE: '\u05d6\u05db\u05e8'
};

const RECORD_HEADER_ALIASES: Record<RecordField, string[]> = {
  year: ['year', HEB.YEAR, 'report_year'],
  openingBalance: ['opening', 'opening_balance', 'start_balance', HEB.OPENING],
  contributions: ['contributions', 'deposits', 'annual_deposit', HEB.CONTRIBUTIONS],
  closingBalance: ['closing', 'closing_balance', 'end_balance', HEB.CLOSING, HEB.CURRENT_BALANCE],
  returnPercent: ['return', 'return_percent', 'annual_return', HEB.RETURN],
  managementFeePercent: ['management_fee', 'fee_percent', 'fees', HEB.FEE],
  monthlyContribution: ['monthly_contribution', 'deposit_monthly', HEB.MONTHLY_CONTRIBUTION]
};

const PROFILE_ALIASES: Record<ProfileField, string[]> = {
  age: ['age', HEB.AGE],
  gender: ['gender', 'sex', HEB.GENDER],
  currentBalance: ['current_balance', 'balance_now', HEB.CURRENT_BALANCE, HEB.CLOSING],
  annualReturnPercent: ['annual_return_percent', 'expected_return', HEB.RETURN],
  managementFeePercent: ['management_fee', 'fee_percent', HEB.FEE],
  monthlyContribution: ['monthly_contribution', 'deposit_monthly', HEB.MONTHLY_CONTRIBUTION]
};

const normalize = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/[%\u20aa\s]/g, '')
    .replace(/[-]/g, '_');

const parseNumber = (value: unknown): number | undefined => {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const cleaned = value.replace(/[\u20aa,%\s,]/g, '').trim();
  if (!cleaned) return undefined;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : undefined;
};

const parseYear = (value: unknown): number | undefined => {
  const n = parseNumber(value);
  if (!n) return undefined;
  const year = Math.trunc(n);
  return year >= 1900 && year <= 2200 ? year : undefined;
};

const parseGender = (value: unknown): PensionProfile['gender'] => {
  if (typeof value !== 'string') return undefined;
  const v = value.trim().toLowerCase();
  if (['f', 'female', '\u05e0', HEB.FEMALE].includes(v)) return 'female';
  if (['m', 'male', '\u05d6', HEB.MALE].includes(v)) return 'male';
  return 'unknown';
};

const detectDelimiter = (content: string): string => {
  const sample = content.split(/\r?\n/).find((line) => line.trim()) ?? '';
  const candidates = [',', ';', '\t', '|'];
  let best = ',';
  let max = 0;
  for (const d of candidates) {
    const score = sample.split(d).length;
    if (score > max) {
      max = score;
      best = d;
    }
  }
  return best;
};

const findIndexByAliases = (headers: string[], aliases: string[]): number => {
  const target = aliases.map(normalize);
  return headers.findIndex((h) => target.includes(normalize(h)));
};

const inferReturnIfNeeded = (record: PensionFileRecord): PensionFileRecord => {
  if (record.returnPercent !== undefined) return record;
  const opening = record.openingBalance;
  const closing = record.closingBalance;
  const contributions = record.contributions ?? (record.monthlyContribution ?? 0) * 12;
  if (opening === undefined || closing === undefined) return record;
  const avgInvested = opening + contributions / 2;
  if (avgInvested <= 0) return record;
  return {
    ...record,
    returnPercent: ((closing - opening - contributions) / avgInvested) * 100
  };
};

const parseKeyValueLines = (lines: string[], delimiter: string): PensionProfile => {
  const profile: PensionProfile = {};
  for (const line of lines) {
    const cells = line.split(delimiter).map((v) => v.trim());
    if (cells.length < 2) continue;
    const key = normalize(cells[0]);
    const value = cells.slice(1).join(' ');
    for (const field of Object.keys(PROFILE_ALIASES) as ProfileField[]) {
      if (!PROFILE_ALIASES[field].some((alias) => normalize(alias) === key)) continue;
      if (field === 'gender') profile.gender = parseGender(value);
      else if (field === 'age') profile.age = parseNumber(value);
      else if (field === 'currentBalance') profile.currentBalance = parseNumber(value);
      else if (field === 'annualReturnPercent') profile.annualReturnPercent = parseNumber(value);
      else if (field === 'managementFeePercent') profile.managementFeePercent = parseNumber(value);
      else if (field === 'monthlyContribution') profile.monthlyContribution = parseNumber(value);
    }
  }
  return profile;
};

const extractProfileFromFreeText = (text: string): PensionProfile => {
  const profile: PensionProfile = {};
  const pick = (regex: RegExp): number | undefined => {
    const m = text.match(regex);
    return m?.[1] ? parseNumber(m[1]) : undefined;
  };

  profile.age = pick(/(?:\u05d2\u05d9\u05dc|age)\s*[:\-]?\s*([0-9]{1,2})/i);
  profile.currentBalance =
    pick(/(?:\u05d9\u05ea\u05e8\u05d4\s*\u05e0\u05d5\u05db\u05d7\u05d9\u05ea|\u05e1\u05da\s*\u05d4\u05e6\u05d1\u05d9\u05e8\u05d4|current\s*balance)\s*[:\-]?\s*([\d,.\u20aa]+)/i) ??
    pick(/(?:\u05d9\u05ea\u05e8\u05d4\s*\u05dc\u05e1\u05d5\u05e3\s*\u05ea\u05e7\u05d5\u05e4\u05d4)\s*[:\-]?\s*([\d,.\u20aa]+)/i);
  profile.monthlyContribution = pick(/(?:\u05d4\u05e4\u05e7\u05d3\u05d4\s*\u05d7\u05d5\u05d3\u05e9\u05d9\u05ea|monthly\s*contribution)\s*[:\-]?\s*([\d,.\u20aa]+)/i);
  profile.managementFeePercent = pick(/(?:\u05d3\u05de\u05d9\s*\u05e0\u05d9\u05d4\u05d5\u05dc|management\s*fee)\s*[:\-]?\s*([\d.,]+)\s*%/i);
  profile.annualReturnPercent = pick(/(?:\u05ea\u05e9\u05d5\u05d0\u05d4\s*\u05e9\u05e0\u05ea\u05d9\u05ea|annual\s*return)\s*[:\-]?\s*([\-]?\d+[.,]?\d*)\s*%/i);
  profile.gender = parseGender((text.match(/(?:\u05de\u05d9\u05df|gender|sex)\s*[:\-]?\s*([\u0590-\u05ffa-z]+)/i)?.[1] ?? '').trim());
  return profile;
};

const parseYearlyRowsFromFreeText = (text: string): PensionFileRecord[] => {
  const records: PensionFileRecord[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  for (const line of lines) {
    const yearMatch = line.match(/\b(20\d{2})\b/);
    if (!yearMatch) continue;
    const year = parseYear(yearMatch[1]);
    if (!year) continue;

    const percentTokens = [...line.matchAll(/([\-]?\d+(?:[.,]\d+)?)\s*%/g)].map((m) => parseNumber(m[1])).filter((n): n is number => n !== undefined);
    const numericTokens = [...line.matchAll(/(?:\u20aa)?\s*([\-]?\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)/g)]
      .map((m) => parseNumber(m[1]))
      .filter((n): n is number => n !== undefined)
      .filter((n) => Math.abs(n) > 50); // ignore short ids and tiny noise

    const opening = numericTokens[0];
    const contributions = numericTokens[1];
    const closing = numericTokens[2] ?? numericTokens[1];
    const returnPercent = percentTokens[0];
    const managementFeePercent = percentTokens[1];

    if (opening === undefined && closing === undefined && returnPercent === undefined) continue;
    records.push(
      inferReturnIfNeeded({
        year,
        openingBalance: opening,
        contributions,
        closingBalance: closing,
        returnPercent,
        managementFeePercent
      })
    );
  }

  const byYear = new Map<number, PensionFileRecord>();
  for (const record of records) byYear.set(record.year, record);
  return Array.from(byYear.values()).sort((a, b) => a.year - b.year);
};

const parseTextDocument = (content: string): { records: PensionFileRecord[]; profile: PensionProfile; warnings: string[] } => {
  const warnings: string[] = [];
  const profile = extractProfileFromFreeText(content);
  const records = parseYearlyRowsFromFreeText(content);
  if (records.length === 0) warnings.push('Could not confidently identify yearly table rows in text.');
  if (!profile.currentBalance && records.length > 0) profile.currentBalance = records[records.length - 1].closingBalance;
  if (!profile.annualReturnPercent && records.length > 0) profile.annualReturnPercent = records[records.length - 1].returnPercent;
  if (!profile.managementFeePercent && records.length > 0) profile.managementFeePercent = records[records.length - 1].managementFeePercent;
  if (!profile.monthlyContribution && records.length > 0 && records[records.length - 1].contributions !== undefined) {
    profile.monthlyContribution = (records[records.length - 1].contributions ?? 0) / 12;
  }
  return { records, profile, warnings };
};

const parseCsv = (content: string): { records: PensionFileRecord[]; profile: PensionProfile; warnings: string[] } => {
  const warnings: string[] = [];
  const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return { records: [], profile: {}, warnings: ['Empty CSV file.'] };

  const delimiter = detectDelimiter(content);
  const headers = lines[0].split(delimiter).map((h) => h.trim());
  const yearIndex = findIndexByAliases(headers, RECORD_HEADER_ALIASES.year);

  // Key-value style input: first column key, second column value.
  if (yearIndex < 0 && headers.length <= 3) {
    return {
      records: [],
      profile: parseKeyValueLines(lines, delimiter),
      warnings
    };
  }

  if (yearIndex < 0) {
    return { records: [], profile: {}, warnings: ['Missing year column in CSV.'] };
  }

  const recordMap: Partial<Record<RecordField, number>> = {};
  (Object.keys(RECORD_HEADER_ALIASES) as RecordField[]).forEach((field) => {
    const idx = findIndexByAliases(headers, RECORD_HEADER_ALIASES[field]);
    if (idx >= 0) recordMap[field] = idx;
  });

  const profileMap: Partial<Record<ProfileField, number>> = {};
  (Object.keys(PROFILE_ALIASES) as ProfileField[]).forEach((field) => {
    const idx = findIndexByAliases(headers, PROFILE_ALIASES[field]);
    if (idx >= 0) profileMap[field] = idx;
  });

  const records: PensionFileRecord[] = [];
  let profile: PensionProfile = {};
  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i].split(delimiter).map((c) => c.trim());
    const year = parseYear(cells[yearIndex]);
    if (!year) {
      warnings.push(`Row ${i + 1}: invalid year, skipped.`);
      continue;
    }

    const row: PensionFileRecord = inferReturnIfNeeded({
      year,
      openingBalance: parseNumber(cells[recordMap.openingBalance ?? -1]),
      contributions: parseNumber(cells[recordMap.contributions ?? -1]),
      closingBalance: parseNumber(cells[recordMap.closingBalance ?? -1]),
      returnPercent: parseNumber(cells[recordMap.returnPercent ?? -1]),
      managementFeePercent: parseNumber(cells[recordMap.managementFeePercent ?? -1]),
      monthlyContribution: parseNumber(cells[recordMap.monthlyContribution ?? -1])
    });
    records.push(row);

    const mergedProfile: PensionProfile = {
      age: parseNumber(cells[profileMap.age ?? -1]) ?? profile.age,
      gender: parseGender(cells[profileMap.gender ?? -1]) ?? profile.gender,
      currentBalance: parseNumber(cells[profileMap.currentBalance ?? -1]) ?? row.closingBalance ?? profile.currentBalance,
      annualReturnPercent: parseNumber(cells[profileMap.annualReturnPercent ?? -1]) ?? row.returnPercent ?? profile.annualReturnPercent,
      managementFeePercent: parseNumber(cells[profileMap.managementFeePercent ?? -1]) ?? row.managementFeePercent ?? profile.managementFeePercent,
      monthlyContribution: parseNumber(cells[profileMap.monthlyContribution ?? -1]) ?? row.monthlyContribution ?? profile.monthlyContribution
    };
    profile = mergedProfile;
  }

  return { records, profile, warnings };
};

const pickField = (obj: Record<string, unknown>, aliases: string[]): unknown => {
  const entries = Object.entries(obj);
  const normalizedAliases = aliases.map(normalize);
  const found = entries.find(([k]) => normalizedAliases.includes(normalize(k)));
  return found?.[1];
};

const normalizeJsonRecord = (row: Record<string, unknown>): PensionFileRecord | undefined => {
  const year = parseYear(pickField(row, RECORD_HEADER_ALIASES.year));
  if (!year) return undefined;
  return inferReturnIfNeeded({
    year,
    openingBalance: parseNumber(pickField(row, RECORD_HEADER_ALIASES.openingBalance)),
    contributions: parseNumber(pickField(row, RECORD_HEADER_ALIASES.contributions)),
    closingBalance: parseNumber(pickField(row, RECORD_HEADER_ALIASES.closingBalance)),
    returnPercent: parseNumber(pickField(row, RECORD_HEADER_ALIASES.returnPercent)),
    managementFeePercent: parseNumber(pickField(row, RECORD_HEADER_ALIASES.managementFeePercent)),
    monthlyContribution: parseNumber(pickField(row, RECORD_HEADER_ALIASES.monthlyContribution))
  });
};

const normalizeJsonProfile = (obj: Record<string, unknown>): PensionProfile => ({
  age: parseNumber(pickField(obj, PROFILE_ALIASES.age)),
  gender: parseGender(pickField(obj, PROFILE_ALIASES.gender)),
  currentBalance: parseNumber(pickField(obj, PROFILE_ALIASES.currentBalance)),
  annualReturnPercent: parseNumber(pickField(obj, PROFILE_ALIASES.annualReturnPercent)),
  managementFeePercent: parseNumber(pickField(obj, PROFILE_ALIASES.managementFeePercent)),
  monthlyContribution: parseNumber(pickField(obj, PROFILE_ALIASES.monthlyContribution))
});

const parseJson = (content: string): { records: PensionFileRecord[]; profile: PensionProfile; warnings: string[] } => {
  const warnings: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return { records: [], profile: {}, warnings: ['Invalid JSON.'] };
  }

  const root = typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
  const rows = Array.isArray(parsed)
    ? parsed
    : Array.isArray(root.records)
      ? root.records
      : [];

  const records: PensionFileRecord[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row || typeof row !== 'object') continue;
    const normalized = normalizeJsonRecord(row as Record<string, unknown>);
    if (!normalized) {
      warnings.push(`Record ${i + 1}: invalid or missing year.`);
      continue;
    }
    records.push(normalized);
  }

  const profile = normalizeJsonProfile(root.profile && typeof root.profile === 'object' ? (root.profile as Record<string, unknown>) : root);
  if (!profile.currentBalance && records.length > 0) profile.currentBalance = records[records.length - 1].closingBalance;
  if (!profile.annualReturnPercent && records.length > 0) profile.annualReturnPercent = records[records.length - 1].returnPercent;
  if (!profile.managementFeePercent && records.length > 0) profile.managementFeePercent = records[records.length - 1].managementFeePercent;
  if (!profile.monthlyContribution && records.length > 0) profile.monthlyContribution = records[records.length - 1].monthlyContribution;

  return { records, profile, warnings };
};

export const parsePensionFile = async (file: File): Promise<ParsedPensionFile> => {
  const lower = file.name.toLowerCase();
  const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';
  const content = isPdf ? await extractPdfText(file) : await file.text();
  const trimmed = content.trim();
  const isJson = lower.endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[');
  const parsed = isJson
    ? parseJson(content)
    : isPdf
      ? parseTextDocument(content)
      : parseCsv(content);
  return {
    fileName: file.name,
    records: parsed.records,
    profile: parsed.profile,
    warnings: parsed.warnings
  };
};

export const unifyRecords = (files: ParsedPensionFile[]): UnifiedYearRecord[] => {
  const byYear = new Map<number, UnifiedYearRecord>();
  for (const file of files) {
    for (const row of file.records) {
      const current = byYear.get(row.year) ?? { year: row.year, samples: 0 };
      current.samples += 1;
      const avg = (field: keyof Omit<UnifiedYearRecord, 'year' | 'samples'>, value?: number) => {
        if (value === undefined) return;
        const prev = current[field];
        if (prev === undefined) {
          current[field] = value;
          return;
        }
        current[field] = (prev * (current.samples - 1) + value) / current.samples;
      };
      avg('openingBalance', row.openingBalance);
      avg('contributions', row.contributions);
      avg('closingBalance', row.closingBalance);
      avg('returnPercent', row.returnPercent);
      avg('managementFeePercent', row.managementFeePercent);
      avg('monthlyContribution', row.monthlyContribution);
      byYear.set(row.year, current);
    }
  }
  return Array.from(byYear.values()).sort((a, b) => a.year - b.year);
};

export const unifyProfile = (files: ParsedPensionFile[]): PensionProfile => {
  const profile: PensionProfile = {};
  const pickLast = <T>(values: T[]): T | undefined => values[values.length - 1];

  profile.age = pickLast(files.map((f) => f.profile.age).filter((n): n is number => n !== undefined));
  profile.gender = pickLast(files.map((f) => f.profile.gender).filter((g): g is Exclude<PensionProfile['gender'], undefined> => g !== undefined));
  profile.currentBalance = pickLast(files.map((f) => f.profile.currentBalance).filter((n): n is number => n !== undefined));
  profile.annualReturnPercent = pickLast(files.map((f) => f.profile.annualReturnPercent).filter((n): n is number => n !== undefined));
  profile.managementFeePercent = pickLast(files.map((f) => f.profile.managementFeePercent).filter((n): n is number => n !== undefined));
  profile.monthlyContribution = pickLast(files.map((f) => f.profile.monthlyContribution).filter((n): n is number => n !== undefined));
  return profile;
};
