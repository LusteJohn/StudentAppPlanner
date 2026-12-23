import { initializeDatabase } from '@/database';

export const EDUCATION_LEVELS = ['elementary', 'high_school', 'college'] as const;

export type EducationLevel = (typeof EDUCATION_LEVELS)[number];

export type StudentProfile = {
  id: number;
  full_name: string;
  email: string | null;
  student_number: string | null;
  education_level: EducationLevel;
  school: string | null;
  program: string | null;
  year_level: number | null;
  created_at: string;
  updated_at: string;
};

export type StudentProfileInput = {
  full_name: string;
  email: string | null;
  student_number: string | null;
  education_level: EducationLevel;
  school: string | null;
  program: string | null;
  year_level: number | null;
};

export class ProfileModel {
  async list(): Promise<StudentProfile[]> {
    const database = await initializeDatabase();
    return database.getAllAsync<StudentProfile>(
      'SELECT * FROM profiles ORDER BY updated_at DESC, id DESC'
    );
  }

  async getById(id: number): Promise<StudentProfile | null> {
    const database = await initializeDatabase();
    return database.getFirstAsync<StudentProfile>('SELECT * FROM profiles WHERE id = ?', id);
  }

  async create(input: StudentProfileInput): Promise<StudentProfile> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `INSERT INTO profiles
         (full_name, email, student_number, education_level, school, program, year_level)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      input.full_name,
      input.email,
      input.student_number,
      input.education_level,
      input.school,
      input.program,
      input.year_level
    );
    const profile = await this.getById(result.lastInsertRowId);

    if (!profile) {
      throw new Error('The student profile was created but could not be loaded.');
    }

    return profile;
  }

  async update(id: number, input: StudentProfileInput): Promise<StudentProfile> {
    const database = await initializeDatabase();
    const result = await database.runAsync(
      `UPDATE profiles
       SET full_name = ?, email = ?, student_number = ?, education_level = ?, school = ?,
           program = ?, year_level = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      input.full_name,
      input.email,
      input.student_number,
      input.education_level,
      input.school,
      input.program,
      input.year_level,
      id
    );

    if (result.changes === 0) {
      throw new Error('Student profile not found.');
    }

    const profile = await this.getById(id);
    if (!profile) {
      throw new Error('The student profile was updated but could not be loaded.');
    }

    return profile;
  }

  async delete(id: number): Promise<void> {
    const database = await initializeDatabase();
    const result = await database.runAsync('DELETE FROM profiles WHERE id = ?', id);

    if (result.changes === 0) {
      throw new Error('Student profile not found.');
    }
  }
}
