import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { profileRouter } from '@/backend/profile/router';
import type { StudentProfile } from '@/backend/profile/profileModel';
import { CardShadow, Palette } from '@/constants/theme';
import { useAppearance } from '@/contexts/appearance-context';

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
      <View style={styles.blobTop} pointerEvents="none" />
      <View style={styles.blobMid} pointerEvents="none" />
      <View style={styles.blobBottom} pointerEvents="none" />

      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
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
                style={styles.headerAction}>
                <Text style={styles.headerActionText}>✦</Text>
              </Pressable>
            </Link>
          </View>

          <View style={[styles.hero, CardShadow]}>
            <View style={styles.heroOrb} />
            <View style={styles.heroOrbSmall} />
            <Text style={styles.heroEyebrow}>FOCUS · PLAN · ACHIEVE</Text>
            <Text style={styles.heroTitle}>Your semester,{'\n'}your pace.</Text>
            <Text style={styles.heroDescription}>
              Bring classes, assignments, and study time into one calm space.
            </Text>
            <Link href="/profile" asChild>
              <Pressable accessibilityRole="button" style={styles.heroButton}>
                <Text style={styles.heroButtonText}>
                  {profile ? 'View your profile' : 'Get started'}
                </Text>
                <Text style={styles.heroButtonArrow}>→</Text>
              </Pressable>
            </Link>
            <Text style={styles.heroSparkle}>✦</Text>
          </View>

          <View style={styles.statsRow}>
            <View style={[styles.statCard, CardShadow]}>
              <View style={[styles.statIcon, { backgroundColor: Palette.peachSoft }]}>
                <Text style={styles.statEmoji}>✎</Text>
              </View>
              <Text style={styles.statValue}>{profileCount === null ? '—' : profileCount}</Text>
              <Text style={styles.statLabel}>Student profiles</Text>
            </View>
            <View style={[styles.statCard, CardShadow]}>
              <View style={[styles.statIcon, { backgroundColor: Palette.primaryTint }]}>
                <Text style={[styles.statEmoji, { color: Palette.primary }]}>✦</Text>
              </View>
              <Text style={[styles.statValue, styles.statValueSmall]}>
                {profile ? 'Ready' : 'Start here'}
              </Text>
              <Text style={styles.statLabel}>Your study space</Text>
            </View>
          </View>

          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>Make it yours</Text>
              <Text style={styles.sectionCaption}>Your planner starts with the basics</Text>
            </View>
            <Text style={styles.sectionMark}>✦</Text>
          </View>

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <Link href="/subject" asChild>
            <Pressable
              accessibilityRole="button"
              style={StyleSheet.flatten([styles.actionCard, CardShadow])}>
              <View style={[styles.actionIcon, { backgroundColor: Palette.mintSoft }]}>
                <Text style={[styles.actionEmoji, { color: Palette.mint }]}>▤</Text>
              </View>
              <View style={styles.actionCopy}>
                <Text style={[styles.actionEyebrow, { color: Palette.mint }]}>YOUR SUBJECTS</Text>
                <Text style={styles.actionTitle}>Manage subjects</Text>
                <Text style={styles.actionDescription}>
                  Add subjects, codes, instructors and colors.
                </Text>
              </View>
              <Text style={styles.actionArrow}>↗</Text>
            </Pressable>
          </Link>

          <Link href="/learning-materials" asChild>
            <Pressable
              accessibilityRole="button"
              style={StyleSheet.flatten([styles.actionCard, CardShadow])}>
              <View style={[styles.actionIcon, { backgroundColor: Palette.pinkSoft }]}>
                <Text style={[styles.actionEmoji, { color: Palette.pink }]}>▣</Text>
              </View>
              <View style={styles.actionCopy}>
                <Text style={[styles.actionEyebrow, { color: Palette.pink }]}>
                  LEARNING MATERIALS
                </Text>
                <Text style={styles.actionTitle}>Upload PDFs</Text>
                <Text style={styles.actionDescription}>
                  Add PDFs to a subject for AI review.
                </Text>
              </View>
              <Text style={styles.actionArrow}>↗</Text>
            </Pressable>
          </Link>

          <Link href="/profile" asChild>
            <Pressable
              accessibilityRole="button"
              style={StyleSheet.flatten([styles.actionCard, CardShadow])}>
              <View style={[styles.actionIcon, { backgroundColor: Palette.primaryTint }]}>
                <Text style={[styles.actionEmoji, { color: Palette.primary }]}>◉</Text>
              </View>
              <View style={styles.actionCopy}>
                <Text style={[styles.actionEyebrow, { color: Palette.peach }]}>YOUR DETAILS</Text>
                <Text style={styles.actionTitle}>Student profile</Text>
                <Text style={styles.actionDescription}>
                  Add your school, program, and year level.
                </Text>
              </View>
              <Text style={styles.actionArrow}>↗</Text>
            </Pressable>
          </Link>

          <Link href="/explore" asChild>
            <Pressable
              accessibilityRole="button"
              style={StyleSheet.flatten([styles.actionCard, styles.lavenderCard, CardShadow])}>
              <View style={[styles.actionIcon, styles.surfaceIcon]}>
                <Text style={[styles.actionEmoji, { color: Palette.primaryDeep }]}>▤</Text>
              </View>
              <View style={styles.actionCopy}>
                <Text style={[styles.actionEyebrow, { color: Palette.primaryDeep }]}>
                  GET ORGANIZED
                </Text>
                <Text style={[styles.actionTitle, { color: Palette.primaryDeep }]}>
                  Explore your planner
                </Text>
                <Text style={[styles.actionDescription, { color: '#5B4B8A' }]}>
                  Find tips for building a study routine.
                </Text>
              </View>
              <Text style={[styles.actionArrow, { color: Palette.primaryDeep }]}>↗</Text>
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
    gap: 20,
    maxWidth: 620,
    paddingBottom: 120,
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
  headerActionText: {
    color: Palette.primary,
    fontSize: 21,
  },
  hero: {
    backgroundColor: Palette.primary,
    borderRadius: 28,
    minHeight: 270,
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
    fontSize: 31,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 36,
    marginTop: 13,
  },
  heroDescription: {
    color: '#EFEBFF',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 7,
    maxWidth: 260,
  },
  heroButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: Palette.surface,
    borderRadius: 18,
    flexDirection: 'row',
    gap: 12,
    marginTop: 17,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  heroButtonText: {
    color: Palette.primaryDeep,
    fontSize: 12,
    fontWeight: '800',
  },
  heroButtonArrow: {
    color: Palette.primaryDeep,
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
    backgroundColor: Palette.surface,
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
    color: Palette.peach,
    fontSize: 17,
  },
  statValue: {
    color: Palette.ink,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 10,
  },
  statValueSmall: {
    fontSize: 17,
  },
  statLabel: {
    color: Palette.inkSoft,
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
    color: Palette.ink,
    fontSize: 20,
    fontWeight: '800',
  },
  sectionCaption: {
    color: Palette.muted,
    fontSize: 12,
    marginTop: 3,
  },
  sectionMark: {
    color: Palette.peach,
    fontSize: 21,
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
  actionCard: {
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderRadius: 22,
    flexDirection: 'row',
    gap: 13,
    minHeight: 112,
    padding: 16,
  },
  lavenderCard: {
    backgroundColor: Palette.surfaceLavender,
    marginTop: -8,
  },
  actionIcon: {
    alignItems: 'center',
    borderRadius: 17,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  surfaceIcon: {
    backgroundColor: Palette.surface,
  },
  actionEmoji: {
    fontSize: 19,
  },
  actionCopy: {
    flex: 1,
  },
  actionEyebrow: {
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
