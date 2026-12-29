import Ionicons from '@expo/vector-icons/Ionicons';
import { Link } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { examinationRouter } from '@/backend/examination/router';
import { gamificationRouter } from '@/backend/gamification/router';
import type { GamificationSummary } from '@/backend/gamification/gamificationModel';
import { listQuizzesByUser } from '@/backend/learningMaterial/quizPersistence';
import { profileRouter } from '@/backend/profile/router';
import type { StudentProfile } from '@/backend/profile/profileModel';
import { classScheduleRouter } from '@/backend/schedule/router';
import { subjectRouter } from '@/backend/subject/router';
import { CardShadow, Palette } from '@/constants/theme';
import { useAppearance } from '@/contexts/appearance-context';
import { initializeDatabase } from '@/database';

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type CalendarEntry = {
  id: string;
  kind: 'exam' | 'class' | 'assignment';
  title: string;
  dateLabel: string;
  timeLabel: string | null;
  detail: string | null;
  sortKey: string;
  color: string;
  icon: 'clipboard' | 'time' | 'checkmark-done';
};

function formatDateLabel(date: Date): string {
  return `${WEEKDAY_LABELS[date.getDay()]}, ${date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
  })}`;
}

function daysUntilLabel(target: Date): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const targetDay = new Date(target);
  targetDay.setHours(0, 0, 0, 0);
  const diff = Math.round((targetDay.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
  if (diff < 0) return 'Past';
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return `In ${diff} days`;
}

/** Load upcoming exams, class schedules (recurring) and assignment due dates. */
async function loadCalendarEntries(profileId: number): Promise<CalendarEntry[]> {
  const entries: CalendarEntry[] = [];
  const now = new Date();

  const [exams, schedules] = await Promise.all([
    examinationRouter.listByProfile(profileId).catch(() => []),
    classScheduleRouter.listByProfile(profileId).catch(() => []),
  ]);

  for (const exam of exams) {
    const date = new Date(`${exam.exam_date}T${exam.start_time ?? '00:00'}`);
    if (Number.isNaN(date.getTime()) || date < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
      continue;
    }
    entries.push({
      id: `exam-${exam.id}`,
      kind: 'exam',
      title: exam.title,
      dateLabel: formatDateLabel(date),
      timeLabel: exam.start_time ?? null,
      detail: `${exam.subject_name}${exam.location ? ` · ${exam.location}` : ''}`,
      sortKey: `${exam.exam_date}T${exam.start_time ?? '00:00'}`,
      color: Palette.primary,
      icon: 'clipboard',
    });
  }

  // Class schedules are weekly — materialise the next occurrence for each.
  for (const schedule of schedules) {
    const delta = (schedule.weekday - now.getDay() + 7) % 7;
    const next = new Date(now);
    next.setDate(now.getDate() + delta);
    entries.push({
      id: `class-${schedule.id}`,
      kind: 'class',
      title: schedule.subject_name,
      dateLabel: formatDateLabel(next),
      timeLabel: `${schedule.start_time}–${schedule.end_time}`,
      detail: `Class${schedule.location ? ` · ${schedule.location}` : ''}`,
      sortKey: `${next.toISOString().slice(0, 10)}T${schedule.start_time}`,
      color: Palette.mint,
      icon: 'time',
    });
  }

  // Assignments — upcoming due dates from the database.
  try {
    const database = await initializeDatabase();
    const assignments = await database.getAllAsync<{
      id: number;
      title: string;
      due_at: string | null;
      subject_name: string | null;
    }>(
      `SELECT a.id, a.title, a.due_at, s.name AS subject_name
       FROM assignments a
       LEFT JOIN subjects s ON s.id = a.subject_id
       WHERE s.profile_id = ? AND a.status != 'completed' AND a.due_at IS NOT NULL
       ORDER BY a.due_at ASC`,
      profileId
    );
    for (const assignment of assignments) {
      const date = new Date(assignment.due_at as string);
      if (Number.isNaN(date.getTime())) continue;
      if (date < new Date(now.getFullYear(), now.getMonth(), now.getDate())) continue;
      entries.push({
        id: `assignment-${assignment.id}`,
        kind: 'assignment',
        title: assignment.title,
        dateLabel: formatDateLabel(date),
        timeLabel: null,
        detail: `Assignment${assignment.subject_name ? ` · ${assignment.subject_name}` : ''}`,
        sortKey: `${assignment.due_at}`,
        color: Palette.peach,
        icon: 'checkmark-done',
      });
    }
  } catch {
    // Assignments are best-effort.
  }

  return entries.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load your profile details.';
}

type QuickAction = {
  href: '/subject' | '/learning-materials' | '/profile';
  icon: 'albums' | 'document-text' | 'person-circle';
  title: string;
  caption: string;
  tint: string;
  color: string;
};

const QUICK_ACTIONS: QuickAction[] = [
  {
    href: '/subject',
    icon: 'albums',
    title: 'Subjects',
    caption: 'Manage classes',
    tint: Palette.mintSoft,
    color: Palette.mint,
  },
  {
    href: '/learning-materials',
    icon: 'document-text',
    title: 'Materials',
    caption: 'PDFs & quizzes',
    tint: Palette.pinkSoft,
    color: Palette.pink,
  },
  {
    href: '/profile',
    icon: 'person-circle',
    title: 'Profile',
    caption: 'Your details',
    tint: Palette.primaryTint,
    color: Palette.primary,
  },
];

export default function HomeScreen() {
  const appearance = useAppearance();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [profileCount, setProfileCount] = useState<number | null>(null);
  const [subjectCount, setSubjectCount] = useState<number | null>(null);
  const [quizCount, setQuizCount] = useState<number | null>(null);
  const [summary, setSummary] = useState<GamificationSummary | null>(null);
  const [calendarEntries, setCalendarEntries] = useState<CalendarEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (userId: number) => {
    try {
      const [subjects, quizzes, gam, calendar] = await Promise.all([
        subjectRouter.list({ profileId: userId, includeArchived: false }),
        listQuizzesByUser(userId),
        gamificationRouter.getSummary(userId).catch(() => null),
        loadCalendarEntries(userId).catch(() => []),
      ]);
      setSubjectCount(subjects.length);
      setQuizCount(quizzes.length);
      setSummary(gam);
      setCalendarEntries(calendar);
    } catch {
      // Dashboard stats are best-effort.
    }
  }, []);

  useEffect(() => {
    let active = true;
    profileRouter
      .list()
      .then((profiles) => {
        if (!active) return;
        setProfile(profiles[0] ?? null);
        setProfileCount(profiles.length);
        if (profiles[0]) {
          void loadDashboard(profiles[0].id);
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loadDashboard]);

  const firstName = profile?.full_name.trim().split(/\s+/)[0];
  const level = summary?.level ?? 1;
  const totalXp = summary?.totalXp ?? 0;
  const streak = summary?.currentStreak ?? 0;
  const progressPct = Math.round((summary?.progress ?? 0) * 100);

  return (
    <View style={[styles.root, { backgroundColor: appearance.backgroundColor }]}>
      <View style={styles.blobTop} pointerEvents="none" />
      <View style={styles.blobMid} pointerEvents="none" />
      <View style={styles.blobBottom} pointerEvents="none" />

      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {profile ? initials(profile.full_name) : 'SP'}
              </Text>
            </View>
            <View style={styles.headerCopy}>
              <Text style={styles.eyebrow}>STUDY PLANNER</Text>
              <Text style={styles.greeting}>Hello, {firstName || 'student'}</Text>
            </View>
            <Link href="/profile" asChild>
              <Pressable
                accessibilityLabel="Open student profile"
                accessibilityRole="button"
                style={({ pressed }) => [styles.headerAction, pressed && styles.pressed]}>
                <Ionicons name="person-circle" size={24} color={Palette.primary} />
              </Pressable>
            </Link>
          </View>

          {/* Hero / Continue card */}
          <View style={[styles.hero, CardShadow]}>
            <View style={styles.heroOrb} />
            <View style={styles.heroOrbSmall} />
            <Text style={styles.heroEyebrow}>FOCUS · PLAN · ACHIEVE</Text>
            <Text style={styles.heroTitle}>
              {quizCount && quizCount > 0
                ? `${quizCount} ${quizCount === 1 ? 'quiz' : 'quizzes'} ready`
                : 'Start your study streak'}
            </Text>
            <Text style={styles.heroDescription}>
              {quizCount && quizCount > 0
                ? 'Jump back into a quiz and keep your streak alive.'
                : 'Upload a PDF and let AI generate your first quiz.'}
            </Text>

            <View style={styles.heroProgressTrack}>
              <View style={[styles.heroProgressFill, { width: `${Math.min(progressPct, 100)}%` }]} />
            </View>
            <View style={styles.heroProgressRow}>
              <Text style={styles.heroProgressText}>Level {level}</Text>
              <Text style={styles.heroProgressText}>{totalXp} XP</Text>
            </View>

            <Link href={quizCount && quizCount > 0 ? '/learning-materials' : '/subject'} asChild>
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.heroButton, pressed && styles.pressed]}>
                <Text style={styles.heroButtonText}>
                  {quizCount && quizCount > 0 ? 'Continue studying' : 'Get started'}
                </Text>
                <Ionicons name="arrow-forward" size={16} color={Palette.primaryDeep} />
              </Pressable>
            </Link>
          </View>

          {/* Live stats */}
          <View style={styles.statsRow}>
            <StatTile
              color={Palette.primary}
              icon="albums"
              label="Subjects"
              value={subjectCount === null ? '—' : String(subjectCount)}
            />
            <StatTile
              color={Palette.pink}
              icon="trophy"
              label="Quizzes"
              value={quizCount === null ? '—' : String(quizCount)}
            />
            <StatTile
              color={Palette.peach}
              icon="flame"
              label="Streak"
              value={String(streak)}
            />
          </View>

          {loading && (
            <View style={styles.loading}>
              <ActivityIndicator color={Palette.primary} />
              <Text style={styles.loadingText}>Loading your space…</Text>
            </View>
          )}

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {/* Quick actions */}
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>Quick actions</Text>
              <Text style={styles.sectionCaption}>Everything you need, one tap away</Text>
            </View>
          </View>

          <View style={styles.quickGrid}>
            {QUICK_ACTIONS.map((action) => (
              <Link key={action.href} href={action.href} asChild>
                <Pressable
                  accessibilityRole="button"
                  style={StyleSheet.flatten([styles.quickTile, CardShadow])}>
                  <View style={[styles.quickIcon, { backgroundColor: action.tint }]}>
                    <Ionicons name={action.icon} size={22} color={action.color} />
                  </View>
                  <Text style={styles.quickTitle}>{action.title}</Text>
                  <Text style={styles.quickCaption}>{action.caption}</Text>
                </Pressable>
              </Link>
            ))}
          </View>

          {/* Calendar — upcoming exams, classes and assignments */}
          <View style={styles.calendarHeader}>
            <View>
              <Text style={styles.sectionTitle}>Upcoming</Text>
              <Text style={styles.sectionCaption}>Exams, classes & assignments</Text>
            </View>
            <View style={styles.calendarIcon}>
              <Ionicons name="calendar" size={18} color={Palette.primary} />
            </View>
          </View>

          {calendarEntries.length === 0 ? (
            <View style={styles.calendarEmpty}>
              <Ionicons name="calendar-outline" size={22} color={Palette.muted} />
              <Text style={styles.calendarEmptyText}>
                Nothing scheduled yet. Add exams, classes, or assignments in Subjects.
              </Text>
            </View>
          ) : (
            <View style={styles.calendarCard}>
              {calendarEntries.slice(0, 6).map((entry, index) => {
                const date = new Date(entry.sortKey);
                return (
                  <View key={entry.id}>
                    {index > 0 && <View style={styles.calendarDivider} />}
                    <View style={styles.calendarRow}>
                      <View style={[styles.calendarDot, { backgroundColor: entry.color }]}>
                        <Ionicons name={entry.icon} size={14} color="#FFFFFF" />
                      </View>
                      <View style={styles.calendarContent}>
                        <Text style={styles.calendarTitle} numberOfLines={1}>
                          {entry.title}
                        </Text>
                        <Text style={styles.calendarMeta} numberOfLines={1}>
                          {entry.detail}
                        </Text>
                      </View>
                      <View style={styles.calendarRight}>
                        <Text style={styles.calendarDate}>{entry.dateLabel}</Text>
                        {entry.timeLabel ? (
                          <Text style={styles.calendarTime}>{entry.timeLabel}</Text>
                        ) : (
                          <Text style={styles.calendarTime}>
                            {entry.kind === 'assignment'
                              ? daysUntilLabel(date)
                              : entry.timeLabel}
                          </Text>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })}
              {calendarEntries.length > 6 && (
                <Text style={styles.calendarMore}>
                  +{calendarEntries.length - 6} more on your calendar
                </Text>
              )}
            </View>
          )}

          {/* Big action banner */}
          <Link href="/learning-materials" asChild>
            <Pressable
              accessibilityRole="button"
              style={StyleSheet.flatten([styles.banner, CardShadow])}>
              <View style={styles.bannerOrb} />
              <Text style={styles.bannerEyebrow}>AI QUIZ GENERATOR</Text>
              <Text style={styles.bannerTitle}>Turn any PDF into a quiz</Text>
              <View style={styles.bannerButton}>
                <Text style={styles.bannerButtonText}>Upload now</Text>
                <Ionicons name="arrow-forward" size={14} color={Palette.primaryDeep} />
              </View>
            </Pressable>
          </Link>

          {/* Achievements strip */}
          {summary && summary.unlockedAchievements.length > 0 && (
            <View style={styles.achievementCard}>
              <Text style={styles.sectionTitle}>Achievements</Text>
              <View style={styles.achievementRow}>
                {summary.unlockedAchievements.slice(0, 6).map((achievement) => (
                  <View key={achievement.code} style={styles.achievementChip}>
                    <Ionicons name="medal" size={20} color={Palette.primary} />
                    <Text style={styles.achievementTitle} numberOfLines={1}>
                      {achievement.title}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {profileCount !== null && profileCount === 0 && (
            <Link href="/profile" asChild>
              <Pressable
                accessibilityRole="button"
                style={StyleSheet.flatten([styles.actionCard, CardShadow])}>
                <View style={[styles.actionIcon, { backgroundColor: Palette.primaryTint }]}>
                  <Ionicons name="person-circle" size={19} color={Palette.primary} />
                </View>
                <View style={styles.actionCopy}>
                  <Text style={styles.actionEyebrow}>YOUR DETAILS</Text>
                  <Text style={styles.actionTitle}>Create your student profile</Text>
                  <Text style={styles.actionDescription}>
                    Add your school, program, and year level to get started.
                  </Text>
                </View>
                <Text style={styles.actionArrow}>↗</Text>
              </Pressable>
            </Link>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function StatTile({
  icon,
  value,
  label,
  color,
}: {
  icon: 'albums' | 'trophy' | 'flame';
  value: string;
  label: string;
  color: string;
}) {
  return (
    <View style={[styles.statTile, CardShadow]}>
      <View style={[styles.statIconBox, { backgroundColor: `${color}22` }]}>
        <Ionicons name={icon} size={17} color={color} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
  },
  blobTop: {
    position: 'absolute',
    top: -120,
    right: -90,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: '#E7DFFF',
    opacity: 0.7,
  },
  blobMid: {
    position: 'absolute',
    top: 260,
    left: -110,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: '#FCE0EF',
    opacity: 0.6,
  },
  blobBottom: {
    position: 'absolute',
    bottom: -80,
    right: -70,
    width: 230,
    height: 230,
    borderRadius: 115,
    backgroundColor: '#FFF0E0',
    opacity: 0.7,
  },
  safeArea: {
    flex: 1,
  },
  content: {
    alignSelf: 'center',
    gap: 18,
    maxWidth: 620,
    paddingBottom: 120,
    paddingHorizontal: 22,
    paddingTop: 16,
    width: '100%',
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.98 }],
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  avatar: {
    alignItems: 'center',
    backgroundColor: Palette.primaryTint,
    borderRadius: 23,
    height: 46,
    justifyContent: 'center',
    width: 46,
  },
  avatarText: {
    color: Palette.primary,
    fontSize: 14,
    fontWeight: '800',
  },
  headerCopy: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    color: Palette.muted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  greeting: {
    color: Palette.ink,
    fontSize: 19,
    fontWeight: '800',
  },
  headerAction: {
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    width: 44,
    ...CardShadow,
  },
  hero: {
    backgroundColor: Palette.primary,
    borderRadius: 28,
    minHeight: 260,
    overflow: 'hidden',
    padding: 23,
  },
  heroOrb: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 110,
    height: 210,
    position: 'absolute',
    right: -60,
    top: -80,
    width: 210,
  },
  heroOrbSmall: {
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderRadius: 60,
    bottom: -40,
    height: 120,
    left: -30,
    position: 'absolute',
    width: 120,
  },
  heroEyebrow: {
    color: '#E6E0FF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 33,
    marginTop: 12,
  },
  heroDescription: {
    color: '#EFEBFF',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 7,
    maxWidth: 280,
  },
  heroProgressTrack: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: 6,
    height: 8,
    marginTop: 16,
    overflow: 'hidden',
  },
  heroProgressFill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    height: 8,
  },
  heroProgressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  heroProgressText: {
    color: '#E6E0FF',
    fontSize: 11,
    fontWeight: '800',
  },
  heroButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: Palette.surface,
    borderRadius: 18,
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  heroButtonText: {
    color: Palette.primaryDeep,
    fontSize: 12,
    fontWeight: '800',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  statTile: {
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderRadius: 20,
    flex: 1,
    paddingVertical: 14,
  },
  statIconBox: {
    alignItems: 'center',
    borderRadius: 14,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  statValue: {
    color: Palette.ink,
    fontSize: 20,
    fontWeight: '900',
    marginTop: 8,
  },
  statLabel: {
    color: Palette.muted,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
  },
  loading: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  loadingText: {
    color: Palette.muted,
    fontSize: 12,
  },
  errorBox: {
    backgroundColor: Palette.peachSoft,
    borderRadius: 13,
    padding: 12,
  },
  errorText: {
    color: Palette.ink,
    fontSize: 12,
    lineHeight: 18,
  },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: {
    color: Palette.ink,
    fontSize: 19,
    fontWeight: '800',
  },
  sectionCaption: {
    color: Palette.muted,
    fontSize: 12,
    marginTop: 3,
  },
  quickGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  quickTile: {
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderRadius: 20,
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 16,
  },
  quickIcon: {
    alignItems: 'center',
    borderRadius: 16,
    height: 46,
    justifyContent: 'center',
    width: 46,
  },
  quickTitle: {
    color: Palette.ink,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 8,
  },
  quickCaption: {
    color: Palette.muted,
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
  },
  calendarHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  calendarIcon: {
    alignItems: 'center',
    backgroundColor: Palette.primaryTint,
    borderRadius: 14,
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  calendarEmpty: {
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderRadius: 20,
    flexDirection: 'row',
    gap: 10,
    padding: 16,
  },
  calendarEmptyText: {
    color: Palette.muted,
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  calendarCard: {
    backgroundColor: Palette.surface,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    ...CardShadow,
  },
  calendarDivider: {
    backgroundColor: Palette.border,
    height: StyleSheet.hairlineWidth,
  },
  calendarRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 11,
  },
  calendarDot: {
    alignItems: 'center',
    borderRadius: 13,
    height: 30,
    justifyContent: 'center',
    width: 30,
  },
  calendarContent: {
    flex: 1,
  },
  calendarTitle: {
    color: Palette.ink,
    fontSize: 13,
    fontWeight: '800',
  },
  calendarMeta: {
    color: Palette.muted,
    fontSize: 11,
    marginTop: 2,
  },
  calendarRight: {
    alignItems: 'flex-end',
  },
  calendarDate: {
    color: Palette.ink,
    fontSize: 11,
    fontWeight: '800',
  },
  calendarTime: {
    color: Palette.muted,
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },
  calendarMore: {
    color: Palette.muted,
    fontSize: 11,
    fontWeight: '700',
    paddingBottom: 10,
    paddingTop: 4,
    textAlign: 'center',
  },
  banner: {
    backgroundColor: Palette.primaryDeep,
    borderRadius: 24,
    overflow: 'hidden',
    padding: 20,
  },
  bannerOrb: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 80,
    height: 160,
    position: 'absolute',
    right: -40,
    top: -50,
    width: 160,
  },
  bannerEyebrow: {
    color: '#CFC5FF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  bannerTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 8,
  },
  bannerButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  bannerButtonText: {
    color: Palette.primaryDeep,
    fontSize: 12,
    fontWeight: '800',
  },
  achievementCard: {
    backgroundColor: Palette.surface,
    borderRadius: 20,
    padding: 16,
    ...CardShadow,
  },
  achievementRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
  },
  achievementChip: {
    alignItems: 'center',
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 10,
    width: 82,
  },
  achievementTitle: {
    color: Palette.ink,
    fontSize: 9,
    fontWeight: '800',
    marginTop: 4,
    textAlign: 'center',
  },
  actionCard: {
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderRadius: 22,
    flexDirection: 'row',
    gap: 13,
    padding: 16,
  },
  actionIcon: {
    alignItems: 'center',
    borderRadius: 17,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  actionCopy: {
    flex: 1,
  },
  actionEyebrow: {
    color: Palette.muted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  actionTitle: {
    color: Palette.ink,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 3,
  },
  actionDescription: {
    color: Palette.inkSoft,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
  },
  actionArrow: {
    color: Palette.ink,
    fontSize: 18,
    fontWeight: '600',
  },
});
