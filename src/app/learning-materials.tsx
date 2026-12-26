import { Directory, File, Paths } from 'expo-file-system';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { extractAndQuiz } from '@/backend/api';
import {
  getQuizForMaterial,
  saveGeneratedQuiz,
  type QuizWithQuestions,
} from '@/backend/learningMaterial/quizPersistence';
import { learningMaterialRouter } from '@/backend/learningMaterial/router';
import type {
  LearningMaterialEntry,
  ProcessingStatus,
} from '@/backend/learningMaterial/learningMaterialModel';
import { profileRouter } from '@/backend/profile/router';
import type { StudentProfile } from '@/backend/profile/profileModel';
import { subjectRouter } from '@/backend/subject/router';
import type { Subject } from '@/backend/subject/subjectModel';
import { CardShadow, Palette } from '@/constants/theme';
import { useAppearance } from '@/contexts/appearance-context';

const STATUS_LABELS: Record<ProcessingStatus, string> = {
  pending: 'Pending',
  processing: 'Processing',
  completed: 'Completed',
  failed: 'Failed',
};

const STATUS_COLORS: Record<ProcessingStatus, string> = {
  pending: '#F5A623',
  processing: '#4F8BFF',
  completed: '#3FB984',
  failed: '#D9557A',
};

type PickedPdf = {
  uri: string;
  name: string;
  size: number | null;
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong with your materials.';
}

function formatBytes(bytes: number | null): string {
  if (bytes === null) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function LearningMaterialsScreen() {
  const appearance = useAppearance();
  const [profileId, setProfileId] = useState<number | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [materials, setMaterials] = useState<LearningMaterialEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [picked, setPicked] = useState<PickedPdf | null>(null);
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState<number | null>(null);

  const [showQuiz, setShowQuiz] = useState(false);
  const [quizMaterialTitle, setQuizMaterialTitle] = useState('');
  const [quiz, setQuiz] = useState<QuizWithQuestions | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [currentQuestion, setCurrentQuestion] = useState(0);

  const loadAll = useCallback(async (id: number) => {
    setError(null);
    try {
      const [loadedSubjects, loadedMaterials] = await Promise.all([
        subjectRouter.list({ profileId: id, includeArchived: true }),
        learningMaterialRouter.listByUser(id),
      ]);
      setSubjects(loadedSubjects);
      setMaterials(loadedMaterials);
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
        await loadAll(first.id);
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
  }, [loadAll]);

  const openForm = () => {
    setPicked(null);
    setTitle('');
    setSubjectId(subjects.find((s) => !s.is_archived)?.id ?? null);
    setShowForm(true);
    setError(null);
  };

  const closeForm = () => {
    setShowForm(false);
    setPicked(null);
    setTitle('');
  };

  const pickPdf = async () => {
    setError(null);
    try {
      const result = await File.pickFileAsync({
        mimeTypes: ['application/pdf'],
        multipleFiles: false,
      });
      if (result.canceled || !result.result) return;

      const asset = Array.isArray(result.result) ? result.result[0] : result.result;
      if (!asset) return;

      // The picker is already filtered to application/pdf. Some Android pickers
      // return a name without the ".pdf" extension, so only reject when a clear
      // non-PDF extension is present.
      const lowerName = asset.name.toLowerCase();
      const hasExtension = /\.[a-z0-9]+$/.test(lowerName);
      if (hasExtension && !lowerName.endsWith('.pdf')) {
        setError('Please choose a PDF file.');
        return;
      }

      const displayName = lowerName.endsWith('.pdf') ? asset.name : `${asset.name}.pdf`;
      setPicked({ uri: asset.uri, name: displayName, size: asset.size ?? null });
      if (!title.trim()) {
        setTitle(displayName.replace(/\.pdf$/i, ''));
      }
    } catch (pickError: unknown) {
      setError(getErrorMessage(pickError));
    }
  };

  /**
   * Send a material's stored PDF to the Render backend for extraction + quiz
   * generation. Safe to call again to retry a failed/pending upload.
   */
  const syncMaterial = async (material: LearningMaterialEntry) => {
    if (profileId === null) {
      throw new Error('Create a student profile before syncing materials.');
    }

    await learningMaterialRouter.setProcessingStatus(material.id, 'processing');
    try {
      const result = await extractAndQuiz(material.storage_path, material.file_name, 5, 'medium');
      await saveGeneratedQuiz({
        userId: profileId,
        materialId: material.id,
        subjectId: material.subject_id,
        title: `${material.title} — Quiz`,
        difficulty: 'medium',
        questions: result.questions,
      });
      await learningMaterialRouter.setProcessingStatus(
        material.id,
        'completed',
        result.page_count
      );
    } catch (aiError: unknown) {
      await learningMaterialRouter.setProcessingStatus(material.id, 'failed');
      throw aiError;
    }
  };

  const retrySync = async (material: LearningMaterialEntry) => {
    if (profileId === null) return;
    setBusy(true);
    setError(null);
    try {
      await syncMaterial(material);
      await loadAll(profileId);
    } catch (retryError: unknown) {
      setError(getErrorMessage(retryError));
      await loadAll(profileId);
    } finally {
      setBusy(false);
    }
  };

  const openQuiz = async (material: LearningMaterialEntry) => {
    setError(null);
    setQuizMaterialTitle(material.title);
    setQuiz(null);
    setAnswers({});
    setSubmitted(false);
    setCurrentQuestion(0);
    setQuizLoading(true);
    setShowQuiz(true);
    try {
      const loaded = await getQuizForMaterial(material.id);
      setQuiz(loaded);
    } catch (quizError: unknown) {
      setError(getErrorMessage(quizError));
    } finally {
      setQuizLoading(false);
    }
  };

  const closeQuiz = () => {
    setShowQuiz(false);
    setQuiz(null);
    setAnswers({});
    setSubmitted(false);
    setCurrentQuestion(0);
  };

  const selectAnswer = (questionId: number, choice: string) => {
    setAnswers((current) => ({ ...current, [questionId]: choice }));
  };

  const submitQuiz = () => {
    setSubmitted(true);
    setCurrentQuestion(0);
  };

  const quizCorrectCount = quiz
    ? quiz.questions.filter(
        (question) => answers[question.id] === (question.correct_answer ?? '')
      ).length
    : 0;

  const saveMaterial = async () => {
    if (profileId === null) {
      setError('Create a student profile before uploading materials.');
      return;
    }
    if (!picked) {
      setError('Choose a PDF file to upload.');
      return;
    }
    if (!title.trim()) {
      setError('Give your material a title.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const dir = new Directory(Paths.document, 'learning-materials');
      if (!dir.exists) {
        dir.create();
      }
      const safeName = `${Date.now()}-${picked.name.replace(/[^\w.\-]+/g, '_')}`;
      const destination = new File(dir, safeName);
      try {
        const source = new File(picked.uri);
        await source.copy(destination);
      } catch (copyError: unknown) {
        console.warn('[learning-materials] copy failed:', copyError);
        throw new Error(
          `Could not save the selected PDF: ${getErrorMessage(copyError)}`
        );
      }

      const created = await learningMaterialRouter.create({
        user_id: profileId,
        subject_id: subjectId,
        title: title.trim(),
        file_name: picked.name,
        storage_path: destination.uri,
        file_size: picked.size,
        page_count: null,
        checksum: null,
        processing_status: 'pending',
      });

      closeForm();
      await loadAll(profileId);

      // Send the PDF to the AI backend for text extraction + quiz generation.
      await syncMaterial(created);
      await loadAll(profileId);
    } catch (saveError: unknown) {
      setError(getErrorMessage(saveError));
    } finally {
      setBusy(false);
    }
  };

  const removeMaterial = async (material: LearningMaterialEntry) => {
    if (profileId === null) return;
    setBusy(true);
    setError(null);
    try {
      try {
        const stored = new File(material.storage_path);
        if (stored.exists) {
          stored.delete();
        }
      } catch {
        // Ignore missing local files — still remove the record.
      }
      await learningMaterialRouter.delete(material.id);
      await loadAll(profileId);
    } catch (deleteError: unknown) {
      setError(getErrorMessage(deleteError));
    } finally {
      setBusy(false);
    }
  };

  const renameMaterial = async (material: LearningMaterialEntry) => {
    if (profileId === null) return;
    const nextTitle = `${material.title} (copy)`;
    setBusy(true);
    setError(null);
    try {
      await learningMaterialRouter.update(material.id, {
        subject_id: material.subject_id,
        title: nextTitle,
        processing_status: material.processing_status,
        page_count: material.page_count,
      });
      await loadAll(profileId);
    } catch (updateError: unknown) {
      setError(getErrorMessage(updateError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: appearance.backgroundColor }]}>
      <View style={styles.blob} pointerEvents="none" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.heading}>
            <Text style={styles.eyebrow}>LEARNING MATERIALS</Text>
            <Text style={styles.title}>PDF library</Text>
            <Text style={styles.subtitle}>
              Upload PDFs and attach them to a subject for AI-powered review.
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
              <Text style={styles.loadingText}>Loading materials…</Text>
            </View>
          ) : profileId === null ? (
            <View style={[styles.emptyCard, CardShadow]}>
              <Text style={styles.emptyTitle}>No student profile yet</Text>
              <Text style={styles.emptyText}>
                Create a student profile first, then upload learning materials.
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.listHeader}>
                <View>
                  <Text style={styles.sectionTitle}>Uploaded PDFs</Text>
                  <Text style={styles.sectionCaption}>
                    {materials.length} {materials.length === 1 ? 'material' : 'materials'}
                  </Text>
                </View>
                <Pressable accessibilityRole="button" onPress={openForm} style={styles.addButton}>
                  <Text style={styles.addButtonText}>＋ Upload PDF</Text>
                </Pressable>
              </View>

              {materials.length === 0 && (
                <View style={[styles.emptyCard, CardShadow]}>
                  <Text style={styles.emptyTitle}>No materials yet</Text>
                  <Text style={styles.emptyText}>
                    Tap “Upload PDF” to add your first learning material.
                  </Text>
                </View>
              )}

              {materials.map((material) => (
                <View key={material.id} style={[styles.card, CardShadow]}>
                  <View style={styles.cardHeader}>
                    <View style={styles.pdfIcon}>
                      <Text style={styles.pdfIconText}>PDF</Text>
                    </View>
                    <View style={styles.cardCopy}>
                      <Text style={styles.cardTitle}>{material.title}</Text>
                      <Text style={styles.cardMeta}>
                        {[material.subject_name, formatBytes(material.file_size)]
                          .filter(Boolean)
                          .join(' · ') || material.file_name}
                      </Text>
                      <View style={styles.statusRow}>
                        <View
                          style={[
                            styles.statusDot,
                            { backgroundColor: STATUS_COLORS[material.processing_status] },
                          ]}
                        />
                        <Text style={styles.statusText}>
                          {STATUS_LABELS[material.processing_status]}
                        </Text>
                      </View>
                    </View>
                  </View>
                  <View style={styles.cardActions}>
                    {material.processing_status === 'completed' && (
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => void openQuiz(material)}
                        style={[styles.cardAction, styles.quizAction]}>
                        <Text style={[styles.cardActionText, styles.quizActionText]}>
                          Take quiz
                        </Text>
                      </Pressable>
                    )}
                    {(material.processing_status === 'failed' ||
                      material.processing_status === 'pending') && (
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => void retrySync(material)}
                        style={[styles.cardAction, styles.retryAction]}>
                        <Text style={[styles.cardActionText, styles.retryText]}>
                          {material.processing_status === 'failed' ? 'Retry sync' : 'Sync now'}
                        </Text>
                      </Pressable>
                    )}
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => void renameMaterial(material)}
                      style={styles.cardAction}>
                      <Text style={styles.cardActionText}>Rename</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => void removeMaterial(material)}
                      style={styles.cardAction}>
                      <Text style={[styles.cardActionText, styles.danger]}>Delete</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      <Modal animationType="fade" onRequestClose={closeForm} transparent visible={showForm}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}>
          <Pressable
            accessibilityLabel="Close upload form"
            onPress={closeForm}
            style={styles.modalBackdrop}
          />
          <View style={styles.modalCard}>
            <View style={styles.formHeading}>
              <View style={styles.formHeadingText}>
                <Text style={styles.formTitle}>Upload a PDF</Text>
                <Text style={styles.formCaption}>Attach it to a subject.</Text>
              </View>
              <Pressable
                accessibilityLabel="Close upload form"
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
              <Pressable
                accessibilityRole="button"
                onPress={() => void pickPdf()}
                style={styles.pickButton}>
                <Text style={styles.pickButtonText}>
                  {picked ? `✓ ${picked.name}` : '＋ Choose PDF file'}
                </Text>
              </Pressable>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Title</Text>
                <TextInput
                  accessibilityLabel="Material title"
                  onChangeText={setTitle}
                  placeholder="e.g. Chapter 3 — Kinematics"
                  placeholderTextColor={Palette.muted}
                  style={styles.input}
                  value={title}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Subject</Text>
                <View style={styles.subjectList}>
                  {subjects
                    .filter((subject) => !subject.is_archived)
                    .map((subject) => {
                      const selected = subjectId === subject.id;
                      return (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          key={subject.id}
                          onPress={() => setSubjectId(subject.id)}
                          style={[styles.subjectChip, selected && styles.subjectChipActive]}>
                          <Text
                            style={[
                              styles.subjectChipText,
                              selected && styles.subjectChipTextActive,
                            ]}>
                            {subject.name}
                          </Text>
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
                onPress={() => void saveMaterial()}
                style={[styles.formSave, busy && styles.disabled]}>
                {busy ? (
                  <ActivityIndicator color={Palette.onPrimary} />
                ) : (
                  <Text style={styles.formSaveText}>Upload</Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal animationType="fade" onRequestClose={closeQuiz} transparent visible={showQuiz}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}>
          <Pressable
            accessibilityLabel="Close quiz"
            onPress={closeQuiz}
            style={styles.modalBackdrop}
          />
          <View style={styles.modalCard}>
            <View style={styles.formHeading}>
              <View style={styles.formHeadingText}>
                <Text style={styles.formTitle}>Quiz</Text>
                <Text style={styles.formCaption}>{quizMaterialTitle}</Text>
              </View>
              <Pressable
                accessibilityLabel="Close quiz"
                accessibilityRole="button"
                onPress={closeQuiz}
                style={styles.closeButton}>
                <Text style={styles.closeButtonText}>×</Text>
              </Pressable>
            </View>

            {quizLoading ? (
              <View style={styles.quizLoading}>
                <ActivityIndicator color={Palette.primary} />
                <Text style={styles.loadingText}>Loading quiz…</Text>
              </View>
            ) : !quiz || quiz.questions.length === 0 ? (
              <View style={styles.quizLoading}>
                <Text style={styles.emptyText}>
                  No quiz questions were generated for this material yet.
                </Text>
              </View>
            ) : submitted ? (
              <ScrollView
                contentContainerStyle={styles.modalFormContent}
                showsVerticalScrollIndicator={false}
                style={styles.modalScroll}>
                <View style={styles.quizResultBanner}>
                  <Text style={styles.quizResultScore}>
                    {quizCorrectCount} / {quiz.questions.length}
                  </Text>
                  <Text style={styles.quizResultLabel}>correct answers</Text>
                </View>
                {quiz.questions.map((question, index) => {
                  const selected = answers[question.id];
                  const correct = question.correct_answer ?? '';
                  return (
                    <View key={question.id} style={styles.quizReviewItem}>
                      <Text style={styles.quizQuestionText}>
                        {index + 1}. {question.question_text}
                      </Text>
                      <Text
                        style={[
                          styles.quizReviewAnswer,
                          selected === correct ? styles.quizCorrect : styles.quizWrong,
                        ]}>
                        Your answer: {selected || '—'}
                      </Text>
                      {selected !== correct && (
                        <Text style={[styles.quizReviewAnswer, styles.quizCorrect]}>
                          Correct answer: {correct}
                        </Text>
                      )}
                      {question.explanation ? (
                        <Text style={styles.quizExplanation}>{question.explanation}</Text>
                      ) : null}
                    </View>
                  );
                })}
                <View style={styles.formActions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setSubmitted(false);
                      setAnswers({});
                      setCurrentQuestion(0);
                    }}
                    style={styles.formCancel}>
                    <Text style={styles.formCancelText}>Retake</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={closeQuiz}
                    style={styles.formSave}>
                    <Text style={styles.formSaveText}>Done</Text>
                  </Pressable>
                </View>
              </ScrollView>
            ) : (
              <ScrollView
                contentContainerStyle={styles.modalFormContent}
                showsVerticalScrollIndicator={false}
                style={styles.modalScroll}>
                <Text style={styles.quizProgress}>
                  Question {currentQuestion + 1} of {quiz.questions.length}
                </Text>
                {(() => {
                  const question = quiz.questions[currentQuestion];
                  const selected = answers[question.id];
                  return (
                    <View style={styles.quizCard}>
                      <Text style={styles.quizQuestionText}>{question.question_text}</Text>
                      {question.choices.map((choice) => {
                        const isSelected = selected === choice;
                        return (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityState={{ selected: isSelected }}
                            key={choice}
                            onPress={() => selectAnswer(question.id, choice)}
                            style={[styles.quizChoice, isSelected && styles.quizChoiceSelected]}>
                            <Text
                              style={[
                                styles.quizChoiceText,
                                isSelected && styles.quizChoiceTextSelected,
                              ]}>
                              {choice}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  );
                })()}
                <View style={styles.formActions}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={currentQuestion === 0}
                    onPress={() => setCurrentQuestion((c) => Math.max(0, c - 1))}
                    style={[styles.formCancel, currentQuestion === 0 && styles.disabled]}>
                    <Text style={styles.formCancelText}>Back</Text>
                  </Pressable>
                  {currentQuestion < quiz.questions.length - 1 ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        setCurrentQuestion((c) => Math.min(quiz.questions.length - 1, c + 1))
                      }
                      style={styles.formSave}>
                      <Text style={styles.formSaveText}>Next</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      onPress={submitQuiz}
                      style={styles.formSave}>
                      <Text style={styles.formSaveText}>Submit</Text>
                    </Pressable>
                  )}
                </View>
              </ScrollView>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  pdfIcon: {
    alignItems: 'center',
    backgroundColor: Palette.pinkSoft,
    borderRadius: 12,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  pdfIconText: {
    color: Palette.pink,
    fontSize: 11,
    fontWeight: '900',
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
  statusRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    marginTop: 3,
  },
  statusDot: {
    borderRadius: 4,
    height: 8,
    width: 8,
  },
  statusText: {
    color: Palette.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  cardAction: {
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  cardActionText: {
    color: Palette.primaryDeep,
    fontSize: 12,
    fontWeight: '700',
  },
  retryAction: {
    backgroundColor: Palette.primaryTint,
  },
  retryText: {
    color: Palette.primaryDeep,
    fontWeight: '800',
  },
  quizAction: {
    backgroundColor: Palette.primary,
  },
  quizActionText: {
    color: Palette.onPrimary,
    fontWeight: '800',
  },
  danger: {
    color: '#D9557A',
  },
  quizLoading: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 12,
  },
  quizProgress: {
    color: Palette.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  quizCard: {
    gap: 10,
  },
  quizQuestionText: {
    color: Palette.ink,
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 21,
  },
  quizChoice: {
    backgroundColor: Palette.surfaceMuted,
    borderColor: Palette.border,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  quizChoiceSelected: {
    backgroundColor: Palette.primaryTint,
    borderColor: Palette.primary,
  },
  quizChoiceText: {
    color: Palette.ink,
    fontSize: 13,
    fontWeight: '600',
  },
  quizChoiceTextSelected: {
    color: Palette.primaryDeep,
    fontWeight: '800',
  },
  quizResultBanner: {
    alignItems: 'center',
    backgroundColor: Palette.primary,
    borderRadius: 18,
    paddingVertical: 16,
  },
  quizResultScore: {
    color: Palette.onPrimary,
    fontSize: 26,
    fontWeight: '900',
  },
  quizResultLabel: {
    color: '#E6E0FF',
    fontSize: 12,
    fontWeight: '700',
  },
  quizReviewItem: {
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 14,
    gap: 4,
    padding: 12,
  },
  quizReviewAnswer: {
    fontSize: 12,
    fontWeight: '700',
  },
  quizCorrect: {
    color: '#2E9E70',
  },
  quizWrong: {
    color: '#D9557A',
  },
  quizExplanation: {
    color: Palette.muted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 2,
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
  modalScroll: {
    flexShrink: 1,
  },
  pickButton: {
    alignItems: 'center',
    backgroundColor: Palette.primaryTint,
    borderRadius: 14,
    paddingVertical: 14,
  },
  pickButtonText: {
    color: Palette.primaryDeep,
    fontSize: 13,
    fontWeight: '800',
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    color: Palette.muted,
    fontSize: 11,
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
  subjectList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  subjectChip: {
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  subjectChipActive: {
    backgroundColor: Palette.primary,
  },
  subjectChipText: {
    color: Palette.inkSoft,
    fontSize: 12,
    fontWeight: '700',
  },
  subjectChipTextActive: {
    color: Palette.onPrimary,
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
