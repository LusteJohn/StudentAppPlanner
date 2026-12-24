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
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { profileRouter } from '@/backend/profile/router';
import type { StudentProfile } from '@/backend/profile/profileModel';
import { classScheduleRouter } from '@/backend/schedule/router';
import type { Weekday } from '@/backend/schedule/classScheduleModel';
import {
  subjectRouter,
} from '@/backend/subject/router';
import type { Subject, SubjectActivity, SubjectInput } from '@/backend/subject/subjectModel';
import { CardShadow, Palette } from '@/constants/theme';
import { initializeDatabase } from '@/database';
import { useAppearance } from '@/contexts/appearance-context';

const COLOR_CHOICES = [
  '#6C4CF1',
  '#F58FC4',
  '#FFB37B',
  '#63C9A8',
  '#7BB8FF',
  '#FF8A8A',
  '#B15CF0',
  '#3BC0C3',
] as const;

type SubjectForm = {
  name: string;
  code: string;
  instructor: string;
  semester: string;
  academic_year: string;
  color: string;
};

const EMPTY_FORM: SubjectForm = {
  name: '',
  code: '',
  instructor: '',
  semester: '',
  academic_year: '',
  color: COLOR_CHOICES[0],
};

const ACTIVITY_LABELS: Record<SubjectActivity['kind'], string> = {
  assignment: 'Assignment',
  schedule: 'Class',
  note: 'Note',
  event: 'Event',
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

type AssignKind = 'class' | 'assignment' | 'note';

type AssignForm = {
  weekday: number;
  start_time: string;
  end_time: string;
  location: string;
  title: string;
  description: string;
  due_at: string;
  priority: 'low' | 'normal' | 'high';
  content: string;
};

const EMPTY_ASSIGN_FORM: AssignForm = {
  weekday: 1,
  start_time: '09:00',
  end_time: '10:00',
  location: '',
  title: '',
  description: '',
  due_at: '',
  priority: 'normal',
  content: '',
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong with your subjects.';
}

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
} & Pick<TextInputProps, 'autoCapitalize' | 'keyboardType'>;

function FormField({ label, value, onChangeText, placeholder, autoCapitalize, keyboardType }: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize={autoCapitalize}
        keyboardType={keyboardType}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={Palette.muted}
        style={styles.input}
        value={value}
      />
    </View>
  );
}

export default function SubjectScreen() {
  const appearance = useAppearance();
  const [profileId, setProfileId] = useState<number | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [form, setForm] = useState<SubjectForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [activities, setActivities] = useState<Record<number, SubjectActivity[]>>({});
  const [assignTarget, setAssignTarget] = useState<Subject | null>(null);
  const [showAssign, setShowAssign] = useState(false);
  const [assignKind, setAssignKind] = useState<AssignKind>('class');
  const [assignForm, setAssignForm] = useState<AssignForm>(EMPTY_ASSIGN_FORM);

  const loadSubjects = useCallback(async (id: number, includeArchived = true) => {
    setError(null);
    try {
      setSubjects(await subjectRouter.list({ profileId: id, includeArchived }));
    } catch (loadError: unknown) {
      setError(getErrorMessage(loadError));
    }
  }, []);

  useEffect(() => {
    let active = true;
    profileRouter
      .list()
      .then(async (profiles: StudentProfile[]) => {
        if (!active) return;
        const first = profiles[0];
        if (!first) {
          setLoading(false);
          return;
        }
        setProfileId(first.id);
        await loadSubjects(first.id);
        if (active) setLoading(false);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(getErrorMessage(loadError));
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [loadSubjects]);

  const openNew = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setShowForm(true);
    setError(null);
  };

  const openEdit = (subject: Subject) => {
    setForm({
      name: subject.name,
      code: subject.code ?? '',
      instructor: subject.instructor ?? '',
      semester: subject.semester ?? '',
      academic_year: subject.academic_year ?? '',
      color: subject.color ?? COLOR_CHOICES[0],
    });
    setEditingId(subject.id);
    setShowForm(true);
    setError(null);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const saveSubject = async () => {
    if (profileId === null) {
      setError('Create a student profile before adding subjects.');
      return;
    }

    const input: SubjectInput = {
      profile_id: profileId,
      name: form.name,
      code: form.code.trim() || null,
      instructor: form.instructor.trim() || null,
      semester: form.semester.trim() || null,
      academic_year: form.academic_year.trim() || null,
      color: form.color,
    };

    setBusy(true);
    setError(null);
    try {
      if (editingId === null) {
        await subjectRouter.create(input);
      } else {
        await subjectRouter.update(editingId, input);
      }
      closeForm();
      await loadSubjects(profileId);
    } catch (saveError: unknown) {
      setError(getErrorMessage(saveError));
    } finally {
      setBusy(false);
    }
  };

  const toggleArchive = async (subject: Subject) => {
    if (profileId === null) return;
    setBusy(true);
    setError(null);
    try {
      if (subject.is_archived) {
        await subjectRouter.unarchive(subject.id);
      } else {
        await subjectRouter.archive(subject.id);
      }
      await loadSubjects(profileId);
    } catch (archiveError: unknown) {
      setError(getErrorMessage(archiveError));
    } finally {
      setBusy(false);
    }
  };

  const removeSubject = async (id: number) => {
    if (profileId === null) return;
    setBusy(true);
    setError(null);
    try {
      await subjectRouter.delete(id);
      if (expandedId === id) {
        setExpandedId(null);
      }
      await loadSubjects(profileId);
    } catch (deleteError: unknown) {
      setError(getErrorMessage(deleteError));
    } finally {
      setBusy(false);
    }
  };

  const toggleActivities = async (id: number) => {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    if (!activities[id]) {
      try {
        const list = await subjectRouter.listActivities(id);
        setActivities((current) => ({ ...current, [id]: list }));
      } catch (activityError: unknown) {
        setError(getErrorMessage(activityError));
      }
    }
  };

  const openAssign = (subject: Subject) => {
    setAssignTarget(subject);
    setAssignKind('class');
    setAssignForm(EMPTY_ASSIGN_FORM);
    setShowAssign(true);
    setError(null);
  };

  const closeAssign = () => {
    setShowAssign(false);
    setAssignTarget(null);
    setAssignForm(EMPTY_ASSIGN_FORM);
  };

  const saveAssign = async () => {
    if (!assignTarget) return;

    setBusy(true);
    setError(null);
    try {
      if (assignKind === 'class') {
        await classScheduleRouter.create(
          {
            subject_id: assignTarget.id,
            weekday: assignForm.weekday as Weekday,
            start_time: assignForm.start_time,
            end_time: assignForm.end_time,
            location: assignForm.location.trim() || null,
          },
          { profileId: assignTarget.profile_id }
        );
      } else {
        const database = await initializeDatabase();
        if (assignKind === 'assignment') {
          if (!assignForm.title.trim()) {
            throw new Error('Assignment title is required.');
          }
          await database.runAsync(
            `INSERT INTO assignments (subject_id, title, description, due_at, priority)
             VALUES (?, ?, ?, ?, ?)`,
            assignTarget.id,
            assignForm.title.trim(),
            assignForm.description.trim() || null,
            assignForm.due_at.trim() || null,
            assignForm.priority
          );
        } else {
          if (!assignForm.title.trim()) {
            throw new Error('Note title is required.');
          }
          await database.runAsync(
            'INSERT INTO study_notes (subject_id, title, content) VALUES (?, ?, ?)',
            assignTarget.id,
            assignForm.title.trim(),
            assignForm.content.trim() || ''
          );
        }
      }

      const targetId = assignTarget.id;
      const profile = assignTarget.profile_id;
      closeAssign();
      // refresh activities for the subject so the new record shows up
      setActivities((current) => {
        const next = { ...current };
        delete next[targetId];
        return next;
      });
      if (expandedId === targetId) {
        const list = await subjectRouter.listActivities(targetId);
        setActivities((current) => ({ ...current, [targetId]: list }));
      }
      if (profileId === null) {
        setProfileId(profile);
      }
      await loadSubjects(profile);
    } catch (assignError: unknown) {
      setError(getErrorMessage(assignError));
    } finally {
      setBusy(false);
    }
  };

  const activeSubjects = subjects.filter((subject) => !subject.is_archived);
  const archivedSubjects = subjects.filter((subject) => subject.is_archived);

  return (
    <View style={[styles.root, { backgroundColor: appearance.backgroundColor }]}>
      <View style={styles.blob} pointerEvents="none" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.heading}>
            <Text style={styles.eyebrow}>SUBJECTS</Text>
            <Text style={styles.title}>Your subjects</Text>
            <Text style={styles.subtitle}>
              Add, edit, and archive the subjects you study this term.
            </Text>
          </View>

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {loading ? (
            <View style={styles.loading}>
              <ActivityIndicator color={Palette.primary} />
              <Text style={styles.loadingText}>Loading subjects…</Text>
            </View>
          ) : profileId === null ? (
            <View style={[styles.emptyCard, CardShadow]}>
              <Text style={styles.emptyTitle}>No student profile yet</Text>
              <Text style={styles.emptyText}>
                Create a student profile first, then you can add subjects to it.
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.listHeader}>
                <View>
                  <Text style={styles.sectionTitle}>Active subjects</Text>
                  <Text style={styles.sectionCaption}>
                    {activeSubjects.length} {activeSubjects.length === 1 ? 'subject' : 'subjects'}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={openNew}
                  style={styles.addButton}>
                  <Text style={styles.addButtonText}>＋ Add</Text>
                </Pressable>
              </View>

              {activeSubjects.length === 0 && (
                <View style={[styles.emptyCard, CardShadow]}>
                  <Text style={styles.emptyTitle}>No active subjects</Text>
                  <Text style={styles.emptyText}>
                    Tap “Add” to create your first subject with a name, code, instructor and color.
                  </Text>
                </View>
              )}

              {activeSubjects.map((subject) => (
                <SubjectCard
                  key={subject.id}
                  activities={activities[subject.id]}
                  expanded={expandedId === subject.id}
                  onAssign={() => openAssign(subject)}
                  onDelete={() => void removeSubject(subject.id)}
                  onEdit={() => openEdit(subject)}
                  onToggleActivities={() => void toggleActivities(subject.id)}
                  onToggleArchive={() => void toggleArchive(subject)}
                  subject={subject}
                />
              ))}

              {archivedSubjects.length > 0 && (
                <>
                  <Text style={[styles.sectionTitle, styles.archivedTitle]}>Archived</Text>
                  {archivedSubjects.map((subject) => (
                    <SubjectCard
                      key={subject.id}
                      activities={activities[subject.id]}
                      expanded={expandedId === subject.id}
                      onAssign={() => openAssign(subject)}
                      onDelete={() => void removeSubject(subject.id)}
                      onEdit={() => openEdit(subject)}
                      onToggleActivities={() => void toggleActivities(subject.id)}
                      onToggleArchive={() => void toggleArchive(subject)}
                      subject={subject}
                    />
                  ))}
                </>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      <Modal animationType="fade" onRequestClose={closeForm} transparent visible={showForm}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}>
          <Pressable accessibilityLabel="Close subject form" onPress={closeForm} style={styles.modalBackdrop} />
          <View style={styles.modalCard}>
            <View style={styles.formHeading}>
              <View style={styles.formHeadingText}>
                <Text style={styles.formTitle}>
                  {editingId === null ? 'Add a subject' : 'Edit subject'}
                </Text>
                <Text style={styles.formCaption}>Name is the only required field.</Text>
              </View>
              <Pressable
                accessibilityLabel="Close subject form"
                accessibilityRole="button"
                disabled={busy}
                onPress={closeForm}
                style={styles.closeButton}>
                <Text style={styles.closeButtonText}>×</Text>
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalFormContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={styles.modalScroll}>
              <FormField
                label="Subject name"
                onChangeText={(name) => setForm((current) => ({ ...current, name }))}
                placeholder="e.g. Calculus I"
                value={form.name}
              />
              <FormField
                autoCapitalize="characters"
                label="Subject code"
                onChangeText={(code) => setForm((current) => ({ ...current, code }))}
                placeholder="e.g. MATH101"
                value={form.code}
              />
              <FormField
                label="Instructor"
                onChangeText={(instructor) => setForm((current) => ({ ...current, instructor }))}
                placeholder="e.g. Dr. Lee"
                value={form.instructor}
              />
              <View style={styles.formRow}>
                <View style={styles.formColumn}>
                  <FormField
                    label="Semester"
                    onChangeText={(semester) => setForm((current) => ({ ...current, semester }))}
                    placeholder="e.g. 1st"
                    value={form.semester}
                  />
                </View>
                <View style={styles.formColumn}>
                  <FormField
                    keyboardType="number-pad"
                    label="Academic year"
                    onChangeText={(academic_year) =>
                      setForm((current) => ({ ...current, academic_year }))
                    }
                    placeholder="e.g. 2026"
                    value={form.academic_year}
                  />
                </View>
              </View>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Subject color</Text>
                <View style={styles.colorRow}>
                  {COLOR_CHOICES.map((color) => {
                    const selected = form.color.toLowerCase() === color.toLowerCase();
                    return (
                      <Pressable
                        accessibilityLabel={`Choose color ${color}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        key={color}
                        onPress={() => setForm((current) => ({ ...current, color }))}
                        style={[
                          styles.colorSwatch,
                          { backgroundColor: color },
                          selected && styles.colorSwatchSelected,
                        ]}>
                        {selected && <Text style={styles.colorCheck}>✓</Text>}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            <View style={styles.formActions}>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={closeForm}
                style={styles.formCancel}>
                <Text style={styles.formCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void saveSubject()}
                style={[styles.formSave, busy && styles.disabled]}>
                {busy ? (
                  <ActivityIndicator color={Palette.onPrimary} />
                ) : (
                  <Text style={styles.formSaveText}>
                    {editingId === null ? 'Save subject' : 'Save changes'}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal animationType="fade" onRequestClose={closeAssign} transparent visible={showAssign}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}>
          <Pressable
            accessibilityLabel="Close assign form"
            onPress={closeAssign}
            style={styles.modalBackdrop}
          />
          <View style={styles.modalCard}>
            <View style={styles.formHeading}>
              <View style={styles.formHeadingText}>
                <Text style={styles.formTitle}>Assign to {assignTarget?.name ?? 'subject'}</Text>
                <Text style={styles.formCaption}>Add a class, assignment, or note.</Text>
              </View>
              <Pressable
                accessibilityLabel="Close assign form"
                accessibilityRole="button"
                disabled={busy}
                onPress={closeAssign}
                style={styles.closeButton}>
                <Text style={styles.closeButtonText}>×</Text>
              </Pressable>
            </View>

            <View style={styles.segmented}>
              {(['class', 'assignment', 'note'] as AssignKind[]).map((kind) => {
                const selected = assignKind === kind;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    key={kind}
                    onPress={() => setAssignKind(kind)}
                    style={[styles.segment, selected && styles.segmentActive]}>
                    <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>
                      {kind === 'class' ? 'Class' : kind === 'assignment' ? 'Assignment' : 'Note'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <ScrollView
              contentContainerStyle={styles.modalFormContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={styles.modalScroll}>
              {assignKind === 'class' && (
                <>
                  <View style={styles.field}>
                    <Text style={styles.fieldLabel}>Weekday</Text>
                    <View style={styles.weekdayRow}>
                      {WEEKDAYS.map((label, index) => {
                        const selected = assignForm.weekday === index;
                        return (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            key={label}
                            onPress={() => setAssignForm((c) => ({ ...c, weekday: index }))}
                            style={[styles.weekdayChip, selected && styles.segmentActive]}>
                            <Text
                              style={[
                                styles.segmentText,
                                selected && styles.segmentTextActive,
                              ]}>
                              {label.slice(0, 3)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                  <View style={styles.formRow}>
                    <View style={styles.formColumn}>
                      <FormField
                        autoCapitalize="none"
                        keyboardType="numbers-and-punctuation"
                        label="Start time"
                        onChangeText={(start_time) =>
                          setAssignForm((c) => ({ ...c, start_time }))
                        }
                        placeholder="09:00"
                        value={assignForm.start_time}
                      />
                    </View>
                    <View style={styles.formColumn}>
                      <FormField
                        autoCapitalize="none"
                        keyboardType="numbers-and-punctuation"
                        label="End time"
                        onChangeText={(end_time) => setAssignForm((c) => ({ ...c, end_time }))}
                        placeholder="10:30"
                        value={assignForm.end_time}
                      />
                    </View>
                  </View>
                  <FormField
                    label="Location"
                    onChangeText={(location) => setAssignForm((c) => ({ ...c, location }))}
                    placeholder="e.g. Room 204"
                    value={assignForm.location}
                  />
                </>
              )}

              {assignKind === 'assignment' && (
                <>
                  <FormField
                    label="Assignment title"
                    onChangeText={(title) => setAssignForm((c) => ({ ...c, title }))}
                    placeholder="e.g. Problem set 1"
                    value={assignForm.title}
                  />
                  <FormField
                    label="Description"
                    onChangeText={(description) => setAssignForm((c) => ({ ...c, description }))}
                    placeholder="Optional details"
                    value={assignForm.description}
                  />
                  <FormField
                    autoCapitalize="none"
                    label="Due date (YYYY-MM-DD)"
                    onChangeText={(due_at) => setAssignForm((c) => ({ ...c, due_at }))}
                    placeholder="2026-01-15"
                    value={assignForm.due_at}
                  />
                  <View style={styles.field}>
                    <Text style={styles.fieldLabel}>Priority</Text>
                    <View style={styles.segmented}>
                      {(['low', 'normal', 'high'] as const).map((priority) => {
                        const selected = assignForm.priority === priority;
                        return (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            key={priority}
                            onPress={() => setAssignForm((c) => ({ ...c, priority }))}
                            style={[styles.segment, selected && styles.segmentActive]}>
                            <Text
                              style={[
                                styles.segmentText,
                                selected && styles.segmentTextActive,
                              ]}>
                              {priority}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </>
              )}

              {assignKind === 'note' && (
                <>
                  <FormField
                    label="Note title"
                    onChangeText={(title) => setAssignForm((c) => ({ ...c, title }))}
                    placeholder="e.g. Chapter 3 summary"
                    value={assignForm.title}
                  />
                  <FormField
                    label="Content"
                    onChangeText={(content) => setAssignForm((c) => ({ ...c, content }))}
                    placeholder="Write your note…"
                    value={assignForm.content}
                  />
                </>
              )}
            </ScrollView>

            <View style={styles.formActions}>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={closeAssign}
                style={styles.formCancel}>
                <Text style={styles.formCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void saveAssign()}
                style={[styles.formSave, busy && styles.disabled]}>
                {busy ? (
                  <ActivityIndicator color={Palette.onPrimary} />
                ) : (
                  <Text style={styles.formSaveText}>Save</Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

type SubjectCardProps = {
  subject: Subject;
  expanded: boolean;
  activities?: SubjectActivity[];
  onEdit: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
  onToggleActivities: () => void;
  onAssign: () => void;
};

function SubjectCard({
  subject,
  expanded,
  activities,
  onEdit,
  onToggleArchive,
  onDelete,
  onToggleActivities,
  onAssign,
}: SubjectCardProps) {
  const color = subject.color ?? Palette.primary;
  const archived = Boolean(subject.is_archived);

  return (
    <View style={[styles.card, CardShadow]}>
      <View style={styles.cardHeader}>
        <View style={[styles.colorDot, { backgroundColor: color }]} />
        <View style={styles.cardCopy}>
          <Text style={styles.cardTitle}>{subject.name}</Text>
          <Text style={styles.cardMeta}>
            {[subject.code, subject.instructor].filter(Boolean).join(' · ') || 'No details yet'}
          </Text>
          {(subject.semester || subject.academic_year) && (
            <Text style={styles.cardMeta}>
              {[subject.semester, subject.academic_year].filter(Boolean).join(' · ')}
            </Text>
          )}
        </View>
        {archived && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Archived</Text>
          </View>
        )}
      </View>

      <View style={styles.cardActions}>
        <Pressable accessibilityRole="button" onPress={onAssign} style={styles.cardAction}>
          <Text style={styles.cardActionText}>＋ Assign</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onEdit} style={styles.cardAction}>
          <Text style={styles.cardActionText}>Edit</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onToggleActivities} style={styles.cardAction}>
          <Text style={styles.cardActionText}>{expanded ? 'Hide activities' : 'Activities'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onToggleArchive} style={styles.cardAction}>
          <Text style={styles.cardActionText}>{archived ? 'Unarchive' : 'Archive'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onDelete} style={styles.cardAction}>
          <Text style={[styles.cardActionText, styles.danger]}>Delete</Text>
        </Pressable>
      </View>

      {expanded && (
        <View style={styles.activityList}>
          {!activities ? (
            <Text style={styles.activityEmpty}>Loading activities…</Text>
          ) : activities.length === 0 ? (
            <Text style={styles.activityEmpty}>
              No activities yet. Assignments, classes, notes and events will appear here.
            </Text>
          ) : (
            activities.map((activity) => (
              <View key={`${activity.kind}-${activity.id}`} style={styles.activityRow}>
                <View style={[styles.activityDot, { backgroundColor: color }]} />
                <View style={styles.activityCopy}>
                  <Text style={styles.activityTitle}>{activity.title}</Text>
                  <Text style={styles.activityMeta}>
                    {ACTIVITY_LABELS[activity.kind]}
                    {activity.detail ? ` · ${activity.detail}` : ''}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
  },
  blob: {
    position: 'absolute',
    top: -120,
    right: -90,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: '#E7DFFF',
    opacity: 0.7,
  },
  safeArea: {
    flex: 1,
  },
  content: {
    alignSelf: 'center',
    gap: 16,
    maxWidth: 620,
    paddingBottom: 120,
    paddingHorizontal: 22,
    paddingTop: 16,
    width: '100%',
  },
  heading: {
    gap: 5,
  },
  eyebrow: {
    color: Palette.muted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: {
    color: Palette.ink,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: Palette.muted,
    fontSize: 13,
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
  loading: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  loadingText: {
    color: Palette.muted,
    fontSize: 12,
  },
  emptyCard: {
    backgroundColor: Palette.surface,
    borderRadius: 22,
    gap: 6,
    padding: 18,
  },
  emptyTitle: {
    color: Palette.ink,
    fontSize: 15,
    fontWeight: '800',
  },
  emptyText: {
    color: Palette.inkSoft,
    fontSize: 12,
    lineHeight: 18,
  },
  listHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: {
    color: Palette.ink,
    fontSize: 18,
    fontWeight: '800',
  },
  sectionCaption: {
    color: Palette.muted,
    fontSize: 12,
    marginTop: 2,
  },
  archivedTitle: {
    marginTop: 12,
  },
  addButton: {
    backgroundColor: Palette.primary,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  addButtonText: {
    color: Palette.onPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: 20,
    padding: 15,
  },
  cardHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  colorDot: {
    borderRadius: 12,
    height: 24,
    width: 24,
  },
  cardCopy: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    color: Palette.ink,
    fontSize: 15,
    fontWeight: '800',
  },
  cardMeta: {
    color: Palette.inkSoft,
    fontSize: 11,
  },
  badge: {
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: {
    color: Palette.muted,
    fontSize: 10,
    fontWeight: '800',
  },
  cardActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  cardAction: {
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  cardActionText: {
    color: Palette.primaryDeep,
    fontSize: 12,
    fontWeight: '700',
  },
  danger: {
    color: '#D9557A',
  },
  activityList: {
    borderTopColor: Palette.border,
    borderTopWidth: 1,
    gap: 10,
    marginTop: 12,
    paddingTop: 12,
  },
  activityEmpty: {
    color: Palette.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  activityRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  activityDot: {
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  activityCopy: {
    flex: 1,
  },
  activityTitle: {
    color: Palette.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  activityMeta: {
    color: Palette.muted,
    fontSize: 11,
    marginTop: 1,
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 32,
  },
  modalBackdrop: {
    backgroundColor: 'rgba(20, 16, 32, 0.45)',
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  modalCard: {
    alignSelf: 'center',
    backgroundColor: Palette.surface,
    borderRadius: 24,
    maxHeight: '90%',
    maxWidth: 560,
    padding: 18,
    width: '100%',
  },
  modalScroll: {
    flexShrink: 1,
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
    color: Palette.ink,
    fontSize: 18,
    fontWeight: '800',
  },
  formCaption: {
    color: Palette.muted,
    fontSize: 11,
    marginTop: 2,
  },
  closeButton: {
    alignItems: 'center',
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 16,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  closeButtonText: {
    color: Palette.ink,
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 20,
  },
  modalFormContent: {
    gap: 14,
    paddingVertical: 4,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    color: Palette.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  segmented: {
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 13,
    flexDirection: 'row',
    gap: 4,
    marginBottom: 4,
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
  weekdayRow: {
    flexDirection: 'row',
    gap: 6,
  },
  weekdayChip: {
    alignItems: 'center',
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 10,
    flex: 1,
    paddingVertical: 9,
  },
  input: {
    backgroundColor: Palette.surfaceMuted,
    borderColor: Palette.border,
    borderRadius: 14,
    borderWidth: 1.5,
    color: Palette.ink,
    fontSize: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  formRow: {
    flexDirection: 'row',
    gap: 12,
  },
  formColumn: {
    flex: 1,
  },
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  colorSwatch: {
    alignItems: 'center',
    borderRadius: 18,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  colorSwatchSelected: {
    borderColor: Palette.ink,
    borderWidth: 2,
  },
  colorCheck: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
  },
  formActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  formCancel: {
    alignItems: 'center',
    borderColor: Palette.border,
    borderRadius: 16,
    borderWidth: 1.5,
    flex: 1,
    paddingVertical: 13,
  },
  formCancelText: {
    color: Palette.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  formSave: {
    alignItems: 'center',
    backgroundColor: Palette.primary,
    borderRadius: 16,
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 13,
  },
  formSaveText: {
    color: Palette.onPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  disabled: {
    opacity: 0.6,
  },
});
