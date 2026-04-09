import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Calculator,
  CircleDollarSign,
  Download,
  Link as LinkIcon,
  Sparkles,
  TrendingUp,
  Upload
} from 'lucide-react';
import { parsePensionFileWithFallback } from './pension/aiParser';
import { calculatePensionProjection } from './pension/calculator';
import { formatCurrency, formatNumber, formatPercent } from './pension/format';
import { unifyProfile, unifyRecords } from './pension/parser';
import { AIParseConfig, DEFAULT_TAX_BRACKETS, ParseMode, ParsedPensionFile, PensionAssumptions, TaxConfig } from './pension/types';

const MARKET_BENCHMARK_NOMINAL_RETURN = 4.5;
const HIGH_RETURN_WARNING_GAP = 2;

const defaultAssumptions: PensionAssumptions = {
  currentAge: 35,
  retirementAge: 67,
  startingBalanceOverride: 0,
  annualContribution: 36000,
  annualContributionGrowthPercent: 2,
  expectedAnnualReturnPercentOverride: undefined,
  annualManagementFeePercent: 0.8,
  annualInflationPercent: 2.2,
  annuityFactor: 200
};

const defaultTaxConfig: TaxConfig = {
  pensionExemptionPercent: 57.5,
  creditPoints: 2.25,
  creditPointValueMonthly: 242,
  brackets: DEFAULT_TAX_BRACKETS
};

const updateNumber = (value: string, fallback = 0): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const legalSources = [
  { title: 'מדרגות מס ונקודות זיכוי', url: 'https://www.kolzchut.org.il/he/%D7%9E%D7%93%D7%A8%D7%92%D7%95%D7%AA_%D7%9E%D7%A1_%D7%94%D7%9B%D7%A0%D7%A1%D7%94' },
  { title: 'פטור ממס על קצבה מזכה', url: 'https://www.kolzchut.org.il/he/%D7%A4%D7%98%D7%95%D7%A8_%D7%9E%D7%9E%D7%A1_%D7%A2%D7%9C_%D7%A7%D7%A6%D7%91%D7%94' },
  { title: 'מחשבון פנסיה רשות שוק ההון', url: 'https://pensyanet.cma.gov.il/' },
  { title: 'השוואת קופות גמל וקרנות', url: 'https://gemelnet.cma.gov.il/' }
];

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
  const extractedProfile = useMemo(() => unifyProfile(parsedFiles), [parsedFiles]);
  const result = useMemo(() => calculatePensionProjection(unifiedRecords, assumptions, taxConfig), [unifiedRecords, assumptions, taxConfig]);

  const canUseAI = parseMode === 'library' || (aiConfig.model.trim().length > 0 && aiConfig.apiKey.trim().length > 0);
  const effectiveNominalReturn = assumptions.expectedAnnualReturnPercentOverride ?? result.inferredAverageReturnPercent;
  const showReturnWarning = effectiveNominalReturn > MARKET_BENCHMARK_NOMINAL_RETURN + HIGH_RETURN_WARNING_GAP;

  useEffect(() => {
    if (!parsedFiles.length) return;
    setAssumptions((prev) => ({
      ...prev,
      currentAge: extractedProfile.age ?? prev.currentAge,
      startingBalanceOverride: extractedProfile.currentBalance ?? prev.startingBalanceOverride,
      annualContribution: extractedProfile.monthlyContribution ? extractedProfile.monthlyContribution * 12 : prev.annualContribution,
      annualManagementFeePercent: extractedProfile.managementFeePercent ?? prev.annualManagementFeePercent,
      expectedAnnualReturnPercentOverride: extractedProfile.annualReturnPercent ?? prev.expectedAnnualReturnPercentOverride
    }));
    if (extractedProfile.gender === 'female') {
      setTaxConfig((prev) => ({ ...prev, creditPoints: Math.max(prev.creditPoints, 2.75) }));
    }
  }, [parsedFiles, extractedProfile]);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    if (!canUseAI) {
      setError('במצב AI חייבים להזין Model ו-API Key.');
      return;
    }
    setIsParsing(true);
    setError(null);
    try {
      const parsed = await Promise.all(Array.from(files).map((file) => parsePensionFileWithFallback(file, parseMode, aiConfig)));
      setParsedFiles((prev) => [...prev, ...parsed]);
      setWarnings((prev) => [...prev, ...parsed.flatMap((f) => f.warnings.map((w) => `${f.fileName}: ${w}`))]);
    } catch {
      setError('פענוח הקבצים נכשל. בדוק פורמט, ספק AI ומפתח.');
    } finally {
      setIsParsing(false);
    }
  };

  const downloadTemplate = () => {
    const sample = {
      profile: {
        age: 38,
        gender: 'female',
        currentBalance: 412000,
        monthlyContribution: 3500,
        annualReturnPercent: 5.1,
        managementFeePercent: 0.75
      },
      records: [
        { year: 2022, opening_balance: 290000, contributions: 39000, closing_balance: 310000, return_percent: -3.1, management_fee: 0.8 },
        { year: 2023, opening_balance: 310000, contributions: 41000, closing_balance: 372000, return_percent: 9.2, management_fee: 0.78 },
        { year: 2024, opening_balance: 372000, contributions: 42000, closing_balance: 412000, return_percent: 4.7, management_fee: 0.75 }
      ]
    };
    const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'pension-template-v2.json';
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const exportReport = () => {
    const payload = {
      parsedFiles: parsedFiles.map((f) => ({ fileName: f.fileName, profile: f.profile, rows: f.records.length, warnings: f.warnings })),
      extractedProfile,
      assumptions,
      taxConfig,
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
    <div className="app-shell" dir="rtl">
      <div className="app-gradient-orb orb-1" />
      <div className="app-gradient-orb orb-2" />
      <div className="app-container">
        <header className="hero-card">
          <div>
            <p className="hero-eyebrow"><Sparkles size={14} /> Pension Intelligence Studio</p>
            <h1>תחזית קצבת פנסיה חכמה עם חילוץ אוטומטי מהקבצים</h1>
            <p>
              המערכת מושכת אוטומטית מהמסמכים: גיל, מין, יתרה נוכחית, תשואה, דמי ניהול, הפקדה חודשית ועוד.
              כברירת מחדל הפענוח לוקאלי וללא שליחת מידע החוצה.
            </p>
          </div>
          <div className="hero-actions">
            <button className="btn-secondary" onClick={downloadTemplate}>הורדת תבנית</button>
            <button className="btn-primary" onClick={exportReport}><Download size={16} /> ייצוא דוח</button>
          </div>
        </header>

        <section className="grid-layout">
          <article className="card card-large">
            <h2><Upload size={18} /> העלאת קבצים ופענוח</h2>

            <div className="mode-switch">
              <button className={parseMode === 'library' ? 'active' : ''} onClick={() => setParseMode('library')}>ספריה מקומית</button>
              <button className={parseMode === 'ai' ? 'active' : ''} onClick={() => setParseMode('ai')}>AI מדויק יותר</button>
            </div>
            <p className="muted">
              במצב ספריה: ללא API וללא שליחה החוצה. במצב AI: הנתונים נשלחים רק לספק שבחרת עם המפתח שאתה מזין עכשיו.
            </p>

            {parseMode === 'ai' && (
              <div className="ai-config">
                <label>
                  ספק
                  <select value={aiConfig.provider} onChange={(e) => setAiConfig((p) => ({ ...p, provider: e.target.value as AIParseConfig['provider'] }))}>
                    <option value="gemini">Gemini</option>
                    <option value="openai">OpenAI</option>
                    <option value="anthropic">Anthropic</option>
                  </select>
                </label>
                <label>
                  Model ID
                  <input value={aiConfig.model} onChange={(e) => setAiConfig((p) => ({ ...p, model: e.target.value }))} />
                </label>
                <label>
                  API Key
                  <input type="password" value={aiConfig.apiKey} onChange={(e) => setAiConfig((p) => ({ ...p, apiKey: e.target.value }))} />
                </label>
              </div>
            )}

            <label className="dropzone">
              <Upload size={20} />
              <span>גרור לכאן קבצי CSV/JSON או לחץ לבחירה</span>
              <small>המערכת תנסה לזהות אוטומטית פרופיל אישי + נתונים שנתיים</small>
              <input type="file" accept=".csv,.json,.txt,.pdf,application/pdf" multiple onChange={(e) => void handleFiles(e.target.files)} />
            </label>

            {isParsing && <p className="status parsing">מפענח קבצים...</p>}
            {error && <p className="status error">{error}</p>}
            {warnings.length > 0 && (
              <div className="warning-box">
                <h4>אזהרות פענוח</h4>
                {warnings.slice(0, 6).map((w) => <p key={w}>• {w}</p>)}
              </div>
            )}

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>שנה</th>
                    <th>יתרת פתיחה</th>
                    <th>הפקדות</th>
                    <th>הפקדה חודשית</th>
                    <th>תשואה</th>
                    <th>דמי ניהול</th>
                    <th>יתרת סגירה</th>
                  </tr>
                </thead>
                <tbody>
                  {unifiedRecords.length === 0 && (
                    <tr><td colSpan={7} className="empty">עדיין אין נתונים</td></tr>
                  )}
                  {unifiedRecords.map((row) => (
                    <tr key={row.year}>
                      <td>{row.year}</td>
                      <td>{row.openingBalance !== undefined ? formatCurrency(row.openingBalance) : '-'}</td>
                      <td>{row.contributions !== undefined ? formatCurrency(row.contributions) : '-'}</td>
                      <td>{row.monthlyContribution !== undefined ? formatCurrency(row.monthlyContribution) : '-'}</td>
                      <td>{row.returnPercent !== undefined ? formatPercent(row.returnPercent) : '-'}</td>
                      <td>{row.managementFeePercent !== undefined ? formatPercent(row.managementFeePercent) : '-'}</td>
                      <td>{row.closingBalance !== undefined ? formatCurrency(row.closingBalance) : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>

          <article className="card">
            <h2><BadgeCheck size={18} /> נתונים שזוהו אוטומטית</h2>
            <div className="facts-grid">
              <div><span>גיל</span><strong>{extractedProfile.age ?? '-'}</strong></div>
              <div><span>מין</span><strong>{extractedProfile.gender ?? '-'}</strong></div>
              <div><span>יתרה נוכחית</span><strong>{extractedProfile.currentBalance !== undefined ? formatCurrency(extractedProfile.currentBalance) : '-'}</strong></div>
              <div><span>הפקדה חודשית</span><strong>{extractedProfile.monthlyContribution !== undefined ? formatCurrency(extractedProfile.monthlyContribution) : '-'}</strong></div>
              <div><span>תשואה שנתית</span><strong>{extractedProfile.annualReturnPercent !== undefined ? formatPercent(extractedProfile.annualReturnPercent) : '-'}</strong></div>
              <div><span>דמי ניהול</span><strong>{extractedProfile.managementFeePercent !== undefined ? formatPercent(extractedProfile.managementFeePercent) : '-'}</strong></div>
            </div>
          </article>

          <article className="card">
            <h2><Calculator size={18} /> הנחות חישוב</h2>
            <div className="form-grid">
              <label>גיל נוכחי<input type="number" value={assumptions.currentAge} onChange={(e) => setAssumptions((p) => ({ ...p, currentAge: updateNumber(e.target.value, 0) }))} /></label>
              <label>גיל פרישה<input type="number" value={assumptions.retirementAge} onChange={(e) => setAssumptions((p) => ({ ...p, retirementAge: updateNumber(e.target.value, 0) }))} /></label>
              <label>יתרה נוכחית<input type="number" value={assumptions.startingBalanceOverride ?? 0} onChange={(e) => setAssumptions((p) => ({ ...p, startingBalanceOverride: updateNumber(e.target.value, 0) }))} /></label>
              <label>הפקדה שנתית<input type="number" value={assumptions.annualContribution} onChange={(e) => setAssumptions((p) => ({ ...p, annualContribution: updateNumber(e.target.value, 0) }))} /></label>
              <label>צמיחת הפקדה %<input type="number" step="0.1" value={assumptions.annualContributionGrowthPercent} onChange={(e) => setAssumptions((p) => ({ ...p, annualContributionGrowthPercent: updateNumber(e.target.value, 0) }))} /></label>
              <label>דמי ניהול %<input type="number" step="0.01" value={assumptions.annualManagementFeePercent} onChange={(e) => setAssumptions((p) => ({ ...p, annualManagementFeePercent: updateNumber(e.target.value, 0) }))} /></label>
              <label>אינפלציה %<input type="number" step="0.1" value={assumptions.annualInflationPercent} onChange={(e) => setAssumptions((p) => ({ ...p, annualInflationPercent: updateNumber(e.target.value, 0) }))} /></label>
              <label>מקדם קצבה<input type="number" value={assumptions.annuityFactor} onChange={(e) => setAssumptions((p) => ({ ...p, annuityFactor: updateNumber(e.target.value, 1) }))} /></label>
              <label className="span-2">
                תשואה שנתית ידנית % (ריק = ממוצע מהקבצים)
                <input
                  type="number"
                  step="0.1"
                  value={assumptions.expectedAnnualReturnPercentOverride ?? ''}
                  onChange={(e) => setAssumptions((p) => ({ ...p, expectedAnnualReturnPercentOverride: e.target.value ? updateNumber(e.target.value, 0) : undefined }))}
                />
              </label>
            </div>
            <div className="inline-actions">
              <button className="btn-secondary" onClick={() => setAssumptions((p) => ({ ...p, expectedAnnualReturnPercentOverride: MARKET_BENCHMARK_NOMINAL_RETURN }))}>
                קבע תשואת שוק מקובלת ({MARKET_BENCHMARK_NOMINAL_RETURN}%)
              </button>
            </div>

            <h3>הנחות מס</h3>
            <div className="form-grid">
              <label>פטור קצבה %<input type="number" step="0.1" value={taxConfig.pensionExemptionPercent} onChange={(e) => setTaxConfig((p) => ({ ...p, pensionExemptionPercent: updateNumber(e.target.value, 0) }))} /></label>
              <label>נקודות זיכוי<input type="number" step="0.25" value={taxConfig.creditPoints} onChange={(e) => setTaxConfig((p) => ({ ...p, creditPoints: updateNumber(e.target.value, 0) }))} /></label>
              <label className="span-2">שווי נקודה חודשי<input type="number" value={taxConfig.creditPointValueMonthly} onChange={(e) => setTaxConfig((p) => ({ ...p, creditPointValueMonthly: updateNumber(e.target.value, 0) }))} /></label>
            </div>
          </article>
        </section>

        <section className="card result-card">
          <div className="result-head">
            <h2><CircleDollarSign size={18} /> תוצאות תחזית</h2>
            <p>חישוב לפי נתוני קבצים + הנחות מס/אינפלציה</p>
          </div>

          {showReturnWarning && (
            <div className="alert warning">
              <AlertTriangle size={16} />
              <span>
                התשואה שנבחרה ({formatPercent(effectiveNominalReturn)}) גבוהה משמעותית מבנצ'מרק שוק ({formatPercent(MARKET_BENCHMARK_NOMINAL_RETURN)}).
                מומלץ לאמת הנחה או להחזיר לברירת שוק.
              </span>
            </div>
          )}

          <div className="kpi-grid">
            <div><span>תשואה נומינלית</span><strong>{formatPercent(result.usedAnnualReturnPercent)}</strong></div>
            <div><span>תשואה ריאלית</span><strong>{formatPercent(result.realAnnualReturnPercent)}</strong></div>
            <div><span>הון חזוי בפרישה</span><strong>{formatCurrency(result.projectedFinalBalance)}</strong></div>
            <div><span>קצבה חודשית ברוטו</span><strong>{formatCurrency(result.grossMonthlyPension)}</strong></div>
            <div><span>מס חודשי מוערך</span><strong>{formatCurrency(result.estimatedMonthlyTax)}</strong></div>
            <div><span>קצבה חודשית נטו</span><strong>{formatCurrency(result.netMonthlyPension)}</strong></div>
          </div>

          <div className="table-wrap compact">
            <table>
              <thead>
                <tr>
                  <th>גיל</th>
                  <th>יתרת פתיחה</th>
                  <th>הפקדה שנתית</th>
                  <th>יתרת סגירה</th>
                </tr>
              </thead>
              <tbody>
                {result.projection.slice(0, 15).map((row) => (
                  <tr key={row.yearIndex}>
                    <td>{row.age}</td>
                    <td>{formatCurrency(row.startBalance)}</td>
                    <td>{formatCurrency(row.annualContribution)}</td>
                    <td>{formatCurrency(row.endBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="source-box">
            <h3><LinkIcon size={14} /> מקורות מקצועיים לחישוב (נבדקו ב-9 באפריל 2026)</h3>
            {legalSources.map((s) => (
              <a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.title}</a>
            ))}
          </div>

          <p className="disclaimer">
            כלי תכנוני בלבד, לא ייעוץ פנסיוני/מס אישי. במסלולים מורכבים חובה לבדוק מול דוח מסלקה, יועץ פנסיוני ומומחה מס.
          </p>
        </section>
      </div>
    </div>
  );
};

export default App;
