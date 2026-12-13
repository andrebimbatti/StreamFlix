import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';

fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_FILE = path.join(DATA_DIR, 'streamflix.db');
// O projeto se chamava "Trilha": reaproveita o banco antigo (perfis e progresso), se existir.
const OLD_DB = path.join(DATA_DIR, 'trilha.db');
if (!fs.existsSync(DB_FILE) && fs.existsSync(OLD_DB)) {
  for (const sfx of ['', '-wal', '-shm']) if (fs.existsSync(OLD_DB + sfx)) fs.renameSync(OLD_DB + sfx, DB_FILE + sfx);
}

export const db = new DatabaseSync(DB_FILE);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS profiles (
    id          INTEGER PRIMARY KEY,
    name        TEXT    NOT NULL,
    color       TEXT    NOT NULL DEFAULT '#7C5CFF',
    created_at  INTEGER NOT NULL
  );

  -- Pasta onde cada subpasta é um curso (novas subpastas são detectadas ao reescanear).
  CREATE TABLE IF NOT EXISTS libraries (
    id          INTEGER PRIMARY KEY,
    root        TEXT    NOT NULL,
    rel         TEXT    NOT NULL,
    created_at  INTEGER NOT NULL,
    UNIQUE (root, rel)
  );

  CREATE TABLE IF NOT EXISTS courses (
    id            INTEGER PRIMARY KEY,
    name          TEXT    NOT NULL,
    root          TEXT    NOT NULL,
    rel           TEXT    NOT NULL,
    library_id    INTEGER REFERENCES libraries(id) ON DELETE SET NULL,
    removed       INTEGER NOT NULL DEFAULT 0,
    tree          TEXT,
    cover         TEXT,
    lesson_count  INTEGER NOT NULL DEFAULT 0,
    scan_error    TEXT,
    scanned_at    INTEGER,
    created_at    INTEGER NOT NULL,
    UNIQUE (root, rel)
  );

  CREATE TABLE IF NOT EXISTS progress (
    profile_id  INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    course_id   INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    lesson      TEXT    NOT NULL,
    position    REAL    NOT NULL DEFAULT 0,
    duration    REAL,
    completed   INTEGER NOT NULL DEFAULT 0,
    updated_at  INTEGER NOT NULL,
    PRIMARY KEY (profile_id, course_id, lesson)
  );
  CREATE INDEX IF NOT EXISTS idx_progress_recent ON progress (profile_id, updated_at DESC);
`);

if (!db.prepare('SELECT 1 FROM profiles LIMIT 1').get()) {
  db.prepare('INSERT INTO profiles (name, color, created_at) VALUES (?, ?, ?)').run('Principal', '#7C5CFF', Date.now());
}
