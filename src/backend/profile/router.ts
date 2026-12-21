import { ProfileController } from './profileController';
import type { StudentProfile, StudentProfileInput } from './profileModel';

export class ProfileRouter {
  constructor(private readonly controller = new ProfileController()) {}

  list(): Promise<StudentProfile[]> {
    return this.controller.list();
  }

  getById(id: number): Promise<StudentProfile | null> {
    return this.controller.getById(id);
  }

  create(input: StudentProfileInput): Promise<StudentProfile> {
    return this.controller.create(input);
  }

  update(id: number, input: StudentProfileInput): Promise<StudentProfile> {
    return this.controller.update(id, input);
  }

  delete(id: number): Promise<void> {
    return this.controller.delete(id);
  }
}

export const profileRouter = new ProfileRouter();
