import { LearningMaterialController } from './learningMaterialController';
import type {
  LearningMaterialEntry,
  LearningMaterialInput,
  LearningMaterialUpdateInput,
  ProcessingStatus,
} from './learningMaterialModel';

export class LearningMaterialRouter {
  constructor(private readonly controller = new LearningMaterialController()) {}

  listByUser(userId: number): Promise<LearningMaterialEntry[]> {
    return this.controller.listByUser(userId);
  }

  listBySubject(subjectId: number): Promise<LearningMaterialEntry[]> {
    return this.controller.listBySubject(subjectId);
  }

  getById(id: number): Promise<LearningMaterialEntry | null> {
    return this.controller.getById(id);
  }

  create(input: LearningMaterialInput): Promise<LearningMaterialEntry> {
    return this.controller.create(input);
  }

  update(id: number, input: LearningMaterialUpdateInput): Promise<LearningMaterialEntry> {
    return this.controller.update(id, input);
  }

  setProcessingStatus(
    id: number,
    status: ProcessingStatus,
    pageCount?: number | null
  ): Promise<LearningMaterialEntry> {
    return this.controller.setProcessingStatus(id, status, pageCount ?? null);
  }

  delete(id: number): Promise<void> {
    return this.controller.delete(id);
  }
}

export const learningMaterialRouter = new LearningMaterialRouter();

export type {
  LearningMaterial,
  LearningMaterialEntry,
  LearningMaterialInput,
  LearningMaterialUpdateInput,
  ProcessingStatus,
} from './learningMaterialModel';
