import { Platform } from 'react-native';
import { configureWeb, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

if (Platform.OS === 'web') {
  configureWeb({});
}

const DATABASE_NAME = 'studyappplanner.db';

const SCHEMA = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT,
  student_number TEXT UNIQUE,
  education_level TEXT NOT NULL DEFAULT 'college'
    CHECK (education_level IN ('elementary', 'high_school', 'college')),
  school TEXT,
  program TEXT,
  year_level INTEGER CHECK (year_level IS NULL OR year_level > 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS subjects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT,
  instructor TEXT,
  semester TEXT,
  academic_year TEXT,
  color TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (profile_id, code)
);

CREATE TABLE IF NOT EXISTS class_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  location TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  assignment_type TEXT,
  due_at TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'completed')),
  priority TEXT NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS study_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS academic_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  event_type TEXT NOT NULL,
  description TEXT,
  starts_at TEXT NOT NULL,
  ends_at TEXT,
  location TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assignment_id INTEGER REFERENCES assignments(id) ON DELETE CASCADE,
  academic_event_id INTEGER REFERENCES academic_events(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT,
  scheduled_at TEXT NOT NULL,
  notification_id TEXT,
  is_dismissed INTEGER NOT NULL DEFAULT 0 CHECK (is_dismissed IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS study_blocks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  assignment_id INTEGER REFERENCES assignments(id) ON DELETE SET NULL,
  start_datetime TEXT NOT NULL,
  end_datetime TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned', 'in_progress', 'completed', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS study_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes >= 0),
  session_type TEXT NOT NULL DEFAULT 'focus',
  started_at TEXT NOT NULL,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS examinations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  exam_type TEXT
    CHECK (exam_type IS NULL OR exam_type IN ('quiz', 'midterm', 'final', 'project', 'other')),
  description TEXT,
  exam_date TEXT NOT NULL,
  start_time TEXT,
  end_time TEXT,
  location TEXT,
  weight REAL CHECK (weight IS NULL OR weight >= 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS examination_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  examination_id INTEGER NOT NULL REFERENCES examinations(id) ON DELETE CASCADE,
  score REAL NOT NULL,
  max_score REAL NOT NULL DEFAULT 100 CHECK (max_score > 0),
  grade TEXT,
  remarks TEXT,
  recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS learning_materials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  file_size INTEGER CHECK (file_size IS NULL OR file_size >= 0),
  page_count INTEGER CHECK (page_count IS NULL OR page_count >= 0),
  checksum TEXT,
  processing_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (processing_status IN ('pending', 'processing', 'completed', 'failed')),
  uploaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_at TEXT
);

CREATE TABLE IF NOT EXISTS material_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  material_id INTEGER NOT NULL REFERENCES learning_materials(id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL CHECK (page_number > 0),
  extracted_text TEXT NOT NULL DEFAULT '',
  UNIQUE (material_id, page_number)
);

CREATE TABLE IF NOT EXISTS material_topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  material_id INTEGER NOT NULL REFERENCES learning_materials(id) ON DELETE CASCADE,
  topic_name TEXT NOT NULL,
  description TEXT,
  source_page_start INTEGER,
  source_page_end INTEGER
);

CREATE TABLE IF NOT EXISTS material_chunks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  material_id INTEGER NOT NULL REFERENCES learning_materials(id) ON DELETE CASCADE,
  topic_id INTEGER REFERENCES material_topics(id) ON DELETE SET NULL,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  source_page_start INTEGER,
  source_page_end INTEGER
);

CREATE TABLE IF NOT EXISTS quiz_generation_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  material_id INTEGER NOT NULL REFERENCES learning_materials(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  error_message TEXT,
  started_at TEXT,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS quizzes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  material_id INTEGER REFERENCES learning_materials(id) ON DELETE SET NULL,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  topic_id INTEGER REFERENCES material_topics(id) ON DELETE SET NULL,
  difficulty TEXT
    CHECK (difficulty IS NULL OR difficulty IN ('easy', 'medium', 'hard')),
  question_count INTEGER NOT NULL DEFAULT 0 CHECK (question_count >= 0),
  quiz_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (quiz_status IN ('draft', 'published', 'archived')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS quiz_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  question_type TEXT NOT NULL DEFAULT 'multiple_choice',
  difficulty TEXT
    CHECK (difficulty IS NULL OR difficulty IN ('easy', 'medium', 'hard')),
  correct_answer TEXT,
  explanation TEXT,
  source_topic TEXT,
  source_page_start INTEGER,
  source_page_end INTEGER,
  question_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS quiz_choices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id INTEGER NOT NULL REFERENCES quiz_questions(id) ON DELETE CASCADE,
  choice_text TEXT NOT NULL,
  choice_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  game_mode TEXT,
  total_questions INTEGER NOT NULL DEFAULT 0 CHECK (total_questions >= 0),
  correct_answers INTEGER NOT NULL DEFAULT 0 CHECK (correct_answers >= 0),
  score REAL NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS quiz_answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  attempt_id INTEGER NOT NULL REFERENCES quiz_attempts(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES quiz_questions(id) ON DELETE CASCADE,
  selected_answer TEXT,
  is_correct INTEGER NOT NULL DEFAULT 0 CHECK (is_correct IN (0, 1)),
  response_time_seconds REAL CHECK (response_time_seconds IS NULL OR response_time_seconds >= 0)
);

CREATE INDEX IF NOT EXISTS idx_examinations_subject_date
  ON examinations(subject_id, exam_date);
CREATE INDEX IF NOT EXISTS idx_examination_results_exam
  ON examination_results(examination_id);
CREATE INDEX IF NOT EXISTS idx_learning_materials_user
  ON learning_materials(user_id);
CREATE INDEX IF NOT EXISTS idx_learning_materials_subject
  ON learning_materials(subject_id);
CREATE INDEX IF NOT EXISTS idx_material_pages_material
  ON material_pages(material_id, page_number);
CREATE INDEX IF NOT EXISTS idx_material_topics_material
  ON material_topics(material_id);
CREATE INDEX IF NOT EXISTS idx_material_chunks_material
  ON material_chunks(material_id, chunk_index);
CREATE INDEX IF NOT EXISTS idx_quiz_generation_jobs_material
  ON quiz_generation_jobs(material_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_user
  ON quizzes(user_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_material
  ON quizzes(material_id);
CREATE INDEX IF NOT EXISTS idx_quiz_questions_quiz
  ON quiz_questions(quiz_id, question_order);
CREATE INDEX IF NOT EXISTS idx_quiz_choices_question
  ON quiz_choices(question_id, choice_order);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz
  ON quiz_attempts(quiz_id);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user
  ON quiz_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_quiz_answers_attempt
  ON quiz_answers(attempt_id);

-- Gamification: XP ledger, achievements, streaks.
CREATE TABLE IF NOT EXISTS xp_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  activity TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  reference_id INTEGER,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS achievements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT,
  xp_reward INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS user_achievements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  achievement_id INTEGER NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, achievement_id)
);

CREATE TABLE IF NOT EXISTS user_streaks (
  user_id INTEGER PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  current_streak INTEGER NOT NULL DEFAULT 0,
  longest_streak INTEGER NOT NULL DEFAULT 0,
  last_activity_date TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_xp_events_user_created
  ON xp_events(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_user_achievements_user
  ON user_achievements(user_id);

-- Quiz history & learning progress.
-- One row per completed quiz attempt, denormalised for fast history listing.
CREATE TABLE IF NOT EXISTS quiz_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  attempt_id INTEGER NOT NULL UNIQUE REFERENCES quiz_attempts(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  material_id INTEGER REFERENCES learning_materials(id) ON DELETE SET NULL,
  quiz_title TEXT NOT NULL,
  game_mode TEXT,
  total_questions INTEGER NOT NULL DEFAULT 0,
  correct_answers INTEGER NOT NULL DEFAULT 0,
  score REAL NOT NULL DEFAULT 0,
  percentage REAL NOT NULL DEFAULT 0,
  completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- One row per answered question so the student can review correct/incorrect
-- answers and explanations from history.
CREATE TABLE IF NOT EXISTS quiz_history_answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  history_id INTEGER NOT NULL REFERENCES quiz_history(id) ON DELETE CASCADE,
  question_id INTEGER REFERENCES quiz_questions(id) ON DELETE SET NULL,
  question_text TEXT NOT NULL,
  question_type TEXT NOT NULL DEFAULT 'multiple_choice',
  selected_answer TEXT,
  correct_answer TEXT,
  is_correct INTEGER NOT NULL DEFAULT 0 CHECK (is_correct IN (0, 1)),
  explanation TEXT,
  source_topic TEXT,
  source_page_start INTEGER,
  source_page_end INTEGER,
  response_time_seconds REAL
);

-- Per-topic proficiency, used to identify topics that need review.
CREATE TABLE IF NOT EXISTS topic_progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  topic TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  last_reviewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, subject_id, topic)
);

-- Per-subject performance summary for the progress dashboard.
CREATE TABLE IF NOT EXISTS subject_performance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  quizzes_completed INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  correct_answers INTEGER NOT NULL DEFAULT 0,
  average_percentage REAL NOT NULL DEFAULT 0,
  last_activity_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, subject_id)
);

-- Game session history for any game mode (Quiz Blocks, Knowledge Rush, etc.).
CREATE TABLE IF NOT EXISTS game_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  quiz_id INTEGER REFERENCES quizzes(id) ON DELETE SET NULL,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  game_mode TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  blocks_cleared INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  best_combo INTEGER NOT NULL DEFAULT 0,
  level_reached INTEGER NOT NULL DEFAULT 1,
  xp_earned INTEGER NOT NULL DEFAULT 0,
  duration_seconds INTEGER,
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_quiz_history_user_completed
  ON quiz_history(user_id, completed_at);
CREATE INDEX IF NOT EXISTS idx_quiz_history_subject
  ON quiz_history(subject_id);
CREATE INDEX IF NOT EXISTS idx_quiz_history_answers_history
  ON quiz_history_answers(history_id);
CREATE INDEX IF NOT EXISTS idx_topic_progress_user
  ON topic_progress(user_id, subject_id);
CREATE INDEX IF NOT EXISTS idx_subject_performance_user
  ON subject_performance(user_id);
CREATE INDEX IF NOT EXISTS idx_game_sessions_user_started
  ON game_sessions(user_id, started_at);

CREATE INDEX IF NOT EXISTS idx_subjects_profile_id
  ON subjects(profile_id);
CREATE INDEX IF NOT EXISTS idx_class_schedules_subject_weekday
  ON class_schedules(subject_id, weekday);
CREATE INDEX IF NOT EXISTS idx_assignments_subject_due_at
  ON assignments(subject_id, due_at);
CREATE INDEX IF NOT EXISTS idx_study_notes_subject_id
  ON study_notes(subject_id);
CREATE INDEX IF NOT EXISTS idx_academic_events_starts_at
  ON academic_events(starts_at);
CREATE INDEX IF NOT EXISTS idx_reminders_scheduled_at
  ON reminders(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_study_blocks_user
  ON study_blocks(user_id, start_datetime);
CREATE INDEX IF NOT EXISTS idx_study_sessions_user
  ON study_sessions(user_id, started_at);
`;

async function columnExists(
  database: SQLiteDatabase,
  table: string,
  column: string
): Promise<boolean> {
  const columns = await database.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  return columns.some((entry) => entry.name === column);
}

/**
 * Idempotent migrations for databases created before a column existed.
 * `CREATE TABLE IF NOT EXISTS` never alters an existing table, so additive
 * columns must be applied explicitly here.
 */
async function runMigrations(database: SQLiteDatabase): Promise<void> {
  if (!(await columnExists(database, 'subjects', 'is_archived'))) {
    await database.execAsync(
      'ALTER TABLE subjects ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0'
    );
  }

  if (!(await columnExists(database, 'profiles', 'education_level'))) {
    await database.execAsync(
      "ALTER TABLE profiles ADD COLUMN education_level TEXT NOT NULL DEFAULT 'college'"
    );
  }

  if (!(await columnExists(database, 'class_schedules', 'updated_at'))) {
    await database.execAsync(
      'ALTER TABLE class_schedules ADD COLUMN updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP'
    );
  }
}

let databasePromise: Promise<SQLiteDatabase> | undefined;

export function initializeDatabase(): Promise<SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = openDatabaseAsync(DATABASE_NAME)
      .then(async (database) => {
        await database.execAsync(SCHEMA);
        await runMigrations(database);
        return database;
      })
      .catch((error: unknown) => {
        databasePromise = undefined;
        throw error;
      });
  }

  return databasePromise;
}
