import React, { useMemo, useState } from 'react';
import { Calculator, Download, FileSpreadsheet, ShieldAlert, TrendingUp, Upload, Wallet } from 'lucide-react';
import { calculatePensionProjection } from './pension/calculator';
import { formatCurrency, formatNumber, formatPercent } from './pension/format';
import { unifyRecords } from './pension/parser';
import { AIParseConfig, DEFAULT_TAX_BRACKETS, ParseMode, ParsedPensionFile, PensionAssumptions, TaxConfig } from './pension/types';
import { parsePensionFileWithFallback } from './pension/aiParser';

const defaultAssumptions: PensionAssumptions = {
  currentAge: 35,
  retirementAge: 67,
  annualContribution: 36000,
  annualContributionGrowthPercent: 2,
  expectedAnnualReturnPercentOverride: undefined,
  annualManagementFeePercent: 0.8,
  annuityFactor: 200
};

const defaultTaxConfig: TaxConfig = {
  pensionExemptionPercent: 52,
  creditPoints: 2.25,
  creditPointValueMonthly: 242,
  brackets: DEFAULT_TAX_BRACKETS
};

const updateNumber = (value: string, fallback = 0): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const App: React.FC = () => {
  const [parsedFiles, setParsedFiles] = useState<ParsedPensionFile[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parseMode, setParseMode] = useState<ParseMode>('library');
  const [aiConfig, setAiConfig] = useState<AIParseConfig>({
    provider: 'gemini',
    model: 'gemini-2.5-flash',
    apiKey: ''
  });
  const [assumptions, setAssumptions] = useState<PensionAssumptions>(defaultAssumptions);
  const [taxConfig, setTaxConfig] = useState<TaxConfig>(defaultTaxConfig);

  const unifiedRecords = useMemo(() => unifyRecords(parsedFiles), [parsedFiles]);
  const result = useMemo(() => calculatePensionProjection(unifiedRecords, assumptions, taxConfig), [unifiedRecords, assumptions, taxConfig]);
  const canUseAI = parseMode === 'library' || (aiConfig.apiKey.trim().length > 0 && aiConfig.model.trim().length > 0);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!canUseAI) {
      setError('במצב AI צריך להזין Model ו-API Key.');
      return;
    }
    setIsParsing(true);
    setError(null);
    try {
      const parsed = await Promise.all(Array.from(files).map((file) => parsePensionFileWithFallback(file, parseMode, aiConfig)));
      setParsedFiles((prev) => [...prev, ...parsed]);
      setWarnings((prev) => [...prev, ...parsed.flatMap((f) => f.warnings.map((w) => `${f.fileName}: ${w}`))]);
    } catch {
      setError('לא הצלחתי לפענח את הקבצים. בדוק פורמט קובץ, בחירת ספק ומפתח API במידת הצורך.');
    } finally {
      setIsParsing(false);
    }
  };

  const downloadTemplate = () => {
    const template = [
      { year: 2021, opening_balance: 150000, contributions: 28000, closing_balance: 188000, return_percent: 6.5, management_fee: 0.9 },
      { year: 2022, opening_balance: 188000, contributions: 30000, closing_balance: 210000, return_percent: -3.2, management_fee: 0.9 },
      { year: 2023, opening_balance: 210000, contributions: 32000, closing_balance: 255000, return_percent: 8.4, management_fee: 0.85 }
    ];
    const blob = new Blob([JSON.stringify({ records: template }, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'pension-template.json';
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const downloadReport = () => {
    const payload = {
      assumptions,
      taxConfig,
      unifiedRecords,
      result
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `pension-report-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100" dir="rtl">
      <div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
        <header className="rounded-3xl border border-slate-800 bg-gradient-to-l from-slate-900 to-slate-800 p-6 shadow-2xl shadow-cyan-900/20 md:p-10">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div>
              <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-400/10 px-3 py-1 text-xs font-semibold text-cyan-200">
                <Wallet size={14} />
                Pension Intelligence
              </p>
              <h1 className="text-2xl font-black text-white md:text-4xl">מערכת תחזית קצבת פנסיה מקריאה קבצים</h1>
              <p className="mt-3 max-w-3xl text-sm text-slate-300 md:text-base">
                העלה קבצים שנתיים של פנסיה וקרן השתלמות, המערכת תחשב תשואה ממוצעת היסטורית, תחזית הון עד פרישה, קצבה חודשית ברוטו, הערכת מס וקצבה נטו.
              </p>
              <p className="mt-3 text-xs text-cyan-200">הנתונים מעובדים מקומית בדפדפן בלבד. אין שליחה לשרת ואין שמירה.</p>
            </div>
            <button
              onClick={downloadTemplate}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-900 px-4 py-2 text-sm font-bold hover:border-cyan-400 hover:text-cyan-200"
            >
              <FileSpreadsheet size={16} />
              הורדת תבנית קובץ
            </button>
          </div>
        </header>

        <main className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5 lg:col-span-2">
            <h2 className="mb-4 text-xl font-black text-white">העלאת נתונים</h2>
            <div className="mb-4 rounded-2xl border border-slate-700 bg-slate-950/80 p-4">
              <p className="mb-3 text-sm font-semibold text-slate-200">שיטת פענוח</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setParseMode('library')}
                  className={`rounded-lg px-3 py-2 text-sm font-bold ${parseMode === 'library' ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-200'}`}
                >
                  ספריה מקומית (ברירת מחדל)
                </button>
                <button
                  type="button"
                  onClick={() => setParseMode('ai')}
                  className={`rounded-lg px-3 py-2 text-sm font-bold ${parseMode === 'ai' ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-200'}`}
                >
                  AI מדויק יותר
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-400">במצב ספריה אין שליחת מידע החוצה. במצב AI, הקובץ נשלח לספק שבחרת עם המפתח שאתה מזין.</p>
            </div>

            {parseMode === 'ai' && (
              <div className="mb-4 grid grid-cols-1 gap-3 rounded-2xl border border-cyan-300/30 bg-cyan-400/5 p-4 md:grid-cols-3">
                <label className="text-sm">
                  ספק מודל
                  <select
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2"
                    value={aiConfig.provider}
                    onChange={(e) => setAiConfig((prev) => ({ ...prev, provider: e.target.value as AIParseConfig['provider'] }))}
                  >
                    <option value="gemini">Gemini</option>
                    <option value="openai">OpenAI</option>
                    <option value="anthropic">Anthropic</option>
                  </select>
                </label>
                <label className="text-sm">
                  Model ID
                  <input
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2"
                    value={aiConfig.model}
                    onChange={(e) => setAiConfig((prev) => ({ ...prev, model: e.target.value }))}
                    placeholder="gemini-2.5-flash / gpt-4.1-mini / claude-3-5-sonnet"
                  />
                </label>
                <label className="text-sm">
                  API Key
                  <input
                    type="password"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2"
                    value={aiConfig.apiKey}
                    onChange={(e) => setAiConfig((prev) => ({ ...prev, apiKey: e.target.value }))}
                    placeholder="מוזן רק בזיכרון, לא נשמר"
                  />
                </label>
              </div>
            )}

            <label className="mb-4 flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-cyan-300/40 bg-cyan-300/5 p-8 text-center transition hover:bg-cyan-300/10">
              <Upload />
              <span className="text-sm font-semibold">גרור לכאן או לחץ לבחירת קבצי CSV/JSON</span>
              <span className="text-xs text-slate-400">אפשר להעלות כמה קבצים מכמה חברות ומסלולים</span>
              <input type="file" multiple accept=".csv,.json,.txt" className="hidden" onChange={(e) => void handleFiles(e.target.files)} />
            </label>
            {!canUseAI && parseMode === 'ai' && <p className="mb-3 text-xs text-amber-300">השלם Model ו-API Key כדי להפעיל פענוח AI.</p>}

            {isParsing && <p className="text-sm text-cyan-200">מפענח קבצים...</p>}
            {error && <p className="rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
            {warnings.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-100">
                <p className="mb-2 font-bold">אזהרות פענוח</p>
                <ul className="space-y-1">
                  {warnings.slice(0, 8).map((warning) => (
                    <li key={warning}>- {warning}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-800">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-800/70">
                  <tr>
                    <th className="px-3 py-2 text-right">שנה</th>
                    <th className="px-3 py-2 text-right">יתרה פתיחה</th>
                    <th className="px-3 py-2 text-right">הפקדות</th>
                    <th className="px-3 py-2 text-right">תשואה</th>
                    <th className="px-3 py-2 text-right">דמי ניהול</th>
                    <th className="px-3 py-2 text-right">יתרה סגירה</th>
                  </tr>
                </thead>
                <tbody>
                  {unifiedRecords.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-3 py-5 text-center text-slate-400">
                        עדיין לא נטענו נתונים.
                      </td>
                    </tr>
                  )}
                  {unifiedRecords.map((row) => (
                    <tr key={row.year} className="border-t border-slate-800">
                      <td className="px-3 py-2">{row.year}</td>
                      <td className="px-3 py-2">{row.openingBalance !== undefined ? formatCurrency(row.openingBalance) : '-'}</td>
                      <td className="px-3 py-2">{row.contributions !== undefined ? formatCurrency(row.contributions) : '-'}</td>
                      <td className="px-3 py-2">{row.returnPercent !== undefined ? formatPercent(row.returnPercent) : '-'}</td>
                      <td className="px-3 py-2">{row.managementFeePercent !== undefined ? formatPercent(row.managementFeePercent) : '-'}</td>
                      <td className="px-3 py-2">{row.closingBalance !== undefined ? formatCurrency(row.closingBalance) : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-6">
            <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5">
              <h3 className="mb-4 text-lg font-black text-white">הנחות תחזית</h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <label>
                  גיל נוכחי
                  <input className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2" type="number" value={assumptions.currentAge} onChange={(e) => setAssumptions((p) => ({ ...p, currentAge: updateNumber(e.target.value, 0) }))} />
                </label>
                <label>
                  גיל פרישה
                  <input className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2" type="number" value={assumptions.retirementAge} onChange={(e) => setAssumptions((p) => ({ ...p, retirementAge: updateNumber(e.target.value, 0) }))} />
                </label>
                <label>
                  הפקדה שנתית
                  <input className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2" type="number" value={assumptions.annualContribution} onChange={(e) => setAssumptions((p) => ({ ...p, annualContribution: updateNumber(e.target.value, 0) }))} />
                </label>
                <label>
                  צמיחת הפקדה %
                  <input className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2" type="number" step="0.1" value={assumptions.annualContributionGrowthPercent} onChange={(e) => setAssumptions((p) => ({ ...p, annualContributionGrowthPercent: updateNumber(e.target.value, 0) }))} />
                </label>
                <label>
                  דמי ניהול שנתיים %
                  <input className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2" type="number" step="0.01" value={assumptions.annualManagementFeePercent} onChange={(e) => setAssumptions((p) => ({ ...p, annualManagementFeePercent: updateNumber(e.target.value, 0) }))} />
                </label>
                <label>
                  מקדם קצבה
                  <input className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2" type="number" value={assumptions.annuityFactor} onChange={(e) => setAssumptions((p) => ({ ...p, annuityFactor: updateNumber(e.target.value, 1) }))} />
                </label>
                <label className="col-span-2">
                  תשואה שנתית צפויה % (ריק = ממוצע מהקבצים)
                  <input
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2"
                    type="number"
                    step="0.1"
                    value={assumptions.expectedAnnualReturnPercentOverride ?? ''}
                    onChange={(e) =>
                      setAssumptions((p) => ({
                        ...p,
                        expectedAnnualReturnPercentOverride: e.target.value === '' ? undefined : updateNumber(e.target.value, 0)
                      }))
                    }
                  />
                </label>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5">
              <h3 className="mb-4 text-lg font-black text-white">הנחות מס</h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <label>
                  פטור קצבה %
                  <input className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2" type="number" step="0.1" value={taxConfig.pensionExemptionPercent} onChange={(e) => setTaxConfig((p) => ({ ...p, pensionExemptionPercent: updateNumber(e.target.value, 0) }))} />
                </label>
                <label>
                  נקודות זיכוי
                  <input className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2" type="number" step="0.25" value={taxConfig.creditPoints} onChange={(e) => setTaxConfig((p) => ({ ...p, creditPoints: updateNumber(e.target.value, 0) }))} />
                </label>
                <label className="col-span-2">
                  שווי נקודת זיכוי חודשית
                  <input className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2" type="number" value={taxConfig.creditPointValueMonthly} onChange={(e) => setTaxConfig((p) => ({ ...p, creditPointValueMonthly: updateNumber(e.target.value, 0) }))} />
                </label>
              </div>
              <p className="mt-3 text-xs text-slate-400">מדרגות המס ברירת מחדל ניתנות לשינוי בקוד לפי שנת מס רלוונטית.</p>
            </div>
          </section>
        </main>

        <section className="mt-6 rounded-3xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-black text-white">תוצאות חישוב</h2>
            <button
              onClick={downloadReport}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-950 px-4 py-2 text-sm font-bold hover:border-cyan-400 hover:text-cyan-200"
            >
              <Download size={16} />
              ייצוא דוח JSON
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
              <p className="mb-1 text-xs text-slate-400">תשואה ממוצעת מהקבצים</p>
              <p className="flex items-center gap-2 text-xl font-black text-cyan-200"><TrendingUp size={18} />{formatPercent(result.inferredAverageReturnPercent)}</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
              <p className="mb-1 text-xs text-slate-400">הון חזוי בפרישה</p>
              <p className="text-xl font-black text-white">{formatCurrency(result.projectedFinalBalance)}</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
              <p className="mb-1 text-xs text-slate-400">קצבה חודשית ברוטו</p>
              <p className="text-xl font-black text-white">{formatCurrency(result.grossMonthlyPension)}</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
              <p className="mb-1 text-xs text-slate-400">מס חודשי מוערך</p>
              <p className="flex items-center gap-2 text-xl font-black text-amber-200"><ShieldAlert size={18} />{formatCurrency(result.estimatedMonthlyTax)}</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
              <p className="mb-1 text-xs text-slate-400">קצבה חודשית נטו</p>
              <p className="text-xl font-black text-emerald-200">{formatCurrency(result.netMonthlyPension)}</p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 text-sm md:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
              <p className="text-slate-400">שנים עד פרישה</p>
              <p className="font-bold">{formatNumber(result.yearsToRetirement)}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
              <p className="text-slate-400">תשואה נטו אחרי דמי ניהול</p>
              <p className="font-bold">{formatPercent(result.netAnnualReturnPercent)}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
              <p className="text-slate-400">שיעור מס אפקטיבי על קצבה</p>
              <p className="font-bold">{formatPercent(result.effectiveTaxRatePercent)}</p>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-800">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-800/70">
                <tr>
                  <th className="px-3 py-2 text-right">גיל</th>
                  <th className="px-3 py-2 text-right">יתרת פתיחה</th>
                  <th className="px-3 py-2 text-right">הפקדה שנתית</th>
                  <th className="px-3 py-2 text-right">יתרת סגירה</th>
                </tr>
              </thead>
              <tbody>
                {result.projection.slice(0, 12).map((row) => (
                  <tr key={row.yearIndex} className="border-t border-slate-800">
                    <td className="px-3 py-2">{row.age}</td>
                    <td className="px-3 py-2">{formatCurrency(row.startBalance)}</td>
                    <td className="px-3 py-2">{formatCurrency(row.annualContribution)}</td>
                    <td className="px-3 py-2">{formatCurrency(row.endBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 flex items-center gap-2 text-xs text-slate-400">
            <Calculator size={14} />
            המערכת היא כלי הערכה בלבד ולא ייעוץ פנסיוני/מס אישי. מומלץ לבצע תיקוף מול דוח מסלקה ויועץ מורשה.
          </p>
        </section>
      </div>
    </div>
  );
};

export default App;
