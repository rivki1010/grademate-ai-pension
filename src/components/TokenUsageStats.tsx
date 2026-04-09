import React, { useEffect, useState } from 'react';
import { getKeyUsageReport } from '../services/geminiService';

type KeyStats = {
  input: number;
  output: number;
  total: number;
  requests: number;
  successfulRequests?: number;
  failedRequests?: number;
};

export const TokenUsageStats: React.FC = () => {
  const [stats, setStats] = useState<Record<string, KeyStats>>({});
  const totals = Object.values(stats).reduce(
    (acc, item) => {
      acc.input += item.input || 0;
      acc.output += item.output || 0;
      acc.total += item.total || 0;
      acc.requests += item.requests || 0;
      return acc;
    },
    { input: 0, output: 0, total: 0, requests: 0 }
  );

  useEffect(() => {
    setStats(getKeyUsageReport());
    const interval = setInterval(() => {
      setStats(getKeyUsageReport());
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  if (Object.keys(stats).length === 0) {
    return (
      <div className="p-4 bg-gray-50 rounded-lg border text-sm text-gray-500">
        No usage was recorded yet for today.
      </div>
    );
  }

  return (
    <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 mt-4">
      <h3 className="text-md font-bold text-gray-800 mb-3 flex items-center gap-2">
        Daily Gemini usage by key
      </h3>
      <div className="mb-3 p-3 rounded-lg bg-indigo-50 border border-indigo-100 text-sm text-indigo-900">
        <span className="font-bold">Grand total: </span>
        Attempts {totals.requests.toLocaleString()} | Input {totals.input.toLocaleString()} | Output {totals.output.toLocaleString()} | Total {totals.total.toLocaleString()}
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm text-right">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="px-3 py-2">API Key</th>
              <th className="px-3 py-2">Attempts</th>
              <th className="px-3 py-2">Success</th>
              <th className="px-3 py-2">Failed</th>
              <th className="px-3 py-2">Input Tokens</th>
              <th className="px-3 py-2">Output Tokens</th>
              <th className="px-3 py-2">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {(Object.entries(stats) as [string, KeyStats][]).map(([keyIndex, data]) => (
              <tr key={keyIndex} className="hover:bg-gray-50 transition-colors">
                <td className="px-3 py-2 font-medium text-blue-600">
                  Key #{parseInt(keyIndex, 10) + 1}
                </td>
                <td className="px-3 py-2">{data.requests || 0}</td>
                <td className="px-3 py-2 text-green-600">{data.successfulRequests || 0}</td>
                <td className="px-3 py-2 text-red-500">{data.failedRequests || 0}</td>
                <td className="px-3 py-2 text-gray-500">{(data.input || 0).toLocaleString()}</td>
                <td className="px-3 py-2 text-gray-500">{(data.output || 0).toLocaleString()}</td>
                <td className="px-3 py-2 font-bold text-gray-900">
                  {(data.total || 0).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-400 mt-2">
        Includes failed attempts. Data is stored locally and resets daily.
      </p>
    </div>
  );
};
