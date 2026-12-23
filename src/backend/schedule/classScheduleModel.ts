import { initializeDatabase } from '@/database';

/** 0 = Sunday … 6 = Saturday (matches JavaScript `Date.getDay()`). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type ClassSchedule = {
  id: number;
  subject_id: number;
  weekday: Weekday;
  start_time: string;
  end_time: string;
  location: string | null;
  created_at: string;
  updated_at: string;
};

/** A schedule row enriched with the subject it belongs to (for calendar views). */
export type ClassScheduleEntry = ClassSchedule & {
  subject_name: string;
  subject_code: string | null;
  subject_color: string | null;
  is_archived: number;
};

export type ClassScheduleInput = {
  subject_id: number;
  weekday: Weekday;
  start_time: string;
  end_time: string;
  location: string | null;
};

export type ScheduleOverlap = {
  schedule: ClassScheduleEntry;
  conflictsWith: ClassScheduleEntry;
};

export type TimetableDay = {
  weekday: Weekday;
  entries: ClassScheduleEntry[];
};

const ENTRY_SELECT = `
  SELECT cs.*, s.name AS subject_name, s.code AS subject_code,
         s.color AS subject_color, s.is_archived AS is_archived
  FROM class_schedules cs
  JOIN subjects s ON s.id = cs.subject_id
`;

/** Converts "HH:MM" into minutes since midnight for overlap math. */
function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** True when two time ranges on the same weekday intersect (end is exclusive). */
export function timesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd);
}

export class ClassScheduleModel {
  async listBySubject(subjectId: number): Promise<ClassSchedule[]> {
    const database = await initializeDatabase();
    return database.getAllAsync<ClassSchedule>(
      'SELECT * FROM class_schedules WHERE subject_id = ? ORDER BY weekday, start_time',
      subjectId
    );
  }

  /** All schedule entries for a profile's subjects, joined with subject info. */
  async listByProfile(profileId: number, includeArchived = false): Promise<ClassScheduleEntry[]> {
    const database = await initializeDatabase();
    const archivedClause = includeArchived ? '' : 'AND s.is_archived = 0';
    return database.getAllAsync<ClassScheduleEntry>(
      `${ENTRY_SELECT}
       WHERE s.profile_id = ? ${archivedClause}
       ORDER BY cs.weekday, cs.start_time`,
      profileId
    );
  }

  async getById(id: number): Promise<ClassScheduleEntry | null> {
    const database = await initializeDatabase();
    return database.getFirstAsync<ClassScheduleEntry>(
      `${ENTRY_SELECT} WHERE cs.id = ?`,
      id
    );
  }

  async create(input: ClassScheduleInput): Promise<ClassScheduleEntry> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `INSERT INTO class_schedules (subject_id, weekday, start_time, end_time, location)
       VALUES (?, ?, ?, ?, ?)`,
      input.subject_id,
      input.weekday,
      input.start_time,
      input.end_time,
      input.location
    );

    const entry = await this.getById(result.lastInsertRowId);
    if (!entry) {
      throw new Error('The class schedule was created but could not be loaded.');
    }
    return entry;
  }

  async update(id: number, input: ClassScheduleInput): Promise<ClassScheduleEntry> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `UPDATE class_schedules
       SET subject_id = ?, weekday = ?, start_time = ?, end_time = ?, location = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      input.subject_id,
      input.weekday,
      input.start_time,
      input.end_time,
      input.location,
      id
    );

    if (result.changes === 0) {
      throw new Error('Class schedule not found.');
    }

    const entry = await this.getById(id);
    if (!entry) {
      throw new Error('The class schedule was updated but could not be loaded.');
    }
    return entry;
  }

  async delete(id: number): Promise<void> {
    const database = await initializeDatabase();
    const result = await database.runAsync('DELETE FROM class_schedules WHERE id = ?', id);

    if (result.changes === 0) {
      throw new Error('Class schedule not found.');
    }
  }

  /**
   * Finds overlapping schedules on the same weekday. When a profile is given,
   * only that profile's subjects are considered. Pass `ignoreId` to exclude a
   * row (e.g. the one being edited) from the comparison.
   */
  async findOverlaps(
    input: Pick<ClassScheduleInput, 'weekday' | 'start_time' | 'end_time'>,
    options: { profileId?: number; ignoreId?: number } = {}
  ): Promise<ClassScheduleEntry[]> {
    const database = await initializeDatabase();
    const params: (string | number)[] = [input.weekday];
    let query = `${ENTRY_SELECT} WHERE cs.weekday = ?`;

    if (options.profileId !== undefined) {
      query += ' AND s.profile_id = ?';
      params.push(options.profileId);
    }
    if (options.ignoreId !== undefined) {
      query += ' AND cs.id != ?';
      params.push(options.ignoreId);
    }

    const sameDay = await database.getAllAsync<ClassScheduleEntry>(query, ...params);
    return sameDay.filter((entry) =>
      timesOverlap(input.start_time, input.end_time, entry.start_time, entry.end_time)
    );
  }

  /** Builds a Monday-first weekly timetable grouped by weekday. */
  async getTimetable(profileId: number, includeArchived = false): Promise<TimetableDay[]> {
    const entries = await this.listByProfile(profileId, includeArchived);
    const order: Weekday[] = [1, 2, 3, 4, 5, 6, 0];
    return order.map((weekday) => ({
      weekday,
      entries: entries.filter((entry) => entry.weekday === weekday),
    }));
  }
}
