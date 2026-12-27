import { GamificationController, type AwardResult } from './gamificationController';
import type { GamificationSummary, XpActivity } from './gamificationModel';

export class GamificationRouter {
  constructor(private readonly controller = new GamificationController()) {}

  getSummary(userId: number): Promise<GamificationSummary> {
    return this.controller.getSummary(userId);
  }

  awardXp(
    userId: number,
    activity: XpActivity,
    options?: { referenceId?: number; once?: boolean }
  ): Promise<AwardResult> {
    return this.controller.awardXp(userId, activity, options);
  }

  recordQuizCompletion(input: {
    userId: number;
    quizId: number;
    questionCount: number;
    correctCount: number;
    gameMode?: string;
  }): Promise<AwardResult[]> {
    return this.controller.recordQuizCompletion(input);
  }

  recordStudySession(userId: number): Promise<AwardResult[]> {
    return this.controller.recordStudySession(userId);
  }

  touchActivity(userId: number): Promise<void> {
    return this.controller.touchActivity(userId);
  }
}

export const gamificationRouter = new GamificationRouter();

export { DAILY_XP_LIMIT, XP_REWARDS, levelForXp, xpForLevel } from './gamificationModel';
export type {
  Achievement,
  AchievementCode,
  GamificationSummary,
  XpActivity,
} from './gamificationModel';
export type { AwardResult } from './gamificationController';
