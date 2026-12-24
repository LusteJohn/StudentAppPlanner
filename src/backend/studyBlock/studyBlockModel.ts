import { initializeDatabase } from '@/database';

export const STUDY_BLOCK_STATUSES = ['planned', 'in_progress', 'completed', 'cancelled'] as const;
export type StudyBlockStatus = (typeof STUDY_BLOCK_STATUSES)[number];

export type StudyBlock = {
  id: number;
  user_id: number;
  subject_id: number | null;
  assignment_id: number | null;
  start_datetime: string;
  end_datetime: string;
  status: StudyBlockStatus;
  created_at: string;
  updated_at: string;
};

export type StudyBlockInput = {
  user_id: number;
  subject_id: number | null;
  assignment_id: number | null;
  start_datetime: string;
  end_datetime: string;
  status: StudyBlockStatus;
};

export class StudyBlockModel {
  async listByUser(userId: number): Promise<StudyBlock[]> {
    const database = await initializeDatabase();
    return database.getAllAsync<StudyBlock>(
      'SELECT * FROM study_blocks WHERE user_id = ? ORDER BY start_datetime ASC, id ASC',
      userId
    );
  }

  async listBySubject(subjectId: number): Promise<StudyBlock[]> {
    const database = await initializeDatabase();
    return database.getAllAsync<StudyBlock>(
      'SELECT * FROM study_blocks WHERE subject_id = ? ORDER BY start_datetime ASC, id ASC',
      subjectId
    );
  }

  async getById(id: number): Promise<StudyBlock | null> {
    const database = await initializeDatabase();
    return database.getFirstAsync<StudyBlock>('SELECT * FROM study_blocks WHERE id = ?', id);
  }

  async create(input: StudyBlockInput): Promise<StudyBlock> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `INSERT INTO study_blocks
         (user_id, subject_id, assignment_id, start_datetime, end_datetime, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      input.user_id,
      input.subject_id,
      input.assignment_id,
      input.start_datetime,
      input.end_datetime,
      input.status
    );

    const block = await this.getById(result.lastInsertRowId);
    if (!block) {
      throw new Error('The study block was created but could not be loaded.');
    }
    return block;
  }

  async update(id: number, input: StudyBlockInput): Promise<StudyBlock> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `UPDATE study_blocks
       SET user_id = ?, subject_id = ?, assignment_id = ?, start_datetime = ?,
           end_datetime = ?, status = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      input.user_id,
      input.subject_id,
      input.assignment_id,
      input.start_datetime,
      input.end_datetime,
      input.status,
      id
    );

    if (result.changes === 0) {
      throw new Error('Study block not found.');
    }

    const block = await this.getById(id);
    if (!block) {
      throw new Error('The study block was updated but could not be loaded.');
    }
    return block;
  }

  async setStatus(id: number, status: StudyBlockStatus): Promise<StudyBlock> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      'UPDATE study_blocks SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      status,
      id
    );

    if (result.changes === 0) {
      throw new Error('Study block not found.');
    }

    const block = await this.getById(id);
    if (!block) {
      throw new Error('The study block was updated but could not be loaded.');
    }
    return block;
  }

  async delete(id: number): Promise<void> {
    const database = await initializeDatabase();
    const result = await database.runAsync('DELETE FROM study_blocks WHERE id = ?', id);

    if (result.changes === 0) {
      throw new Error('Study block not found.');
    }
  }
}
