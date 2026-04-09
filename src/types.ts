
export interface TokenUsage {
  promptTokens: number;
  candidatesTokens: number;
  totalTokens: number;
}

export interface QuestionDetail {
  questionNumber: string;
  isCorrect: boolean;
  isAmbiguous?: boolean;
  location: [number, number, number, number]; // [ymin, xmin, ymax, xmax]
}

export type MatchStatus = 'perfect' | 'ambiguous' | 'not_found' | 'duplicate';

export interface ExamResult {
  id: string;
  studentName: string; 
  matchedStudentId?: string;
  matchStatus: MatchStatus;
  score: number | null; 
  totalQuestions: number;
  correctCount: number;
  fileData: string;
  fileName: string;
  hasUnclearAnswers: boolean;
  questionDetails?: QuestionDetail[];
  usage?: TokenUsage;
}

export interface Student {
  id: string;
  name: string;
}

export interface StudentGroup {
  id: string;
  name: string;
  students: Student[];
}

export interface AnswerKey {
  answers: Record<string, string>;
  totalQuestions: number;
  nameArea?: [number, number, number, number];
  answersArea?: [number, number, number, number];
  usage?: TokenUsage;
}

export enum AppState {
  UPLOAD_KEY = 'UPLOAD_KEY',
  ANALYZING_KEY = 'ANALYZING_KEY',
  STUDENT_LIST = 'STUDENT_LIST',
  SCANNER_STATION = 'SCANNER_STATION',
  PROCESSING_EXAMS = 'PROCESSING_EXAMS',
  RESULTS = 'RESULTS'
}
