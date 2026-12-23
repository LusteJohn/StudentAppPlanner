import {
  EDUCATION_LEVELS,
  ProfileModel,
  type EducationLevel,
  type StudentProfile,
  type StudentProfileInput,
} from './profileModel';

export class ProfileController {
  constructor(private readonly model = new ProfileModel()) {}

  list(): Promise<StudentProfile[]> {
    return this.model.list();
  }

  getById(id: number): Promise<StudentProfile | null> {
    return this.model.getById(id);
  }

  create(input: StudentProfileInput): Promise<StudentProfile> {
    return this.model.create(this.validate(input));
  }

  update(id: number, input: StudentProfileInput): Promise<StudentProfile> {
    if (!Number.isInteger(id) || id < 1) {
      throw new Error('A valid student profile ID is required.');
    }

    return this.model.update(id, this.validate(input));
  }

  delete(id: number): Promise<void> {
    if (!Number.isInteger(id) || id < 1) {
      throw new Error('A valid student profile ID is required.');
    }

    return this.model.delete(id);
  }

  private validate(input: StudentProfileInput): StudentProfileInput {
    const fullName = input.full_name.trim();
    if (!fullName) {
      throw new Error('Student name is required.');
    }

    if (!EDUCATION_LEVELS.includes(input.education_level)) {
      throw new Error('Choose an education level: elementary, high school, or college.');
    }

    if (input.year_level !== null && (!Number.isInteger(input.year_level) || input.year_level < 1)) {
      throw new Error('Year level must be a positive whole number.');
    }

    const email = this.clean(input.email);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Enter a valid email address.');
    }

    return {
      full_name: fullName,
      email,
      student_number: this.clean(input.student_number),
      education_level: input.education_level as EducationLevel,
      school: this.clean(input.school),
      program: this.clean(input.program),
      year_level: input.year_level,
    };
  }

  private clean(value: string | null): string | null {
    const cleaned = value?.trim();
    return cleaned || null;
  }
}
