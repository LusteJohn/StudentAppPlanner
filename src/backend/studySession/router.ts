import { StudySessionController } from './studySessionController';
import type { StudySession, StudySessionInput } from './studySessionModel';

export class StudySessionRouter {
  constructor(private readonly controller = new StudySessionController()) {}

  listByUser(userId: number): Promise<StudySession[]> {
    return this.controller.listByUser(userId);
  }

  listBySubject(subjectId: number): Promise<StudySession[]> {
    return this.controller.listBySubject(subjectId);
  }

  getById(id: number): Promise<StudySession | null> {
    return this.controller.getById(id);
  }

  create(input: StudySessionInput): Promise<StudySession> {
    return this.controller.create(input);
  }

  update(id: number, input: StudySessionInput): Promise<StudySession> {
    return this.controller.update(id, input);
  }

  complete(id: number, completedAt?: string): Promise<StudySession> {
    return this.controller.complete(id, completedAt);
  }

  delete(id: number): Promise<void> {
    return this.controller.delete(id);
  }
}

export const studySessionRouter = new StudySessionRouter();

export type { StudySession, StudySessionInput } from './studySessionModel';
