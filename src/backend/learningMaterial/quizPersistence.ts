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
