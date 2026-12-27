import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { CardShadow, Palette } from '@/constants/theme';
import { gamificationRouter } from '@/backend/gamification/router';
import {
  completeAttempt,
  createAttempt,
  recordAnswer,
  type GameMode,
} from '@/backend/learningMaterial/gameAttempts';
import type { QuizQuestion } from '@/backend/learningMaterial/quizPersistence';

type QuizBlocksGameProps = {
  quizId: number;
  userId: number;
  title: string;
  questions: QuizQuestion[];
  onExit: () => void;
};

type Feedback = {
  question: QuizQuestion;
  isCorrect: boolean;
  given: string;
};

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

/** Wrapper around Date.now so timers can be read inside event handlers. */
function now(): number {
  return Date.now();
}

function isChoiceQuestion(question: QuizQuestion): boolean {
  return question.choices.length > 0;
}

export default function QuizBlocksGame({
  quizId,
  userId,
  title,
  questions,
  onExit,
}: QuizBlocksGameProps) {
  const [attemptId, setAttemptId] = useState<number | null>(null);
  const [startedAt] = useState(() => new Date().toISOString());

  const [cleared, setCleared] = useState<Set<number>>(new Set());
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [selected, setSelected] = useState<string>('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [level, setLevel] = useState(1);
  const [finished, setFinished] = useState(false);
  const [bonus, setBonus] = useState(0);
  const [xpAwarded, setXpAwarded] = useState(0);
  const [unlockedNames, setUnlockedNames] = useState<string[]>([]);
  const questionStart = useRef<number>(0);

  const total = questions.length;
  const clearedCount = cleared.size;
  const progress = total > 0 ? clearedCount / total : 0;

  useEffect(() => {
    let active = true;
    createAttempt({
      userId,
      quizId,
      gameMode: 'quiz_blocks' as GameMode,
      totalQuestions: total,
      correctAnswers: 0,
      score: 0,
      startedAt,
    })
      .then((id) => {
        if (active) setAttemptId(id);
      })
      .catch(() => {
        // Attempt persistence is best-effort; gameplay still works.
      });
    return () => {
      active = false;
    };
  }, [userId, quizId, total, startedAt]);

  const openBlock = (index: number) => {
    if (finished || cleared.has(index) || feedback) return;
    setActiveIndex(index);
    setSelected('');
    setFeedback(null);
    questionStart.current = now();
  };

  const closeQuestion = () => {
    setActiveIndex(null);
    setSelected('');
    setFeedback(null);
  };

  const submitAnswer = async () => {
    if (activeIndex === null) return;
    const question = questions[activeIndex];
    const correct = question.correct_answer ?? '';
    const isCorrect = normalize(selected) === normalize(correct);

    const nextCleared = isCorrect ? new Set([...cleared, activeIndex]) : cleared;
    let nextScore = score;
    let nextCombo = combo;
    let nextBest = bestCombo;

    if (isCorrect) {
      nextCombo = combo + 1;
      nextBest = Math.max(bestCombo, nextCombo);
      // Base 10 + combo bonus.
      nextScore = score + 10 + Math.min(nextCombo - 1, 5) * 2;
      setCleared(nextCleared);
      setCombo(nextCombo);
      setBestCombo(nextBest);
      setScore(nextScore);

      // Level progression every 3 cleared blocks.
      const nextLevel = 1 + Math.floor(nextCleared.size / 3);
      if (nextLevel !== level) setLevel(nextLevel);
    } else {
      setCombo(0);
    }
    setAttempts((count) => count + 1);

    const responseSeconds = (now() - questionStart.current) / 1000;
    if (attemptId !== null) {
      recordAnswer({
        attemptId,
        questionId: question.id,
        selectedAnswer: selected,
        isCorrect,
        responseTimeSeconds: responseSeconds,
      }).catch(() => {});
    }

    setFeedback({ question, isCorrect, given: selected });

    // If the board is complete, award bonus + finish.
    if (nextCleared.size === total && total > 0) {
      const boardBonus = 25 * level;
      setBonus(boardBonus);
      setScore(nextScore + boardBonus);
      setFinished(true);
      if (attemptId !== null) {
        completeAttempt(attemptId).catch(() => {});
      }
      // Award XP based on performance (first-attempt / improvement / daily limits
      // are enforced by the gamification controller).
      gamificationRouter
        .recordQuizCompletion({
          userId,
          quizId,
          questionCount: total,
          correctCount: nextCleared.size,
          gameMode: 'quiz_blocks',
        })
        .then((awards) => {
          const totalAward = awards.reduce((sum, a) => sum + a.amount, 0);
          if (totalAward > 0) {
            setXpAwarded(totalAward);
          }
          const names = awards
            .flatMap((a) => a.unlocked.map((u) => u.title))
            .filter(Boolean);
          if (names.length > 0) {
            setUnlockedNames(names);
          }
        })
        .catch(() => {});
    }
  };

  if (finished) {
    const accuracy = attempts > 0 ? Math.round((clearedCount / attempts) * 100) : 0;
    return (
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.summaryCard, CardShadow]}>
          <Text style={styles.summaryEmoji}>🏆</Text>
          <Text style={styles.summaryTitle}>Board complete!</Text>
          <Text style={styles.summaryScore}>{score} pts</Text>
          <Text style={styles.summarySubtitle}>{title}</Text>

          <View style={styles.summaryGrid}>
            <View style={styles.summaryTile}>
              <Text style={styles.summaryTileValue}>{clearedCount}</Text>
              <Text style={styles.summaryTileLabel}>Blocks cleared</Text>
            </View>
            <View style={styles.summaryTile}>
              <Text style={styles.summaryTileValue}>{bestCombo}</Text>
              <Text style={styles.summaryTileLabel}>Best combo</Text>
            </View>
            <View style={styles.summaryTile}>
              <Text style={styles.summaryTileValue}>{accuracy}%</Text>
              <Text style={styles.summaryTileLabel}>Accuracy</Text>
            </View>
            <View style={styles.summaryTile}>
              <Text style={styles.summaryTileValue}>+{bonus}</Text>
              <Text style={styles.summaryTileLabel}>Board bonus</Text>
            </View>
          </View>

          <Text style={styles.summaryLevel}>Level {level} reached</Text>

          {xpAwarded > 0 && (
            <View style={styles.xpBanner}>
              <Text style={styles.xpBannerText}>+{xpAwarded} XP earned</Text>
            </View>
          )}
          {unlockedNames.length > 0 && (
            <View style={styles.achievementList}>
              {unlockedNames.map((name) => (
                <View key={name} style={styles.achievementChip}>
                  <Text style={styles.achievementChipText}>🏅 {name}</Text>
                </View>
              ))}
            </View>
          )}

          <View style={styles.summaryActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setCleared(new Set());
                setScore(0);
                setCombo(0);
                setBestCombo(0);
                setAttempts(0);
                setLevel(1);
                setBonus(0);
                setXpAwarded(0);
                setUnlockedNames([]);
                setFinished(false);
              }}
              style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Play again</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onExit}
              style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={styles.statusBar}>
        <View style={styles.statChip}>
          <Text style={styles.statChipLabel}>Score</Text>
          <Text style={styles.statChipValue}>{score}</Text>
        </View>
        <View style={styles.statChip}>
          <Text style={styles.statChipLabel}>Combo</Text>
          <Text style={styles.statChipValue}>🔥 {combo}</Text>
        </View>
        <View style={styles.statChip}>
          <Text style={styles.statChipLabel}>Level</Text>
          <Text style={styles.statChipValue}>{level}</Text>
        </View>
      </View>

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
      </View>
      <Text style={styles.progressText}>
        {clearedCount} / {total} blocks cleared
      </Text>

      {activeIndex === null ? (
        <View style={styles.board}>
          {questions.map((question, index) => {
            const isCleared = cleared.has(index);
            return (
              <Pressable
                accessibilityRole="button"
                disabled={isCleared}
                key={question.id}
                onPress={() => openBlock(index)}
                style={[styles.block, isCleared && styles.blockCleared]}>
                <Text style={[styles.blockText, isCleared && styles.blockTextCleared]}>
                  {isCleared ? 'âœ“' : index + 1}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={styles.questionCard}>
          {(() => {
            const question = questions[activeIndex];
            const usingChoices = isChoiceQuestion(question);
            const done = feedback !== null;
            return (
              <>
                <Text style={styles.questionMeta}>
                  Block {activeIndex + 1} Â· {question.question_type.replace(/_/g, ' ')}
                  {question.difficulty ? ` Â· ${question.difficulty}` : ''}
                </Text>
                <Text style={styles.questionText}>{question.question_text}</Text>

                {usingChoices ? (
                  question.choices.map((choice) => {
                    const isSelected = selected === choice;
                    const isAnswer = normalize(choice) === normalize(question.correct_answer ?? '');
                    const showState = done && (isSelected || isAnswer);
                    return (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        disabled={done}
                        key={choice}
                        onPress={() => setSelected(choice)}
                        style={[
                          styles.choice,
                          isSelected && styles.choiceSelected,
                          showState && isAnswer && styles.choiceCorrect,
                          showState && isSelected && !isAnswer && styles.choiceWrong,
                        ]}>
                        <Text
                          style={[
                            styles.choiceText,
                            isSelected && styles.choiceTextSelected,
                          ]}>
                          {choice}
                        </Text>
                      </Pressable>
                    );
                  })
                ) : (
                  <TextInput
                    accessibilityLabel="Your answer"
                    editable={!done}
                    onChangeText={setSelected}
                    placeholder="Type your answer"
                    placeholderTextColor={Palette.muted}
                    style={styles.input}
                    value={selected}
                  />
                )}

                {feedback && (
                  <View
                    style={[
                      styles.feedback,
                      feedback.isCorrect ? styles.feedbackCorrect : styles.feedbackWrong,
                    ]}>
                    <Text style={styles.feedbackTitle}>
                      {feedback.isCorrect ? 'âœ“ Correct!' : 'âœ• Not quite'}
                    </Text>
                    {!feedback.isCorrect && (
                      <Text style={styles.feedbackAnswer}>
                        Correct answer: {question.correct_answer}
                      </Text>
                    )}
                    {question.explanation ? (
                      <Text style={styles.feedbackExplanation}>{question.explanation}</Text>
                    ) : null}
                  </View>
                )}

                <View style={styles.actions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={closeQuestion}
                    style={styles.secondaryButton}>
                    <Text style={styles.secondaryButtonText}>
                      {feedback ? 'Back to board' : 'Cancel'}
                    </Text>
                  </Pressable>
                  {!feedback && (
                    <Pressable
                      accessibilityRole="button"
                      disabled={!selected.trim()}
                      onPress={() => void submitAnswer()}
                      style={[styles.primaryButton, !selected.trim() && styles.disabled]}>
                      <Text style={styles.primaryButtonText}>Submit</Text>
                    </Pressable>
                  )}
                  {feedback && !feedback.isCorrect && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setFeedback(null);
                        setSelected('');
                        questionStart.current = now();
                      }}
                      style={styles.primaryButton}>
                      <Text style={styles.primaryButtonText}>Try again</Text>
                    </Pressable>
                  )}
                </View>
              </>
            );
          })()}
        </View>
      )}

      {activeIndex === null && attemptId === null && (
        <View style={styles.savingRow}>
          <ActivityIndicator color={Palette.primary} />
        </View>
      )}
      {activeIndex === null && (
        <Pressable accessibilityRole="button" onPress={onExit} style={styles.exitLink}>
          <Text style={styles.exitLinkText}>Exit game</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    gap: 14,
    paddingBottom: 12,
  },
  statusBar: {
    flexDirection: 'row',
    gap: 10,
  },
  statChip: {
    alignItems: 'center',
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 14,
    flex: 1,
    paddingVertical: 9,
  },
  statChipLabel: {
    color: Palette.muted,
    fontSize: 10,
    fontWeight: '700',
  },
  statChipValue: {
    color: Palette.ink,
    fontSize: 16,
    fontWeight: '900',
    marginTop: 2,
  },
  progressTrack: {
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 8,
    height: 8,
    overflow: 'hidden',
  },
  progressFill: {
    backgroundColor: Palette.primary,
    borderRadius: 8,
    height: 8,
  },
  progressText: {
    color: Palette.muted,
    fontSize: 11,
    fontWeight: '700',
    marginTop: -6,
  },
  board: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
    marginTop: 6,
  },
  block: {
    alignItems: 'center',
    backgroundColor: Palette.primary,
    borderRadius: 18,
    elevation: 4,
    height: 84,
    justifyContent: 'center',
    shadowColor: '#8A78C8',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    width: 84,
  },
  blockCleared: {
    backgroundColor: Palette.surfaceMuted,
    elevation: 0,
    shadowOpacity: 0,
  },
  blockText: {
    color: Palette.onPrimary,
    fontSize: 26,
    fontWeight: '900',
  },
  blockTextCleared: {
    color: Palette.mint,
    fontSize: 28,
  },
  questionCard: {
    backgroundColor: Palette.surface,
    borderRadius: 20,
    gap: 10,
    padding: 16,
    ...CardShadow,
  },
  questionMeta: {
    color: Palette.muted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  questionText: {
    color: Palette.ink,
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 22,
  },
  choice: {
    backgroundColor: Palette.surfaceMuted,
    borderColor: Palette.border,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  choiceSelected: {
    backgroundColor: Palette.primaryTint,
    borderColor: Palette.primary,
  },
  choiceCorrect: {
    backgroundColor: Palette.mintSoft,
    borderColor: Palette.mint,
  },
  choiceWrong: {
    backgroundColor: '#FCE4EC',
    borderColor: '#D9557A',
  },
  choiceText: {
    color: Palette.ink,
    fontSize: 13,
    fontWeight: '600',
  },
  choiceTextSelected: {
    color: Palette.primaryDeep,
    fontWeight: '800',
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
  feedback: {
    borderRadius: 14,
    gap: 4,
    padding: 12,
  },
  feedbackCorrect: {
    backgroundColor: Palette.mintSoft,
  },
  feedbackWrong: {
    backgroundColor: '#FCE4EC',
  },
  feedbackTitle: {
    color: Palette.ink,
    fontSize: 14,
    fontWeight: '900',
  },
  feedbackAnswer: {
    color: Palette.ink,
    fontSize: 12,
    fontWeight: '700',
  },
  feedbackExplanation: {
    color: Palette.inkSoft,
    fontSize: 12,
    lineHeight: 17,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  secondaryButton: {
    alignItems: 'center',
    borderColor: Palette.border,
    borderRadius: 14,
    borderWidth: 1.5,
    flex: 1,
    paddingVertical: 12,
  },
  secondaryButtonText: {
    color: Palette.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: Palette.primary,
    borderRadius: 14,
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 12,
  },
  primaryButtonText: {
    color: Palette.onPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  disabled: {
    opacity: 0.5,
  },
  savingRow: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  exitLink: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  exitLinkText: {
    color: Palette.muted,
    fontSize: 12,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  summaryCard: {
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderRadius: 22,
    padding: 20,
  },
  summaryEmoji: {
    fontSize: 42,
  },
  summaryTitle: {
    color: Palette.ink,
    fontSize: 20,
    fontWeight: '900',
    marginTop: 6,
  },
  summaryScore: {
    color: Palette.primary,
    fontSize: 32,
    fontWeight: '900',
    marginTop: 4,
  },
  summarySubtitle: {
    color: Palette.muted,
    fontSize: 12,
    marginTop: 2,
  },
  xpBanner: {
    backgroundColor: Palette.primaryTint,
    borderRadius: 14,
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  xpBannerText: {
    color: Palette.primaryDeep,
    fontSize: 14,
    fontWeight: '900',
  },
  achievementList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
    marginTop: 10,
  },
  achievementChip: {
    backgroundColor: Palette.peachSoft,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  achievementChipText: {
    color: '#B2602A',
    fontSize: 12,
    fontWeight: '800',
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
    width: '100%',
  },
  summaryTile: {
    alignItems: 'center',
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 14,
    flexBasis: '47%',
    flexGrow: 1,
    paddingVertical: 10,
  },
  summaryTileValue: {
    color: Palette.ink,
    fontSize: 16,
    fontWeight: '900',
  },
  summaryTileLabel: {
    color: Palette.muted,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  summaryLevel: {
    color: Palette.primaryDeep,
    fontSize: 12,
    fontWeight: '800',
    marginTop: 12,
  },
  summaryActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
    width: '100%',
  },
});
