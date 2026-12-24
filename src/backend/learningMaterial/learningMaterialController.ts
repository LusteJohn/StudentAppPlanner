import {
  PROCESSING_STATUSES,
  LearningMaterialModel,
  type LearningMaterialEntry,
  type LearningMaterialInput,
  type LearningMaterialUpdateInput,
  type ProcessingStatus,
} from './learningMaterialModel';

export class LearningMaterialController {
  constructor(private readonly model = new LearningMaterialModel()) {}

  listByUser(userId: number): Promise<LearningMaterialEntry[]> {
    this.assertId(userId, 'user');
    return this.model.listByUser(userId);
  }

  listBySubject(subjectId: number): Promise<LearningMaterialEntry[]> {
    this.assertId(subjectId, 'subject');
    return this.model.listBySubject(subjectId);
  }

  getById(id: number): Promise<LearningMaterialEntry | null> {
    this.assertId(id, 'learning material');
    return this.model.getById(id);
  }

  create(input: LearningMaterialInput): Promise<LearningMaterialEntry> {
    return this.model.create(this.validateCreate(input));
  }

  update(id: number, input: LearningMaterialUpdateInput): Promise<LearningMaterialEntry> {
    this.assertId(id, 'learning material');
    return this.model.update(id, this.validateUpdate(input));
  }

  setProcessingStatus(
    id: number,
    status: ProcessingStatus,
    pageCount: number | null = null
  ): Promise<LearningMaterialEntry> {
    this.assertId(id, 'learning material');
    this.assertProcessingStatus(status);
    return this.model.setProcessingStatus(id, status, pageCount);
  }

  delete(id: number): Promise<void> {
    this.assertId(id, 'learning material');
    return this.model.delete(id);
  }

  private validateCreate(input: LearningMaterialInput): LearningMaterialInput {
    this.assertId(input.user_id, 'user');
    if (input.subject_id !== null) {
      this.assertId(input.subject_id, 'subject');
    }

    const title = input.title?.trim();
    if (!title) {
      throw new Error('Material title is required.');
    }

    const fileName = input.file_name?.trim();
    if (!fileName) {
      throw new Error('A PDF file is required.');
    }
    if (!fileName.toLowerCase().endsWith('.pdf')) {
      throw new Error('Only PDF files can be uploaded.');
    }

    const storagePath = input.storage_path?.trim();
    if (!storagePath) {
      throw new Error('The stored file path is required.');
    }

    if (input.file_size !== null && input.file_size < 0) {
      throw new Error('File size cannot be negative.');
    }
    if (input.page_count !== null && input.page_count < 0) {
      throw new Error('Page count cannot be negative.');
    }

    const status = input.processing_status ?? 'pending';
    this.assertProcessingStatus(status);

    return {
      user_id: input.user_id,
      subject_id: input.subject_id,
      title,
      file_name: fileName,
      storage_path: storagePath,
      file_size: input.file_size,
      page_count: input.page_count,
      checksum: input.checksum?.trim() || null,
      processing_status: status,
    };
  }

  private validateUpdate(input: LearningMaterialUpdateInput): LearningMaterialUpdateInput {
    if (input.subject_id !== null) {
      this.assertId(input.subject_id, 'subject');
    }

    const title = input.title?.trim();
    if (!title) {
      throw new Error('Material title is required.');
    }

    if (input.processing_status !== undefined) {
      this.assertProcessingStatus(input.processing_status);
    }
    if (input.page_count !== undefined && input.page_count !== null && input.page_count < 0) {
      throw new Error('Page count cannot be negative.');
    }

    return {
      subject_id: input.subject_id,
      title,
      processing_status: input.processing_status,
      page_count: input.page_count,
    };
  }

  private assertProcessingStatus(status: ProcessingStatus): void {
    if (!PROCESSING_STATUSES.includes(status)) {
      throw new Error('Processing status must be pending, processing, completed, or failed.');
    }
  }

  private assertId(id: number, label: string): void {
    if (!Number.isInteger(id) || id < 1) {
      throw new Error(`A valid ${label} ID is required.`);
    }
  }
}
