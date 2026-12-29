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
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { examinationRouter } from '@/backend/examination/router';
import type {
  ExaminationEntry,
  ExaminationInput,
  ExamType,
} from '@/backend/examination/examinationModel';
import { profileRouter } from '@/backend/profile/router';
import type { StudentProfile } from '@/backend/profile/profileModel';
import { classScheduleRouter } from '@/backend/schedule/router';
import type { Weekday } from '@/backend/schedule/classScheduleModel';
import {
  subjectRouter,
} from '@/backend/subject/router';
import type {
  Subject,
  SubjectActivity,
  SubjectActivityCounts,
  SubjectInput,
} from '@/backend/subject/subjectModel';
import CalendarPicker from '@/components/calendar-picker';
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

type Meridiem = 'AM' | 'PM';

type AssignForm = {
  weekday: number;
  start_time: string;
  start_meridiem: Meridiem;
  end_time: string;
  end_meridiem: Meridiem;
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
  start_meridiem: 'AM',
  end_time: '10:00',
  end_meridiem: 'AM',
  location: '',
  title: '',
  description: '',
  due_at: '',
  priority: 'normal',
  content: '',
};

const EXAM_TYPE_OPTIONS: { value: ExamType; label: string }[] = [
  { value: 'quiz', label: 'Quiz' },
  { value: 'midterm', label: 'Midterm' },
  { value: 'final', label: 'Final' },
  { value: 'project', label: 'Project' },
  { value: 'other', label: 'Other' },
];

type ExamForm = {
  title: string;
  exam_type: ExamType;
  description: string;
  exam_date: string;
  start_time: string;
  start_meridiem: Meridiem;
  end_time: string;
  end_meridiem: Meridiem;
  location: string;
  weight: string;
};

const EMPTY_EXAM_FORM: ExamForm = {
  title: '',
  exam_type: 'quiz',
  description: '',
  exam_date: '',
  start_time: '09:00',
  start_meridiem: 'AM',
  end_time: '10:00',
  end_meridiem: 'AM',
  location: '',
  weight: '',
};

/** Formats a countdown label for an exam's days until date. */
function countdownLabel(days: number): string {
  if (days > 1) return `in ${days} days`;
  if (days === 1) return 'tomorrow';
  if (days === 0) return 'today';
  if (days === -1) return 'yesterday';
  return `${Math.abs(days)} days ago`;
}

/** Converts a "HH:MM" 24-hour time plus AM/PM into stored 24-hour "HH:MM". */
function to24Hour(time: string, meridiem: Meridiem): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return time.trim();
  let hours = Number(match[1]);
  const minutes = match[2];
  hours = hours % 12;
  if (meridiem === 'PM') {
    hours += 12;
  }
  return `${String(hours).padStart(2, '0')}:${minutes}`;
}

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

const MERIDIEM_OPTIONS: Meridiem[] = ['AM', 'PM'];

function MeridiemDropdown({
  value,
  onChange,
  label,
}: {
  value: Meridiem;
  onChange: (value: Meridiem) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.dropdown}>
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((current) => !current)}
        style={styles.dropdownTrigger}>
        <Text style={styles.dropdownValue}>{value}</Text>
        <Text style={styles.dropdownCaret}>{open ? '▲' : '▼'}</Text>
      </Pressable>

      {open && (
        <View style={styles.dropdownMenu}>
          {MERIDIEM_OPTIONS.map((option) => {
            const selected = option === value;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected }}
                key={option}
                onPress={() => {
                  onChange(option);
                  setOpen(false);
                }}
                style={[styles.dropdownOption, selected && styles.dropdownOptionActive]}>
                <Text style={[styles.dropdownOptionText, selected && styles.segmentTextActive]}>
                  {option}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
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
  const [subjectFilter, setSubjectFilter] = useState<'active' | 'archived'>('active');
  const [activities, setActivities] = useState<Record<number, SubjectActivity[]>>({});
  const [activityCounts, setActivityCounts] = useState<Record<number, SubjectActivityCounts>>({});
  const [assignTarget, setAssignTarget] = useState<Subject | null>(null);
  const [showAssign, setShowAssign] = useState(false);
  const [assignKind, setAssignKind] = useState<AssignKind>('class');
  const [assignForm, setAssignForm] = useState<AssignForm>(EMPTY_ASSIGN_FORM);
  const [examTarget, setExamTarget] = useState<Subject | null>(null);
  const [showExam, setShowExam] = useState(false);
  const [exams, setExams] = useState<ExaminationEntry[]>([]);
  const [examForm, setExamForm] = useState<ExamForm>(EMPTY_EXAM_FORM);

  const loadSubjects = useCallback(async (id: number, includeArchived = true) => {
    setError(null);
    try {
      const loaded = await subjectRouter.list({ profileId: id, includeArchived });
      setSubjects(loaded);

      const countPairs = await Promise.all(
        loaded.map(async (subject) => {
          try {
            return [subject.id, await subjectRouter.countActivities(subject.id)] as const;
          } catch {
            return [subject.id, null] as const;
          }
        })
      );
      const nextCounts: Record<number, SubjectActivityCounts> = {};
      for (const [subjectId, counts] of countPairs) {
        if (counts) {
          nextCounts[subjectId] = counts;
        }
      }
      setActivityCounts(nextCounts);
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
            start_time: to24Hour(assignForm.start_time, assignForm.start_meridiem),
            end_time: to24Hour(assignForm.end_time, assignForm.end_meridiem),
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

  const openExam = async (subject: Subject) => {
    setExamTarget(subject);
    setExamForm(EMPTY_EXAM_FORM);
    setShowExam(true);
    setError(null);
    try {
      setExams(await examinationRouter.listBySubject(subject.id));
    } catch (examError: unknown) {
      setError(getErrorMessage(examError));
    }
  };

  const closeExam = () => {
    setShowExam(false);
    setExamTarget(null);
    setExamForm(EMPTY_EXAM_FORM);
    setExams([]);
  };

  const saveExam = async () => {
    if (!examTarget) return;

    const startTime = examForm.start_time.trim()
      ? to24Hour(examForm.start_time, examForm.start_meridiem)
      : null;
    const endTime = examForm.end_time.trim()
      ? to24Hour(examForm.end_time, examForm.end_meridiem)
      : null;
    const weight = examForm.weight.trim();

    const input: ExaminationInput = {
      subject_id: examTarget.id,
      title: examForm.title,
      exam_type: examForm.exam_type,
      description: examForm.description.trim() || null,
      exam_date: examForm.exam_date.trim(),
      start_time: startTime,
      end_time: endTime,
      location: examForm.location.trim() || null,
      weight: weight ? Number(weight) : null,
    };

    setBusy(true);
    setError(null);
    try {
      await examinationRouter.create(input);
      setExams(await examinationRouter.listBySubject(examTarget.id));
      setExamForm(EMPTY_EXAM_FORM);
    } catch (examError: unknown) {
      setError(getErrorMessage(examError));
    } finally {
      setBusy(false);
    }
  };

  const removeExam = async (id: number) => {
    if (!examTarget) return;
    setBusy(true);
    setError(null);
    try {
      await examinationRouter.delete(id);
      setExams(await examinationRouter.listBySubject(examTarget.id));
    } catch (examError: unknown) {
      setError(getErrorMessage(examError));
    } finally {
      setBusy(false);
    }
  };

  const activeSubjects = subjects.filter((subject) => !subject.is_archived);
  const archivedSubjects = subjects.filter((subject) => subject.is_archived);
  const visibleSubjects = subjectFilter === 'active' ? activeSubjects : archivedSubjects;
  const totalActivities = Object.values(activityCounts).reduce(
    (sum, counts) => sum + (counts?.total ?? 0),
    0
  );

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
              {/* Overview stats */}
              <View style={styles.statsRow}>
                <View style={[styles.statTile, CardShadow]}>
                  <Ionicons name="albums" size={16} color={Palette.primary} />
                  <Text style={styles.statTileValue}>{activeSubjects.length}</Text>
                  <Text style={styles.statTileLabel}>Active</Text>
                </View>
                <View style={[styles.statTile, CardShadow]}>
                  <Text style={styles.statTileValue}>{totalActivities}</Text>
                  <Text style={styles.statTileLabel}>Activities</Text>
                </View>
                <View style={[styles.statTile, CardShadow]}>
                  <Text style={styles.statTileValue}>{archivedSubjects.length}</Text>
                  <Text style={styles.statTileLabel}>Archived</Text>
                </View>
              </View>

              {/* Filter pills + add button */}
              <View style={styles.filterRow}>
                <View style={styles.filterPills}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: subjectFilter === 'active' }}
                    onPress={() => setSubjectFilter('active')}
                    style={[
                      styles.filterPill,
                      subjectFilter === 'active' && styles.filterPillActive,
                    ]}>
                    <Text
                      style={[
                        styles.filterPillText,
                        subjectFilter === 'active' && styles.filterPillTextActive,
                      ]}>
                      Active
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: subjectFilter === 'archived' }}
                    onPress={() => setSubjectFilter('archived')}
                    style={[
                      styles.filterPill,
                      subjectFilter === 'archived' && styles.filterPillActive,
                    ]}>
                    <Text
                      style={[
                        styles.filterPillText,
                        subjectFilter === 'archived' && styles.filterPillTextActive,
                      ]}>
                      Archived
                    </Text>
                  </Pressable>
                </View>
                <Pressable accessibilityRole="button" onPress={openNew} style={styles.addButton}>
                  <Ionicons name="add" size={16} color={Palette.onPrimary} />
                  <Text style={styles.addButtonText}>Add</Text>
                </Pressable>
              </View>

              {visibleSubjects.length === 0 ? (
                <View style={[styles.emptyCard, CardShadow]}>
                  <Text style={styles.emptyTitle}>
                    {subjectFilter === 'active' ? 'No active subjects' : 'No archived subjects'}
                  </Text>
                  <Text style={styles.emptyText}>
                    {subjectFilter === 'active'
                      ? 'Tap “Add” to create your first subject with a name, code, instructor and color.'
                      : 'Archived subjects will appear here. Tap a subject’s Archive button to store it.'}
                  </Text>
                </View>
              ) : (
                visibleSubjects.map((subject) => (
                  <SubjectCard
                    key={subject.id}
                    activities={activities[subject.id]}
                    counts={activityCounts[subject.id]}
                    expanded={expandedId === subject.id}
                    onAssign={() => openAssign(subject)}
                    onExam={() => void openExam(subject)}
                    onDelete={() => void removeSubject(subject.id)}
                    onEdit={() => openEdit(subject)}
                    onToggleActivities={() => void toggleActivities(subject.id)}
                    onToggleArchive={() => void toggleArchive(subject)}
                    subject={subject}
                  />
                ))
              )}

              {subjectFilter === 'active' && archivedSubjects.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setSubjectFilter('archived')}
                  style={styles.archivedLink}>
                  <Text style={styles.archivedLinkText}>
                    {archivedSubjects.length} archived{' '}
                    {archivedSubjects.length === 1 ? 'subject' : 'subjects'} — view
                  </Text>
                </Pressable>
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
                        placeholder="9:00"
                        value={assignForm.start_time}
                      />
                      <View style={styles.dropdownSpacer}>
                        <MeridiemDropdown
                          label="Start time AM or PM"
                          onChange={(start_meridiem) =>
                            setAssignForm((c) => ({ ...c, start_meridiem }))
                          }
                          value={assignForm.start_meridiem}
                        />
                      </View>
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
                      <View style={styles.dropdownSpacer}>
                        <MeridiemDropdown
                          label="End time AM or PM"
                          onChange={(end_meridiem) =>
                            setAssignForm((c) => ({ ...c, end_meridiem }))
                          }
                          value={assignForm.end_meridiem}
                        />
                      </View>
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
                  <View style={styles.field}>
                    <Text style={styles.fieldLabel}>Due date</Text>
                    <CalendarPicker
                      onChange={(due_at) => setAssignForm((c) => ({ ...c, due_at }))}
                      value={assignForm.due_at}
                    />
                  </View>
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

      <Modal animationType="fade" onRequestClose={closeExam} transparent visible={showExam}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}>
          <Pressable
            accessibilityLabel="Close exam form"
            onPress={closeExam}
            style={styles.modalBackdrop}
          />
          <View style={styles.modalCard}>
            <View style={styles.formHeading}>
              <View style={styles.formHeadingText}>
                <Text style={styles.formTitle}>Exams · {examTarget?.name ?? 'subject'}</Text>
                <Text style={styles.formCaption}>
                  {exams.length} {exams.length === 1 ? 'exam' : 'exams'} scheduled
                </Text>
              </View>
              <Pressable
                accessibilityLabel="Close exam form"
                accessibilityRole="button"
                disabled={busy}
                onPress={closeExam}
                style={styles.closeButton}>
                <Text style={styles.closeButtonText}>×</Text>
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalFormContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={styles.modalScroll}>
              {exams.length > 0 && (
                <View style={styles.examList}>
                  {exams.map((exam) => (
                    <View key={exam.id} style={styles.examRow}>
                      <View style={styles.examCopy}>
                        <Text style={styles.examTitle}>{exam.title}</Text>
                        <Text style={styles.examMeta}>
                          {exam.exam_date}
                          {exam.start_time ? ` · ${exam.start_time}` : ''}
                          {exam.location ? ` · ${exam.location}` : ''}
                        </Text>
                        <Text style={styles.examCountdown}>
                          {countdownLabel(exam.days_until)}
                          {exam.result ? ` · Score ${exam.result.score}/${exam.result.max_score}` : ''}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityLabel={`Delete ${exam.title}`}
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => void removeExam(exam.id)}
                        style={styles.examDelete}>
                        <Ionicons name="close-circle" size={22} color="#D9557A" />
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}

              <FormField
                label="Exam title"
                onChangeText={(title) => setExamForm((c) => ({ ...c, title }))}
                placeholder="e.g. Midterm Exam"
                value={examForm.title}
              />

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Exam type</Text>
                <View style={styles.weekdayRow}>
                  {EXAM_TYPE_OPTIONS.map((option) => {
                    const selected = examForm.exam_type === option.value;
                    return (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        key={option.value}
                        onPress={() => setExamForm((c) => ({ ...c, exam_type: option.value }))}
                        style={[styles.weekdayChip, selected && styles.segmentActive]}>
                        <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <FormField
                autoCapitalize="none"
                label="Exam date (YYYY-MM-DD)"
                onChangeText={(exam_date) => setExamForm((c) => ({ ...c, exam_date }))}
                placeholder="2027-01-15"
                value={examForm.exam_date}
              />

              <View style={styles.formRow}>
                <View style={styles.formColumn}>
                  <FormField
                    autoCapitalize="none"
                    keyboardType="numbers-and-punctuation"
                    label="Start time"
                    onChangeText={(start_time) => setExamForm((c) => ({ ...c, start_time }))}
                    placeholder="9:00"
                    value={examForm.start_time}
                  />
                  <View style={styles.dropdownSpacer}>
                    <MeridiemDropdown
                      label="Exam start time AM or PM"
                      onChange={(start_meridiem) =>
                        setExamForm((c) => ({ ...c, start_meridiem }))
                      }
                      value={examForm.start_meridiem}
                    />
                  </View>
                </View>
                <View style={styles.formColumn}>
                  <FormField
                    autoCapitalize="none"
                    keyboardType="numbers-and-punctuation"
                    label="End time"
                    onChangeText={(end_time) => setExamForm((c) => ({ ...c, end_time }))}
                    placeholder="10:30"
                    value={examForm.end_time}
                  />
                  <View style={styles.dropdownSpacer}>
                    <MeridiemDropdown
                      label="Exam end time AM or PM"
                      onChange={(end_meridiem) => setExamForm((c) => ({ ...c, end_meridiem }))}
                      value={examForm.end_meridiem}
                    />
                  </View>
                </View>
              </View>

              <FormField
                label="Location"
                onChangeText={(location) => setExamForm((c) => ({ ...c, location }))}
                placeholder="e.g. Room 204"
                value={examForm.location}
              />
              <FormField
                keyboardType="numbers-and-punctuation"
                label="Weight (%)"
                onChangeText={(weight) => setExamForm((c) => ({ ...c, weight }))}
                placeholder="e.g. 30"
                value={examForm.weight}
              />
            </ScrollView>

            <View style={styles.formActions}>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={closeExam}
                style={styles.formCancel}>
                <Text style={styles.formCancelText}>Close</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void saveExam()}
                style={[styles.formSave, busy && styles.disabled]}>
                {busy ? (
                  <ActivityIndicator color={Palette.onPrimary} />
                ) : (
                  <Text style={styles.formSaveText}>Add exam</Text>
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
  counts?: SubjectActivityCounts;
  onEdit: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
  onToggleActivities: () => void;
  onAssign: () => void;
  onExam: () => void;
};

function SubjectCard({
  subject,
  expanded,
  activities,
  counts,
  onEdit,
  onToggleArchive,
  onDelete,
  onToggleActivities,
  onAssign,
  onExam,
}: SubjectCardProps) {
  const color = subject.color ?? Palette.primary;
  const archived = Boolean(subject.is_archived);
  const total = counts?.total ?? 0;

  return (
    <View style={[styles.card, CardShadow]}>
      <View style={[styles.colorStripe, { backgroundColor: color }]} />
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${subject.name} subject details`}
        onPress={onToggleActivities}
        style={styles.cardHeader}>
        <View style={[styles.colorDot, { backgroundColor: color }]}>
          <Text style={styles.colorDotText}>
            {(subject.code || subject.name).slice(0, 2).toUpperCase()}
          </Text>
        </View>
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
        <View style={[styles.chevron, expanded && styles.chevronOpen]}>
          <Ionicons name="chevron-forward" size={20} color={Palette.muted} />
        </View>
      </Pressable>

      <View style={styles.primaryActions}>
        <Pressable
          accessibilityLabel="Assign class, assignment or note"
          accessibilityRole="button"
          onPress={onAssign}
          style={[styles.tileAction, { backgroundColor: Palette.primaryTint }]}>
          <Ionicons name="add" size={20} color={Palette.primary} />
          <Text style={styles.tileLabel}>Assign</Text>
        </Pressable>
        <Pressable
          accessibilityLabel="Manage exams"
          accessibilityRole="button"
          onPress={onExam}
          style={[styles.tileAction, { backgroundColor: Palette.peachSoft }]}>
          <Ionicons name="clipboard" size={20} color="#B2602A" />
          <Text style={styles.tileLabel}>Exam</Text>
        </Pressable>
        <Pressable
          accessibilityLabel="View activities"
          accessibilityRole="button"
          onPress={onToggleActivities}
          style={[
            styles.tileAction,
            { backgroundColor: expanded ? Palette.primary : Palette.mintSoft },
          ]}>
          <Ionicons
            name="albums"
            size={20}
            color={expanded ? Palette.onPrimary : Palette.mint}
          />
          <Text style={[styles.tileLabel, expanded && styles.tileLabelActive]}>
            {expanded ? 'Hide' : 'Activity'}
          </Text>
          {total > 0 && (
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{total}</Text>
            </View>
          )}
        </Pressable>
      </View>

      <View style={styles.secondaryActions}>
        <Pressable
          accessibilityRole="button"
          onPress={onEdit}
          style={styles.secondaryAction}>
          <Ionicons name="create-outline" size={15} color={Palette.muted} />
          <Text style={styles.secondaryActionText}>Edit</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onToggleArchive}
          style={styles.secondaryAction}>
          <Ionicons name="archive-outline" size={15} color={Palette.muted} />
          <Text style={styles.secondaryActionText}>
            {archived ? 'Unarchive' : 'Archive'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onDelete}
          style={styles.secondaryAction}>
          <Ionicons name="trash-outline" size={15} color="#D9557A" />
          <Text style={[styles.secondaryActionText, styles.danger]}>Delete</Text>
        </Pressable>
      </View>

      {expanded && (
        <View style={styles.activityList}>
          {counts && (
            <View style={styles.countSummary}>
              <Text style={styles.countSummaryText}>
                {counts.schedules} {counts.schedules === 1 ? 'class' : 'classes'} ·{' '}
                {counts.assignments}{' '}
                {counts.assignments === 1 ? 'assignment' : 'assignments'} · {counts.notes}{' '}
                {counts.notes === 1 ? 'note' : 'notes'}
              </Text>
            </View>
          )}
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
    alignItems: 'center',
    backgroundColor: Palette.primary,
    borderRadius: 16,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  addButtonText: {
    color: Palette.onPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statTile: {
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderRadius: 18,
    flex: 1,
    paddingVertical: 12,
  },
  statTileValue: {
    color: Palette.ink,
    fontSize: 20,
    fontWeight: '900',
  },
  statTileLabel: {
    color: Palette.muted,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1,
  },
  filterRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  filterPills: {
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 14,
    flexDirection: 'row',
    padding: 4,
  },
  filterPill: {
    borderRadius: 11,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  filterPillActive: {
    backgroundColor: Palette.primary,
  },
  filterPillText: {
    color: Palette.inkSoft,
    fontSize: 12,
    fontWeight: '800',
  },
  filterPillTextActive: {
    color: Palette.onPrimary,
  },
  archivedLink: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  archivedLinkText: {
    color: Palette.muted,
    fontSize: 12,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: 20,
    overflow: 'hidden',
    padding: 15,
    paddingLeft: 20,
  },
  colorStripe: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    top: 0,
    width: 6,
  },
  cardHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  colorDot: {
    alignItems: 'center',
    borderRadius: 15,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  colorDotText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  chevron: {
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
  chevronOpen: {
    transform: [{ rotate: '90deg' }],
  },
  tileAction: {
    alignItems: 'center',
    borderRadius: 16,
    flex: 1,
    gap: 4,
    justifyContent: 'center',
    minHeight: 66,
    paddingVertical: 10,
    position: 'relative',
  },
  tileLabel: {
    color: Palette.inkSoft,
    fontSize: 11,
    fontWeight: '800',
  },
  tileLabelActive: {
    color: Palette.onPrimary,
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
  primaryActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  primaryAction: {
    alignItems: 'center',
    backgroundColor: Palette.primaryTint,
    borderRadius: 14,
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  primaryActionActive: {
    backgroundColor: Palette.primary,
  },
  primaryActionIcon: {
    color: Palette.primaryDeep,
    fontSize: 15,
    fontWeight: '800',
  },
  primaryActionText: {
    color: Palette.primaryDeep,
    fontSize: 13,
    fontWeight: '800',
  },
  primaryActionTextActive: {
    color: Palette.onPrimary,
  },
  secondaryActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  secondaryAction: {
    alignItems: 'center',
    borderRadius: 10,
    flex: 1,
    flexDirection: 'row',
    gap: 4,
    justifyContent: 'center',
    paddingVertical: 7,
  },
  secondaryActionText: {
    color: Palette.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  countBadge: {
    alignItems: 'center',
    backgroundColor: '#F58FC4',
    borderRadius: 9,
    justifyContent: 'center',
    minWidth: 18,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  countBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  countSummary: {
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  countSummaryText: {
    color: Palette.inkSoft,
    fontSize: 11,
    fontWeight: '600',
  },
  examList: {
    gap: 8,
  },
  examRow: {
    alignItems: 'center',
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 12,
    flexDirection: 'row',
    gap: 10,
    padding: 12,
  },
  examCopy: {
    flex: 1,
    gap: 2,
  },
  examTitle: {
    color: Palette.ink,
    fontSize: 13,
    fontWeight: '800',
  },
  examMeta: {
    color: Palette.inkSoft,
    fontSize: 11,
  },
  examCountdown: {
    color: Palette.primaryDeep,
    fontSize: 11,
    fontWeight: '700',
  },
  examDelete: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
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
  dropdownSpacer: {
    marginTop: 6,
  },
  dropdown: {
    position: 'relative',
    zIndex: 10,
  },
  dropdownTrigger: {
    alignItems: 'center',
    backgroundColor: Palette.surfaceMuted,
    borderColor: Palette.border,
    borderRadius: 14,
    borderWidth: 1.5,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  dropdownValue: {
    color: Palette.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  dropdownCaret: {
    color: Palette.muted,
    fontSize: 10,
  },
  dropdownMenu: {
    backgroundColor: Palette.surface,
    borderColor: Palette.border,
    borderRadius: 14,
    borderWidth: 1.5,
    elevation: 8,
    left: 0,
    marginTop: 4,
    overflow: 'hidden',
    position: 'absolute',
    right: 0,
    shadowColor: '#8A78C8',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    top: '100%',
    zIndex: 20,
  },
  dropdownOption: {
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  dropdownOptionActive: {
    backgroundColor: Palette.primary,
  },
  dropdownOptionText: {
    color: Palette.ink,
    fontSize: 14,
    fontWeight: '700',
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
