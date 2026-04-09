import React, { useState } from 'react';
import { GoogleGenAI } from "@google/genai";

export const KeyTester: React.FC = () => {
  const [logs, setLogs] = useState<string[]>([]);
  const [isTesting, setIsTesting] = useState(false);

  // המודל שאתה רוצה לעבוד איתו!
  const TARGET_MODEL = "gemini-3-flash-preview";

  const getAPIKeys = () => {
    return [
      import.meta.env.VITE_GEMINI_API_KEY,
      import.meta.env.VITE_GEMINI_API_KEY_2,
      import.meta.env.VITE_GEMINI_API_KEY_3,
      import.meta.env.VITE_GEMINI_API_KEY_4,
      import.meta.env.VITE_GEMINI_API_KEY_5,
      import.meta.env.VITE_GEMINI_API_KEY_6,
      import.meta.env.VITE_GEMINI_API_KEY_7,
      import.meta.env.VITE_GEMINI_API_KEY_8,
      process.env.GEMINI_API_KEY
    ].filter(k => k && k.length > 10);
  };

  const testKeys = async () => {
    const keys = getAPIKeys();
    setLogs([`🚀 מתחיל בדיקה עבור מודל: ${TARGET_MODEL}`]);
    setIsTesting(true);

    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const maskedKey = key ? key.substring(0, 5) + '...' : 'Invalid';
      
      try {
        setLogs(prev => [...prev, `⏳ בודק מפתח #${i + 1} (${maskedKey})...`]);
        
        const ai = new GoogleGenAI({ apiKey: key });
        
        // בדיקת פינג למודל 3
        await ai.models.generateContent({
          model: TARGET_MODEL, 
          contents: {
            parts: [{ text: "Ping" }]
          }
        });
        
        setLogs(prev => [...prev, `✅ מפתח #${i + 1} תקין (Gemini 3 מחובר)`]);
      } catch (error: any) {
        let errorMsg = error.message;
        if (error.message?.includes('429')) errorMsg = "עומס מכסה (Quota Exceeded) - המפתח תקין אך עמוס";
        if (error.message?.includes('404')) errorMsg = `המודל ${TARGET_MODEL} לא נמצא למפתח זה (אולי אין גישה?)`;
        if (error.message?.includes('400')) errorMsg = "מפתח לא תקין";
        
        setLogs(prev => [...prev, `❌ מפתח #${i + 1} נכשל: ${errorMsg}`]);
      }
      
      await new Promise(r => setTimeout(r, 500));
    }
    setLogs(prev => [...prev, "🏁 הבדיקה הסתיימה."]);
    setIsTesting(false);
  };

  return (
    <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 mt-4 text-left ltr shadow-sm">
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-bold text-gray-700">בדיקת Gemini 3 Flash</h3>
        <button 
          onClick={testKeys} 
          disabled={isTesting}
          className={`px-4 py-2 rounded-lg text-white font-medium transition-all
            ${isTesting ? 'bg-gray-400 cursor-not-allowed' : 'bg-purple-600 hover:bg-purple-700'}`}
        >
          {isTesting ? 'בודק...' : 'התחל בדיקה'}
        </button>
      </div>
      
      <div className="bg-slate-900 text-green-400 p-3 rounded-lg h-48 overflow-y-auto text-xs font-mono shadow-inner">
        {logs.length === 0 ? (
          <span className="text-gray-500 opacity-50">תוצאות הבדיקה יופיעו כאן...</span>
        ) : (
          logs.map((log, idx) => (
            <div key={idx} className={`mb-1 ${log.includes('❌') ? 'text-red-400' : log.includes('✅') ? 'text-green-400 font-bold' : ''}`}>
              {log}
            </div>
          ))
        )}
      </div>
    </div>
  );
};