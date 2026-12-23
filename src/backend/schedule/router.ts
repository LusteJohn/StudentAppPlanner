import { ClassScheduleController } from './classScheduleController';
import type {
  ClassSchedule,
  ClassScheduleEntry,
  ClassScheduleInput,
  ScheduleOverlap,
  TimetableDay,
} from './classScheduleModel';

export class ClassScheduleRouter {
  constructor(private readonly controller = new ClassScheduleController()) {}

  listBySubject(subjectId: number): Promise<ClassSchedule[]> {
    return this.controller.listBySubject(subjectId);
  }

  listByProfile(profileId: number, includeArchived = false): Promise<ClassScheduleEntry[]> {
    return this.controller.listByProfile(profileId, includeArchived);
  }

  getById(id: number): Promise<ClassScheduleEntry | null> {
    return this.controller.getById(id);
  }

  create(input: ClassScheduleInput, options?: { profileId?: number }): Promise<ClassScheduleEntry> {
    return this.controller.create(input, options);
  }

  update(
    id: number,
    input: ClassScheduleInput,
    options?: { profileId?: number }
  ): Promise<ClassScheduleEntry> {
    return this.controller.update(id, input, options);
  }

  delete(id: number): Promise<void> {
    return this.controller.delete(id);
  }

  findOverlaps(
    input: Pick<ClassScheduleInput, 'weekday' | 'start_time' | 'end_time'>,
    options?: { profileId?: number; ignoreId?: number }
  ): Promise<ClassScheduleEntry[]> {
    return this.controller.findOverlaps(input, options);
  }

  listConflicts(profileId: number): Promise<ScheduleOverlap[]> {
    return this.controller.listConflicts(profileId);
  }

  getTimetable(profileId: number, includeArchived = false): Promise<TimetableDay[]> {
    return this.controller.getTimetable(profileId, includeArchived);
  }
}

export const classScheduleRouter = new ClassScheduleRouter();

export { timesOverlap } from './classScheduleModel';
export type {
  ClassSchedule,
  ClassScheduleEntry,
  ClassScheduleInput,
  ScheduleOverlap,
  TimetableDay,
} from './classScheduleModel';
