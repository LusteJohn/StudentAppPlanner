import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { gamificationRouter } from '@/backend/gamification/router';
import type { GamificationSummary } from '@/backend/gamification/gamificationModel';
import { profileRouter } from '@/backend/profile/router';
import type {
  EducationLevel,
  StudentProfile,
  StudentProfileInput,
} from '@/backend/profile/profileModel';
import { CardShadow, Palette } from '@/constants/theme';
import { useAppearance } from '@/contexts/appearance-context';

type ProfileForm = {
  full_name: string;
  email: string;
  student_number: string;
  education_level: EducationLevel;
  school: string;
  program: string;
  year_level: string;
};

const EMPTY_FORM: ProfileForm = {
  full_name: '',
  email: '',
  student_number: '',
  education_level: 'college',
  school: '',
  program: '',
  year_level: '',
};

const EDUCATION_OPTIONS: { value: EducationLevel; label: string }[] = [
  { value: 'elementary', label: 'Elementary' },
  { value: 'high_school', label: 'High school' },
  { value: 'college', label: 'College' },
];

function educationLabel(level: EducationLevel): string {
  return EDUCATION_OPTIONS.find((option) => option.value === level)?.label ?? 'College';
}

function yearLevelLabel(level: EducationLevel): string {
  if (level === 'college') return 'Year level';
  return 'Grade level';
}

function yearLevelPlaceholder(level: EducationLevel): string {
  if (level === 'college') return 'e.g. 1';
  return 'e.g. 6';
}

const PASTEL = {
  background: Palette.backgroundTop,
  surface: Palette.surface,
  surfaceAlt: Palette.surfaceMuted,
  text: Palette.ink,
  muted: Palette.muted,
  border: Palette.border,
  lavender: Palette.primary,
  lavenderSoft: Palette.primaryTint,
  orange: Palette.peach,
  orangeSoft: Palette.peachSoft,
  dark: Palette.primaryDeep,
  danger: '#D9557A',
  dangerSoft: '#FCE4EC',
} as const;

const COLORS = {
  light: PASTEL,
  dark: PASTEL,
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
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  autoCapitalize = 'words',
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: TextInputProps['keyboardType'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
}) {
  const isDark = useColorScheme() === 'dark';
  const colors = COLORS[isDark ? 'dark' : 'light'];
  const appearance = useAppearance();

  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.muted }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize={autoCapitalize}
        keyboardType={keyboardType}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={[
          styles.input,
          {
            backgroundColor: colors.surfaceAlt,
            borderColor: colors.border,
          color: appearance.boxTextColor,
          },
        ]}
        value={value}
      />
    </View>
  );
}

export default function ProfileScreen() {
  const isDark = useColorScheme() === 'dark';
  const colors = COLORS[isDark ? 'dark' : 'light'];
  const appearance = useAppearance();
  const [profiles, setProfiles] = useState<StudentProfile[]>([]);
  const [form, setForm] = useState<ProfileForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<GamificationSummary | null>(null);

  const loadProfiles = useCallback(async () => {
    setError(null);
    try {
      setProfiles(await profileRouter.list());
    } catch (loadError: unknown) {
      setError(getErrorMessage(loadError));
    }
  }, []);

  const loadSummary = useCallback(async (userId: number) => {
    try {
      setSummary(await gamificationRouter.getSummary(userId));
    } catch {
      // Gamification is best-effort.
    }
  }, []);

  useEffect(() => {
    let active = true;
    profileRouter
      .list()
      .then((loadedProfiles) => {
        if (active) {
          setProfiles(loadedProfiles);
          const first = loadedProfiles[0];
          if (first) {
            void loadSummary(first.id);
          }
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(getErrorMessage(loadError));
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [loadSummary]);

  const openNewProfile = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setShowForm(true);
    setError(null);
  };

  const openEditProfile = (profile: StudentProfile) => {
    setForm({
      full_name: profile.full_name,
      email: profile.email ?? '',
      student_number: profile.student_number ?? '',
      education_level: profile.education_level ?? 'college',
      school: profile.school ?? '',
      program: profile.program ?? '',
      year_level: profile.year_level?.toString() ?? '',
    });
    setEditingId(profile.id);
    setShowForm(true);
    setError(null);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const saveProfile = async () => {
    const yearLevel = form.year_level.trim();
    const input: StudentProfileInput = {
      full_name: form.full_name,
      email: form.email,
      student_number: form.student_number,
      education_level: form.education_level,
      school: form.school,
      program: form.education_level === 'college' ? form.program : '',
      year_level: yearLevel ? Number(yearLevel) : null,
    };

    setBusy(true);
    setError(null);
    try {
      if (editingId === null) {
        await profileRouter.create(input);
      } else {
        await profileRouter.update(editingId, input);
      }
      closeForm();
      await loadProfiles();
    } catch (saveError: unknown) {
      setError(getErrorMessage(saveError));
    } finally {
      setBusy(false);
    }
  };

  const deleteProfile = async (id: number) => {
    setBusy(true);
    setError(null);
    try {
      await profileRouter.delete(id);
      setPendingDeleteId(null);
      await loadProfiles();
    } catch (deleteError: unknown) {
      setError(getErrorMessage(deleteError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: appearance.backgroundColor }]}>
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <View style={styles.fullScreen}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.flex}>
            <ScrollView
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
              <View style={[styles.avatar, { backgroundColor: colors.lavenderSoft }]}>
                <Text style={[styles.avatarText, { color: colors.lavender }]}>
                  {profiles[0] ? initials(profiles[0].full_name) : 'SP'}
                </Text>
              </View>
              <View style={styles.headerCopy}>
                <Text style={[styles.eyebrow, { color: colors.muted }]}>STUDY PLANNER</Text>
                <Text style={[styles.greeting, { color: colors.text }]}>
                  {profiles[0] ? `Hello, ${profiles[0].full_name.split(' ')[0]}` : 'Your profile'}
                </Text>
              </View>
              <View style={[styles.headerBadge, { backgroundColor: colors.surface }]}>
                <Ionicons name="person-circle" size={24} color={colors.lavender} />
              </View>
            </View>

            <View style={[styles.hero, { backgroundColor: colors.lavender }]}>
              <View style={styles.heroAccent} />
              <Text style={styles.heroEyebrow}>MAKE IT YOURS</Text>
              <Text style={styles.heroTitle}>Your student{'\n'}story starts here.</Text>
              <Text style={styles.heroDescription}>
                Keep your academic details together and ready for the semester.
              </Text>
              <View style={styles.heroBottom}>
                <View style={styles.heroPill}>
                  <Text style={styles.heroPillText}>
                    {profiles.length} {profiles.length === 1 ? 'profile' : 'profiles'}
                  </Text>
                </View>
                <Ionicons name="sparkles" size={20} color="#FFE09C" />
              </View>
            </View>

            {summary && (
              <View style={[styles.gamifyCard, { backgroundColor: colors.surface }]}>
                <View style={styles.gamifyHeader}>
                  <View>
                    <Text style={[styles.gamifyEyebrow, { color: colors.muted }]}>
                      LEARNING HUB
                    </Text>
                    <Text style={[styles.gamifyLevel, { color: colors.text }]}>
                      Level {summary.level}
                    </Text>
                  </View>
                  <View style={styles.gamifyXpBox}>
                    <Text style={[styles.gamifyXp, { color: colors.lavender }]}>
                      {summary.totalXp}
                    </Text>
                    <Text style={[styles.gamifyXpLabel, { color: colors.muted }]}>XP</Text>
                  </View>
                </View>

                <View style={styles.gamifyProgressTrack}>
                  <View
                    style={[
                      styles.gamifyProgressFill,
                      { width: `${Math.round(summary.progress * 100)}%`, backgroundColor: colors.lavender },
                    ]}
                  />
                </View>
                <Text style={[styles.gamifyProgressLabel, { color: colors.muted }]}>
                  {summary.xpIntoLevel} / {summary.xpForNextLevel} XP to level {summary.level + 1}
                </Text>

                <View style={styles.gamifyStatsRow}>
                  <View style={styles.gamifyStat}>
                    <Ionicons name="flame" size={17} color={Palette.peach} />
                    <Text style={[styles.gamifyStatValue, { color: colors.text }]}>
                      {summary.currentStreak}
                    </Text>
                    <Text style={[styles.gamifyStatLabel, { color: colors.muted }]}>
                      Day streak
                    </Text>
                  </View>
                  <View style={styles.gamifyStat}>
                    <Ionicons name="medal" size={17} color={Palette.primary} />
                    <Text style={[styles.gamifyStatValue, { color: colors.text }]}>
                      {summary.unlockedAchievements.length}
                    </Text>
                    <Text style={[styles.gamifyStatLabel, { color: colors.muted }]}>
                      Badges
                    </Text>
                  </View>
                  <View style={styles.gamifyStat}>
                    <Ionicons name="flash" size={17} color={Palette.sky} />
                    <Text style={[styles.gamifyStatValue, { color: colors.text }]}>
                      {summary.todayXp}
                    </Text>
                    <Text style={[styles.gamifyStatLabel, { color: colors.muted }]}>
                      XP today
                    </Text>
                  </View>
                </View>

                <View style={styles.gamifyBadges}>
                  {summary.allAchievements.map((achievement) => {
                    const unlocked = summary.unlockedAchievements.some(
                      (u) => u.code === achievement.code
                    );
                    return (
                      <View
                        key={achievement.code}
                        style={[
                          styles.gamifyBadge,
                          unlocked ? styles.gamifyBadgeUnlocked : styles.gamifyBadgeLocked,
                        ]}>
                        <Ionicons
                          name="medal"
                          size={22}
                          color={unlocked ? Palette.primary : Palette.muted}
                        />
                        <Text
                          style={[
                            styles.gamifyBadgeTitle,
                            { color: unlocked ? colors.text : colors.muted },
                          ]}
                          numberOfLines={2}>
                          {achievement.title}
                        </Text>
                      </View>
                    );
                  })}
                </View>
                <Text style={[styles.gamifyNote, { color: colors.muted }]}>
                  XP is a motivational measure, not an official academic grade.
                </Text>
              </View>
            )}

            <View style={styles.sectionHeader}>
              <View>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Student profiles</Text>
                <Text style={[styles.sectionCaption, { color: colors.muted }]}>
                  Personal and academic details
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={openNewProfile}
                style={({ pressed }) => [
                  styles.addButton,
                  { backgroundColor: colors.dark },
                  pressed && styles.pressed,
                  busy && styles.disabled,
                ]}>
                <Text style={styles.addButtonMark}>+</Text>
                <Text style={styles.addButtonText}>Add</Text>
              </Pressable>
            </View>

            {error && (
              <View
                accessibilityRole="alert"
                style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
                <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
              </View>
            )}

            {loading ? (
              <View style={styles.loading}>
                <ActivityIndicator color={colors.lavender} />
                <Text style={[styles.loadingText, { color: colors.muted }]}>
                  Loading profiles…
                </Text>
              </View>
            ) : profiles.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: colors.surface }]}>
                <View style={[styles.emptyIcon, { backgroundColor: colors.orangeSoft }]}>
                  <Ionicons name="create-outline" size={22} color={colors.orange} />
                </View>
                <Text style={[styles.emptyTitle, { color: appearance.boxTextColor }]}>
                  A little about you
                </Text>
                <Text style={[styles.emptyText, { color: appearance.boxTextColor }]}>
                  Add your student details to make this planner feel like yours.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={openNewProfile}
                  style={({ pressed }) => [
                    styles.emptyButton,
                    { backgroundColor: colors.orange },
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.emptyButtonText}>Create your profile</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.profileList}>
                {profiles.map((profile) => (
                  <View
                    key={profile.id}
                    style={[styles.profileCard, { backgroundColor: colors.surface }]}>
                    <View style={styles.profileTop}>
                      <View
                        style={[
                          styles.profileAvatar,
                          { backgroundColor: profile.id % 2 ? colors.orangeSoft : colors.lavenderSoft },
                        ]}>
                        <Text
                          style={[
                            styles.profileAvatarText,
                            { color: profile.id % 2 ? colors.orange : colors.lavender },
                          ]}>
                          {initials(profile.full_name)}
                        </Text>
                      </View>
                      <View style={styles.profileIdentity}>
                        <Text style={[styles.profileName, { color: appearance.boxTextColor }]}>
                          {profile.full_name}
                        </Text>
                        <Text
                          style={[styles.profileSubheading, { color: appearance.boxTextColor }]}>
                          {[
                            educationLabel(profile.education_level),
                            profile.education_level === 'college' ? profile.program : null,
                            profile.year_level
                              ? profile.education_level === 'college'
                                ? `Year ${profile.year_level}`
                                : `Grade ${profile.year_level}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Student'}
                        </Text>
                      </View>
                      <View style={[styles.profileMarker, { backgroundColor: colors.orangeSoft }]}>
                        <Ionicons name="person" size={14} color={colors.orange} />
                      </View>
                    </View>

                    <View style={[styles.divider, { backgroundColor: colors.border }]} />

                    <View style={styles.details}>
                      {[
                        ['Student number', profile.student_number],
                        ['School', profile.school],
                        ['Email', profile.email],
                      ]
                        .filter((item): item is [string, string] => Boolean(item[1]))
                        .map(([label, value]) => (
                          <View key={label} style={styles.detailRow}>
                            <Text style={[styles.detailLabel, { color: appearance.boxTextColor }]}>
                              {label}
                            </Text>
                            <Text
                              style={[styles.detailValue, { color: appearance.boxTextColor }]}
                              numberOfLines={1}>
                              {value}
                            </Text>
                          </View>
                        ))}
                      {!profile.student_number && !profile.school && !profile.email && (
                        <Text style={[styles.noDetails, { color: appearance.boxTextColor }]}>
                          Add a school, student number, or email to complete this profile.
                        </Text>
                      )}
                    </View>

                    {pendingDeleteId === profile.id ? (
                      <View style={[styles.deleteConfirm, { backgroundColor: colors.dangerSoft }]}>
                        <Text style={[styles.deletePrompt, { color: colors.danger }]}>
                          Delete this profile?
                        </Text>
                        <View style={styles.confirmActions}>
                          <Pressable
                            accessibilityRole="button"
                            disabled={busy}
                            onPress={() => setPendingDeleteId(null)}
                            style={styles.cancelDelete}>
                            <Text style={[styles.cancelDeleteText, { color: appearance.boxTextColor }]}>
                              Keep
                            </Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            disabled={busy}
                            onPress={() => void deleteProfile(profile.id)}
                            style={[styles.confirmDelete, { backgroundColor: colors.danger }]}>
                            <Text style={styles.confirmDeleteText}>
                              {busy ? 'Deleting…' : 'Delete'}
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <View style={styles.actions}>
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy}
                          onPress={() => openEditProfile(profile)}
                          style={({ pressed }) => [
                            styles.editButton,
                            { backgroundColor: colors.lavenderSoft },
                            pressed && styles.pressed,
                          ]}>
                          <Text style={[styles.editButtonText, { color: appearance.boxTextColor }]}>
                            Edit profile
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy}
                          onPress={() => setPendingDeleteId(profile.id)}
                          style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}>
                          <Text style={[styles.deleteButtonText, { color: colors.danger }]}>
                            Delete
                          </Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}

            <Text style={[styles.footerNote, { color: colors.muted }]}>
              Your profile is saved on this device.
            </Text>
          </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </SafeAreaView>

      <Modal
        animationType="fade"
        onRequestClose={closeForm}
        transparent
        visible={showForm}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}>
          <Pressable
            accessibilityLabel="Close profile form"
            onPress={closeForm}
            style={styles.modalBackdrop}
          />
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={styles.formHeading}>
              <View style={styles.formHeadingText}>
                <Text style={[styles.formTitle, { color: appearance.boxTextColor }]}>
                  {editingId === null ? 'Create a profile' : 'Edit profile'}
                </Text>
                <Text style={[styles.formCaption, { color: appearance.boxTextColor }]}>
                  Name is the only required field.
                </Text>
              </View>
              <Pressable
                accessibilityLabel="Close profile form"
                accessibilityRole="button"
                disabled={busy}
                onPress={closeForm}
                style={[styles.closeButton, { backgroundColor: colors.surfaceAlt }]}>
                <Text style={[styles.closeButtonText, { color: appearance.boxTextColor }]}>
                  ×
                </Text>
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalFormContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={styles.modalScroll}>
              <View style={styles.segmentBlock}>
                <Text style={styles.fieldLabel}>Education level</Text>
                <View style={styles.segmented}>
                  {EDUCATION_OPTIONS.map((option) => {
                    const selected = form.education_level === option.value;
                    return (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        key={option.value}
                        onPress={() =>
                          setForm((current) => ({ ...current, education_level: option.value }))
                        }
                        style={[styles.segment, selected && styles.segmentActive]}>
                        <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <FormField
                label="Full name"
                onChangeText={(full_name) => setForm((current) => ({ ...current, full_name }))}
                placeholder="e.g. Alex Rivera"
                value={form.full_name}
              />
              <FormField
                autoCapitalize="none"
                keyboardType="email-address"
                label="Email"
                onChangeText={(email) => setForm((current) => ({ ...current, email }))}
                placeholder="you@example.com"
                value={form.email}
              />
              <FormField
                autoCapitalize="characters"
                label="Student number"
                onChangeText={(student_number) =>
                  setForm((current) => ({ ...current, student_number }))
                }
                placeholder="Your student ID"
                value={form.student_number}
              />
              <FormField
                label="School"
                onChangeText={(school) => setForm((current) => ({ ...current, school }))}
                placeholder={
                  form.education_level === 'college' ? 'School or university' : 'School name'
                }
                value={form.school}
              />
              <View style={styles.formRow}>
                {form.education_level === 'college' && (
                  <View style={styles.formColumn}>
                    <FormField
                      label="Program (optional)"
                      onChangeText={(program) => setForm((current) => ({ ...current, program }))}
                      placeholder="e.g. Computer Science"
                      value={form.program}
                    />
                  </View>
                )}
                <View style={styles.formColumn}>
                  <FormField
                    keyboardType="number-pad"
                    label={yearLevelLabel(form.education_level)}
                    onChangeText={(year_level) =>
                      setForm((current) => ({ ...current, year_level }))
                    }
                    placeholder={yearLevelPlaceholder(form.education_level)}
                    value={form.year_level}
                  />
                </View>
              </View>
            </ScrollView>

            <View style={styles.formActions}>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={closeForm}
                style={[styles.formCancel, { borderColor: colors.border }]}>
                <Text style={[styles.formCancelText, { color: appearance.boxTextColor }]}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void saveProfile()}
                style={({ pressed }) => [
                  styles.formSave,
                  { backgroundColor: colors.dark },
                  pressed && styles.pressed,
                  busy && styles.disabled,
                ]}>
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.formSaveText}>
                    {editingId === null ? 'Save profile' : 'Save changes'}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  flex: {
    flex: 1,
  },
  gamifyCard: {
    borderRadius: 24,
    padding: 18,
    ...CardShadow,
  },
  gamifyHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  gamifyEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  gamifyLevel: {
    fontSize: 22,
    fontWeight: '900',
    marginTop: 2,
  },
  gamifyXpBox: {
    alignItems: 'center',
  },
  gamifyXp: {
    fontSize: 26,
    fontWeight: '900',
  },
  gamifyXpLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  gamifyProgressTrack: {
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 8,
    height: 10,
    marginTop: 14,
    overflow: 'hidden',
  },
  gamifyProgressFill: {
    borderRadius: 8,
    height: 10,
  },
  gamifyProgressLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 6,
  },
  gamifyStatsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  gamifyStat: {
    alignItems: 'center',
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 14,
    flex: 1,
    paddingVertical: 10,
  },
  gamifyStatEmoji: {
    fontSize: 16,
  },
  gamifyStatValue: {
    fontSize: 16,
    fontWeight: '900',
    marginTop: 2,
  },
  gamifyStatLabel: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1,
  },
  gamifyBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  gamifyBadge: {
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 10,
    width: 92,
  },
  gamifyBadgeUnlocked: {
    backgroundColor: Palette.primaryTint,
  },
  gamifyBadgeLocked: {
    backgroundColor: Palette.surfaceMuted,
    opacity: 0.55,
  },
  gamifyBadgeIcon: {
    fontSize: 22,
  },
  gamifyBadgeTitle: {
    fontSize: 10,
    fontWeight: '800',
    marginTop: 4,
    textAlign: 'center',
  },
  gamifyNote: {
    fontSize: 10,
    marginTop: 12,
  },
  fullScreen: {
    flex: 1,
  },
  content: {
    alignSelf: 'center',
    gap: 24,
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
    borderRadius: 24,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  avatarText: {
    fontSize: 15,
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
  headerBadge: {
    alignItems: 'center',
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  headerBadgeEmoji: {
    color: '#EF985C',
    fontSize: 21,
  },
  hero: {
    borderRadius: 28,
    minHeight: 224,
    overflow: 'hidden',
    padding: 24,
  },
  heroAccent: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 90,
    height: 180,
    position: 'absolute',
    right: -44,
    top: -60,
    width: 180,
  },
  heroEyebrow: {
    color: '#EAE9FF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 34,
    marginTop: 12,
  },
  heroDescription: {
    color: '#F0EFFF',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
    maxWidth: 250,
  },
  heroBottom: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 18,
  },
  heroPill: {
    backgroundColor: 'rgba(35,36,49,0.78)',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  heroPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  heroStar: {
    color: '#FFE09C',
    fontSize: 25,
    marginRight: 4,
  },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  sectionCaption: {
    fontSize: 12,
    marginTop: 3,
  },
  addButton: {
    alignItems: 'center',
    borderRadius: 17,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
  addButtonMark: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '500',
    lineHeight: 19,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.78,
  },
  disabled: {
    opacity: 0.5,
  },
  errorBox: {
    borderRadius: 15,
    paddingHorizontal: 15,
    paddingVertical: 12,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 18,
  },
  loading: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 44,
  },
  loadingText: {
    fontSize: 13,
  },
  emptyCard: {
    alignItems: 'center',
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingVertical: 30,
  },
  emptyIcon: {
    alignItems: 'center',
    borderRadius: 23,
    height: 46,
    justifyContent: 'center',
    width: 46,
  },
  emptyEmoji: {
    color: '#EF985C',
    fontSize: 24,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 14,
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
    maxWidth: 280,
    textAlign: 'center',
  },
  emptyButton: {
    borderRadius: 17,
    marginTop: 18,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  emptyButtonText: {
    color: '#25252B',
    fontSize: 12,
    fontWeight: '800',
  },
  profileList: {
    gap: 14,
  },
  profileCard: {
    borderRadius: 23,
    padding: 18,
  },
  profileTop: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  profileAvatar: {
    alignItems: 'center',
    borderRadius: 21,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  profileAvatarText: {
    fontSize: 13,
    fontWeight: '800',
  },
  profileIdentity: {
    flex: 1,
  },
  profileName: {
    fontSize: 16,
    fontWeight: '800',
  },
  profileSubheading: {
    fontSize: 11,
    marginTop: 3,
  },
  profileMarker: {
    alignItems: 'center',
    borderRadius: 15,
    height: 30,
    justifyContent: 'center',
    width: 30,
  },
  profileMarkerText: {
    fontSize: 16,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 15,
  },
  details: {
    gap: 10,
  },
  detailRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
  },
  detailLabel: {
    fontSize: 11,
  },
  detailValue: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'right',
  },
  noDetails: {
    fontSize: 12,
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 17,
  },
  editButton: {
    alignItems: 'center',
    borderRadius: 14,
    flex: 1,
    paddingVertical: 11,
  },
  editButtonText: {
    fontSize: 12,
    fontWeight: '800',
  },
  deleteButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  deleteButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  deleteConfirm: {
    alignItems: 'center',
    borderRadius: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    padding: 12,
  },
  deletePrompt: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  confirmActions: {
    flexDirection: 'row',
    gap: 8,
  },
  cancelDelete: {
    justifyContent: 'center',
    paddingHorizontal: 9,
    paddingVertical: 8,
  },
  cancelDeleteText: {
    fontSize: 11,
    fontWeight: '700',
  },
  confirmDelete: {
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  confirmDeleteText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 32,
  },
  modalBackdrop: {
    backgroundColor: 'rgba(15, 15, 20, 0.55)',
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  modalCard: {
    borderRadius: 24,
    maxHeight: '90%',
    maxWidth: 560,
    padding: 18,
    width: '100%',
    alignSelf: 'center',
  },
  modalScroll: {
    flexShrink: 1,
  },
  modalFormContent: {
    gap: 14,
    paddingVertical: 4,
  },
  formHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  formHeadingText: {
    flex: 1,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  formCaption: {
    fontSize: 11,
    marginTop: 3,
  },
  closeButton: {
    alignItems: 'center',
    borderRadius: 14,
    height: 30,
    justifyContent: 'center',
    width: 30,
  },
  closeButtonText: {
    fontSize: 21,
    lineHeight: 24,
  },
  field: {
    flex: 1,
    gap: 6,
  },
  segmentBlock: {
    gap: 6,
  },
  segmented: {
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 13,
    flexDirection: 'row',
    gap: 4,
    padding: 4,
  },
  segment: {
    alignItems: 'center',
    borderRadius: 10,
    flex: 1,
    paddingVertical: 9,
  },
  segmentActive: {
    backgroundColor: Palette.primary,
  },
  segmentText: {
    color: Palette.inkSoft,
    fontSize: 12,
    fontWeight: '700',
  },
  segmentTextActive: {
    color: Palette.onPrimary,
    fontWeight: '800',
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  input: {
    borderRadius: 13,
    borderWidth: 1,
    fontSize: 13,
    minHeight: 45,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  formRow: {
    flexDirection: 'row',
    gap: 12,
  },
  formColumn: {
    flex: 1,
  },
  formActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 3,
  },
  formCancel: {
    alignItems: 'center',
    borderRadius: 15,
    borderWidth: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  formCancelText: {
    fontSize: 12,
    fontWeight: '700',
  },
  formSave: {
    alignItems: 'center',
    borderRadius: 15,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 15,
    paddingVertical: 12,
  },
  formSaveText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  footerNote: {
    fontSize: 11,
    textAlign: 'center',
  },
});
