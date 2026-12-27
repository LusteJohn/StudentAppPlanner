import { initializeDatabase } from '@/database';

export type GameMode =
  | 'quiz_blocks'
  | 'knowledge_rush'
  | 'match_it'
  | 'fill_the_gap'
  | 'boss_challenge';

export type QuizAttempt = {
  id: number;
  user_id: number;
  quiz_id: number;
  game_mode: GameMode | null;
  total_questions: number;
  correct_answers: number;
  score: number;
  started_at: string;
  completed_at: string | null;
};

export type QuizAttemptInput = {
  userId: number;
  quizId: number;
  gameMode: GameMode;
  totalQuestions: number;
  correctAnswers: number;
  score: number;
  startedAt: string;
};

export type QuizAnswerInput = {
  attemptId: number;
  questionId: number;
  selectedAnswer: string | null;
  isCorrect: boolean;
  responseTimeSeconds: number | null;
};

/** Start an attempt (returns its id). */
export async function createAttempt(input: QuizAttemptInput): Promise<number> {
  const database = await initializeDatabase();
  const result = await database.runAsync(
    `INSERT INTO quiz_attempts
       (user_id, quiz_id, game_mode, total_questions, correct_answers, score, started_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    input.userId,
    input.quizId,
    input.gameMode,
    input.totalQuestions,
    input.correctAnswers,
    input.score,
    input.startedAt
  );
  return result.lastInsertRowId;
}

/** Complete an attempt with final totals. */
export async function completeAttempt(attemptId: number): Promise<void> {
  const database = await initializeDatabase();
  await database.runAsync(
    `UPDATE quiz_attempts SET completed_at = CURRENT_TIMESTAMP WHERE id = ?`,
    attemptId
  );
}

/** Record a single answered question in the attempt. */
export async function recordAnswer(input: QuizAnswerInput): Promise<void> {
  const database = await initializeDatabase();
  await database.runAsync(
    `INSERT INTO quiz_answers
       (attempt_id, question_id, selected_answer, is_correct, response_time_seconds)
     VALUES (?, ?, ?, ?, ?)`,
    input.attemptId,
    input.questionId,
    input.selectedAnswer,
    input.isCorrect ? 1 : 0,
    input.responseTimeSeconds
  );
}

/** Best score for a quiz + game mode (for level progression / rewards). */
export async function bestScoreFor(
  userId: number,
  quizId: number,
  gameMode: GameMode
): Promise<number> {
  const database = await initializeDatabase();
  const row = await database.getFirstAsync<{ best: number | null }>(
    `SELECT MAX(score) AS best FROM quiz_attempts
     WHERE user_id = ? AND quiz_id = ? AND game_mode = ?`,
    userId,
    quizId,
    gameMode
  );
  return row?.best ?? 0;
}

/** Count of completed attempts (used for level progression). */
export async function completedAttemptCount(userId: number): Promise<number> {
  const database = await initializeDatabase();
  const row = await database.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM quiz_attempts
     WHERE user_id = ? AND completed_at IS NOT NULL`,
    userId
  );
  return row?.count ?? 0;
}
