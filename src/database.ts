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

CREATE INDEX IF NOT EXISTS idx_examinations_subject_date
  ON examinations(subject_id, exam_date);
CREATE INDEX IF NOT EXISTS idx_examination_results_exam
  ON examination_results(examination_id);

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
