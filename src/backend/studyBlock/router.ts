import { StudyBlockController } from './studyBlockController';
import type {
  StudyBlock,
  StudyBlockInput,
  StudyBlockStatus,
} from './studyBlockModel';

export class StudyBlockRouter {
  constructor(private readonly controller = new StudyBlockController()) {}

  listByUser(userId: number): Promise<StudyBlock[]> {
    return this.controller.listByUser(userId);
  }

  listBySubject(subjectId: number): Promise<StudyBlock[]> {
    return this.controller.listBySubject(subjectId);
  }

  getById(id: number): Promise<StudyBlock | null> {
    return this.controller.getById(id);
  }

  create(input: StudyBlockInput): Promise<StudyBlock> {
    return this.controller.create(input);
  }

  update(id: number, input: StudyBlockInput): Promise<StudyBlock> {
    return this.controller.update(id, input);
  }

  setStatus(id: number, status: StudyBlockStatus): Promise<StudyBlock> {
    return this.controller.setStatus(id, status);
  }

  delete(id: number): Promise<void> {
    return this.controller.delete(id);
  }
}

export const studyBlockRouter = new StudyBlockRouter();

export type { StudyBlock, StudyBlockInput, StudyBlockStatus } from './studyBlockModel';
