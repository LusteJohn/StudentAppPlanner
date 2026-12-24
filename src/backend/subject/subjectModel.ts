import { initializeDatabase } from '@/database';

export type Subject = {
  id: number;
  profile_id: number;
  name: string;
  code: string | null;
  instructor: string | null;
  semester: string | null;
  academic_year: string | null;
  color: string | null;
  is_archived: number;
  created_at: string;
  updated_at: string;
};

export type SubjectInput = {
  profile_id: number;
  name: string;
  code: string | null;
  instructor: string | null;
  semester: string | null;
  academic_year: string | null;
  color: string | null;
};

export type SubjectListOptions = {
  profileId?: number;
  includeArchived?: boolean;
};

/** An academic activity (assignment, schedule, note, or event) linked to a subject. */
export type SubjectActivity = {
  id: number;
  kind: 'assignment' | 'schedule' | 'note' | 'event';
  title: string;
  detail: string | null;
  occurred_at: string | null;
};

/** Counts of the activities linked to a subject, by kind. */
export type SubjectActivityCounts = {
  assignments: number;
  schedules: number;
  notes: number;
  total: number;
};

export class SubjectModel {
  async list(options: SubjectListOptions = {}): Promise<Subject[]> {
    const database = await initializeDatabase();
    const clauses: string[] = [];
    const params: (string | number)[] = [];

    if (options.profileId !== undefined) {
      clauses.push('profile_id = ?');
      params.push(options.profileId);
    }
    if (!options.includeArchived) {
      clauses.push('is_archived = 0');
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    return database.getAllAsync<Subject>(
      `SELECT * FROM subjects ${where} ORDER BY is_archived ASC, name COLLATE NOCASE ASC, id ASC`,
      ...params
    );
  }

  async getById(id: number): Promise<Subject | null> {
    const database = await initializeDatabase();
    return database.getFirstAsync<Subject>('SELECT * FROM subjects WHERE id = ?', id);
  }

  async create(input: SubjectInput): Promise<Subject> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `INSERT INTO subjects
         (profile_id, name, code, instructor, semester, academic_year, color)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      input.profile_id,
      input.name,
      input.code,
      input.instructor,
      input.semester,
      input.academic_year,
      input.color
    );

    const subject = await this.getById(result.lastInsertRowId);
    if (!subject) {
      throw new Error('The subject was created but could not be loaded.');
    }
    return subject;
  }

  async update(id: number, input: SubjectInput): Promise<Subject> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `UPDATE subjects
       SET profile_id = ?, name = ?, code = ?, instructor = ?, semester = ?,
           academic_year = ?, color = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      input.profile_id,
      input.name,
      input.code,
      input.instructor,
      input.semester,
      input.academic_year,
      input.color,
      id
    );

    if (result.changes === 0) {
      throw new Error('Subject not found.');
    }

    const subject = await this.getById(id);
    if (!subject) {
      throw new Error('The subject was updated but could not be loaded.');
    }
    return subject;
  }

  async archive(id: number): Promise<Subject> {
    return this.setArchived(id, true);
  }

  async unarchive(id: number): Promise<Subject> {
    return this.setArchived(id, false);
  }

  async delete(id: number): Promise<void> {
    const database = await initializeDatabase();
    const result = await database.runAsync('DELETE FROM subjects WHERE id = ?', id);

    if (result.changes === 0) {
      throw new Error('Subject not found.');
    }
  }

  /** Per-kind counts of activities linked to a subject. */
  async countActivities(subjectId: number): Promise<SubjectActivityCounts> {
    const database = await initializeDatabase();
    const [assignments, schedules, notes] = await Promise.all([
      database.getFirstAsync<{ count: number }>(
        'SELECT COUNT(*) AS count FROM assignments WHERE subject_id = ?',
        subjectId
      ),
      database.getFirstAsync<{ count: number }>(
        'SELECT COUNT(*) AS count FROM class_schedules WHERE subject_id = ?',
        subjectId
      ),
      database.getFirstAsync<{ count: number }>(
        'SELECT COUNT(*) AS count FROM study_notes WHERE subject_id = ?',
        subjectId
      ),
    ]);

    const assignmentCount = assignments?.count ?? 0;
    const scheduleCount = schedules?.count ?? 0;
    const noteCount = notes?.count ?? 0;

    return {
      assignments: assignmentCount,
      schedules: scheduleCount,
      notes: noteCount,
      total: assignmentCount + scheduleCount + noteCount,
    };
  }

  /** All academic activities associated with a subject, newest first. */
  async listActivities(subjectId: number): Promise<SubjectActivity[]> {
    const database = await initializeDatabase();

    const assignments = await database.getAllAsync<SubjectActivity>(
      `SELECT id, 'assignment' AS kind, title, description AS detail, due_at AS occurred_at
       FROM assignments WHERE subject_id = ?`,
      subjectId
    );
    const schedules = await database.getAllAsync<SubjectActivity>(
      `SELECT id, 'schedule' AS kind,
              COALESCE(location, 'Class') AS title,
              start_time || ' - ' || end_time AS detail,
              start_time AS occurred_at
       FROM class_schedules WHERE subject_id = ?`,
      subjectId
    );
    const notes = await database.getAllAsync<SubjectActivity>(
      `SELECT id, 'note' AS kind, title, content AS detail, updated_at AS occurred_at
       FROM study_notes WHERE subject_id = ?`,
      subjectId
    );
    const events = await database.getAllAsync<SubjectActivity>(
      `SELECT id, 'event' AS kind, title, description AS detail, starts_at AS occurred_at
       FROM academic_events WHERE subject_id = ?`,
      subjectId
    );

    return [...assignments, ...schedules, ...notes, ...events].sort((a, b) =>
      (b.occurred_at ?? '').localeCompare(a.occurred_at ?? '')
    );
  }

  private async setArchived(id: number, archived: boolean): Promise<Subject> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `UPDATE subjects
       SET is_archived = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      archived ? 1 : 0,
      id
    );

    if (result.changes === 0) {
      throw new Error('Subject not found.');
    }

    const subject = await this.getById(id);
    if (!subject) {
      throw new Error('The subject was updated but could not be loaded.');
    }
    return subject;
  }
}
