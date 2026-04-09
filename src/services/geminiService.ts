import { GoogleGenAI } from "@google/genai";
import { AnswerKey, ExamResult, Student, TokenUsage } from "../types";

const MODEL_NAME = "gemini-3-flash-preview";
const STORAGE_KEY_PREFIX = "gemini_usage_";

const getAPIKeys = () => {
  const maybeProcessKey = typeof process !== "undefined" ? process.env?.GEMINI_API_KEY : undefined;
  const keys = [
    import.meta.env.VITE_GEMINI_API_KEY,
    import.meta.env.VITE_GEMINI_API_KEY_2,
    import.meta.env.VITE_GEMINI_API_KEY_3,
    import.meta.env.VITE_GEMINI_API_KEY_4,
    import.meta.env.VITE_GEMINI_API_KEY_5,
    import.meta.env.VITE_GEMINI_API_KEY_6,
    import.meta.env.VITE_GEMINI_API_KEY_7,
    import.meta.env.VITE_GEMINI_API_KEY_8,
    maybeProcessKey
  ].filter((k) => k && k.length > 10) as string[];

  const uniqueKeys = Array.from(new Set(keys));
  if (uniqueKeys.length === 0) throw new Error("No API Keys found");
  return uniqueKeys;
};

let currentKeyIndex = 0;

const getAIInstance = () => {
  const keys = getAPIKeys();
  const selectedIndex = currentKeyIndex % keys.length;
  const key = keys[selectedIndex];
  currentKeyIndex = (currentKeyIndex + 1) % Number.MAX_SAFE_INTEGER;
  return {
    ai: new GoogleGenAI({ apiKey: key }),
    keyIndex: selectedIndex,
    totalKeys: keys.length
  };
};

const trackUsage = (
  keyIndex: number,
  usage: TokenUsage,
  options?: { countRequest?: boolean; isSuccess?: boolean; isFailure?: boolean }
) => {
  try {
    const today = new Date().toISOString().split("T")[0];
    const storageKey = `${STORAGE_KEY_PREFIX}${today}`;
    const savedData = localStorage.getItem(storageKey);
    let data = savedData ? JSON.parse(savedData) : {};
    if (!data[keyIndex]) {
      data[keyIndex] = {
        input: 0,
        output: 0,
        total: 0,
        requests: 0,
        successfulRequests: 0,
        failedRequests: 0
      };
    }
    data[keyIndex].input += usage.promptTokens;
    data[keyIndex].output += usage.candidatesTokens;
    data[keyIndex].total += usage.totalTokens;
    if (options?.countRequest) data[keyIndex].requests += 1;
    if (options?.isSuccess) data[keyIndex].successfulRequests += 1;
    if (options?.isFailure) data[keyIndex].failedRequests += 1;
    localStorage.setItem(storageKey, JSON.stringify(data));
  } catch (e) {
    console.error(e);
  }
};

export const getKeyUsageReport = () => {
  const today = new Date().toISOString().split("T")[0];
  const savedData = localStorage.getItem(`${STORAGE_KEY_PREFIX}${today}`);
  return savedData ? JSON.parse(savedData) : {};
};

const safeCountPromptTokens = async (ai: GoogleGenAI, params: any): Promise<number> => {
  try {
    const count = await ai.models.countTokens({
      model: MODEL_NAME,
      contents: params.contents
    });
    return count.totalTokens || 0;
  } catch {
    return 0;
  }
};

async function callAIWithRotation(params: any, attempt = 1): Promise<any> {
  const { ai, keyIndex } = getAIInstance();
  if (attempt > 20) throw new Error("System overloaded (Too many retries).");

  try {
    const estimatedPromptTokens = await safeCountPromptTokens(ai, params);
    trackUsage(
      keyIndex,
      { promptTokens: estimatedPromptTokens, candidatesTokens: 0, totalTokens: estimatedPromptTokens },
      { countRequest: true }
    );

    const response = await ai.models.generateContent({ ...params, model: MODEL_NAME });

    if (response.usageMetadata) {
      const actualPrompt = response.usageMetadata.promptTokenCount || 0;
      const actualCandidates = response.usageMetadata.candidatesTokenCount || 0;
      const actualTotal = response.usageMetadata.totalTokenCount || 0;

      trackUsage(
        keyIndex,
        {
          promptTokens: actualPrompt - estimatedPromptTokens,
          candidatesTokens: actualCandidates,
          totalTokens: actualTotal - estimatedPromptTokens
        },
        { isSuccess: true }
      );
    } else {
      trackUsage(keyIndex, { promptTokens: 0, candidatesTokens: 0, totalTokens: 0 }, { isSuccess: true });
    }

    return response;
  } catch (error: any) {
    trackUsage(keyIndex, { promptTokens: 0, candidatesTokens: 0, totalTokens: 0 }, { isFailure: true });

    const isRateLimit = error.message?.includes("429") || error.status === 429;
    const isServerErr = error.message?.includes("503") || error.message?.includes("500");
    if (isRateLimit || isServerErr) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return callAIWithRotation(params, attempt + 1);
    }
    throw error;
  }
}

const cleanJson = (text: string) => (text ? text.replace(/```json\n?|```/g, "").trim() : "{}");

const compressImage = async (base64: string): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      const MAX_SIZE = 900;
      let width = img.width;
      let height = img.height;
      if (width > height) {
        if (width > MAX_SIZE) {
          height *= MAX_SIZE / width;
          width = MAX_SIZE;
        }
      } else if (height > MAX_SIZE) {
        width *= MAX_SIZE / height;
        height = MAX_SIZE;
      }
      canvas.width = width;
      canvas.height = height;
      ctx?.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", 0.8));
    };
    img.src = base64;
  });
};

export const analyzeAnswerKey = async (base64Data: string): Promise<AnswerKey> => {
  const compressed = await compressImage(base64Data);
  const cleanBase64 = compressed.split(",")[1];

  const run = async () => {
    const response = await callAIWithRotation({
      contents: [
        {
          parts: [
            { inlineData: { mimeType: "image/jpeg", data: cleanBase64 } },
            { text: `Analyze Exam Key. Return JSON: { answers: [{question: "1", answer: "A"}], totalQuestions: 10 }` }
          ]
        }
      ],
      config: { responseMimeType: "application/json" }
    });
    const raw = JSON.parse(cleanJson(response.text));
    const answersMap = raw.answers.reduce((acc: any, item: any) => {
      acc[item.question] = item.answer;
      return acc;
    }, {});
    return {
      answers: answersMap,
      totalQuestions: raw.totalQuestions,
      nameArea: [0, 0, 0, 0],
      answersArea: [0, 0, 0, 0],
      usage: { promptTokens: 0, candidatesTokens: 0, totalTokens: 0 }
    };
  };

  try {
    return await run();
  } catch {
    return await run();
  }
};

export const extractNamesFromFile = async (base64Data: string): Promise<string[]> => {
  const compressed = await compressImage(base64Data);
  try {
    const response = await callAIWithRotation({
      contents: [
        {
          parts: [
            { inlineData: { mimeType: "image/jpeg", data: compressed.split(",")[1] } },
            { text: "Extract names list. JSON array 'names'." }
          ]
        }
      ],
      config: { responseMimeType: "application/json" }
    });
    return JSON.parse(cleanJson(response.text)).names || [];
  } catch {
    return [];
  }
};

export const gradeStudentExam = async (
  fileDataArray: string[],
  fileName: string,
  key: AnswerKey,
  studentList: Student[]
): Promise<ExamResult> => {
  const compressedImages = await Promise.all(fileDataArray.map((img) => compressImage(img)));
  const imageParts = compressedImages.map((img) => ({
    inlineData: { mimeType: "image/jpeg", data: img.split(",")[1] }
  }));

  const performCheck = async () => {
    const response = await callAIWithRotation({
      contents: [
        {
          parts: [
            ...imageParts,
            {
              text: `Strict grader. Pages: ${imageParts.length}.
                1. Match Name to: [${studentList.map((s) => s.name).join(", ")}].
                2. Grade vs Key: ${JSON.stringify(key.answers)}.
                3. Return JSON: { 
                    "matchedStudentName": "Name", 
                    "results": [{ "question": "1", "studentAnswer": "A", "isCorrect": true, "location": [ymin,xmin,ymax,xmax] }] 
                }`
            }
          ]
        }
      ],
      config: { responseMimeType: "application/json" }
    });

    const aiRes = JSON.parse(cleanJson(response.text));
    if (!aiRes || !aiRes.results) throw new Error("Invalid JSON");

    const usage: TokenUsage = {
      promptTokens: response.usageMetadata?.promptTokenCount || 0,
      candidatesTokens: response.usageMetadata?.candidatesTokenCount || 0,
      totalTokens: response.usageMetadata?.totalTokenCount || 0
    };

    let correctCount = 0;
    let hasUnclear = false;

    const questionDetails = aiRes.results.map((q: any) => {
      if (q.isCorrect) correctCount++;
      if (!q.studentAnswer) hasUnclear = true;
      return {
        questionNumber: q.question,
        isCorrect: q.isCorrect,
        isAmbiguous: !q.studentAnswer,
        pageIndex: q.pageIndex || 0,
        location: q.location || [0, 0, 0, 0]
      };
    });

    const matchedStudent = studentList.find((s) => s.name === aiRes.matchedStudentName);

    return {
      id: Math.random().toString(36).substr(2, 9),
      fileName,
      fileData: fileDataArray[0],
      extraPages: fileDataArray.slice(1),
      totalQuestions: key.totalQuestions,
      studentName: aiRes.matchedStudentName || "לא זוהה",
      matchedStudentId: matchedStudent?.id,
      matchStatus: matchedStudent ? "perfect" : "not_found",
      score: Math.round((correctCount / key.totalQuestions) * 100),
      correctCount,
      hasUnclearAnswers: hasUnclear,
      questionDetails,
      usage
    };
  };

  try {
    return await performCheck();
  } catch {
    try {
      await new Promise((r) => setTimeout(r, 1500));
      return await performCheck();
    } catch {
      return {
        id: Math.random().toString(),
        fileName,
        fileData: fileDataArray[0],
        totalQuestions: key.totalQuestions,
        studentName: "שגיאה",
        matchedStudentId: undefined,
        matchStatus: "not_found",
        score: 0,
        correctCount: 0,
        hasUnclearAnswers: true,
        questionDetails: [],
        usage: { promptTokens: 0, candidatesTokens: 0, totalTokens: 0 }
      };
    }
  }
};

