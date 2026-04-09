import React from 'react';
import { LayoutDashboard, Upload, FileText, CheckCircle, RefreshCw, GraduationCap } from 'lucide-react';
import { AppState } from '../types';

interface SidebarProps {
  currentStep: AppState;
  onReset: () => void;
  stats: {
    total: number;
    average: number;
  };
}

export const Sidebar: React.FC<SidebarProps> = ({ currentStep, onReset, stats }) => {
  
  const steps = [
    { 
      id: AppState.UPLOAD, 
      label: 'העלאת קבצים', 
      icon: Upload,
      active: currentStep === AppState.UPLOAD
    },
    { 
      id: AppState.PROCESSING_KEY, 
      label: 'עיבוד נתונים', 
      icon: FileText,
      active: currentStep === AppState.PROCESSING_KEY || currentStep === AppState.PROCESSING_EXAMS
    },
    { 
      id: AppState.RESULTS, 
      label: 'תוצאות', 
      icon: CheckCircle,
      active: currentStep === AppState.RESULTS
    }
  ];

  return (
    <aside className="w-64 bg-white border-l border-gray-200 hidden md:flex flex-col h-full shadow-lg z-10">
      {/* לוגו וכותרת */}
      <div className="p-6 border-b border-gray-100 flex items-center gap-3">
        <div className="bg-blue-600 p-2 rounded-lg text-white">
          <GraduationCap size={24} />
        </div>
        <div>
          <h1 className="font-bold text-gray-800 text-lg leading-tight">GradeMate</h1>
          <p className="text-xs text-gray-400">AI Exam Grader</p>
        </div>
      </div>

      {/* תפריט ניווט */}
      <nav className="flex-1 p-4 space-y-2">
        {steps.map((step) => (
          <div
            key={step.label}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200
              ${step.active 
                ? 'bg-blue-50 text-blue-700 font-bold shadow-sm ring-1 ring-blue-100' 
                : 'text-gray-500'
              }
            `}
          >
            <step.icon size={20} className={step.active ? 'text-blue-600' : 'text-gray-400'} />
            <span>{step.label}</span>
          </div>
        ))}
      </nav>

      {/* סטטיסטיקה מהירה (רק כשרואים תוצאות) */}
      {stats.total > 0 && (
        <div className="p-4 mx-4 mb-4 bg-gray-50 rounded-xl border border-gray-100">
          <h3 className="text-xs font-bold text-gray-400 uppercase mb-3">סיכום ביניים</h3>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">מבחנים שנבדקו</span>
              <span className="font-bold text-gray-800">{stats.total}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">ממוצע ציונים</span>
              <span className={`font-bold px-2 py-0.5 rounded text-xs ${
                stats.average > 85 ? 'bg-green-100 text-green-700' : 
                stats.average > 70 ? 'bg-yellow-100 text-yellow-700' : 
                'bg-red-100 text-red-700'
              }`}>
                {stats.average}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* כפתור איפוס */}
      <div className="p-4 border-t border-gray-100">
        <button
          onClick={onReset}
          className="flex items-center justify-center gap-2 w-full px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors text-sm"
        >
          <RefreshCw size={16} />
          <span>בדיקה חדשה</span>
        </button>
      </div>
    </aside>
  );
};