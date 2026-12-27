import {
  GamificationModel,
  DAILY_XP_LIMIT,
  XP_REWARDS,
  levelForXp,
  xpForLevel,
  type Achievement,
  type AchievementCode,
  type GamificationSummary,
  type XpActivity,
} from './gamificationModel';

function todayString(): string {
  return new Date().toISOString().slice(0, 10);
}

export type AwardResult = {
  awarded: boolean;
  amount: number;
  reason: string;
  unlocked: Achievement[];
};

export class GamificationController {
  constructor(private readonly model = new GamificationModel()) {}

  async getSummary(userId: number): Promise<GamificationSummary> {
    const all = await this.model.ensureAchievements();
    const unlocked = await this.model.getUnlockedAchievements(userId);
    const totalXp = await this.model.getTotalXp(userId);
    const level = levelForXp(totalXp);
    const xpIntoLevel = totalXp - xpForLevel(level);
    const xpForNextLevel = xpForLevel(level + 1) - xpForLevel(level);
    const streak = await this.model.getStreak(userId);
    const todayXp = await this.model.getXpForDate(userId, todayString());

    return {
      totalXp,
      level,
      xpIntoLevel,
      xpForNextLevel,
      progress: xpForNextLevel > 0 ? xpIntoLevel / xpForNextLevel : 0,
      currentStreak: streak.currentStreak,
      longestStreak: streak.longestStreak,
      unlockedAchievements: unlocked,
      allAchievements: all,
      todayXp,
      dailyLimit: DAILY_XP_LIMIT,
    };
  }

  /**
   * Award XP for an activity, applying controlled rules:
   * - first-attempt rewards only for repeatable activities
   * - daily earning limit
   */
  async awardXp(
    userId: number,
    activity: XpActivity,
    options: { referenceId?: number; once?: boolean } = {}
  ): Promise<AwardResult> {
    // First-attempt rule: for once-only activities, skip if already awarded.
    if (options.once && (await this.model.hasActivity(userId, activity))) {
      return { awarded: false, amount: 0, reason: 'Already awarded.', unlocked: [] };
    }

    const baseAmount = XP_REWARDS[activity] ?? 0;
    if (baseAmount <= 0) {
      return { awarded: false, amount: 0, reason: 'No reward.', unlocked: [] };
    }

    const todayXp = await this.model.getXpForDate(userId, todayString());
    const room = DAILY_XP_LIMIT - todayXp;
    if (room <= 0) {
      return { awarded: false, amount: 0, reason: 'Daily XP limit reached.', unlocked: [] };
    }
    const amount = Math.min(baseAmount, room);

    await this.model.addXp({
      userId,
      activity,
      amount,
      referenceId: options.referenceId ?? null,
    });
    await this.model.updateStreak(userId, todayString());

    return { awarded: true, amount, reason: 'XP awarded.', unlocked: [] };
  }

  /** Evaluate quiz completion: XP for first quiz, 80%+, and perfect score. */
  async recordQuizCompletion(input: {
    userId: number;
    quizId: number;
    questionCount: number;
    correctCount: number;
    gameMode?: string;
  }): Promise<AwardResult[]> {
    const results: AwardResult[] = [];
    const { userId, quizId, questionCount, correctCount } = input;
    if (questionCount <= 0) return results;

    const percent = correctCount / questionCount;

    // First quiz completion ever.
    results.push(await this.awardXp(userId, 'first_quiz', { once: true }));

    // At least 80% — only award once per quiz.
    if (percent >= 0.8) {
      const already = await this.model.hasActivity(userId, 'score_80', quizId);
      if (!already) {
        results.push(await this.awardXp(userId, 'score_80', { referenceId: quizId }));
      }
    }

    // Perfect score — only once per quiz.
    if (percent === 1) {
      const already = await this.model.hasActivity(userId, 'perfect_score', quizId);
      if (!already) {
        results.push(await this.awardXp(userId, 'perfect_score', { referenceId: quizId }));
      }
      const unlocked = await this.unlockAchievement(userId, 'first_perfect');
      if (unlocked) results.push(unlocked);
    }

    // Boss challenge completion.
    if (input.gameMode === 'boss_challenge') {
      results.push(await this.awardXp(userId, 'boss_challenge', { once: true }));
      const boss = await this.unlockAchievement(userId, 'boss_defeated');
      if (boss) results.push(boss);
    }

    // First quiz achievement.
    const first = await this.unlockAchievement(userId, 'first_quiz');
    if (first) results.push(first);

    // Level-based achievement.
    const summary = await this.getSummary(userId);
    if (summary.level >= 5) {
      const levelAch = await this.unlockAchievement(userId, 'level_5');
      if (levelAch) results.push(levelAch);
    }
    if (summary.currentStreak >= 7) {
      const streakAch = await this.unlockAchievement(userId, 'streak_7');
      if (streakAch) results.push(streakAch);
    }

    return results;
  }

  async recordStudySession(userId: number): Promise<AwardResult[]> {
    const results: AwardResult[] = [];
    // Five study sessions milestone — awarded once.
    const count = await this.countStudySessions(userId);
    if (count >= 5) {
      results.push(await this.awardXp(userId, 'five_study_sessions', { once: true }));
      const ach = await this.unlockAchievement(userId, 'five_sessions');
      if (ach) results.push(ach);
    }
    await this.model.updateStreak(userId, todayString());
    return results;
  }

  /** XP record for a level-up / streak touch (no reward), used to keep streak alive. */
  async touchActivity(userId: number): Promise<void> {
    await this.model.updateStreak(userId, todayString());
  }

  private async countStudySessions(userId: number): Promise<number> {
    const { initializeDatabase } = await import('@/database');
    const database = await initializeDatabase();
    const row = await database.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) AS count FROM study_sessions WHERE user_id = ?',
      userId
    );
    return row?.count ?? 0;
  }

  private async unlockAchievement(
    userId: number,
    code: AchievementCode
  ): Promise<AwardResult | null> {
    const achievement = await this.model.grantAchievement(userId, code);
    if (!achievement) return null;
    if (achievement.xp_reward > 0) {
      await this.model.addXp({
        userId,
        activity: 'achievement',
        amount: achievement.xp_reward,
        note: achievement.title,
      });
    }
    return {
      awarded: true,
      amount: achievement.xp_reward,
      reason: `Achievement unlocked: ${achievement.title}`,
      unlocked: [achievement],
    };
  }
}
