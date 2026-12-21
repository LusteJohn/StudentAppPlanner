import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { profileRouter } from '@/backend/profile/router';
import type { StudentProfile } from '@/backend/profile/profileModel';
import { useAppearance } from '@/contexts/appearance-context';

const COLORS = {
  light: {
    background: '#F6EBDD',
    surface: '#FFFDF9',
    surfaceAlt: '#F8F3ED',
    text: '#242329',
    muted: '#77747B',
    lavender: '#8583DF',
    lavenderSoft: '#EBEAFB',
    orange: '#EF985C',
    orangeSoft: '#FFF0E4',
    dark: '#282A30',
  },
  dark: {
    background: '#18191D',
    surface: '#24252B',
    surfaceAlt: '#2D2E35',
    text: '#F5F1EC',
    muted: '#B1ADB5',
    lavender: '#A5A3FF',
    lavenderSoft: '#34334F',
    orange: '#F0A36D',
    orangeSoft: '#44352D',
    dark: '#111216',
  },
} as const;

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

export default function HomeScreen() {
  const isDark = useColorScheme() === 'dark';
  const colors = COLORS[isDark ? 'dark' : 'light'];
  const appearance = useAppearance();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [profileCount, setProfileCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    profileRouter
      .list()
      .then((profiles) => {
        if (active) {
          setProfile(profiles[0] ?? null);
          setProfileCount(profiles.length);
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(getErrorMessage(loadError));
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const firstName = profile?.full_name.trim().split(/\s+/)[0];

  return (
    <View style={[styles.root, { backgroundColor: appearance.backgroundColor }]}>
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <View style={[styles.avatar, { backgroundColor: colors.lavenderSoft }]}>
              <Text style={[styles.avatarText, { color: colors.lavender }]}>
                {profile ? initials(profile.full_name) : 'SP'}
              </Text>
            </View>
            <View style={styles.headerCopy}>
              <Text style={[styles.eyebrow, { color: colors.muted }]}>STUDY PLANNER</Text>
              <Text style={[styles.greeting, { color: colors.text }]}>
                Hello, {firstName || 'student'}
              </Text>
            </View>
            <Link href="/profile" asChild>
              <Pressable
                accessibilityLabel="Open student profile"
                accessibilityRole="button"
                style={StyleSheet.flatten([
                  styles.headerAction,
                  { backgroundColor: colors.surface },
                ])}>
                <Text style={[styles.headerActionText, { color: appearance.boxTextColor }]}>✦</Text>
              </Pressable>
            </Link>
          </View>

          <View style={[styles.hero, { backgroundColor: colors.lavender }]}>
            <View style={styles.heroOrb} />
            <Text style={styles.heroEyebrow}>A LITTLE PROGRESS, EVERY DAY</Text>
            <Text style={styles.heroTitle}>Your semester,{'\n'}your pace.</Text>
            <Text style={styles.heroDescription}>
              Bring classes, assignments, and study time into one calm space.
            </Text>
            <Link href="/profile" asChild>
              <Pressable
                accessibilityRole="button"
                style={styles.heroButton}>
                <Text style={styles.heroButtonText}>
                  {profile ? 'View your profile' : 'Set up your profile'}
                </Text>
                <Text style={styles.heroButtonArrow}>→</Text>
              </Pressable>
            </Link>
            <Text style={styles.heroSparkle}>✦</Text>
          </View>

          <View style={styles.statsRow}>
            <View style={[styles.statCard, { backgroundColor: colors.surface }]}>
              <View style={[styles.statIcon, { backgroundColor: colors.orangeSoft }]}>
                <Text style={[styles.statEmoji, { color: colors.orange }]}>✎</Text>
              </View>
              <Text style={[styles.statValue, { color: appearance.boxTextColor }]}>
                {profileCount === null ? '—' : profileCount}
              </Text>
              <Text style={[styles.statLabel, { color: appearance.boxTextColor }]}>
                Student profiles
              </Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: colors.surface }]}>
              <View style={[styles.statIcon, { backgroundColor: colors.lavenderSoft }]}>
                <Text style={[styles.statEmoji, { color: colors.lavender }]}>✦</Text>
              </View>
              <Text style={[styles.statValue, { color: appearance.boxTextColor, fontSize: 17 }]}>
                {profile ? 'Ready' : 'Start here'}
              </Text>
              <Text style={[styles.statLabel, { color: appearance.boxTextColor }]}>
                Your study space
              </Text>
            </View>
          </View>

          <View style={styles.sectionHeader}>
            <View>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Make it yours</Text>
              <Text style={[styles.sectionCaption, { color: colors.muted }]}>
                Your planner starts with the basics
              </Text>
            </View>
            <Text style={[styles.sectionMark, { color: colors.orange }]}>✦</Text>
          </View>

          {error && (
            <View style={[styles.errorBox, { backgroundColor: colors.orangeSoft }]}>
              <Text style={[styles.errorText, { color: appearance.boxTextColor }]}>{error}</Text>
            </View>
          )}

          <Link href="/profile" asChild>
            <Pressable
              accessibilityRole="button"
              style={StyleSheet.flatten([styles.actionCard, { backgroundColor: colors.surface }])}>
              <View style={styles.actionIcon}>
                <Text style={styles.actionEmoji}>◉</Text>
              </View>
              <View style={styles.actionCopy}>
                <Text style={[styles.actionEyebrow, { color: appearance.boxTextColor }]}>
                  YOUR DETAILS
                </Text>
                <Text style={[styles.actionTitle, { color: appearance.boxTextColor }]}>
                  Student profile
                </Text>
                <Text style={[styles.actionDescription, { color: appearance.boxTextColor }]}>
                  Add your school, program, and year level.
                </Text>
              </View>
              <Text style={[styles.actionArrow, { color: appearance.boxTextColor }]}>↗</Text>
            </Pressable>
          </Link>

          <Link href="/explore" asChild>
            <Pressable
              accessibilityRole="button"
              style={StyleSheet.flatten([
                styles.actionCard,
                styles.coursesCard,
                { backgroundColor: colors.lavenderSoft },
              ])}>
              <View style={[styles.actionIcon, { backgroundColor: colors.surface }]}>
                <Text style={[styles.actionEmoji, { color: colors.lavender }]}>▤</Text>
              </View>
              <View style={styles.actionCopy}>
                <Text style={[styles.actionEyebrow, { color: appearance.boxTextColor }]}>
                  GET ORGANIZED
                </Text>
                <Text style={[styles.actionTitle, { color: appearance.boxTextColor }]}>
                  Explore your planner
                </Text>
                <Text style={[styles.actionDescription, { color: appearance.boxTextColor }]}>
                  Find tips for building a study routine.
                </Text>
              </View>
              <Text style={[styles.actionArrow, { color: appearance.boxTextColor }]}>↗</Text>
            </Pressable>
          </Link>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  content: {
    alignSelf: 'center',
    gap: 20,
    maxWidth: 620,
    paddingBottom: 110,
    paddingHorizontal: 22,
    paddingTop: 16,
    width: '100%',
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  avatar: {
    alignItems: 'center',
    borderRadius: 23,
    height: 46,
    justifyContent: 'center',
    width: 46,
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '800',
  },
  headerCopy: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  greeting: {
    fontSize: 19,
    fontWeight: '800',
  },
  headerAction: {
    alignItems: 'center',
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  headerActionText: {
    fontSize: 21,
  },
  hero: {
    borderRadius: 28,
    minHeight: 270,
    overflow: 'hidden',
    padding: 23,
  },
  heroOrb: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 100,
    height: 190,
    position: 'absolute',
    right: -54,
    top: -72,
    width: 190,
  },
  heroEyebrow: {
    color: '#EAE9FF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 31,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 36,
    marginTop: 13,
  },
  heroDescription: {
    color: '#F0EFFF',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 7,
    maxWidth: 260,
  },
  heroButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#282A30',
    borderRadius: 18,
    flexDirection: 'row',
    gap: 12,
    marginTop: 17,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
  heroButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  heroButtonArrow: {
    color: '#FFFFFF',
    fontSize: 15,
  },
  heroSparkle: {
    bottom: 23,
    color: '#FFE09C',
    fontSize: 24,
    position: 'absolute',
    right: 24,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  statCard: {
    borderRadius: 21,
    flex: 1,
    minHeight: 128,
    padding: 15,
  },
  statIcon: {
    alignItems: 'center',
    borderRadius: 14,
    height: 29,
    justifyContent: 'center',
    width: 29,
  },
  statEmoji: {
    fontSize: 17,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: 10,
  },
  statLabel: {
    fontSize: 11,
    marginTop: 2,
  },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  sectionCaption: {
    fontSize: 12,
    marginTop: 3,
  },
  sectionMark: {
    fontSize: 21,
  },
  errorBox: {
    borderRadius: 13,
    padding: 12,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 18,
  },
  actionCard: {
    alignItems: 'center',
    borderRadius: 22,
    flexDirection: 'row',
    gap: 13,
    minHeight: 112,
    padding: 16,
  },
  coursesCard: {
    marginTop: -8,
  },
  actionIcon: {
    alignItems: 'center',
    backgroundColor: '#393B42',
    borderRadius: 17,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  actionEmoji: {
    color: '#F0A36D',
    fontSize: 19,
  },
  actionCopy: {
    flex: 1,
  },
  actionEyebrow: {
    color: '#F0A36D',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  actionTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    marginTop: 3,
  },
  actionDescription: {
    color: '#C4C2C8',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
  },
  actionArrow: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
});
