import Ionicons from '@expo/vector-icons/Ionicons';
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

import {
  QUESTION_TYPE_META,
  extractAndQuiz,
  type DifficultyLevel,
  type GeneratedQuestion,
  type QuestionType,
} from '@/backend/api';
import {
  deleteQuiz,
  deleteQuizzesForMaterial,
  finalizeQuiz,
  getQuizById,
  getQuizForMaterial,
  listQuizzesByUser,
  saveGeneratedQuiz,
  type QuizSummary,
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
import QuizBlocksGame from '@/components/quiz-blocks-game';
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
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [tab, setTab] = useState<'quizzes' | 'pdfs'>('quizzes');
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

  // Quiz Blocks game state.
  const [showGame, setShowGame] = useState(false);
  const [gameQuiz, setGameQuiz] = useState<QuizWithQuestions | null>(null);

  // Quiz generator configuration.
  const [generatorTarget, setGeneratorTarget] = useState<LearningMaterialEntry | null>(null);
  const [showGenerator, setShowGenerator] = useState(false);
  const [genCount, setGenCount] = useState(10);
  const [genDifficulty, setGenDifficulty] = useState<DifficultyLevel>('medium');
  const [genTypes, setGenTypes] = useState<QuestionType[]>(['multiple_choice']);
  const [genScope, setGenScope] = useState<'entire' | 'pages'>('entire');
  const [genPageStart, setGenPageStart] = useState('1');
  const [genPageEnd, setGenPageEnd] = useState('1');
  const [genBusy, setGenBusy] = useState(false);

  // Draft review state.
  const [draftQuestions, setDraftQuestions] = useState<GeneratedQuestion[]>([]);
  const [draftQuizId, setDraftQuizId] = useState<number | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<GeneratedQuestion | null>(null);

  const loadAll = useCallback(async (id: number) => {
    setError(null);
    try {
      const [loadedSubjects, loadedMaterials, loadedQuizzes] = await Promise.all([
        subjectRouter.list({ profileId: id, includeArchived: true }),
        learningMaterialRouter.listByUser(id),
        listQuizzesByUser(id),
      ]);
      setSubjects(loadedSubjects);
      setMaterials(loadedMaterials);
      setQuizzes(loadedQuizzes);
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
   * Send a material's stored PDF to the Render backend for extraction, then
   * store the generated questions as a draft quiz for review.
   */
  const syncMaterial = async (
    material: LearningMaterialEntry,
    config: {
      questionCount: number;
      difficulty: DifficultyLevel;
      questionTypes: QuestionType[];
      pages: number[];
    }
  ) => {
    if (profileId === null) {
      throw new Error('Create a student profile before syncing materials.');
    }

    await learningMaterialRouter.setProcessingStatus(material.id, 'processing');
    try {
      const result = await extractAndQuiz(material.storage_path, material.file_name, {
        questionCount: config.questionCount,
        difficulty: config.difficulty,
        questionTypes: config.questionTypes,
        pages: config.pages,
      });
      const saved = await saveGeneratedQuiz({
        userId: profileId,
        materialId: material.id,
        subjectId: material.subject_id,
        title: `${material.title} — Quiz`,
        difficulty: config.difficulty,
        questions: result.questions,
        status: 'draft',
      });
      await learningMaterialRouter.setProcessingStatus(
        material.id,
        'completed',
        result.page_count
      );
      return { quizId: saved.quizId, questions: result.questions };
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
      const result = await syncMaterial(material, {
        questionCount: 10,
        difficulty: 'medium',
        questionTypes: ['multiple_choice'],
        pages: [],
      });
      setDraftQuizId(result.quizId);
      setDraftQuestions(result.questions);
      await loadAll(profileId);
    } catch (retryError: unknown) {
      setError(getErrorMessage(retryError));
      await loadAll(profileId);
    } finally {
      setBusy(false);
    }
  };

  const openGenerator = (material: LearningMaterialEntry) => {
    setGeneratorTarget(material);
    setGenCount(10);
    setGenDifficulty('medium');
    setGenTypes(['multiple_choice']);
    setGenScope('entire');
    setGenPageStart('1');
    setGenPageEnd(material.page_count ? String(material.page_count) : '1');
    setDraftQuestions([]);
    setDraftQuizId(null);
    setEditingIndex(null);
    setEditDraft(null);
    setShowGenerator(true);
    setError(null);
  };

  const closeGenerator = () => {
    setShowGenerator(false);
    setGeneratorTarget(null);
    setDraftQuestions([]);
    setDraftQuizId(null);
    setEditingIndex(null);
    setEditDraft(null);
  };

  const toggleGenType = (type: QuestionType) => {
    setGenTypes((current) =>
      current.includes(type)
        ? current.filter((t) => t !== type)
        : [...current, type]
    );
  };

  const generateDraft = async () => {
    if (!generatorTarget) return;
    if (genTypes.length === 0) {
      setError('Choose at least one question type.');
      return;
    }

    let pages: number[] = [];
    if (genScope === 'pages') {
      const start = Math.max(1, Number(genPageStart) || 1);
      const end = Math.max(start, Number(genPageEnd) || start);
      for (let p = start; p <= end; p += 1) {
        pages.push(p);
      }
    }

    setGenBusy(true);
    setError(null);
    try {
      // If a previous draft exists for this material, remove it first.
      if (draftQuizId !== null) {
        await deleteQuiz(draftQuizId);
        setDraftQuizId(null);
      }
      const result = await syncMaterial(generatorTarget, {
        questionCount: genCount,
        difficulty: genDifficulty,
        questionTypes: genTypes,
        pages,
      });
      if (profileId !== null) {
        await loadAll(profileId);
      }
      setDraftQuizId(result.quizId);
      setDraftQuestions(result.questions);
    } catch (genError: unknown) {
      setError(getErrorMessage(genError));
    } finally {
      setGenBusy(false);
    }
  };

  const removeDraftQuestion = async (index: number) => {
    if (!generatorTarget) return;
    const remaining = draftQuestions.filter((_, i) => i !== index);
    setDraftQuestions(remaining);
    // Persist the removal by rewriting the draft quiz.
    if (draftQuizId !== null) {
      await deleteQuiz(draftQuizId);
      setDraftQuizId(null);
    }
    if (remaining.length > 0 && profileId !== null) {
      const saved = await saveGeneratedQuiz({
        userId: profileId,
        materialId: generatorTarget.id,
        subjectId: generatorTarget.subject_id,
        title: `${generatorTarget.title} — Quiz`,
        difficulty: genDifficulty,
        questions: remaining,
        status: 'draft',
      });
      setDraftQuizId(saved.quizId);
    }
  };

  const startEditDraft = (index: number) => {
    setEditingIndex(index);
    setEditDraft({ ...draftQuestions[index], choices: [...draftQuestions[index].choices] });
  };

  const cancelEditDraft = () => {
    setEditingIndex(null);
    setEditDraft(null);
  };

  const saveEditDraft = async () => {
    if (editingIndex === null || !editDraft || !generatorTarget) return;
    const next = draftQuestions.map((q, i) => (i === editingIndex ? editDraft : q));
    setDraftQuestions(next);
    setEditingIndex(null);
    setEditDraft(null);
    if (draftQuizId !== null) {
      await deleteQuiz(draftQuizId);
      setDraftQuizId(null);
    }
    if (next.length > 0 && profileId !== null) {
      const saved = await saveGeneratedQuiz({
        userId: profileId,
        materialId: generatorTarget.id,
        subjectId: generatorTarget.subject_id,
        title: `${generatorTarget.title} — Quiz`,
        difficulty: genDifficulty,
        questions: next,
        status: 'draft',
      });
      setDraftQuizId(saved.quizId);
    }
  };

  const finalizeDraft = async () => {
    if (draftQuizId === null) return;
    if (draftQuestions.length === 0) {
      setError('Add at least one question before saving the quiz.');
      return;
    }
    setGenBusy(true);
    setError(null);
    try {
      await finalizeQuiz(draftQuizId);
      if (profileId !== null) {
        await loadAll(profileId);
      }
      closeGenerator();
      setTab('quizzes');
    } catch (finalizeError: unknown) {
      setError(getErrorMessage(finalizeError));
    } finally {
      setGenBusy(false);
    }
  };

  const openQuizForMaterial = async (material: LearningMaterialEntry) => {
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

  const openQuizById = async (summary: QuizSummary) => {
    setError(null);
    setQuizMaterialTitle(summary.title);
    setQuiz(null);
    setAnswers({});
    setSubmitted(false);
    setCurrentQuestion(0);
    setQuizLoading(true);
    setShowQuiz(true);
    try {
      const loaded = await getQuizById(summary.id);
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

  const openGameForMaterial = async (material: LearningMaterialEntry) => {
    setError(null);
    setGameQuiz(null);
    setShowGame(true);
    try {
      const loaded = await getQuizForMaterial(material.id);
      setGameQuiz(loaded);
    } catch (gameError: unknown) {
      setError(getErrorMessage(gameError));
      setShowGame(false);
    }
  };

  const openGameById = async (summary: QuizSummary) => {
    setError(null);
    setGameQuiz(null);
    setShowGame(true);
    try {
      const loaded = await getQuizById(summary.id);
      setGameQuiz(loaded);
    } catch (gameError: unknown) {
      setError(getErrorMessage(gameError));
      setShowGame(false);
    }
  };

  const closeGame = () => {
    setShowGame(false);
    setGameQuiz(null);
  };

  /** Start a fresh quiz generator for the material behind a quiz summary. */
  const regenerateQuiz = async (summary: QuizSummary) => {
    const material = materials.find((m) => m.id === summary.material_id);
    if (!material) {
      setError('The original PDF for this quiz is no longer available.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // Clear existing quizzes for this material before generating a new one.
      await deleteQuizzesForMaterial(material.id);
      if (profileId !== null) {
        await loadAll(profileId);
      }
    } catch (regenError: unknown) {
      setError(getErrorMessage(regenError));
    } finally {
      setBusy(false);
    }
    openGenerator(material);
  };

  const removeQuiz = async (summary: QuizSummary) => {
    if (profileId === null) return;
    setBusy(true);
    setError(null);
    try {
      await deleteQuiz(summary.id);
      await loadAll(profileId);
    } catch (deleteError: unknown) {
      setError(getErrorMessage(deleteError));
    } finally {
      setBusy(false);
    }
  };

  const selectAnswer = (questionId: number, choice: string) => {
    setAnswers((current) => ({ ...current, [questionId]: choice }));
  };

  const submitQuiz = () => {
    setSubmitted(true);
    setCurrentQuestion(0);
  };

  const quizCorrectCount = quiz
    ? quiz.questions.filter((question) => {
        const given = (answers[question.id] ?? '').trim().toLowerCase();
        const correct = (question.correct_answer ?? '').trim().toLowerCase();
        return given.length > 0 && given === correct;
      }).length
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

      // Open the quiz generator pre-filled for this new material.
      openGenerator(created);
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
              {/* Segmented tab switcher */}
              <View style={styles.segmented}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: tab === 'quizzes' }}
                  onPress={() => setTab('quizzes')}
                  style={[styles.segment, tab === 'quizzes' && styles.segmentActive]}>
                  <Ionicons
                    name="trophy"
                    size={15}
                    color={tab === 'quizzes' ? Palette.onPrimary : Palette.inkSoft}
                  />
                  <Text style={[styles.segmentText, tab === 'quizzes' && styles.segmentTextActive]}>
                    Quizzes {quizzes.length > 0 ? `(${quizzes.length})` : ''}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: tab === 'pdfs' }}
                  onPress={() => setTab('pdfs')}
                  style={[styles.segment, tab === 'pdfs' && styles.segmentActive]}>
                  <Ionicons
                    name="document-text"
                    size={15}
                    color={tab === 'pdfs' ? Palette.onPrimary : Palette.inkSoft}
                  />
                  <Text style={[styles.segmentText, tab === 'pdfs' && styles.segmentTextActive]}>
                    PDFs {materials.length > 0 ? `(${materials.length})` : ''}
                  </Text>
                </Pressable>
              </View>

              {tab === 'quizzes' ? (
                <>
                  <View style={styles.listHeader}>
                    <View>
                      <Text style={styles.sectionTitle}>Your quizzes</Text>
                      <Text style={styles.sectionCaption}>
                        Take a quiz or play Quiz Blocks
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        const firstReady = materials.find(
                          (m) => m.processing_status === 'completed'
                        );
                        if (firstReady) {
                          openGenerator(firstReady);
                        } else {
                          setTab('pdfs');
                          setError('Upload a PDF first, then generate a quiz.');
                        }
                      }}
                      style={styles.addButton}>
                      <Ionicons name="add" size={16} color={Palette.onPrimary} />
                      <Text style={styles.addButtonText}>New quiz</Text>
                    </Pressable>
                  </View>

                  {quizzes.length === 0 && (
                    <View style={[styles.emptyCard, CardShadow]}>
                      <Text style={styles.emptyTitle}>No quizzes yet</Text>
                      <Text style={styles.emptyText}>
                        Upload a PDF, then tap “New quiz” to generate questions with AI.
                      </Text>
                    </View>
                  )}

                  {quizzes.map((quiz) => {
                    const published = quiz.quiz_status === 'published';
                    return (
                      <View key={quiz.id} style={[styles.quizListItem, CardShadow]}>
                        <View style={styles.quizCardTop}>
                          <View style={styles.quizBadge}>
                            <Text style={styles.quizBadgeText}>QUIZ</Text>
                          </View>
                          <View style={styles.cardCopy}>
                            <Text style={styles.cardTitle}>{quiz.title}</Text>
                            <Text style={styles.cardMeta}>
                              {quiz.material_title ?? 'No source PDF'}
                            </Text>
                            <Text style={styles.quizMeta}>
                              {quiz.question_count} questions
                              {quiz.difficulty ? ` · ${quiz.difficulty}` : ''}
                              {published ? ' · Ready' : ' · Draft'}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.quizActions}>
                          <Pressable
                            accessibilityRole="button"
                            disabled={busy}
                            onPress={() => void openQuizById(quiz)}
                            style={styles.quizPrimary}>
                            <Ionicons name="play" size={15} color={Palette.onPrimary} />
                            <Text style={styles.quizPrimaryText}>Take quiz</Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            disabled={busy}
                            onPress={() => void openGameById(quiz)}
                            style={styles.quizPlay}>
                            <Ionicons name="game-controller" size={15} color="#B2602A" />
                            <Text style={styles.quizPlayText}>Play Blocks</Text>
                          </Pressable>
                        </View>

                        <View style={styles.quizSecondaryActions}>
                          <Pressable
                            accessibilityRole="button"
                            disabled={busy}
                            onPress={() => void regenerateQuiz(quiz)}
                            style={styles.quizMinor}>
                            <Ionicons name="refresh" size={14} color={Palette.muted} />
                            <Text style={styles.quizMinorText}>New quiz</Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            disabled={busy}
                            onPress={() => void removeQuiz(quiz)}
                            style={styles.quizMinor}>
                            <Ionicons name="trash-outline" size={14} color="#D9557A" />
                            <Text style={[styles.quizMinorText, styles.danger]}>Delete</Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  })}
                </>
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
                      <Ionicons name="add" size={16} color={Palette.onPrimary} />
                      <Text style={styles.addButtonText}>Upload PDF</Text>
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
                          <>
                            <Pressable
                              accessibilityRole="button"
                              disabled={busy}
                              onPress={() => void openQuizForMaterial(material)}
                              style={[styles.cardAction, styles.quizAction]}>
                              <Ionicons name="play" size={14} color={Palette.onPrimary} />
                              <Text style={[styles.cardActionText, styles.quizActionText]}>
                                Take quiz
                              </Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              disabled={busy}
                              onPress={() => openGenerator(material)}
                              style={[styles.cardAction, styles.retryAction]}>
                              <Ionicons name="refresh" size={14} color={Palette.primaryDeep} />
                              <Text style={[styles.cardActionText, styles.retryText]}>
                                New quiz
                              </Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              disabled={busy}
                              onPress={() => void openGameForMaterial(material)}
                              style={[styles.cardAction, styles.gameAction]}>
                              <Ionicons name="game-controller" size={14} color="#B2602A" />
                              <Text style={[styles.cardActionText, styles.gameActionText]}>
                                Play
                              </Text>
                            </Pressable>
                          </>
                        )}
                        {(material.processing_status === 'failed' ||
                          material.processing_status === 'pending') && (
                          <Pressable
                            accessibilityRole="button"
                            disabled={busy}
                            onPress={() => void retrySync(material)}
                            style={[styles.cardAction, styles.retryAction]}>
                            <Ionicons name="cloud-upload" size={14} color={Palette.primaryDeep} />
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
                          <Ionicons name="create-outline" size={14} color={Palette.primaryDeep} />
                          <Text style={styles.cardActionText}>Rename</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy}
                          onPress={() => void removeMaterial(material)}
                          style={styles.cardAction}>
                          <Ionicons name="trash-outline" size={14} color="#D9557A" />
                          <Text style={[styles.cardActionText, styles.danger]}>Delete</Text>
                        </Pressable>
                      </View>
                    </View>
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
                <Ionicons
                  name={picked ? 'checkmark-circle' : 'add-circle-outline'}
                  size={16}
                  color={Palette.primaryDeep}
                />
                <Text style={styles.pickButtonText}>
                  {picked ? picked.name : 'Choose PDF file'}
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
                  const isCorrect =
                    (selected ?? '').trim().toLowerCase() === correct.trim().toLowerCase();
                  return (
                    <View key={question.id} style={styles.quizReviewItem}>
                      <Text style={styles.quizQuestionText}>
                        {index + 1}. {question.question_text}
                      </Text>
                      <Text
                        style={[
                          styles.quizReviewAnswer,
                          isCorrect ? styles.quizCorrect : styles.quizWrong,
                        ]}>
                        Your answer: {selected || '—'}
                      </Text>
                      {!isCorrect && (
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
                      {question.source_topic ? (
                        <Text style={styles.quizExplanation}>
                          Topic: {question.source_topic}
                          {question.source_page_start
                            ? ` · p.${question.source_page_start}`
                            : ''}
                        </Text>
                      ) : null}
                      {question.choices.length > 0 ? (
                        question.choices.map((choice) => {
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
                        })
                      ) : (
                        <TextInput
                          accessibilityLabel="Your answer"
                          onChangeText={(value) => selectAnswer(question.id, value)}
                          placeholder="Type your answer"
                          placeholderTextColor={Palette.muted}
                          style={styles.input}
                          value={selected ?? ''}
                        />
                      )}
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

      <Modal animationType="fade" onRequestClose={closeGenerator} transparent visible={showGenerator}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}>
          <Pressable
            accessibilityLabel="Close quiz generator"
            onPress={closeGenerator}
            style={styles.modalBackdrop}
          />
          <View style={styles.modalCard}>
            <View style={styles.formHeading}>
              <View style={styles.formHeadingText}>
                <Text style={styles.formTitle}>AI Quiz Generator</Text>
                <Text style={styles.formCaption}>
                  {generatorTarget?.title ?? 'Select a source'}
                </Text>
              </View>
              <Pressable
                accessibilityLabel="Close quiz generator"
                accessibilityRole="button"
                onPress={closeGenerator}
                style={styles.closeButton}>
                <Text style={styles.closeButtonText}>×</Text>
              </Pressable>
            </View>

            {draftQuestions.length === 0 ? (
              <ScrollView
                contentContainerStyle={styles.modalFormContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                style={styles.modalScroll}>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Source scope</Text>
                  <View style={styles.segmented}>
                    {(['entire', 'pages'] as const).map((scope) => {
                      const selected = genScope === scope;
                      return (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          key={scope}
                          onPress={() => setGenScope(scope)}
                          style={[styles.segment, selected && styles.segmentActive]}>
                          <Text
                            style={[styles.segmentText, selected && styles.segmentTextActive]}>
                            {scope === 'entire' ? 'Entire PDF' : 'Page range'}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {genScope === 'pages' && (
                  <View style={styles.field}>
                    <Text style={styles.fieldLabel}>Pages</Text>
                    <View style={styles.pageRow}>
                      <TextInput
                        keyboardType="number-pad"
                        onChangeText={setGenPageStart}
                        placeholder="From"
                        placeholderTextColor={Palette.muted}
                        style={[styles.input, styles.pageInput]}
                        value={genPageStart}
                      />
                      <Text style={styles.pageDash}>to</Text>
                      <TextInput
                        keyboardType="number-pad"
                        onChangeText={setGenPageEnd}
                        placeholder="To"
                        placeholderTextColor={Palette.muted}
                        style={[styles.input, styles.pageInput]}
                        value={genPageEnd}
                      />
                    </View>
                  </View>
                )}

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Number of questions</Text>
                  <View style={styles.countRow}>
                    {[10, 15, 20].map((count) => {
                      const selected = genCount === count;
                      return (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          key={count}
                          onPress={() => setGenCount(count)}
                          style={[styles.segment, selected && styles.segmentActive]}>
                          <Text
                            style={[styles.segmentText, selected && styles.segmentTextActive]}>
                            {count}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Difficulty</Text>
                  <View style={styles.chipWrap}>
                    {(['easy', 'medium', 'hard', 'adaptive'] as DifficultyLevel[]).map((diff) => {
                      const selected = genDifficulty === diff;
                      return (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          key={diff}
                          onPress={() => setGenDifficulty(diff)}
                          style={[styles.chip, selected && styles.subjectChipActive]}>
                          <Text
                            style={[styles.chipText, selected && styles.subjectChipTextActive]}>
                            {diff.charAt(0).toUpperCase() + diff.slice(1)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Question types</Text>
                  <View style={styles.chipWrap}>
                    {(Object.keys(QUESTION_TYPE_META) as QuestionType[]).map((type) => {
                      const selected = genTypes.includes(type);
                      return (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          key={type}
                          onPress={() => toggleGenType(type)}
                          style={[styles.chip, selected && styles.subjectChipActive]}>
                          <Text
                            style={[styles.chipText, selected && styles.subjectChipTextActive]}>
                            {QUESTION_TYPE_META[type]}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </ScrollView>
            ) : (
              <ScrollView
                contentContainerStyle={styles.modalFormContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                style={styles.modalScroll}>
                <Text style={styles.reviewHeader}>
                  Review {draftQuestions.length} generated questions before saving
                </Text>
                {draftQuestions.map((question, index) => (
                  <View key={index} style={styles.reviewCard}>
                    {editingIndex === index && editDraft ? (
                      <View style={styles.field}>
                        <Text style={styles.fieldLabel}>Question</Text>
                        <TextInput
                          multiline
                          onChangeText={(question_text) =>
                            setEditDraft({ ...editDraft, question_text })
                          }
                          style={styles.input}
                          value={editDraft.question_text}
                        />
                        <Text style={styles.fieldLabel}>Correct answer</Text>
                        <TextInput
                          onChangeText={(correct_answer) =>
                            setEditDraft({ ...editDraft, correct_answer })
                          }
                          style={styles.input}
                          value={editDraft.correct_answer}
                        />
                        <Text style={styles.fieldLabel}>Explanation</Text>
                        <TextInput
                          multiline
                          onChangeText={(explanation) => setEditDraft({ ...editDraft, explanation })}
                          style={styles.input}
                          value={editDraft.explanation}
                        />
                        <View style={styles.formActions}>
                          <Pressable onPress={cancelEditDraft} style={styles.formCancel}>
                            <Text style={styles.formCancelText}>Cancel</Text>
                          </Pressable>
                          <Pressable onPress={() => void saveEditDraft()} style={styles.formSave}>
                            <Text style={styles.formSaveText}>Save</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <>
                        <View style={styles.reviewMeta}>
                          <Text style={styles.reviewBadge}>
                            {QUESTION_TYPE_META[question.question_type] ?? question.question_type}
                          </Text>
                          <Text style={styles.reviewBadge}>{question.difficulty}</Text>
                        </View>
                        <Text style={styles.quizQuestionText}>
                          {index + 1}. {question.question_text}
                        </Text>
                        {question.choices.map((choice) => (
                          <Text key={choice} style={styles.reviewChoice}>
                            • {choice}
                          </Text>
                        ))}
                        <Text style={styles.quizReviewAnswer}>Answer: {question.correct_answer}</Text>
                        {question.explanation ? (
                          <Text style={styles.quizExplanation}>{question.explanation}</Text>
                        ) : null}
                        <View style={styles.cardActions}>
                          <Pressable
                            onPress={() => startEditDraft(index)}
                            style={styles.cardAction}>
                            <Text style={styles.cardActionText}>Edit</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => void removeDraftQuestion(index)}
                            style={styles.cardAction}>
                            <Text style={[styles.cardActionText, styles.danger]}>Remove</Text>
                          </Pressable>
                        </View>
                      </>
                    )}
                  </View>
                ))}
              </ScrollView>
            )}

            <View style={styles.formActions}>
              <Pressable
                accessibilityRole="button"
                disabled={genBusy}
                onPress={closeGenerator}
                style={styles.formCancel}>
                <Text style={styles.formCancelText}>Cancel</Text>
              </Pressable>
              {draftQuestions.length === 0 ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={genBusy}
                  onPress={() => void generateDraft()}
                  style={[styles.formSave, genBusy && styles.disabled]}>
                  {genBusy ? (
                    <ActivityIndicator color={Palette.onPrimary} />
                  ) : (
                    <Text style={styles.formSaveText}>Generate</Text>
                  )}
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  disabled={genBusy}
                  onPress={() => void finalizeDraft()}
                  style={[styles.formSave, genBusy && styles.disabled]}>
                  {genBusy ? (
                    <ActivityIndicator color={Palette.onPrimary} />
                  ) : (
                    <Text style={styles.formSaveText}>Save quiz</Text>
                  )}
                </Pressable>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal animationType="slide" onRequestClose={closeGame} transparent visible={showGame}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}>
          <Pressable
            accessibilityLabel="Close game"
            onPress={closeGame}
            style={styles.modalBackdrop}
          />
          <View style={styles.modalCard}>
            <View style={styles.formHeading}>
              <View style={styles.formHeadingText}>
                <View style={styles.titleRow}>
                  <Ionicons name="game-controller" size={18} color={Palette.primaryDeep} />
                  <Text style={styles.formTitle}>Quiz Blocks</Text>
                </View>
                <Text style={styles.formCaption}>
                  {gameQuiz?.title ?? 'Loading quiz…'}
                </Text>
              </View>
              <Pressable
                accessibilityLabel="Close game"
                accessibilityRole="button"
                onPress={closeGame}
                style={styles.closeButton}>
                <Text style={styles.closeButtonText}>×</Text>
              </Pressable>
            </View>

            {!gameQuiz ? (
              <View style={styles.quizLoading}>
                <ActivityIndicator color={Palette.primary} />
                <Text style={styles.loadingText}>Loading quiz…</Text>
              </View>
            ) : gameQuiz.questions.length === 0 ? (
              <Text style={styles.emptyText}>
                No quiz questions yet — generate a quiz for this PDF first.
              </Text>
            ) : profileId !== null ? (
              <QuizBlocksGame
                quizId={gameQuiz.id}
                questions={gameQuiz.questions}
                title={gameQuiz.title}
                userId={profileId}
                onExit={closeGame}
              />
            ) : null}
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
  quizListItem: {
    backgroundColor: Palette.surface,
    borderRadius: 22,
    padding: 16,
  },
  quizCardTop: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  quizBadge: {
    alignItems: 'center',
    backgroundColor: Palette.primaryTint,
    borderRadius: 12,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  quizBadgeText: {
    color: Palette.primaryDeep,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  quizMeta: {
    color: Palette.primaryDeep,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
  },
  quizActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  quizPrimary: {
    alignItems: 'center',
    backgroundColor: Palette.primary,
    borderRadius: 14,
    flex: 1,
    flexDirection: 'row',
    gap: 5,
    justifyContent: 'center',
    paddingVertical: 13,
  },
  quizPrimaryText: {
    color: Palette.onPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  quizPlay: {
    alignItems: 'center',
    backgroundColor: Palette.peachSoft,
    borderRadius: 14,
    flex: 1,
    flexDirection: 'row',
    gap: 5,
    justifyContent: 'center',
    paddingVertical: 13,
  },
  quizPlayText: {
    color: '#B2602A',
    fontSize: 13,
    fontWeight: '800',
  },
  quizSecondaryActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  quizMinor: {
    alignItems: 'center',
    borderRadius: 10,
    flex: 1,
    flexDirection: 'row',
    gap: 4,
    justifyContent: 'center',
    paddingVertical: 8,
  },
  quizMinorText: {
    color: Palette.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  cardAction: {
    alignItems: 'center',
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 12,
    flexDirection: 'row',
    gap: 4,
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
  gameAction: {
    backgroundColor: Palette.peachSoft,
  },
  gameActionText: {
    color: '#B2602A',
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
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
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
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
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
    flexDirection: 'row',
    gap: 5,
    justifyContent: 'center',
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
  pageRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  pageInput: {
    flex: 1,
  },
  pageDash: {
    color: Palette.muted,
    fontSize: 12,
  },
  countRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipText: {
    color: Palette.inkSoft,
    fontSize: 12,
    fontWeight: '700',
  },
  reviewHeader: {
    color: Palette.inkSoft,
    fontSize: 12,
    fontWeight: '700',
  },
  reviewCard: {
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 14,
    gap: 6,
    padding: 12,
  },
  reviewMeta: {
    flexDirection: 'row',
    gap: 8,
  },
  reviewBadge: {
    backgroundColor: Palette.primaryTint,
    borderRadius: 8,
    color: Palette.primaryDeep,
    fontSize: 10,
    fontWeight: '800',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  reviewChoice: {
    color: Palette.inkSoft,
    fontSize: 12,
  },
});
