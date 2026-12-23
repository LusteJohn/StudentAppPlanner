import {
  ClassScheduleModel,
  timesOverlap,
  type ClassSchedule,
  type ClassScheduleEntry,
  type ClassScheduleInput,
  type ScheduleOverlap,
  type TimetableDay,
  type Weekday,
} from './classScheduleModel';

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export class ClassScheduleController {
  constructor(private readonly model = new ClassScheduleModel()) {}

  listBySubject(subjectId: number): Promise<ClassSchedule[]> {
    this.assertId(subjectId, 'subject');
    return this.model.listBySubject(subjectId);
  }

  listByProfile(profileId: number, includeArchived = false): Promise<ClassScheduleEntry[]> {
    this.assertId(profileId, 'profile');
    return this.model.listByProfile(profileId, includeArchived);
  }

  getById(id: number): Promise<ClassScheduleEntry | null> {
    this.assertId(id, 'class schedule');
    return this.model.getById(id);
  }

  async create(
    input: ClassScheduleInput,
    options: { profileId?: number } = {}
  ): Promise<ClassScheduleEntry> {
    const valid = this.validate(input);
    await this.assertNoConflict(valid, options.profileId);
    return this.model.create(valid);
  }

  async update(
    id: number,
    input: ClassScheduleInput,
    options: { profileId?: number } = {}
  ): Promise<ClassScheduleEntry> {
    this.assertId(id, 'class schedule');
    const valid = this.validate(input);
    await this.assertNoConflict(valid, options.profileId, id);
    return this.model.update(id, valid);
  }

  delete(id: number): Promise<void> {
    this.assertId(id, 'class schedule');
    return this.model.delete(id);
  }

  findOverlaps(
    input: Pick<ClassScheduleInput, 'weekday' | 'start_time' | 'end_time'>,
    options: { profileId?: number; ignoreId?: number } = {}
  ): Promise<ClassScheduleEntry[]> {
    this.validateTimes(input.start_time, input.end_time);
    return this.model.findOverlaps(input, options);
  }

  /** Likewise of all pairwise overlaps among a profile's timetable. */
  async listConflicts(profileId: number): Promise<ScheduleOverlap[]> {
    this.assertId(profileId, 'profile');
    const entries = await this.model.listByProfile(profileId, false);
    const overlaps: ScheduleOverlap[] = [];

    for (let i = 0; i < entries.length; i += 1) {
      for (let j = i + 1; j < entries.length; j += 1) {
        const a = entries[i];
        const b = entries[j];
        if (
          a.weekday === b.weekday &&
          timesOverlap(a.start_time, a.end_time, b.start_time, b.end_time)
        ) {
          overlaps.push({ schedule: a, conflictsWith: b });
        }
      }
    }

    return overlaps;
  }

  getTimetable(profileId: number, includeArchived = false): Promise<TimetableDay[]> {
    this.assertId(profileId, 'profile');
    return this.model.getTimetable(profileId, includeArchived);
  }

  private async assertNoConflict(
    input: ClassScheduleInput,
    profileId: number | undefined,
    ignoreId?: number
  ): Promise<void> {
    const conflicts = await this.model.findOverlaps(input, { profileId, ignoreId });
    if (conflicts.length > 0) {
      const first = conflicts[0];
      throw new Error(
        `This class overlaps with ${first.subject_name} (${first.start_time}–${first.end_time}).`
      );
    }
  }

  private validate(input: ClassScheduleInput): ClassScheduleInput {
    this.assertId(input.subject_id, 'subject');

    if (!Number.isInteger(input.weekday) || input.weekday < 0 || input.weekday > 6) {
      throw new Error('Weekday must be between 0 (Sunday) and 6 (Saturday).');
    }

    this.validateTimes(input.start_time, input.end_time);

    const location = input.location?.trim();
    return {
      subject_id: input.subject_id,
      weekday: input.weekday as Weekday,
      start_time: input.start_time,
      end_time: input.end_time,
      location: location || null,
    };
  }

  private validateTimes(start: string, end: string): void {
    if (!TIME_PATTERN.test(start) || !TIME_PATTERN.test(end)) {
      throw new Error('Times must be in 24-hour HH:MM format, e.g. 08:30.');
    }
    if (toMinutes(start) >= toMinutes(end)) {
      throw new Error('Class end time must be after the start time.');
    }
  }

  private assertId(id: number, label: string): void {
    if (!Number.isInteger(id) || id < 1) {
      throw new Error(`A valid ${label} ID is required.`);
    }
  }
}
