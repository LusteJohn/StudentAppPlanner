import { initializeDatabase } from '@/database';

export type StudySession = {
  id: number;
  user_id: number;
  subject_id: number | null;
  duration_minutes: number;
  session_type: string;
  started_at: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type StudySessionInput = {
  user_id: number;
  subject_id: number | null;
  duration_minutes: number;
  session_type: string;
  started_at: string;
  completed_at: string | null;
};

export class StudySessionModel {
  async listByUser(userId: number): Promise<StudySession[]> {
    const database = await initializeDatabase();
    return database.getAllAsync<StudySession>(
      'SELECT * FROM study_sessions WHERE user_id = ? ORDER BY started_at DESC, id DESC',
      userId
    );
  }

  async listBySubject(subjectId: number): Promise<StudySession[]> {
    const database = await initializeDatabase();
    return database.getAllAsync<StudySession>(
      'SELECT * FROM study_sessions WHERE subject_id = ? ORDER BY started_at DESC, id DESC',
      subjectId
    );
  }

  async getById(id: number): Promise<StudySession | null> {
    const database = await initializeDatabase();
    return database.getFirstAsync<StudySession>('SELECT * FROM study_sessions WHERE id = ?', id);
  }

  async create(input: StudySessionInput): Promise<StudySession> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `INSERT INTO study_sessions
         (user_id, subject_id, duration_minutes, session_type, started_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      input.user_id,
      input.subject_id,
      input.duration_minutes,
      input.session_type,
      input.started_at,
      input.completed_at
    );

    const session = await this.getById(result.lastInsertRowId);
    if (!session) {
      throw new Error('The study session was created but could not be loaded.');
    }
    return session;
  }

  async update(id: number, input: StudySessionInput): Promise<StudySession> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `UPDATE study_sessions
       SET user_id = ?, subject_id = ?, duration_minutes = ?, session_type = ?,
           started_at = ?, completed_at = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      input.user_id,
      input.subject_id,
      input.duration_minutes,
      input.session_type,
      input.started_at,
      input.completed_at,
      id
    );

    if (result.changes === 0) {
      throw new Error('Study session not found.');
    }

    const session = await this.getById(id);
    if (!session) {
      throw new Error('The study session was updated but could not be loaded.');
    }
    return session;
  }

  async complete(id: number, completedAt: string): Promise<StudySession> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `UPDATE study_sessions
       SET completed_at = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      completedAt,
      id
    );

    if (result.changes === 0) {
      throw new Error('Study session not found.');
    }

    const session = await this.getById(id);
    if (!session) {
      throw new Error('The study session was updated but could not be loaded.');
    }
    return session;
  }

  async delete(id: number): Promise<void> {
    const database = await initializeDatabase();
    const result = await database.runAsync('DELETE FROM study_sessions WHERE id = ?', id);

    if (result.changes === 0) {
      throw new Error('Study session not found.');
    }
  }
}
