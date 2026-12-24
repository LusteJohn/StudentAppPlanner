import { initializeDatabase } from '@/database';

export const EXAM_TYPES = ['quiz', 'midterm', 'final', 'project', 'other'] as const;
export type ExamType = (typeof EXAM_TYPES)[number];

export type Examination = {
  id: number;
  subject_id: number;
  title: string;
  exam_type: ExamType | null;
  description: string | null;
  exam_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  weight: number | null;
  created_at: string;
  updated_at: string;
};

export type ExaminationInput = {
  subject_id: number;
  title: string;
  exam_type: ExamType | null;
  description: string | null;
  exam_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  weight: number | null;
};

export type ExaminationResult = {
  id: number;
  examination_id: number;
  score: number;
  max_score: number;
  grade: string | null;
  remarks: string | null;
  recorded_at: string;
  updated_at: string;
};

export type ExaminationResultInput = {
  examination_id: number;
  score: number;
  max_score: number;
  grade: string | null;
  remarks: string | null;
};

/** An examination joined with its subject and optional recorded result. */
export type ExaminationEntry = Examination & {
  subject_name: string;
  subject_code: string | null;
  result: ExaminationResult | null;
  /** Whole days from "now" until the exam (negative once it has passed). */
  days_until: number;
};

export class ExaminationModel {
  private async attachExtras(rows: Examination[]): Promise<ExaminationEntry[]> {
    const database = await initializeDatabase();
    const now = Date.now();

    return Promise.all(
      rows.map(async (exam) => {
        const subject = await database.getFirstAsync<{ name: string; code: string | null }>(
          'SELECT name, code FROM subjects WHERE id = ?',
          exam.subject_id
        );
        const result =
          (await database.getFirstAsync<ExaminationResult>(
            'SELECT * FROM examination_results WHERE examination_id = ? ORDER BY id DESC',
            exam.id
          )) ?? null;

        const examTime = Date.parse(`${exam.exam_date}T${exam.start_time ?? '00:00'}`);
        const daysUntil = Math.ceil(
          ((Number.isNaN(examTime) ? 0 : examTime) - now) / (24 * 60 * 60 * 1000)
        );

        return {
          ...exam,
          subject_name: subject?.name ?? 'Unknown subject',
          subject_code: subject?.code ?? null,
          result,
          days_until: daysUntil,
        };
      })
    );
  }

  async listBySubject(subjectId: number): Promise<ExaminationEntry[]> {
    const database = await initializeDatabase();
    const rows = await database.getAllAsync<Examination>(
      'SELECT * FROM examinations WHERE subject_id = ? ORDER BY exam_date ASC, start_time ASC',
      subjectId
    );
    return this.attachExtras(rows);
  }

  async listByProfile(profileId: number, includeArchived = false): Promise<ExaminationEntry[]> {
    const database = await initializeDatabase();
    const archivedClause = includeArchived ? '' : 'AND s.is_archived = 0';
    const rows = await database.getAllAsync<Examination>(
      `SELECT e.* FROM examinations e
       JOIN subjects s ON s.id = e.subject_id
       WHERE s.profile_id = ? ${archivedClause}
       ORDER BY e.exam_date ASC, e.start_time ASC`,
      profileId
    );
    return this.attachExtras(rows);
  }

  async getById(id: number): Promise<ExaminationEntry | null> {
    const database = await initializeDatabase();
    const row = await database.getFirstAsync<Examination>(
      'SELECT * FROM examinations WHERE id = ?',
      id
    );
    if (!row) {
      return null;
    }
    const [entry] = await this.attachExtras([row]);
    return entry;
  }

  async create(input: ExaminationInput): Promise<ExaminationEntry> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `INSERT INTO examinations
         (subject_id, title, exam_type, description, exam_date, start_time, end_time, location, weight)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      input.subject_id,
      input.title,
      input.exam_type,
      input.description,
      input.exam_date,
      input.start_time,
      input.end_time,
      input.location,
      input.weight
    );

    const entry = await this.getById(result.lastInsertRowId);
    if (!entry) {
      throw new Error('The examination was created but could not be loaded.');
    }
    return entry;
  }

  async update(id: number, input: ExaminationInput): Promise<ExaminationEntry> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `UPDATE examinations
       SET subject_id = ?, title = ?, exam_type = ?, description = ?, exam_date = ?,
           start_time = ?, end_time = ?, location = ?, weight = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      input.subject_id,
      input.title,
      input.exam_type,
      input.description,
      input.exam_date,
      input.start_time,
      input.end_time,
      input.location,
      input.weight,
      id
    );

    if (result.changes === 0) {
      throw new Error('Examination not found.');
    }

    const entry = await this.getById(id);
    if (!entry) {
      throw new Error('The examination was updated but could not be loaded.');
    }
    return entry;
  }

  async delete(id: number): Promise<void> {
    const database = await initializeDatabase();
    const result = await database.runAsync('DELETE FROM examinations WHERE id = ?', id);

    if (result.changes === 0) {
      throw new Error('Examination not found.');
    }
  }

  /** Records (or replaces) the result for an examination. */
  async saveResult(input: ExaminationResultInput): Promise<ExaminationResult> {
    const database = await initializeDatabase();
    const existing = await database.getFirstAsync<ExaminationResult>(
      'SELECT * FROM examination_results WHERE examination_id = ?',
      input.examination_id
    );

    if (existing) {
      await database.runAsync(
        `UPDATE examination_results
         SET score = ?, max_score = ?, grade = ?, remarks = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        input.score,
        input.max_score,
        input.grade,
        input.remarks,
        existing.id
      );
      const updated = await database.getFirstAsync<ExaminationResult>(
        'SELECT * FROM examination_results WHERE id = ?',
        existing.id
      );
      if (!updated) {
        throw new Error('The result was updated but could not be loaded.');
      }
      return updated;
    }

    const result = await database.runAsync(
      `INSERT INTO examination_results (examination_id, score, max_score, grade, remarks)
       VALUES (?, ?, ?, ?, ?)`,
      input.examination_id,
      input.score,
      input.max_score,
      input.grade,
      input.remarks
    );
    const created = await database.getFirstAsync<ExaminationResult>(
      'SELECT * FROM examination_results WHERE id = ?',
      result.lastInsertRowId
    );
    if (!created) {
      throw new Error('The result was recorded but could not be loaded.');
    }
    return created;
  }

  async deleteResult(examinationId: number): Promise<void> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      'DELETE FROM examination_results WHERE examination_id = ?',
      examinationId
    );

    if (result.changes === 0) {
      throw new Error('Examination result not found.');
    }
  }
}
