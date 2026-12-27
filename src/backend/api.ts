/**
 * Client for the Study App Planner Python backend (FastAPI).
 * Base URL can be overridden with EXPO_PUBLIC_API_URL at build time.
 */

import { File, UploadType } from 'expo-file-system';

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') || 'https://studentappplanner.onrender.com';

export type ExtractedPage = {
  page_number: number;
  text: string;
};

export type ExtractionResponse = {
  file_name: string | null;
  page_count: number;
  pages: ExtractedPage[];
  full_text: string;
  chunk_count: number;
};

export type QuestionType =
  | 'multiple_choice'
  | 'true_or_false'
  | 'identification'
  | 'fill_in_the_blank'
  | 'matching_type'
  | 'scenario_based';

export type DifficultyLevel = 'easy' | 'medium' | 'hard' | 'adaptive';

export type GeneratedQuestion = {
  question_text: string;
  question_type: QuestionType;
  difficulty: string;
  correct_answer: string;
  explanation: string;
  source_topic: string | null;
  source_page_start: number | null;
  source_page_end: number | null;
  choices: string[];
};

export type GenerateQuizResponse = {
  questions: GeneratedQuestion[];
  difficulty: string;
};

export type ExtractAndQuizResponse = {
  file_name: string | null;
  page_count: number;
  questions: GeneratedQuestion[];
};

export type HealthResponse = {
  status: string;
  ai_provider: string;
  ai_configured: boolean;
};

export type QuizConfig = {
  questionCount?: number;
  difficulty?: DifficultyLevel;
  questionTypes?: QuestionType[];
  /** 1-based page numbers to limit the source; empty = entire document. */
  pages?: number[];
  /** Optional topic hint for the AI. */
  topic?: string;
};

async function parseError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: string };
    return body.detail || `Request failed (${response.status}).`;
  } catch {
    return `Request failed (${response.status}).`;
  }
}

console.log('[api] base url:', API_BASE_URL);

function logError(label: string, error: unknown): void {
  console.warn(`[api] ${label} failed:`, error);
}

export async function getHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/health`);
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as HealthResponse;
}

/** Parse a FastAPI error body from a raw response string. */
function parseErrorBody(status: number, body: string): string {
  try {
    const parsed = JSON.parse(body) as { detail?: string };
    return parsed.detail || `Request failed (${status}).`;
  } catch {
    return `Request failed (${status}).`;
  }
}

/** Upload a local file to a Render endpoint via a native multipart upload. */
async function uploadPdf<T>(
  path: string,
  uri: string,
  name: string,
  parameters: Record<string, string>
): Promise<T> {
  const file = new File(uri);
  console.log('[api] uploading pdf:', name, uri);
  let result;
  try {
    result = await file.upload(`${API_BASE_URL}${path}`, {
      uploadType: UploadType.MULTIPART,
      fieldName: 'file',
      mimeType: 'application/pdf',
      parameters,
    });
  } catch (error) {
    logError('upload', error);
    throw new Error(
      `Could not reach the quiz server. Check your connection and try again. (${String(error)})`
    );
  }
  if (result.status < 200 || result.status >= 300) {
    const message = parseErrorBody(result.status, result.body);
    logError('upload', `${result.status} ${message}`);
    throw new Error(message);
  }
  return JSON.parse(result.body) as T;
}

/** Upload a PDF and extract its text, page by page. */
export async function extractPdf(
  uri: string,
  name: string,
  pages: number[] = []
): Promise<ExtractionResponse> {
  const parameters: Record<string, string> = {};
  if (pages.length > 0) {
    parameters.pages = pages.join(',');
  }
  return uploadPdf<ExtractionResponse>('/extract', uri, name, parameters);
}

/** Generate quiz questions from study material text. */
export async function generateQuiz(
  text: string,
  config: QuizConfig = {}
): Promise<GenerateQuizResponse> {
  const response = await fetch(`${API_BASE_URL}/generate-quiz`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      question_count: config.questionCount ?? 10,
      difficulty: config.difficulty ?? 'medium',
      question_types: config.questionTypes ?? ['multiple_choice'],
      topic: config.topic ?? null,
    }),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as GenerateQuizResponse;
}

/** Upload a PDF, extract its text, and generate quiz questions in one call. */
export async function extractAndQuiz(
  uri: string,
  name: string,
  config: QuizConfig = {}
): Promise<ExtractAndQuizResponse> {
  const parameters: Record<string, string> = {
    question_count: String(config.questionCount ?? 10),
    difficulty: config.difficulty ?? 'medium',
    question_types: (config.questionTypes ?? ['multiple_choice']).join(','),
  };
  if (config.pages && config.pages.length > 0) {
    parameters.pages = config.pages.join(',');
  }
  if (config.topic) {
    parameters.topic = config.topic;
  }
  return uploadPdf<ExtractAndQuizResponse>('/extract-and-quiz', uri, name, parameters);
}

/** Convenience map of the supported question types. */
export const QUESTION_TYPE_META: Record<QuestionType, string> = {
  multiple_choice: 'Multiple Choice',
  true_or_false: 'True or False',
  identification: 'Identification',
  fill_in_the_blank: 'Fill in the Blank',
  matching_type: 'Matching Type',
  scenario_based: 'Scenario-Based',
};
