import { db } from './db.js';
import { courseIndex, sortByName, roots } from './catalog.js';

const COMPLETE_RATIO = 0.92; // a partir de 92% assistido a aula conta como concluída

const q = {
  forCourse: db.prepare('SELECT lesson, position, duration, completed, updated_at FROM progress WHERE profile_id = ? AND course_id = ?'),
  one: db.prepare('SELECT * FROM progress WHERE profile_id = ? AND course_id = ? AND lesson = ?'),
  upsert: db.prepare(
    `INSERT INTO progress (profile_id, course_id, lesson, position, duration, completed, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (profile_id, course_id, lesson) DO UPDATE SET
       position = excluded.position, duration = excluded.duration,
       completed = excluded.completed, updated_at = excluded.updated_at`
  ),
  recentCourses: db.prepare(
    `SELECT course_id, MAX(updated_at) AS last FROM progress WHERE profile_id = ?
     GROUP BY course_id ORDER BY last DESC`
  ),
  activeCourses: db.prepare('SELECT id FROM courses WHERE removed = 0'),
};

function progressMap(profileId, courseId) {
  const map = new Map();
  for (const row of q.forCourse.all(profileId, courseId)) map.set(row.lesson, row);
  return map;
}

/** Próxima aula a assistir: a última mexida (se não concluída) ou a primeira não concluída depois dela. */
function resumePoint(idx, map) {
  let last = null;
  for (const [lesson, row] of map) {
    if (idx.files.has(lesson) && (!last || row.updated_at > last.updated_at)) last = row;
  }
  if (!last) return idx.lessons.length ? { lesson: idx.lessons[0], position: 0, started: false } : null;
  const lastLesson = idx.files.get(last.lesson);
  if (!last.completed) return { lesson: lastLesson, position: last.position, duration: last.duration, started: true };
  for (let i = 1; i <= idx.lessons.length; i++) {
    const l = idx.lessons[(lastLesson.index + i) % idx.lessons.length];
    const p = map.get(l.file);
    if (!p || !p.completed) return { lesson: l, position: p ? p.position : 0, duration: p?.duration, started: true };
  }
  return null; // tudo concluído
}

function summary(idx, profileId) {
  const c = idx.course;
  const map = progressMap(profileId, c.id);
  let completed = 0;
  let last = 0;
  for (const [lesson, row] of map) {
    if (!idx.files.has(lesson)) continue;
    if (row.completed) completed++;
    if (row.updated_at > last) last = row.updated_at;
  }
  return {
    id: c.id,
    name: c.name,
    path: roots.display(c.root, c.rel),
    cover: c.cover ? `/media/${c.id}/cover?v=${c.scanned_at}` : null,
    lessons: idx.lessons.length,
    modules: idx.tree.modules.length,
    completed,
    lastWatched: last || null,
    error: c.scan_error,
    libraryId: c.library_id,
    map,
  };
}

export function listCourses(profileId) {
  return q.activeCourses
    .all()
    .map((r) => courseIndex(r.id))
    .filter(Boolean)
    .map((idx) => {
      const { map, ...s } = summary(idx, profileId);
      return s;
    })
    .sort(sortByName);
}

export function continueWatching(profileId, limit = 12) {
  const out = [];
  for (const row of q.recentCourses.all(profileId)) {
    const idx = courseIndex(row.course_id);
    if (!idx) continue;
    const s = summary(idx, profileId);
    const r = resumePoint(idx, s.map);
    if (!r) continue;
    out.push({
      courseId: s.id,
      courseName: s.name,
      cover: s.cover,
      file: r.lesson.file,
      title: r.lesson.title,
      module: r.lesson.module,
      position: r.position || 0,
      duration: r.duration || null,
      completed: s.completed,
      lessons: s.lessons,
      lastWatched: row.last,
    });
    if (out.length >= limit) break;
  }
  return out;
}

export function courseDetail(courseId, profileId) {
  const idx = courseIndex(courseId);
  if (!idx) return null;
  const s = summary(idx, profileId);
  const progress = {};
  for (const [lesson, row] of s.map) {
    if (idx.files.has(lesson)) progress[lesson] = { position: row.position, duration: row.duration, completed: !!row.completed };
  }
  const r = resumePoint(idx, s.map);
  const { map, ...rest } = s;
  return {
    ...rest,
    tree: idx.tree.modules.map((m) => ({
      name: m.name,
      materials: m.materials || [],
      lessons: m.lessons.map((l) => ({ title: l.title, file: l.file, convert: !!l.convert, subs: l.subs || [], materials: l.materials || [] })),
    })),
    progress,
    resume: r ? { file: r.lesson.file, title: r.lesson.title, position: r.position || 0, started: r.started } : null,
  };
}

/** completed: true/false força o estado; undefined mantém o atual (ou conclui automaticamente aos 92%). */
export function saveProgress(profileId, courseId, file, { position, duration, completed } = {}) {
  const idx = courseIndex(courseId);
  if (!idx || !idx.files.has(file)) return null;
  const prev = q.one.get(profileId, idx.course.id, file);
  const pos = Number.isFinite(position) ? Math.max(0, position) : prev?.position ?? 0;
  const dur = Number.isFinite(duration) && duration > 0 ? duration : prev?.duration ?? null;
  let done;
  if (completed === true || completed === false) done = completed ? 1 : 0;
  else done = prev?.completed || (dur && pos >= dur * COMPLETE_RATIO) ? 1 : 0;
  q.upsert.run(profileId, idx.course.id, file, pos, dur, done, Date.now());
  return { position: pos, duration: dur, completed: !!done };
}

export function markMany(profileId, courseId, files, completed) {
  const idx = courseIndex(courseId);
  if (!idx) return 0;
  let n = 0;
  db.exec('BEGIN');
  try {
    for (const f of files) {
      if (!idx.files.has(f)) continue;
      const prev = q.one.get(profileId, idx.course.id, f);
      q.upsert.run(profileId, idx.course.id, f, completed ? prev?.position ?? 0 : 0, prev?.duration ?? null, completed ? 1 : 0, Date.now());
      n++;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return n;
}

export function clearCourse(profileId, courseId) {
  db.prepare('DELETE FROM progress WHERE profile_id = ? AND course_id = ?').run(profileId, Number(courseId));
}

/**
 * Importa o progress.json da versão antiga (Python): chaves "Curso/Módulo/Aula.mp4".
 * O primeiro segmento é comparado com o nome do curso ou com o nome da pasta.
 */
export function importLegacy(data, profileId) {
  const entries = Array.isArray(data)
    ? data.map((k) => [k, { completed: true, time: 0 }])
    : Object.entries(data || {});
  const courses = q.activeCourses.all().map((r) => courseIndex(r.id)).filter(Boolean);
  const norm = (s) => s.normalize('NFC').toLowerCase();
  let imported = 0;
  const unmatched = [];
  db.exec('BEGIN');
  try {
    for (const [key, val] of entries) {
      const parts = String(key).replace(/\\/g, '/').split('/');
      const first = norm(parts[0]);
      const lesson = parts.slice(1).join('/');
      const idx = courses.find((i) => {
        const folder = i.course.rel.split('/').pop() || '';
        return (norm(i.course.name) === first || norm(folder) === first) && i.files.has(lesson);
      });
      if (!idx) {
        unmatched.push(key);
        continue;
      }
      const prev = q.one.get(profileId, idx.course.id, lesson);
      const completed = val?.completed || prev?.completed ? 1 : 0;
      const position = Number(val?.time) || prev?.position || 0;
      q.upsert.run(profileId, idx.course.id, lesson, position, prev?.duration ?? null, completed, prev?.updated_at ?? Date.now());
      imported++;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return { imported, unmatched };
}
