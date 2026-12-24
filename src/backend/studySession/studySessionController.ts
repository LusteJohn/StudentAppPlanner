import {
  StudySessionModel,
  type StudySession,
  type StudySessionInput,
} from './studySessionModel';

function isValidDate(value: string): boolean {
  return !Number.isNaN(Date.parse(value));
}

export class StudySessionController {
  constructor(private readonly model = new StudySessionModel()) {}

  listByUser(userId: number): Promise<StudySession[]> {
    this.assertId(userId, 'user');
    return this.model.listByUser(userId);
  }

  listBySubject(subjectId: number): Promise<StudySession[]> {
    this.assertId(subjectId, 'subject');
    return this.model.listBySubject(subjectId);
  }

  getById(id: number): Promise<StudySession | null> {
    this.assertId(id, 'study session');
    return this.model.getById(id);
  }

  create(input: StudySessionInput): Promise<StudySession> {
    return this.model.create(this.validate(input));
  }

  update(id: number, input: StudySessionInput): Promise<StudySession> {
    this.assertId(id, 'study session');
    return this.model.update(id, this.validate(input));
  }

  complete(id: number, completedAt = new Date().toISOString()): Promise<StudySession> {
    this.assertId(id, 'study session');
    if (!isValidDate(completedAt)) {
      throw new Error('Completion time must be a valid date/time value.');
    }
    return this.model.complete(id, completedAt);
  }

  delete(id: number): Promise<void> {
    this.assertId(id, 'study session');
    return this.model.delete(id);
  }

  private validate(input: StudySessionInput): StudySessionInput {
    this.assertId(input.user_id, 'user');
    if (input.subject_id !== null) {
      this.assertId(input.subject_id, 'subject');
    }

    if (!Number.isFinite(input.duration_minutes) || input.duration_minutes < 0) {
      throw new Error('Duration must be a positive number of minutes.');
    }

    const sessionType = input.session_type?.trim();
    if (!sessionType) {
      throw new Error('Session type is required (e.g. focus, review, practice).');
    }

    if (!isValidDate(input.started_at)) {
      throw new Error('Start time must be a valid date/time value.');
    }
    if (input.completed_at !== null) {
      if (!isValidDate(input.completed_at)) {
        throw new Error('Completion time must be a valid date/time value.');
      }
      if (Date.parse(input.completed_at) < Date.parse(input.started_at)) {
        throw new Error('Completion time cannot be before the start time.');
      }
    }

    return {
      user_id: input.user_id,
      subject_id: input.subject_id,
      duration_minutes: Math.round(input.duration_minutes),
      session_type: sessionType,
      started_at: input.started_at,
      completed_at: input.completed_at,
    };
  }

  private assertId(id: number, label: string): void {
    if (!Number.isInteger(id) || id < 1) {
      throw new Error(`A valid ${label} ID is required.`);
    }
  }
}
