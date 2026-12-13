import fsp from 'node:fs/promises';
import path from 'node:path';
import { db } from './db.js';
import * as roots from './roots.js';
import { scanCourse, readDir, collator, isVideo } from './scanner.js';

const now = () => Date.now();

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const q = {
  courseById: db.prepare('SELECT * FROM courses WHERE id = ? AND removed = 0'),
  courseByPath: db.prepare('SELECT * FROM courses WHERE root = ? AND rel = ?'),
  insertCourse: db.prepare(
    `INSERT INTO courses (name, root, rel, library_id, tree, cover, lesson_count, scanned_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ),
  saveScan: db.prepare('UPDATE courses SET tree = ?, cover = ?, lesson_count = ?, scan_error = NULL, scanned_at = ? WHERE id = ?'),
  saveError: db.prepare('UPDATE courses SET scan_error = ? WHERE id = ?'),
  restore: db.prepare('UPDATE courses SET removed = 0, library_id = COALESCE(library_id, ?) WHERE id = ?'),
  activeCourses: db.prepare('SELECT * FROM courses WHERE removed = 0'),
  libraries: db.prepare('SELECT * FROM libraries ORDER BY id'),
  libraryById: db.prepare('SELECT * FROM libraries WHERE id = ?'),
  libraryByPath: db.prepare('SELECT * FROM libraries WHERE root = ? AND rel = ?'),
  insertLibrary: db.prepare('INSERT INTO libraries (root, rel, created_at) VALUES (?, ?, ?)'),
};

// ---------- Índice em memória (árvore + conjuntos de arquivos permitidos) ----------

const indexCache = new Map();

export function courseIndex(id) {
  const c = q.courseById.get(Number(id));
  if (!c) return null;
  const cached = indexCache.get(c.id);
  if (cached && cached.scannedAt === c.scanned_at && cached.root === c.root && cached.rel === c.rel) {
    cached.course = c;
    return cached;
  }
  const tree = c.tree ? JSON.parse(c.tree) : { modules: [] };
  const lessons = [];
  const subs = new Set();
  const materials = new Set();
  tree.modules.forEach((m, mi) => {
    for (const x of m.materials || []) materials.add(x.file);
    for (const l of m.lessons) {
      lessons.push({ ...l, module: m.name, moduleIndex: mi, index: lessons.length });
      for (const s of l.subs || []) subs.add(s.file);
      for (const x of l.materials || []) materials.add(x.file);
    }
  });
  const entry = {
    course: c,
    root: c.root,
    rel: c.rel,
    scannedAt: c.scanned_at,
    tree,
    lessons,
    files: new Map(lessons.map((l) => [l.file, l])),
    subs,
    materials,
  };
  indexCache.set(c.id, entry);
  return entry;
}

export function courseAbs(c) {
  return roots.resolve(c.root, c.rel);
}

// ---------- Varredura ----------

async function scanAt(root, rel) {
  const abs = roots.resolve(root, rel);
  const st = await fsp.stat(abs).catch(() => null);
  if (!st || !st.isDirectory()) throw httpError(404, `Pasta não encontrada: ${roots.display(root, rel)}`);
  return scanCourse(abs);
}

export async function rescanCourse(id) {
  const c = q.courseById.get(Number(id));
  if (!c) throw httpError(404, 'Curso não encontrado.');
  try {
    const r = await scanAt(c.root, c.rel);
    q.saveScan.run(JSON.stringify({ modules: r.modules }), r.cover, r.lessonCount, now(), c.id);
  } catch (err) {
    q.saveError.run(err.message, c.id);
  }
  return q.courseById.get(c.id);
}

function defaultName(root, rel) {
  const parts = rel.split('/').filter(Boolean);
  return parts.length ? parts[parts.length - 1] : root;
}

/** Registra (ou restaura) uma pasta como curso. */
export async function addCourse(root, rel, { libraryId = null, scanned = null } = {}) {
  const existing = q.courseByPath.get(root, rel);
  if (existing) {
    q.restore.run(libraryId, existing.id);
    return rescanCourse(existing.id);
  }
  const r = scanned || (await scanAt(root, rel));
  const info = q.insertCourse.run(
    defaultName(root, rel),
    root,
    rel,
    libraryId,
    JSON.stringify({ modules: r.modules }),
    r.cover,
    r.lessonCount,
    now(),
    now()
  );
  return q.courseById.get(Number(info.lastInsertRowid));
}

/** Biblioteca: cada subpasta com vídeos vira um curso. Subpastas removidas pelo usuário não voltam sozinhas. */
export async function rescanLibrary(id) {
  const lib = q.libraryById.get(Number(id));
  if (!lib) throw httpError(404, 'Biblioteca não encontrada.');
  const abs = roots.resolve(lib.root, lib.rel);
  const { dirs } = await readDir(abs);
  let added = 0;
  let updated = 0;
  for (const d of dirs) {
    const rel = lib.rel ? `${lib.rel}/${d}` : d;
    const existing = q.courseByPath.get(lib.root, rel);
    if (existing) {
      if (existing.removed) continue;
      await rescanCourse(existing.id);
      updated++;
      continue;
    }
    let scanned;
    try {
      scanned = await scanAt(lib.root, rel);
    } catch {
      continue;
    }
    if (scanned.lessonCount > 0) {
      await addCourse(lib.root, rel, { libraryId: lib.id, scanned });
      added++;
    }
  }
  return { added, updated };
}

export async function addFolder(input, mode) {
  const { root, rel } = roots.parse(input);
  if (mode === 'library') {
    let lib = q.libraryByPath.get(root, rel);
    if (!lib) {
      roots.resolve(root, rel);
      const info = q.insertLibrary.run(root, rel, now());
      lib = q.libraryById.get(Number(info.lastInsertRowid));
    }
    const result = await rescanLibrary(lib.id);
    return { type: 'library', library: lib, ...result };
  }
  const course = await addCourse(root, rel);
  if (!course.lesson_count) {
    return { type: 'course', course, warning: 'Nenhum vídeo encontrado nessa pasta (nem nas subpastas).' };
  }
  return { type: 'course', course };
}

let scanning = null;
export function rescanAll() {
  if (scanning) return scanning;
  scanning = (async () => {
    const seen = new Set();
    for (const lib of q.libraries.all()) {
      try {
        await rescanLibrary(lib.id);
      } catch (err) {
        console.warn(`[scan] biblioteca ${roots.display(lib.root, lib.rel)}: ${err.message}`);
      }
      for (const c of db.prepare('SELECT id FROM courses WHERE library_id = ?').all(lib.id)) seen.add(c.id);
    }
    for (const c of q.activeCourses.all()) {
      if (!seen.has(c.id)) await rescanCourse(c.id);
    }
  })().finally(() => {
    scanning = null;
  });
  return scanning;
}
export const isScanning = () => scanning !== null;

// ---------- Listagens ----------

export function listLibraries() {
  return q.libraries.all().map((l) => ({
    id: l.id,
    path: roots.display(l.root, l.rel),
    courses: db.prepare('SELECT COUNT(*) AS n FROM courses WHERE library_id = ? AND removed = 0').get(l.id).n,
  }));
}

export function deleteLibrary(id, { removeCourses = false } = {}) {
  if (removeCourses) db.prepare('UPDATE courses SET removed = 1 WHERE library_id = ?').run(Number(id));
  db.prepare('DELETE FROM libraries WHERE id = ?').run(Number(id));
}

/** Pastas do navegador de arquivos. */
export async function browse(input) {
  if (!input) return { path: null, parent: null, roots: roots.list(), dirs: [], videos: 0 };
  const { root, rel } = roots.parse(input);
  const abs = roots.resolve(root, rel);
  let listing;
  try {
    listing = await readDir(abs);
  } catch {
    throw httpError(404, `Não consegui abrir: ${roots.display(root, rel)}`);
  }
  const registered = new Set(
    db
      .prepare('SELECT rel FROM courses WHERE root = ? AND removed = 0')
      .all(root)
      .map((r) => r.rel)
  );
  const parts = rel.split('/').filter(Boolean);
  return {
    path: roots.display(root, rel),
    parent: parts.length ? roots.display(root, parts.slice(0, -1).join('/')) : '',
    isRegistered: registered.has(rel),
    isLibrary: !!q.libraryByPath.get(root, rel),
    dirs: listing.dirs.map((d) => {
      const r = rel ? `${rel}/${d}` : d;
      return { name: d, path: roots.display(root, r), registered: registered.has(r) };
    }),
    videos: listing.files.filter(isVideo).length,
  };
}

export const sortByName = (a, b) => collator.compare(a.name, b.name);
export { roots, path };
