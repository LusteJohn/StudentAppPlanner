import { initializeDatabase } from '@/database';

import type { GeneratedQuestion } from '../api';

export type SavedQuiz = {
  quizId: number;
  questionCount: number;
};

/**
 * Persist AI-generated questions into quizzes / quiz_questions / quiz_choices.
 * The quiz starts as a draft so the learner can review/edit before finalizing.
 */
export async function saveGeneratedQuiz(input: {
  userId: number;
  materialId: number;
  subjectId: number | null;
  title: string;
  difficulty: string;
  questions: GeneratedQuestion[];
  status?: 'draft' | 'published';
  topicId?: number | null;
}): Promise<SavedQuiz> {
  const database = await initializeDatabase();
  const total = input.questions.length;
  const status = input.status ?? 'draft';

  const quizResult = await database.runAsync(
    `INSERT INTO quizzes
       (user_id, material_id, subject_id, title, topic_id, difficulty, question_count, quiz_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    input.userId,
    input.materialId,
    input.subjectId,
    input.title,
    input.topicId ?? null,
    input.difficulty,
    total,
    status
  );
  const quizId = quizResult.lastInsertRowId;

  for (let index = 0; index < input.questions.length; index += 1) {
    const question = input.questions[index];
    const questionResult = await database.runAsync(
      `INSERT INTO quiz_questions
         (quiz_id, question_text, question_type, difficulty, correct_answer,
          explanation, source_topic, source_page_start, source_page_end, question_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      quizId,
      question.question_text,
      question.question_type || 'multiple_choice',
      question.difficulty || input.difficulty,
      question.correct_answer,
      question.explanation,
      question.source_topic ?? null,
      question.source_page_start ?? null,
      question.source_page_end ?? null,
      index
    );
    const questionId = questionResult.lastInsertRowId;

    for (let order = 0; order < question.choices.length; order += 1) {
      await database.runAsync(
        'INSERT INTO quiz_choices (question_id, choice_text, choice_order) VALUES (?, ?, ?)',
        questionId,
        question.choices[order],
        order
      );
    }
  }

  return { quizId, questionCount: total };
}

export type QuizQuestion = {
  id: number;
  question_text: string;
  question_type: string;
  difficulty: string | null;
  correct_answer: string | null;
  explanation: string | null;
  source_topic: string | null;
  source_page_start: number | null;
  source_page_end: number | null;
  question_order: number;
  choices: string[];
};

export type QuizWithQuestions = {
  id: number;
  material_id: number | null;
  subject_id: number | null;
  title: string;
  difficulty: string | null;
  quiz_status: string;
  question_count: number;
  questions: QuizQuestion[];
};

/** A lightweight quiz summary for lists (no questions). */
export type QuizSummary = {
  id: number;
  material_id: number | null;
  subject_id: number | null;
  title: string;
  difficulty: string | null;
  quiz_status: string;
  question_count: number;
  created_at: string;
  material_title: string | null;
};

/** List all quizzes generated for a user, newest first. */
export async function listQuizzesByUser(userId: number): Promise<QuizSummary[]> {
  const database = await initializeDatabase();
  return database.getAllAsync<QuizSummary>(
    `SELECT q.id, q.material_id, q.subject_id, q.title, q.difficulty, q.quiz_status,
            q.question_count, q.created_at, lm.title AS material_title
     FROM quizzes q
     LEFT JOIN learning_materials lm ON lm.id = q.material_id
     WHERE q.user_id = ?
     ORDER BY q.created_at DESC, q.id DESC`,
    userId
  );
}

/** Delete every quiz generated from a material (used before regenerating). */
export async function deleteQuizzesForMaterial(materialId: number): Promise<void> {
  const database = await initializeDatabase();
  await database.runAsync('DELETE FROM quizzes WHERE material_id = ?', materialId);
}

/** Load the quiz (with questions + choices) generated for a material. */
export async function getQuizForMaterial(materialId: number): Promise<QuizWithQuestions | null> {
  const database = await initializeDatabase();
  const quiz = await database.getFirstAsync<{
    id: number;
    material_id: number | null;
    subject_id: number | null;
    title: string;
    difficulty: string | null;
    quiz_status: string;
    question_count: number;
  }>(
    `SELECT id, material_id, subject_id, title, difficulty, quiz_status, question_count
     FROM quizzes WHERE material_id = ? ORDER BY id DESC`,
    materialId
  );
  if (!quiz) {
    return null;
  }

  const questions = await database.getAllAsync<{
    id: number;
    question_text: string;
    question_type: string;
    difficulty: string | null;
    correct_answer: string | null;
    explanation: string | null;
    source_topic: string | null;
    source_page_start: number | null;
    source_page_end: number | null;
    question_order: number;
  }>(
    `SELECT id, question_text, question_type, difficulty, correct_answer, explanation,
            source_topic, source_page_start, source_page_end, question_order
     FROM quiz_questions WHERE quiz_id = ? ORDER BY question_order ASC, id ASC`,
    quiz.id
  );

  const withChoices: QuizQuestion[] = [];
  for (const question of questions) {
    const choices = await database.getAllAsync<{ choice_text: string }>(
      'SELECT choice_text FROM quiz_choices WHERE question_id = ? ORDER BY choice_order ASC, id ASC',
      question.id
    );
    withChoices.push({ ...question, choices: choices.map((choice) => choice.choice_text) });
  }

  return { ...quiz, questions: withChoices };
}

/** Load a quiz by ID with all its questions and choices. */
export async function getQuizById(quizId: number): Promise<QuizWithQuestions | null> {
  const database = await initializeDatabase();
  const quiz = await database.getFirstAsync<{
    id: number;
    material_id: number | null;
    subject_id: number | null;
    title: string;
    difficulty: string | null;
    quiz_status: string;
    question_count: number;
  }>(
    `SELECT id, material_id, subject_id, title, difficulty, quiz_status, question_count
     FROM quizzes WHERE id = ?`,
    quizId
  );
  if (!quiz) {
    return null;
  }

  const questions = await database.getAllAsync<{
    id: number;
    question_text: string;
    question_type: string;
    difficulty: string | null;
    correct_answer: string | null;
    explanation: string | null;
    source_topic: string | null;
    source_page_start: number | null;
    source_page_end: number | null;
    question_order: number;
  }>(
    `SELECT id, question_text, question_type, difficulty, correct_answer, explanation,
            source_topic, source_page_start, source_page_end, question_order
     FROM quiz_questions WHERE quiz_id = ? ORDER BY question_order ASC, id ASC`,
    quizId
  );

  const withChoices: QuizQuestion[] = [];
  for (const question of questions) {
    const choices = await database.getAllAsync<{ choice_text: string }>(
      'SELECT choice_text FROM quiz_choices WHERE question_id = ? ORDER BY choice_order ASC, id ASC',
      question.id
    );
    withChoices.push({ ...question, choices: choices.map((choice) => choice.choice_text) });
  }

  return { ...quiz, questions: withChoices };
}

/** Finalize (publish) a draft quiz after review. */
export async function finalizeQuiz(quizId: number): Promise<void> {
  const database = await initializeDatabase();
  const countRow = await database.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM quiz_questions WHERE quiz_id = ?',
    quizId
  );
  await database.runAsync(
    `UPDATE quizzes
     SET quiz_status = 'published', question_count = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    countRow?.count ?? 0,
    quizId
  );
}

/** Delete a quiz (used when the learner discards a draft). */
export async function deleteQuiz(quizId: number): Promise<void> {
  const database = await initializeDatabase();
  await database.runAsync('DELETE FROM quizzes WHERE id = ?', quizId);
}
