import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  Gesture,
  GestureDetector,
} from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import { gamificationRouter } from '@/backend/gamification/router';
import {
  completeAttempt,
  createAttempt,
  recordAnswer,
  type GameMode,
} from '@/backend/learningMaterial/gameAttempts';
import type { QuizQuestion } from '@/backend/learningMaterial/quizPersistence';
import { CardShadow, Palette } from '@/constants/theme';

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

type Shape = {
  /** Cell offsets (col,row) of a tetromino piece. */
  cells: [number, number][];
  color: string;
};

const COLS = 6;
const ROWS = 6;

const PIECE_COLORS = [
  Palette.primary,
  Palette.pink,
  Palette.peach,
  Palette.mint,
  Palette.sky,
];

const SHAPES: [number, number][][] = [
  // I
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
  ],
  // O
  [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
  // T
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [1, 1],
  ],
  // L
  [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 2],
  ],
  // S
  [
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
  ],
];

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function now(): number {
  return Date.now();
}

function isChoiceQuestion(question: QuizQuestion): boolean {
  return question.choices.length > 0;
}

/** Pick a random tetromino shape + color for a reward block. */
function randomPiece(): Shape {
  const cells = SHAPES[Math.floor(Math.random() * SHAPES.length)];
  const color = PIECE_COLORS[Math.floor(Math.random() * PIECE_COLORS.length)];
  return { cells, color };
}

type BoardCell = { color: string } | null;

function emptyBoard(): BoardCell[][] {
  return Array.from({ length: ROWS }, () => Array<BoardCell>(COLS).fill(null));
}

type TrayPiece = {
  id: number;
  shape: Shape;
};

type BoardLayout = { x: number; y: number; width: number; height: number };

type DraggablePieceProps = {
  piece: TrayPiece;
  cellSize: number;
  onDrop: (pieceId: number, boardCol: number, boardRow: number) => void;
  boardLayout: BoardLayout | null;
  boardCellSize: number;
};

function DraggablePiece({
  piece,
  cellSize,
  onDrop,
  boardLayout,
  boardCellSize,
}: DraggablePieceProps) {
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const size = cellSize;

  const maxCols = Math.max(...piece.shape.cells.map(([c]) => c)) + 1;
  const maxRows = Math.max(...piece.shape.cells.map(([, r]) => r)) + 1;

  const pan = Gesture.Pan()
    .runOnJS(true)
    .onChange((event) => {
      tx.value += event.changeX;
      ty.value += event.changeY;
    })
    .onEnd((event) => {
      if (boardLayout) {
        // absoluteX/absoluteY are window coordinates of the finger.
        // The grid has a 4px inset, so subtract it before converting to a cell.
        const col = Math.floor((event.absoluteX - boardLayout.x - 4) / boardCellSize);
        const row = Math.floor((event.absoluteY - boardLayout.y - 4) / boardCellSize);
        onDrop(piece.id, col, row);
      }
      tx.value = 0;
      ty.value = 0;
    });

  const pieceStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        style={[
          styles.pieceWrap,
          {
            width: maxCols * size,
            height: maxRows * size,
          },
          pieceStyle,
        ]}>
        {piece.shape.cells.map(([c, r], idx) => (
          <View
            key={idx}
            style={[
              styles.pieceCell,
              {
                left: c * size,
                top: r * size,
                width: size - 3,
                height: size - 3,
                backgroundColor: piece.shape.color,
              },
            ]}
          />
        ))}
      </Animated.View>
    </GestureDetector>
  );
}

export default function QuizBlocksGame({
  quizId,
  userId,
  title,
  questions,
  onExit,
}: QuizBlocksGameProps) {
  const { width: windowWidth } = useWindowDimensions();
  const cellSize = Math.min(44, Math.floor((windowWidth - 90) / COLS));

  const [attemptId, setAttemptId] = useState<number | null>(null);
  const [startedAt] = useState(() => new Date().toISOString());

  const [board, setBoard] = useState<BoardCell[][]>(() => emptyBoard());
  const [tray, setTray] = useState<TrayPiece[]>([]);
  const [answered, setAnswered] = useState<Set<number>>(new Set());

  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [selected, setSelected] = useState('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [finished, setFinished] = useState(false);
  const [xpAwarded, setXpAwarded] = useState(0);
  const [unlockedNames, setUnlockedNames] = useState<string[]>([]);
  const questionStart = useRef<number>(0);
  const boardRef = useRef<ComponentRef<typeof View>>(null);
  const [boardLayout, setBoardLayout] = useState<BoardLayout | null>(null);

  const total = questions.length;
  const answeredCount = answered.size;
  const filledCells = board.reduce(
    (sum, row) => sum + row.filter((cell) => cell !== null).length,
    0
  );
  const progress = total > 0 ? answeredCount / total : 0;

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
        // Attempt persistence is best-effort.
      });
    return () => {
      active = false;
    };
  }, [userId, quizId, total, startedAt]);

  const openQuestion = (index: number) => {
    if (finished || answered.has(index) || feedback) return;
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

  const finishGame = (finalAnswered: Set<number>, finalScore: number) => {
    setFinished(true);
    if (attemptId !== null) {
      completeAttempt(attemptId).catch(() => {});
    }
    gamificationRouter
      .recordQuizCompletion({
        userId,
        quizId,
        questionCount: total,
        correctCount: finalAnswered.size,
        gameMode: 'quiz_blocks',
      })
      .then((awards) => {
        const totalAward = awards.reduce((sum, a) => sum + a.amount, 0);
        if (totalAward > 0) setXpAwarded(totalAward);
        const names = awards.flatMap((a) => a.unlocked.map((u) => u.title)).filter(Boolean);
        if (names.length > 0) setUnlockedNames(names);
      })
      .catch(() => {});
    if (finalScore > 0) {
      // Score is kept in state already.
      void finalScore;
    }
  };

  const submitAnswer = async () => {
    if (activeIndex === null) return;
    const question = questions[activeIndex];
    const correct = question.correct_answer ?? '';
    const isCorrect = normalize(selected) === normalize(correct);

    const nextAnswered = isCorrect ? new Set([...answered, activeIndex]) : answered;
    let nextScore = score;
    let nextCombo = combo;
    let nextBest = bestCombo;

    if (isCorrect) {
      nextCombo = combo + 1;
      nextBest = Math.max(bestCombo, nextCombo);
      nextScore = score + 10 + Math.min(nextCombo - 1, 5) * 2;
      setAnswered(nextAnswered);
      setCombo(nextCombo);
      setBestCombo(nextBest);
      setScore(nextScore);

      // Earn a random block for the tray.
      const piece: TrayPiece = { id: Date.now() + Math.floor(Math.random() * 1000), shape: randomPiece() };
      setTray((current) => [...current, piece]);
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

    if (isCorrect) {
      const willFinish = nextAnswered.size >= total && total > 0;
      if (willFinish) {
        // Allow the player to still place the earned block; finishing is
        // checked after drop when the tray empties.
      }
    }
  };

  const handleDrop = (pieceId: number, col: number, row: number) => {
    const piece = tray.find((p) => p.id === pieceId);
    if (!piece) return;
    setTray((current) => current.filter((p) => p.id !== pieceId));

    setBoard((current) => {
      const next = current.map((r) => [...r]);
      // Clamp placement so the piece stays inside the board.
      const maxCol = Math.max(...piece.shape.cells.map(([c]) => c));
      const maxRow = Math.max(...piece.shape.cells.map(([, r]) => r));
      const startCol = Math.max(0, Math.min(col, COLS - 1 - maxCol));
      const startRow = Math.max(0, Math.min(row, ROWS - 1 - maxRow));

      // Try requested position first, otherwise find first free spot.
      let placed = false;
      const tryPlace = (sc: number, sr: number) => {
        for (const [c, r] of piece.shape.cells) {
          const tc = sc + c;
          const tr = sr + r;
          if (tc < 0 || tc >= COLS || tr < 0 || tr >= ROWS || next[tr][tc] !== null) {
            return false;
          }
        }
        for (const [c, r] of piece.shape.cells) {
          next[sr + r][sc + c] = { color: piece.shape.color };
        }
        return true;
      };

      placed = tryPlace(startCol, startRow);
      if (!placed) {
        for (let sr = 0; sr <= ROWS - 1 - maxRow && !placed; sr += 1) {
          for (let sc = 0; sc <= COLS - 1 - maxCol && !placed; sc += 1) {
            if (tryPlace(sc, sr)) {
              placed = true;
            }
          }
        }
      }
      if (placed) {
        // Check finish after placement: board full, or all questions answered
        // and no tray pieces left to place.
        const boardFull = next.every((r) => r.every((cell) => cell !== null));
        const remainingTray = tray.length - 1;
        if (boardFull || (answered.size >= total && remainingTray === 0 && total > 0)) {
          finishGame(answered, score);
        }
      }
      return next;
    });
  };

  const refreshBoardLayout = () => {
    if (boardRef.current) {
      boardRef.current.measureInWindow((x, y, width, height) => {
        setBoardLayout({ x, y, width, height });
      });
    }
  };

  if (finished) {
    const accuracy = attempts > 0 ? Math.round((answeredCount / attempts) * 100) : 0;
    return (
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.summaryCard, CardShadow]}>
          <Text style={styles.summaryEmoji}>🏆</Text>
          <Text style={styles.summaryTitle}>Board complete!</Text>
          <Text style={styles.summaryScore}>{score} pts</Text>
          <Text style={styles.summarySubtitle}>{title}</Text>

          <View style={styles.summaryGrid}>
            <View style={styles.summaryTile}>
              <Text style={styles.summaryTileValue}>{filledCells}</Text>
              <Text style={styles.summaryTileLabel}>Blocks placed</Text>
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
              <Text style={styles.summaryTileValue}>{answeredCount}/{total}</Text>
              <Text style={styles.summaryTileLabel}>Questions cleared</Text>
            </View>
          </View>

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
              onPress={onExit}
              style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Done</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setBoard(emptyBoard());
                setTray([]);
                setAnswered(new Set());
                setScore(0);
                setCombo(0);
                setBestCombo(0);
                setAttempts(0);
                setXpAwarded(0);
                setUnlockedNames([]);
                setFinished(false);
              }}
              style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Play again</Text>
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
          <Text style={styles.statChipLabel}>Answered</Text>
          <Text style={styles.statChipValue}>
            {answeredCount}/{total}
          </Text>
        </View>
      </View>

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
      </View>

      {/* Tetris-style board */}
      <View style={styles.boardWrap}>
        <View
          ref={(ref) => {
            boardRef.current = ref;
          }}
          onLayout={refreshBoardLayout}
          style={[
            styles.boardGrid,
            { width: COLS * cellSize + 8, height: ROWS * cellSize + 8 },
          ]}>
          {board.map((row, r) =>
            row.map((cell, c) => (
              <View
                key={`${r}-${c}`}
                style={[
                  styles.gridCell,
                  {
                    left: 4 + c * cellSize,
                    top: 4 + r * cellSize,
                    width: cellSize - 3,
                    height: cellSize - 3,
                  },
                  cell && { backgroundColor: cell.color },
                ]}
              />
            ))
          )}
        </View>
      </View>

      {/* Tray of earned blocks */}
      <View style={styles.trayRow}>
        {tray.length === 0 ? (
          <Text style={styles.trayHint}>
            Answer a question correctly to earn a block, then drag it onto the board.
          </Text>
        ) : (
          tray.map((piece) => (
            <DraggablePiece
              key={piece.id}
              boardCellSize={cellSize}
              boardLayout={boardLayout}
              cellSize={cellSize * 0.6}
              onDrop={handleDrop}
              piece={piece}
            />
          ))
        )}
      </View>

      {activeIndex === null ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            const nextIndex = questions.findIndex((_, i) => !answered.has(i));
            if (nextIndex >= 0) openQuestion(nextIndex);
          }}
          style={styles.primaryButton}>
          <Text style={styles.primaryButtonText}>
            {answeredCount >= total ? 'All questions answered' : 'Next question'}
          </Text>
        </Pressable>
      ) : (
        <View style={styles.questionCard}>
          {(() => {
            const question = questions[activeIndex];
            const usingChoices = isChoiceQuestion(question);
            const done = feedback !== null;
            return (
              <>
                <Text style={styles.questionMeta}>
                  Question {activeIndex + 1} · {question.question_type.replace(/_/g, ' ')}
                  {question.difficulty ? ` · ${question.difficulty}` : ''}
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
                        <Text style={[styles.choiceText, isSelected && styles.choiceTextSelected]}>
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
                      {feedback.isCorrect ? '✓ Correct! A block is yours — drag it to the board.' : '✕ Not quite'}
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
  boardWrap: {
    alignItems: 'center',
    marginTop: 4,
  },
  boardGrid: {
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 14,
    position: 'relative',
  },
  gridCell: {
    backgroundColor: '#E8E4F5',
    borderRadius: 5,
    position: 'absolute',
  },
  trayRow: {
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderRadius: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    minHeight: 70,
    padding: 8,
  },
  trayHint: {
    color: Palette.muted,
    fontSize: 11,
    lineHeight: 16,
    paddingHorizontal: 4,
  },
  pieceWrap: {
    position: 'relative',
    zIndex: 5,
  },
  pieceCell: {
    borderRadius: 5,
    position: 'absolute',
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
  summaryActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
    width: '100%',
  },
});
