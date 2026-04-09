import { AIParseConfig, ParsedPensionFile } from './types';
import { parsePensionFile } from './parser';
import { extractPdfText } from './pdfText';

interface AIAdapterResponse {
  text: string;
}

const buildPrompt = (fileName: string, content: string): string => `
You parse pension annual statements into structured JSON.
File name: ${fileName}

Return only JSON with this exact schema:
{
  "profile": {
    "age": 35,
    "gender": "male",
    "currentBalance": 255000,
    "annualReturnPercent": 6.1,
    "managementFeePercent": 0.8,
    "monthlyContribution": 3000
  },
  "records": [
    {
      "year": 2023,
      "openingBalance": 100000,
      "contributions": 25000,
      "monthlyContribution": 2083,
      "closingBalance": 129000,
      "returnPercent": 4.1,
      "managementFeePercent": 0.8
    }
  ],
  "warnings": []
}

Rules:
- Numeric fields must be numbers (no currency symbols, no percent sign).
- Keep missing values as null.
- Do not invent years.
- Include warnings for uncertain extraction.

Content:
${content.slice(0, 15000)}
`;

const extractJsonObject = (text: string): string => {
  const trimmed = text.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) return trimmed;

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) return fenced[1].trim();

  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  throw new Error('AI response did not contain a JSON object.');
};

const callGemini = async (cfg: AIParseConfig, prompt: string): Promise<AIAdapterResponse> => {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.1 }
    })
  });
  if (!response.ok) throw new Error(`Gemini error: ${response.status}`);
  const data = (await response.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('\n')?.trim();
  if (!text) throw new Error('Gemini returned empty content.');
  return { text };
};

const callOpenAI = async (cfg: AIParseConfig, prompt: string): Promise<AIAdapterResponse> => {
  const endpoint = 'https://api.openai.com/v1/chat/completions';
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`
    },
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0.1,
      messages: [
        { role: 'system', content: 'Return only valid JSON.' },
        { role: 'user', content: prompt }
      ]
    })
  });
  if (!response.ok) throw new Error(`OpenAI error: ${response.status}`);
  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('OpenAI returned empty content.');
  return { text };
};

const callAnthropic = async (cfg: AIParseConfig, prompt: string): Promise<AIAdapterResponse> => {
  const endpoint = 'https://api.anthropic.com/v1/messages';
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': cfg.apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: cfg.model,
      max_tokens: 2000,
      temperature: 0.1,
      messages: [{ role: 'user', content: prompt }]
    })
  });
  if (!response.ok) throw new Error(`Anthropic error: ${response.status}`);
  const data = (await response.json()) as { content?: Array<{ type?: string; text?: string }> };
  const text = data.content?.filter((p) => p.type === 'text').map((p) => p.text ?? '').join('\n').trim();
  if (!text) throw new Error('Anthropic returned empty content.');
  return { text };
};

const callProvider = async (cfg: AIParseConfig, prompt: string): Promise<AIAdapterResponse> => {
  if (cfg.provider === 'gemini') return callGemini(cfg, prompt);
  if (cfg.provider === 'openai') return callOpenAI(cfg, prompt);
  if (cfg.provider === 'anthropic') return callAnthropic(cfg, prompt);
  throw new Error(`Unsupported provider: ${String(cfg.provider)}`);
};

export const parsePensionFileWithAI = async (file: File, cfg: AIParseConfig): Promise<ParsedPensionFile> => {
  const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
  const content = isPdf ? await extractPdfText(file) : await file.text();
  const prompt = buildPrompt(file.name, content);
  const aiResponse = await callProvider(cfg, prompt);
  const raw = JSON.parse(extractJsonObject(aiResponse.text)) as {
    profile?: {
      age?: number | null;
      gender?: 'male' | 'female' | 'unknown' | null;
      currentBalance?: number | null;
      annualReturnPercent?: number | null;
      managementFeePercent?: number | null;
      monthlyContribution?: number | null;
    };
    records?: Array<{
      year?: number;
      openingBalance?: number | null;
      contributions?: number | null;
      closingBalance?: number | null;
      returnPercent?: number | null;
      managementFeePercent?: number | null;
      monthlyContribution?: number | null;
    }>;
    warnings?: string[];
  };

  const records = (raw.records ?? [])
    .filter((r) => Number.isFinite(r.year))
    .map((r) => ({
      year: Number(r.year),
      openingBalance: r.openingBalance ?? undefined,
      contributions: r.contributions ?? undefined,
      closingBalance: r.closingBalance ?? undefined,
      returnPercent: r.returnPercent ?? undefined,
      managementFeePercent: r.managementFeePercent ?? undefined,
      monthlyContribution: r.monthlyContribution ?? undefined
    }));

  return {
    fileName: file.name,
    profile: {
      age: raw.profile?.age ?? undefined,
      gender: raw.profile?.gender ?? undefined,
      currentBalance: raw.profile?.currentBalance ?? undefined,
      annualReturnPercent: raw.profile?.annualReturnPercent ?? undefined,
      managementFeePercent: raw.profile?.managementFeePercent ?? undefined,
      monthlyContribution: raw.profile?.monthlyContribution ?? undefined
    },
    records,
    warnings: raw.warnings ?? []
  };
};

export const parsePensionFileWithFallback = async (
  file: File,
  mode: 'library' | 'ai',
  aiConfig?: AIParseConfig
): Promise<ParsedPensionFile> => {
  if (mode === 'library') return parsePensionFile(file);
  if (!aiConfig || !aiConfig.apiKey || !aiConfig.model) {
    throw new Error('AI mode requires provider, model and API key.');
  }

  try {
    return await parsePensionFileWithAI(file, aiConfig);
  } catch (error) {
    const local = await parsePensionFile(file);
    return {
      ...local,
      warnings: [...local.warnings, `AI fallback to local parser: ${(error as Error).message}`]
    };
  }
};
