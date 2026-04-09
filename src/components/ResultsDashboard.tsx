import React, { useEffect, useMemo, useState } from 'react';
import { Printer, X, Check, AlertTriangle, UserX, FileDown } from 'lucide-react';
import { ExamResult, Student, StudentGroup } from '../types';
import { HandwrittenMark } from './HandwrittenMark';
import { HandwrittenScore } from './HandwrittenScore';

interface ResultsDashboardProps {
  results: ExamResult[];
  onReset: () => void;
  students: Student[];
  groups: StudentGroup[];
}

type ReportRow = {
  className: string;
  studentName: string;
  studentId: string;
  fileName: string;
  score: string;
  correct: string;
  totalQuestions: string;
  status: string;
  unclear: string;
};

const csvEscape = (value: string) => `"${value.replace(/"/g, '""')}"`;

const toCsv = (rows: ReportRow[]): string => {
  const header = ['כיתה', 'שם תלמיד', 'ת.ז/מזהה', 'קובץ', 'ציון', 'נכונות', 'סה"כ שאלות', 'סטטוס', 'תשובות לא ברורות'];
  const lines = [header.join(',')];
  for (const row of rows) {
    lines.push([
      csvEscape(row.className),
      csvEscape(row.studentName),
      csvEscape(row.studentId),
      csvEscape(row.fileName),
      csvEscape(row.score),
      csvEscape(row.correct),
      csvEscape(row.totalQuestions),
      csvEscape(row.status),
      csvEscape(row.unclear)
    ].join(','));
  }
  return lines.join('\n');
};

const downloadCsv = (filename: string, csv: string) => {
  const bom = '\uFEFF';
  const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

const MarkOverlay: React.FC<{ result: ExamResult }> = ({ result }) => {
  return (
    <div className="absolute inset-0 pointer-events-none grading-overlay">
      <div className="absolute top-8 left-8">
        <HandwrittenScore score={result.score || 0} />
      </div>
      {result.questionDetails?.map((q, i) => {
        if (!q.location || (q.location[0] === 0 && q.location[2] === 0)) return null;
        const [ymin, , ymax, xmax] = q.location;
        const style = {
          top: `${ymin / 10}%`,
          left: `${xmax / 10 + 2}%`,
          height: `${(ymax - ymin) / 10}%`
        };
        return (
          <div key={`${result.id}_${i}`} className="absolute flex items-center justify-start" style={style}>
            <HandwrittenMark isCorrect={q.isCorrect} size={30} />
          </div>
        );
      })}
    </div>
  );
};

export const ResultsDashboard: React.FC<ResultsDashboardProps> = ({ results, onReset, students, groups }) => {
  const [selectedExam, setSelectedExam] = useState<ExamResult | null>(null);
  const [isBatchPrintMode, setIsBatchPrintMode] = useState(false);

  const average = Math.round(results.reduce((acc, r) => acc + (r.score || 0), 0) / results.length) || 0;
  const submittedIds = new Set(results.map((r) => r.matchedStudentId).filter(Boolean));
  const missingStudents = students.filter((s) => !submittedIds.has(s.id));
  const attentionNeeded = results.filter((r) => r.matchStatus === 'not_found' || r.hasUnclearAnswers);

  const totalUsage = useMemo(() => {
    return results.reduce(
      (acc, r) => {
        acc.input += r.usage?.promptTokens || 0;
        acc.output += r.usage?.candidatesTokens || 0;
        acc.total += r.usage?.totalTokens || 0;
        return acc;
      },
      { input: 0, output: 0, total: 0 }
    );
  }, [results]);

  const groupByStudentId = useMemo(() => {
    const map = new Map<string, string>();
    for (const group of groups) {
      for (const student of group.students) {
        if (!map.has(student.id)) map.set(student.id, group.name);
      }
    }
    return map;
  }, [groups]);

  const getClassNameForResult = (result: ExamResult): string => {
    if (result.matchedStudentId && groupByStudentId.has(result.matchedStudentId)) {
      return groupByStudentId.get(result.matchedStudentId) as string;
    }
    return 'ללא כיתה';
  };

  const buildRows = (): ReportRow[] => {
    const rows: ReportRow[] = results.map((result) => ({
      className: getClassNameForResult(result),
      studentName: result.studentName || '',
      studentId: result.matchedStudentId || '',
      fileName: result.fileName || '',
      score: result.score == null ? '' : String(result.score),
      correct: String(result.correctCount || 0),
      totalQuestions: String(result.totalQuestions || 0),
      status: result.matchStatus || '',
      unclear: result.hasUnclearAnswers ? 'כן' : 'לא'
    }));

    for (const student of missingStudents) {
      rows.push({
        className: groupByStudentId.get(student.id) || 'ללא כיתה',
        studentName: student.name,
        studentId: student.id,
        fileName: '',
        score: '',
        correct: '',
        totalQuestions: '',
        status: 'חסר',
        unclear: ''
      });
    }
    return rows;
  };

  const handleDownloadAllClassesReport = () => {
    const rows = buildRows();
    const csv = toCsv(rows);
    const date = new Date().toISOString().slice(0, 10);
    downloadCsv(`דוח_ציונים_כל_הכיתות_${date}.csv`, csv);
  };

  const handleDownloadSeparateReports = () => {
    const allRows = buildRows();
    const grouped: Record<string, ReportRow[]> = {};
    for (const row of allRows) {
      if (!grouped[row.className]) grouped[row.className] = [];
      grouped[row.className].push(row);
    }
    const date = new Date().toISOString().slice(0, 10);
    Object.entries(grouped).forEach(([className, rows], index) => {
      const safeClass = className.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'כיתה';
      const csv = toCsv(rows);
      setTimeout(() => downloadCsv(`דוח_ציונים_${safeClass}_${date}.csv`, csv), index * 150);
    });
  };

  useEffect(() => {
    const handleAfterPrint = () => {
      setIsBatchPrintMode(false);
      document.body.classList.remove('print-all-mode');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const handlePrintAllLayers = () => {
    setSelectedExam(null);
    setIsBatchPrintMode(true);
    document.body.classList.add('print-all-mode');
    setTimeout(() => window.print(), 80);
  };

  return (
    <div className="space-y-8 animate-in fade-in">
      <style>{`
        @media print {
          @page { margin: 0; size: auto; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .no-print { display: none !important; }
          .scan-image-bg { display: none !important; opacity: 0 !important; }
          .grading-overlay { display: block !important; }
          body:not(.print-all-mode) .batch-print-only { display: none !important; }
          body.print-all-mode .single-print-only { display: none !important; }
          .batch-sheet { break-after: page; page-break-after: always; }
          .batch-sheet:last-child { break-after: auto; page-break-after: auto; }
        }
      `}</style>

      <div className="bg-white rounded-3xl shadow-sm border-2 border-slate-100 overflow-hidden no-print">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <h2 className="text-2xl font-black text-slate-800 flex items-center gap-2">
            <AlertTriangle className="text-yellow-500" /> לוח בקרה
          </h2>
          <div className="text-center px-4">
            <span className="block text-xs text-slate-400 font-bold">ממוצע כיתתי</span>
            <span className="text-3xl font-black text-indigo-600">{average}</span>
          </div>
        </div>
        <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className={`p-4 rounded-2xl border-2 ${attentionNeeded.length > 0 ? 'bg-red-50 border-red-100' : 'bg-green-50 border-green-100'}`}>
            <div className="flex justify-between items-center mb-2">
              <span className="font-bold text-slate-700 flex items-center gap-2">
                {attentionNeeded.length > 0 ? <AlertTriangle size={18} className="text-red-500" /> : <Check size={18} className="text-green-500" />}
                {attentionNeeded.length > 0 ? 'דורש התערבות' : 'הכל תקין'}
              </span>
              <span className="font-black text-lg">{attentionNeeded.length}</span>
            </div>
            <div className="text-xs text-slate-500 max-h-24 overflow-y-auto">
              {attentionNeeded.map((r, i) => (
                <div key={i}>• {r.fileName} ({r.studentName})</div>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-2xl border-2 border-slate-100 bg-white">
            <div className="flex justify-between items-center mb-2">
              <span className="font-bold text-slate-700 flex items-center gap-2">
                <UserX size={18} className="text-slate-400" /> תלמידים חסרים
              </span>
              <span className="font-black text-lg">{missingStudents.length}</span>
            </div>
            <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto">
              {missingStudents.map((s) => (
                <span key={s.id} className="text-[10px] bg-slate-100 px-2 py-1 rounded-md font-bold">
                  {s.name}
                </span>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-2xl border-2 border-indigo-100 bg-indigo-50">
            <div className="text-xs text-indigo-600 font-bold mb-2">סיכום טוקנים (תוצאות)</div>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between"><span>קלט</span><span className="font-black">{totalUsage.input.toLocaleString()}</span></div>
              <div className="flex justify-between"><span>פלט</span><span className="font-black">{totalUsage.output.toLocaleString()}</span></div>
              <div className="flex justify-between border-t border-indigo-200 pt-1"><span>סה"כ</span><span className="font-black">{totalUsage.total.toLocaleString()}</span></div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-between items-center no-print">
        <h2 className="text-3xl font-black text-slate-800">תוצאות</h2>
        <div className="flex items-center gap-3 flex-wrap justify-end">
          <button onClick={handlePrintAllLayers} className="flex items-center gap-2 bg-indigo-600 text-white px-5 py-3 rounded-xl font-bold hover:bg-indigo-700 shadow-lg">
            <Printer size={18} /> הדפס את כל השכבות
          </button>
          <button onClick={handleDownloadAllClassesReport} className="flex items-center gap-2 bg-emerald-600 text-white px-5 py-3 rounded-xl font-bold hover:bg-emerald-700 shadow-lg">
            <FileDown size={18} /> הורד דו"ח לכל הכיתות
          </button>
          <button onClick={handleDownloadSeparateReports} className="flex items-center gap-2 bg-cyan-700 text-white px-5 py-3 rounded-xl font-bold hover:bg-cyan-800 shadow-lg">
            <FileDown size={18} /> הורד דו"חות נפרדים לכל כיתה
          </button>
          <button onClick={onReset} className="bg-slate-800 text-white px-6 py-3 rounded-xl font-bold hover:bg-black shadow-lg">
            סיום וניקוי
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 no-print">
        {results.map((result, idx) => (
          <div
            key={idx}
            onClick={() => setSelectedExam(result)}
            className="bg-white p-5 rounded-2xl shadow-sm border-2 border-slate-100 cursor-pointer hover:border-indigo-500 hover:shadow-md transition-all group relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 w-20 h-20 bg-indigo-50 rounded-bl-full -mr-10 -mt-10 transition-transform group-hover:scale-110"></div>
            <div className="relative z-10">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="font-bold text-lg text-slate-800 group-hover:text-indigo-600 transition-colors">{result.studentName}</h3>
                  <p className="text-xs text-slate-400 truncate max-w-[150px]">{result.fileName}</p>
                </div>
                <div className={`text-2xl font-black ${(result.score || 0) > 85 ? 'text-green-600' : (result.score || 0) > 70 ? 'text-yellow-600' : 'text-red-600'}`}>
                  {result.score}%
                </div>
              </div>
              <div className="w-full bg-slate-100 h-2 rounded-full mb-3 overflow-hidden">
                <div className="bg-indigo-500 h-full" style={{ width: `${result.score}%` }}></div>
              </div>
              <div className="flex gap-3 text-xs font-bold text-slate-500">
                <span className="flex items-center gap-1"><Check size={14} className="text-green-500" /> {result.correctCount}</span>
                <span className="flex items-center gap-1"><X size={14} className="text-red-500" /> {result.totalQuestions - result.correctCount}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {selectedExam && (
        <div className="single-print-only fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:p-0 print:bg-white">
          <div className="bg-white w-full max-w-4xl max-h-[90vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col print:shadow-none print:max-w-none print:max-h-none print:rounded-none print:h-screen">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50 no-print">
              <h2 className="text-2xl font-black text-slate-800">{selectedExam.studentName}</h2>
              <div className="flex gap-3">
                <button onClick={() => window.print()} className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold hover:bg-indigo-700 shadow-md">
                  <Printer size={18} /> הדפס שכבה
                </button>
                <button onClick={() => setSelectedExam(null)} className="p-2 hover:bg-slate-200 rounded-full transition-colors">
                  <X size={24} />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-6 bg-slate-100 print:p-0 print:bg-white print:overflow-visible relative">
              <div className="relative mx-auto bg-white shadow-lg print:shadow-none print:w-full print:h-full" style={{ maxWidth: '210mm', minHeight: '297mm' }}>
                <img src={selectedExam.fileData} alt="Exam Scan" className="w-full h-auto block scan-image-bg opacity-70 print:hidden" />
                <MarkOverlay result={selectedExam} />
              </div>
            </div>
          </div>
        </div>
      )}

      {isBatchPrintMode && (
        <div className="hidden batch-print-only print:block">
          {results.map((result) => (
            <div key={result.id} className="batch-sheet relative mx-auto bg-white print:w-full" style={{ maxWidth: '210mm', minHeight: '297mm' }}>
              <img src={result.fileData} alt={result.fileName} className="w-full h-auto block scan-image-bg opacity-70 print:hidden" />
              <MarkOverlay result={result} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
