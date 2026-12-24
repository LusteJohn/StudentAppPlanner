import { SubjectController } from './subjectController';
import type {
  Subject,
  SubjectActivity,
  SubjectActivityCounts,
  SubjectInput,
  SubjectListOptions,
} from './subjectModel';

export class SubjectRouter {
  constructor(private readonly controller = new SubjectController()) {}

  list(options?: SubjectListOptions): Promise<Subject[]> {
    return this.controller.list(options);
  }

  getById(id: number): Promise<Subject | null> {
    return this.controller.getById(id);
  }

  create(input: SubjectInput): Promise<Subject> {
    return this.controller.create(input);
  }

  update(id: number, input: SubjectInput): Promise<Subject> {
    return this.controller.update(id, input);
  }

  archive(id: number): Promise<Subject> {
    return this.controller.archive(id);
  }

  unarchive(id: number): Promise<Subject> {
    return this.controller.unarchive(id);
  }

  delete(id: number): Promise<void> {
    return this.controller.delete(id);
  }

  listActivities(subjectId: number): Promise<SubjectActivity[]> {
    return this.controller.listActivities(subjectId);
  }

  countActivities(subjectId: number): Promise<SubjectActivityCounts> {
    return this.controller.countActivities(subjectId);
  }
}

export const subjectRouter = new SubjectRouter();
