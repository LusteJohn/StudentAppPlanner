import {
  EXAM_TYPES,
  ExaminationModel,
  type ExaminationEntry,
  type ExaminationInput,
  type ExaminationResult,
  type ExaminationResultInput,
  type ExamType,
} from './examinationModel';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function isValidTime(time: string): boolean {
  return TIME_PATTERN.test(time);
}

export class ExaminationController {
  constructor(private readonly model = new ExaminationModel()) {}

  listBySubject(subjectId: number): Promise<ExaminationEntry[]> {
    this.assertId(subjectId, 'subject');
    return this.model.listBySubject(subjectId);
  }

  listByProfile(profileId: number, includeArchived = false): Promise<ExaminationEntry[]> {
    this.assertId(profileId, 'profile');
    return this.model.listByProfile(profileId, includeArchived);
  }

  getById(id: number): Promise<ExaminationEntry | null> {
    this.assertId(id, 'examination');
    return this.model.getById(id);
  }

  create(input: ExaminationInput): Promise<ExaminationEntry> {
    return this.model.create(this.validate(input));
  }

  update(id: number, input: ExaminationInput): Promise<ExaminationEntry> {
    this.assertId(id, 'examination');
    return this.model.update(id, this.validate(input));
  }

  delete(id: number): Promise<void> {
    this.assertId(id, 'examination');
    return this.model.delete(id);
  }

  saveResult(input: ExaminationResultInput): Promise<ExaminationResult> {
    this.assertId(input.examination_id, 'examination');
    if (!Number.isFinite(input.score) || input.score < 0) {
      throw new Error('Score must be zero or greater.');
    }
    if (!Number.isFinite(input.max_score) || input.max_score <= 0) {
      throw new Error('Maximum score must be greater than zero.');
    }
    if (input.score > input.max_score) {
      throw new Error('Score cannot exceed the maximum score.');
    }
    return this.model.saveResult({
      examination_id: input.examination_id,
      score: input.score,
      max_score: input.max_score,
      grade: input.grade?.trim() || null,
      remarks: input.remarks?.trim() || null,
    });
  }

  deleteResult(examinationId: number): Promise<void> {
    this.assertId(examinationId, 'examination');
    return this.model.deleteResult(examinationId);
  }

  private validate(input: ExaminationInput): ExaminationInput {
    this.assertId(input.subject_id, 'subject');

    const title = input.title?.trim();
    if (!title) {
      throw new Error('Examination title is required.');
    }

    if (!DATE_PATTERN.test(input.exam_date)) {
      throw new Error('Examination date must be in YYYY-MM-DD format.');
    }
    if (Number.isNaN(Date.parse(input.exam_date))) {
      throw new Error('Enter a valid examination date.');
    }

    if (input.exam_type !== null && !EXAM_TYPES.includes(input.exam_type)) {
      throw new Error('Examination type must be quiz, midterm, final, project, or other.');
    }

    const start = input.start_time?.trim() || null;
    const end = input.end_time?.trim() || null;
    if (start !== null && !isValidTime(start)) {
      throw new Error('Start time must be in 24-hour HH:MM format, e.g. 08:30.');
    }
    if (end !== null && !isValidTime(end)) {
      throw new Error('End time must be in 24-hour HH:MM format, e.g. 10:00.');
    }
    if (start !== null && end !== null && start >= end) {
      throw new Error('End time must be after the start time.');
    }

    if (input.weight !== null && (!Number.isFinite(input.weight) || input.weight < 0)) {
      throw new Error('Weight must be zero or greater.');
    }

    return {
      subject_id: input.subject_id,
      title,
      exam_type: input.exam_type as ExamType | null,
      description: input.description?.trim() || null,
      exam_date: input.exam_date,
      start_time: start,
      end_time: end,
      location: input.location?.trim() || null,
      weight: input.weight,
    };
  }

  private assertId(id: number, label: string): void {
    if (!Number.isInteger(id) || id < 1) {
      throw new Error(`A valid ${label} ID is required.`);
    }
  }
}
