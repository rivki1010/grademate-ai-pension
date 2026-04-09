import React from 'react';
import { Loader2, CheckCircle2 } from 'lucide-react';

interface ProcessingViewProps {
  total: number;
  current: number;
  message: string;
}

export const ProcessingView: React.FC<ProcessingViewProps> = ({ total, current, message }) => {
  const percentage = Math.min(100, Math.round((current / total) * 100));

  return (
    <div className="flex flex-col items-center justify-center p-12 text-center animate-in fade-in duration-500">
      <div className="relative mb-8">
        <div className="w-32 h-32 rounded-full border-8 border-slate-100"></div>
        <div 
          className="absolute top-0 left-0 w-32 h-32 rounded-full border-8 border-indigo-600 border-t-transparent animate-spin"
        ></div>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-2xl font-bold text-indigo-700">{percentage}%</span>
        </div>
      </div>
      
      <h2 className="text-2xl font-bold text-slate-800 mb-2">מעבד נתונים...</h2>
      <p className="text-slate-500 mb-6">{message}</p>
      
      <div className="w-full max-w-md bg-slate-200 rounded-full h-2.5">
        <div 
          className="bg-indigo-600 h-2.5 rounded-full transition-all duration-500 ease-out" 
          style={{ width: `${percentage}%` }}
        ></div>
      </div>
      
      <div className="mt-4 flex gap-2 text-sm text-slate-400">
        <span>מעבד {current} מתוך {total} מבחנים</span>
      </div>
    </div>
  );
};