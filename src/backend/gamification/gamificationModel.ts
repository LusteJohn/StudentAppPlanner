import { initializeDatabase } from '@/database';

export type XpActivity =
  | 'first_quiz'
  | 'score_80'
  | 'perfect_score'
  | 'five_study_sessions'
  | 'boss_challenge'
  | 'achievement';

export const XP_REWARDS: Record<XpActivity, number> = {
  first_quiz: 50,
  score_80: 30,
  perfect_score: 50,
  five_study_sessions: 100,
  boss_challenge: 150,
  achievement: 0,
};

/** Daily earning limit for XP, to prevent farming by repeating quizzes. */
export const DAILY_XP_LIMIT = 300;

export type AchievementCode =
  | 'first_quiz'
  | 'first_perfect'
  | 'five_sessions'
  | 'boss_defeated'
  | 'level_5'
  | 'streak_7';

export type Achievement = {
  id: number;
  code: AchievementCode;
  title: string;
  description: string;
  icon: string | null;
  xp_reward: number;
};

export const ACHIEVEMENT_CATALOG: Omit<Achievement, 'id'>[] = [
  {
    code: 'first_quiz',
    title: 'First Steps',
    description: 'Complete your first quiz.',
    icon: '🎯',
    xp_reward: 50,
  },
  {
    code: 'first_perfect',
    title: 'Perfect Score',
    description: 'Get every question right on a quiz.',
    icon: '💯',
    xp_reward: 50,
  },
  {
    code: 'five_sessions',
    title: 'Study Streak',
    description: 'Complete five study sessions.',
    icon: '📚',
    xp_reward: 100,
  },
  {
    code: 'boss_defeated',
    title: 'Boss Slayer',
    description: 'Complete a Boss Challenge.',
    icon: '🐲',
    xp_reward: 150,
  },
  {
    code: 'level_5',
    title: 'Rising Scholar',
    description: 'Reach level 5.',
    icon: '🌟',
    xp_reward: 0,
  },
  {
    code: 'streak_7',
    title: 'Week Warrior',
    description: 'Learn for 7 days in a row.',
    icon: '🔥',
    xp_reward: 0,
  },
];

/** XP needed to reach a given level (level 1 = 0 XP). */
export function xpForLevel(level: number): number {
  return 100 * (level - 1) * level;
}

/** Level derived from total XP (level 1 with 0 XP). */
export function levelForXp(totalXp: number): number {
  let level = 1;
  while (totalXp >= xpForLevel(level + 1)) {
    level += 1;
  }
  return level;
}

export type GamificationSummary = {
  totalXp: number;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  progress: number;
  currentStreak: number;
  longestStreak: number;
  unlockedAchievements: (Achievement & { unlocked_at: string })[];
  allAchievements: Achievement[];
  todayXp: number;
  dailyLimit: number;
};

export class GamificationModel {
  /** Ensure the achievement catalog exists and return all achievements. */
  async ensureAchievements(): Promise<Achievement[]> {
    const database = await initializeDatabase();
    const rows = await database.getAllAsync<Achievement>(
      'SELECT * FROM achievements ORDER BY id ASC'
    );
    if (rows.length >= ACHIEVEMENT_CATALOG.length) {
      return rows;
    }
    for (const item of ACHIEVEMENT_CATALOG) {
      await database.runAsync(
        `INSERT INTO achievements (code, title, description, icon, xp_reward)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(code) DO NOTHING`,
        item.code,
        item.title,
        item.description,
        item.icon,
        item.xp_reward
      );
    }
    return database.getAllAsync<Achievement>('SELECT * FROM achievements ORDER BY id ASC');
  }

  async getTotalXp(userId: number): Promise<number> {
    const database = await initializeDatabase();
    const row = await database.getFirstAsync<{ total: number | null }>(
      'SELECT SUM(amount) AS total FROM xp_events WHERE user_id = ?',
      userId
    );
    return row?.total ?? 0;
  }

  /** XP earned on a given local date (YYYY-MM-DD). */
  async getXpForDate(userId: number, date: string): Promise<number> {
    const database = await initializeDatabase();
    const row = await database.getFirstAsync<{ total: number | null }>(
      `SELECT SUM(amount) AS total FROM xp_events
       WHERE user_id = ? AND date(created_at) = ?`,
      userId,
      date
    );
    return row?.total ?? 0;
  }

  async hasActivity(userId: number, activity: XpActivity, referenceId?: number): Promise<boolean> {
    const database = await initializeDatabase();
    const row =
      referenceId === undefined
        ? await database.getFirstAsync<{ count: number }>(
            'SELECT COUNT(*) AS count FROM xp_events WHERE user_id = ? AND activity = ?',
            userId,
            activity
          )
        : await database.getFirstAsync<{ count: number }>(
            'SELECT COUNT(*) AS count FROM xp_events WHERE user_id = ? AND activity = ? AND reference_id = ?',
            userId,
            activity,
            referenceId
          );
    return (row?.count ?? 0) > 0;
  }

  async addXp(input: {
    userId: number;
    activity: XpActivity;
    amount: number;
    referenceId?: number | null;
    note?: string | null;
  }): Promise<void> {
    const database = await initializeDatabase();
    await database.runAsync(
      `INSERT INTO xp_events (user_id, activity, amount, reference_id, note)
       VALUES (?, ?, ?, ?, ?)`,
      input.userId,
      input.activity,
      input.amount,
      input.referenceId ?? null,
      input.note ?? null
    );
  }

  async grantAchievement(userId: number, code: AchievementCode): Promise<Achievement | null> {
    const database = await initializeDatabase();
    const achievement = await database.getFirstAsync<Achievement>(
      'SELECT * FROM achievements WHERE code = ?',
      code
    );
    if (!achievement) {
      return null;
    }
    const existing = await database.getFirstAsync<{ id: number }>(
      'SELECT id FROM user_achievements WHERE user_id = ? AND achievement_id = ?',
      userId,
      achievement.id
    );
    if (existing) {
      return null;
    }
    await database.runAsync(
      'INSERT INTO user_achievements (user_id, achievement_id) VALUES (?, ?)',
      userId,
      achievement.id
    );
    return achievement;
  }

  async getUnlockedAchievements(
    userId: number
  ): Promise<(Achievement & { unlocked_at: string })[]> {
    const database = await initializeDatabase();
    return database.getAllAsync<Achievement & { unlocked_at: string }>(
      `SELECT a.*, ua.unlocked_at
       FROM user_achievements ua
       JOIN achievements a ON a.id = ua.achievement_id
       WHERE ua.user_id = ?
       ORDER BY ua.unlocked_at DESC`,
      userId
    );
  }

  async getStreak(userId: number): Promise<{
    currentStreak: number;
    longestStreak: number;
    lastActivityDate: string | null;
  }> {
    const database = await initializeDatabase();
    const row = await database.getFirstAsync<{
      current_streak: number;
      longest_streak: number;
      last_activity_date: string | null;
    }>('SELECT * FROM user_streaks WHERE user_id = ?', userId);
    return {
      currentStreak: row?.current_streak ?? 0,
      longestStreak: row?.longest_streak ?? 0,
      lastActivityDate: row?.last_activity_date ?? null,
    };
  }

  async updateStreak(userId: number, today: string): Promise<{
    currentStreak: number;
    longestStreak: number;
  }> {
    const database = await initializeDatabase();
    const streak = await this.getStreak(userId);

    if (streak.lastActivityDate === today) {
      return { currentStreak: streak.currentStreak, longestStreak: streak.longestStreak };
    }

    const yesterday = new Date(`${today}T00:00:00`);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().slice(0, 10);

    const nextCurrent =
      streak.lastActivityDate === yesterdayStr ? streak.currentStreak + 1 : 1;
    const nextLongest = Math.max(streak.longestStreak, nextCurrent);

    await database.runAsync(
      `INSERT INTO user_streaks (user_id, current_streak, longest_streak, last_activity_date, updated_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(user_id) DO UPDATE SET
         current_streak = excluded.current_streak,
         longest_streak = excluded.longest_streak,
         last_activity_date = excluded.last_activity_date,
         updated_at = CURRENT_TIMESTAMP`,
      userId,
      nextCurrent,
      nextLongest,
      today
    );
    return { currentStreak: nextCurrent, longestStreak: nextLongest };
  }
}
