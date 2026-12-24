import {
  STUDY_BLOCK_STATUSES,
  StudyBlockModel,
  type StudyBlock,
  type StudyBlockInput,
  type StudyBlockStatus,
} from './studyBlockModel';

function isValidDate(value: string): boolean {
  return !Number.isNaN(Date.parse(value));
}

export class StudyBlockController {
  constructor(private readonly model = new StudyBlockModel()) {}

  listByUser(userId: number): Promise<StudyBlock[]> {
    this.assertId(userId, 'user');
    return this.model.listByUser(userId);
  }

  listBySubject(subjectId: number): Promise<StudyBlock[]> {
    this.assertId(subjectId, 'subject');
    return this.model.listBySubject(subjectId);
  }

  getById(id: number): Promise<StudyBlock | null> {
    this.assertId(id, 'study block');
    return this.model.getById(id);
  }

  create(input: StudyBlockInput): Promise<StudyBlock> {
    return this.model.create(this.validate(input));
  }

  update(id: number, input: StudyBlockInput): Promise<StudyBlock> {
    this.assertId(id, 'study block');
    return this.model.update(id, this.validate(input));
  }

  setStatus(id: number, status: StudyBlockStatus): Promise<StudyBlock> {
    this.assertId(id, 'study block');
    if (!STUDY_BLOCK_STATUSES.includes(status)) {
      throw new Error('Status must be planned, in_progress, completed, or cancelled.');
    }
    return this.model.setStatus(id, status);
  }

  delete(id: number): Promise<void> {
    this.assertId(id, 'study block');
    return this.model.delete(id);
  }

  private validate(input: StudyBlockInput): StudyBlockInput {
    this.assertId(input.user_id, 'user');
    if (input.subject_id !== null) {
      this.assertId(input.subject_id, 'subject');
    }
    if (input.assignment_id !== null) {
      this.assertId(input.assignment_id, 'assignment');
    }

    if (!isValidDate(input.start_datetime) || !isValidDate(input.end_datetime)) {
      throw new Error('Start and end must be valid ISO date/time values.');
    }
    if (Date.parse(input.start_datetime) >= Date.parse(input.end_datetime)) {
      throw new Error('Study block end time must be after the start time.');
    }

    if (!STUDY_BLOCK_STATUSES.includes(input.status)) {
      throw new Error('Status must be planned, in_progress, completed, or cancelled.');
    }

    return {
      user_id: input.user_id,
      subject_id: input.subject_id,
      assignment_id: input.assignment_id,
      start_datetime: input.start_datetime,
      end_datetime: input.end_datetime,
      status: input.status,
    };
  }

  private assertId(id: number, label: string): void {
    if (!Number.isInteger(id) || id < 1) {
      throw new Error(`A valid ${label} ID is required.`);
    }
  }
}
