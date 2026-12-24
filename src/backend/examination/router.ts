import { ExaminationController } from './examinationController';
import type {
  ExaminationEntry,
  ExaminationInput,
  ExaminationResult,
  ExaminationResultInput,
} from './examinationModel';

export class ExaminationRouter {
  constructor(private readonly controller = new ExaminationController()) {}

  listBySubject(subjectId: number): Promise<ExaminationEntry[]> {
    return this.controller.listBySubject(subjectId);
  }

  listByProfile(profileId: number, includeArchived = false): Promise<ExaminationEntry[]> {
    return this.controller.listByProfile(profileId, includeArchived);
  }

  getById(id: number): Promise<ExaminationEntry | null> {
    return this.controller.getById(id);
  }

  create(input: ExaminationInput): Promise<ExaminationEntry> {
    return this.controller.create(input);
  }

  update(id: number, input: ExaminationInput): Promise<ExaminationEntry> {
    return this.controller.update(id, input);
  }

  delete(id: number): Promise<void> {
    return this.controller.delete(id);
  }

  saveResult(input: ExaminationResultInput): Promise<ExaminationResult> {
    return this.controller.saveResult(input);
  }

  deleteResult(examinationId: number): Promise<void> {
    return this.controller.deleteResult(examinationId);
  }
}

export const examinationRouter = new ExaminationRouter();

export type {
  Examination,
  ExaminationEntry,
  ExaminationInput,
  ExaminationResult,
  ExaminationResultInput,
  ExamType,
} from './examinationModel';
