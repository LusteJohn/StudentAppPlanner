/**
 * Client for the Study App Planner Python backend (FastAPI).
 * Base URL can be overridden with EXPO_PUBLIC_API_URL at build time.
 */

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

export type GeneratedQuestion = {
  question_text: string;
  question_type: string;
  difficulty: string;
  correct_answer: string;
  explanation: string;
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

/** Upload a PDF and extract its text, page by page. */
export async function extractPdf(uri: string, name: string): Promise<ExtractionResponse> {
  const form = new FormData();
  // React Native accepts { uri, name, type } as a file part.
  form.append('file', {
    uri,
    name,
    type: 'application/pdf',
  } as unknown as Blob);

  const response = await fetch(`${API_BASE_URL}/extract`, {
    method: 'POST',
    body: form,
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as ExtractionResponse;
}

/** Generate quiz questions from study material text. */
export async function generateQuiz(
  text: string,
  questionCount = 5,
  difficulty: 'easy' | 'medium' | 'hard' = 'medium'
): Promise<GenerateQuizResponse> {
  const response = await fetch(`${API_BASE_URL}/generate-quiz`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, question_count: questionCount, difficulty }),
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
  questionCount = 5,
  difficulty: 'easy' | 'medium' | 'hard' = 'medium'
): Promise<ExtractAndQuizResponse> {
  const form = new FormData();
  form.append('file', {
    uri,
    name,
    type: 'application/pdf',
  } as unknown as Blob);
  form.append('question_count', String(questionCount));
  form.append('difficulty', difficulty);

  console.log('[api] uploading pdf:', name, uri);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/extract-and-quiz`, {
      method: 'POST',
      body: form,
    });
  } catch (error) {
    logError('extractAndQuiz', error);
    throw new Error(
      `Could not reach the quiz server. Check your connection and try again. (${String(error)})`
    );
  }
  if (!response.ok) {
    const message = await parseError(response);
    logError('extractAndQuiz', `${response.status} ${message}`);
    throw new Error(message);
  }
  return (await response.json()) as ExtractAndQuizResponse;
}
