import { initializeDatabase } from '@/database';

export const PROCESSING_STATUSES = ['pending', 'processing', 'completed', 'failed'] as const;
export type ProcessingStatus = (typeof PROCESSING_STATUSES)[number];

export type LearningMaterial = {
  id: number;
  user_id: number;
  subject_id: number | null;
  title: string;
  file_name: string;
  storage_path: string;
  file_size: number | null;
  page_count: number | null;
  checksum: string | null;
  processing_status: ProcessingStatus;
  uploaded_at: string;
  processed_at: string | null;
};

/** A learning material enriched with its subject details for display. */
export type LearningMaterialEntry = LearningMaterial & {
  subject_name: string | null;
  subject_code: string | null;
  subject_color: string | null;
};

export type LearningMaterialInput = {
  user_id: number;
  subject_id: number | null;
  title: string;
  file_name: string;
  storage_path: string;
  file_size: number | null;
  page_count: number | null;
  checksum: string | null;
  processing_status?: ProcessingStatus;
};

export type LearningMaterialUpdateInput = {
  subject_id: number | null;
  title: string;
  processing_status?: ProcessingStatus;
  page_count?: number | null;
};

const ENTRY_SELECT = `
  SELECT lm.*, s.name AS subject_name, s.code AS subject_code, s.color AS subject_color
  FROM learning_materials lm
  LEFT JOIN subjects s ON s.id = lm.subject_id
`;

export class LearningMaterialModel {
  async listByUser(userId: number): Promise<LearningMaterialEntry[]> {
    const database = await initializeDatabase();
    return database.getAllAsync<LearningMaterialEntry>(
      `${ENTRY_SELECT} WHERE lm.user_id = ? ORDER BY lm.uploaded_at DESC, lm.id DESC`,
      userId
    );
  }

  async listBySubject(subjectId: number): Promise<LearningMaterialEntry[]> {
    const database = await initializeDatabase();
    return database.getAllAsync<LearningMaterialEntry>(
      `${ENTRY_SELECT} WHERE lm.subject_id = ? ORDER BY lm.uploaded_at DESC, lm.id DESC`,
      subjectId
    );
  }

  async getById(id: number): Promise<LearningMaterialEntry | null> {
    const database = await initializeDatabase();
    return database.getFirstAsync<LearningMaterialEntry>(
      `${ENTRY_SELECT} WHERE lm.id = ?`,
      id
    );
  }

  async create(input: LearningMaterialInput): Promise<LearningMaterialEntry> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `INSERT INTO learning_materials
         (user_id, subject_id, title, file_name, storage_path, file_size, page_count,
          checksum, processing_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      input.user_id,
      input.subject_id,
      input.title,
      input.file_name,
      input.storage_path,
      input.file_size,
      input.page_count,
      input.checksum,
      input.processing_status ?? 'pending'
    );

    const material = await this.getById(result.lastInsertRowId);
    if (!material) {
      throw new Error('The learning material was created but could not be loaded.');
    }
    return material;
  }

  async update(id: number, input: LearningMaterialUpdateInput): Promise<LearningMaterialEntry> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `UPDATE learning_materials
       SET subject_id = ?, title = ?, processing_status = ?, page_count = ?
       WHERE id = ?`,
      input.subject_id,
      input.title,
      input.processing_status ?? 'pending',
      input.page_count ?? null,
      id
    );

    if (result.changes === 0) {
      throw new Error('Learning material not found.');
    }

    const material = await this.getById(id);
    if (!material) {
      throw new Error('The learning material was updated but could not be loaded.');
    }
    return material;
  }

  async setProcessingStatus(
    id: number,
    status: ProcessingStatus,
    pageCount: number | null = null
  ): Promise<LearningMaterialEntry> {
    const database = await initializeDatabase();
    const completedAt = status === 'completed' ? new Date().toISOString() : null;
    const result = await database.runAsync(
      `UPDATE learning_materials
       SET processing_status = ?,
           page_count = COALESCE(?, page_count),
           processed_at = COALESCE(?, processed_at)
       WHERE id = ?`,
      status,
      pageCount,
      completedAt,
      id
    );

    if (result.changes === 0) {
      throw new Error('Learning material not found.');
    }

    const material = await this.getById(id);
    if (!material) {
      throw new Error('The learning material was updated but could not be loaded.');
    }
    return material;
  }

  async delete(id: number): Promise<void> {
    const database = await initializeDatabase();
    const result = await database.runAsync('DELETE FROM learning_materials WHERE id = ?', id);

    if (result.changes === 0) {
      throw new Error('Learning material not found.');
    }
  }
}
