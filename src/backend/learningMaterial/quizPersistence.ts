import { initializeDatabase } from '@/database';

import type { GeneratedQuestion } from '../api';

export type SavedQuiz = {
  quizId: number;
  questionCount: number;
};

/**
 * Persist AI-generated questions into quizzes / quiz_questions / quiz_choices.
 * Updates question_count on the quiz.
 */
export async function saveGeneratedQuiz(input: {
  userId: number;
  materialId: number;
  subjectId: number | null;
  title: string;
  difficulty: string;
  questions: GeneratedQuestion[];
}): Promise<SavedQuiz> {
  const database = await initializeDatabase();
  const total = input.questions.length;

  const quizResult = await database.runAsync(
    `INSERT INTO quizzes
       (user_id, material_id, subject_id, title, difficulty, question_count, quiz_status)
     VALUES (?, ?, ?, ?, ?, ?, 'published')`,
    input.userId,
    input.materialId,
    input.subjectId,
    input.title,
    input.difficulty,
    total
  );
  const quizId = quizResult.lastInsertRowId;

  for (let index = 0; index < input.questions.length; index += 1) {
    const question = input.questions[index];
    const questionResult = await database.runAsync(
      `INSERT INTO quiz_questions
         (quiz_id, question_text, question_type, difficulty, correct_answer,
          explanation, question_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      quizId,
      question.question_text,
      question.question_type || 'multiple_choice',
      question.difficulty || input.difficulty,
      question.correct_answer,
      question.explanation,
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
  question_order: number;
  choices: string[];
};

export type QuizWithQuestions = {
  id: number;
  material_id: number | null;
  subject_id: number | null;
  title: string;
  difficulty: string | null;
  question_count: number;
  questions: QuizQuestion[];
};

/** Load the quiz (with questions + choices) generated for a material. */
export async function getQuizForMaterial(materialId: number): Promise<QuizWithQuestions | null> {
  const database = await initializeDatabase();
  const quiz = await database.getFirstAsync<{
    id: number;
    material_id: number | null;
    subject_id: number | null;
    title: string;
    difficulty: string | null;
    question_count: number;
  }>(
    'SELECT id, material_id, subject_id, title, difficulty, question_count FROM quizzes WHERE material_id = ? ORDER BY id DESC',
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
    question_order: number;
  }>(
    `SELECT id, question_text, question_type, difficulty, correct_answer, explanation, question_order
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
