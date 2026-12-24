import {
  SubjectModel,
  type Subject,
  type SubjectActivity,
  type SubjectActivityCounts,
  type SubjectInput,
  type SubjectListOptions,
} from './subjectModel';

/** Matches #RGB, #RRGGBB, or #RRGGBBAA. */
const HEX_COLOR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

export class SubjectController {
  constructor(private readonly model = new SubjectModel()) {}

  list(options: SubjectListOptions = {}): Promise<Subject[]> {
    return this.model.list(options);
  }

  getById(id: number): Promise<Subject | null> {
    this.assertId(id, 'subject');
    return this.model.getById(id);
  }

  create(input: SubjectInput): Promise<Subject> {
    return this.model.create(this.validate(input));
  }

  update(id: number, input: SubjectInput): Promise<Subject> {
    this.assertId(id, 'subject');
    return this.model.update(id, this.validate(input));
  }

  archive(id: number): Promise<Subject> {
    this.assertId(id, 'subject');
    return this.model.archive(id);
  }

  unarchive(id: number): Promise<Subject> {
    this.assertId(id, 'subject');
    return this.model.unarchive(id);
  }

  delete(id: number): Promise<void> {
    this.assertId(id, 'subject');
    return this.model.delete(id);
  }

  listActivities(subjectId: number): Promise<SubjectActivity[]> {
    this.assertId(subjectId, 'subject');
    return this.model.listActivities(subjectId);
  }

  countActivities(subjectId: number): Promise<SubjectActivityCounts> {
    this.assertId(subjectId, 'subject');
    return this.model.countActivities(subjectId);
  }

  private validate(input: SubjectInput): SubjectInput {
    this.assertId(input.profile_id, 'profile');

    const name = input.name?.trim();
    if (!name) {
      throw new Error('Subject name is required.');
    }

    const color = this.clean(input.color);
    if (color !== null && !HEX_COLOR.test(color)) {
      throw new Error('Subject color must be a valid hex value like #6C4CF1.');
    }

    return {
      profile_id: input.profile_id,
      name,
      code: this.clean(input.code),
      instructor: this.clean(input.instructor),
      semester: this.clean(input.semester),
      academic_year: this.clean(input.academic_year),
      color,
    };
  }

  private assertId(id: number, label: string): void {
    if (!Number.isInteger(id) || id < 1) {
      throw new Error(`A valid ${label} ID is required.`);
    }
  }

  private clean(value: string | null): string | null {
    const cleaned = value?.trim();
    return cleaned || null;
  }
}
