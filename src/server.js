import express from 'express';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import fs from 'node:fs';
import https from 'node:https';
import { PORT, HOST, APP_ROOT, AUTH_USER, AUTH_PASS, SCAN_ON_START, TLS_CERT, TLS_KEY, HTTPS_PORT, HTTPS_REDIRECT, CA_CERT } from './config.js';
import { db } from './db.js';
import * as catalog from './catalog.js';
import * as progress from './progress.js';
import * as transcode from './transcode.js';

const app = express();
app.disable('x-powered-by');
const TLS = !!(TLS_CERT && TLS_KEY);

// Certificado da autoridade local (público): precisa abrir por http, antes do celular confiar no https.
if (CA_CERT) {
  app.get('/streamflix-ca.crt', (req, res) => {
    res.type('application/x-x509-ca-cert').attachment('streamflix-ca.crt').sendFile(path.resolve(CA_CERT));
  });
}
app.get('/api/info', (req, res) => res.json({ https: TLS, ca: !!CA_CERT, secure: !!req.socket.encrypted }));

if (TLS && HTTPS_REDIRECT) {
  app.use((req, res, next) => {
    if (req.socket.encrypted || req.path === '/api/health' || req.path === '/api/info' || req.path === '/streamflix-ca.crt') return next();
    const host = (req.headers.host || '').replace(/:\d+$/, '');
    if (host === 'localhost' || host === '127.0.0.1') return next();
    const port = Number(process.env.HTTPS_PUBLIC_PORT) || 443;
    res.redirect(308, `https://${host}${port === 443 ? '' : ':' + port}${req.originalUrl}`);
  });
}
app.use(express.json({ limit: '10mb' }));

// ---------- Autenticação básica opcional ----------
if (AUTH_USER) {
  const same = (a, b) => {
    const x = Buffer.from(String(a));
    const y = Buffer.from(String(b));
    return x.length === y.length && crypto.timingSafeEqual(x, y);
  };
  app.use((req, res, next) => {
    const [type, value] = (req.headers.authorization || '').split(' ');
    if (type === 'Basic' && value) {
      const [user, ...rest] = Buffer.from(value, 'base64').toString('utf8').split(':');
      if (same(user, AUTH_USER) && same(rest.join(':'), AUTH_PASS)) return next();
    }
    res.set('WWW-Authenticate', 'Basic realm="StreamFlix", charset="UTF-8"').status(401).send('Autenticação necessária.');
  });
}

app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});

const bad = (status, message) => Object.assign(new Error(message), { status });

const profileStmt = db.prepare('SELECT * FROM profiles WHERE id = ?');
function profileOf(req) {
  const id = Number(req.query.profile ?? req.body?.profile);
  const p = Number.isInteger(id) ? profileStmt.get(id) : null;
  if (!p) throw bad(400, 'Perfil inválido.');
  return p.id;
}

// ---------- Perfis ----------
app.get('/api/profiles', (req, res) => {
  res.json(db.prepare('SELECT id, name, color FROM profiles ORDER BY id').all());
});

const COLOR = /^#[0-9a-f]{6}$/i;
app.post('/api/profiles', (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 40);
  const color = COLOR.test(req.body?.color) ? req.body.color : '#7C5CFF';
  if (!name) throw bad(400, 'Dê um nome ao perfil.');
  const info = db.prepare('INSERT INTO profiles (name, color, created_at) VALUES (?, ?, ?)').run(name, color, Date.now());
  res.status(201).json(profileStmt.get(Number(info.lastInsertRowid)));
});

app.patch('/api/profiles/:id', (req, res) => {
  const p = profileStmt.get(Number(req.params.id));
  if (!p) throw bad(404, 'Perfil não encontrado.');
  const name = req.body?.name != null ? String(req.body.name).trim().slice(0, 40) : p.name;
  const color = COLOR.test(req.body?.color) ? req.body.color : p.color;
  if (!name) throw bad(400, 'Dê um nome ao perfil.');
  db.prepare('UPDATE profiles SET name = ?, color = ? WHERE id = ?').run(name, color, p.id);
  res.json(profileStmt.get(p.id));
});

app.delete('/api/profiles/:id', (req, res) => {
  if (db.prepare('SELECT COUNT(*) AS n FROM profiles').get().n <= 1) throw bad(400, 'Precisa existir pelo menos um perfil.');
  db.prepare('DELETE FROM profiles WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ---------- Cursos ----------
app.get('/api/courses', (req, res) => {
  const profile = profileOf(req);
  res.json({
    courses: progress.listCourses(profile),
    continue: progress.continueWatching(profile),
    scanning: catalog.isScanning(),
  });
});

app.get('/api/courses/:id', (req, res) => {
  const d = progress.courseDetail(req.params.id, profileOf(req));
  if (!d) throw bad(404, 'Curso não encontrado.');
  res.json(d);
});

app.post('/api/courses', async (req, res) => {
  const mode = req.body?.mode === 'library' ? 'library' : 'course';
  res.status(201).json(await catalog.addFolder(req.body?.path, mode));
});

app.patch('/api/courses/:id', (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 120);
  if (!name) throw bad(400, 'Nome inválido.');
  const info = db.prepare('UPDATE courses SET name = ? WHERE id = ? AND removed = 0').run(name, Number(req.params.id));
  if (!info.changes) throw bad(404, 'Curso não encontrado.');
  res.json({ ok: true });
});

// Remover só esconde o curso: se a pasta for adicionada de novo, o progresso volta.
app.delete('/api/courses/:id', (req, res) => {
  db.prepare('UPDATE courses SET removed = 1 WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

app.post('/api/courses/:id/rescan', async (req, res) => {
  const c = await catalog.rescanCourse(req.params.id);
  res.json({ ok: !c.scan_error, error: c.scan_error, lessons: c.lesson_count });
});

app.post('/api/rescan', async (req, res) => {
  await catalog.rescanAll();
  res.json({ ok: true });
});

// ---------- Bibliotecas ----------
app.get('/api/libraries', (req, res) => res.json(catalog.listLibraries()));
app.delete('/api/libraries/:id', (req, res) => {
  catalog.deleteLibrary(req.params.id, { removeCourses: req.query.courses === '1' });
  res.json({ ok: true });
});

// ---------- Progresso ----------
const num = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v));

app.post('/api/progress', (req, res) => {
  const profile = profileOf(req);
  const { course, file, completed } = req.body || {};
  const r = progress.saveProgress(profile, course, String(file || ''), {
    position: num(req.body.position),
    duration: num(req.body.duration),
    completed: typeof completed === 'boolean' ? completed : undefined,
  });
  if (!r) throw bad(404, 'Aula não encontrada.');
  res.json(r);
});

app.post('/api/progress/mark', (req, res) => {
  const profile = profileOf(req);
  const files = Array.isArray(req.body?.files) ? req.body.files.map(String) : [];
  res.json({ changed: progress.markMany(profile, req.body.course, files, !!req.body.completed) });
});

app.post('/api/progress/clear', (req, res) => {
  progress.clearCourse(profileOf(req), req.body?.course);
  res.json({ ok: true });
});

app.post('/api/import-legacy', (req, res) => {
  res.json(progress.importLegacy(req.body?.data, profileOf(req)));
});

// ---------- Navegador de pastas ----------
app.get('/api/fs', async (req, res) => {
  res.json(await catalog.browse(req.query.path ? String(req.query.path) : ''));
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

// ---------- Arquivos de mídia (só os que estão no catálogo) ----------
function mediaPath(req, set) {
  const idx = catalog.courseIndex(req.params.id);
  if (!idx) throw bad(404, 'Curso não encontrado.');
  const f = String(req.query.f || '');
  if (!set(idx).has(f)) throw bad(404, 'Arquivo não encontrado.');
  return path.join(catalog.courseAbs(idx.course), ...f.split('/'));
}

const sendOpts = { dotfiles: 'allow', acceptRanges: true };

function lessonOf(req) {
  const idx = catalog.courseIndex(req.params.id);
  if (!idx) throw bad(404, 'Curso não encontrado.');
  const lesson = idx.files.get(String(req.query.f || ''));
  if (!lesson) throw bad(404, 'Aula não encontrada.');
  return { idx, lesson, abs: path.join(catalog.courseAbs(idx.course), ...lesson.file.split('/')) };
}

// Estado do vídeo: pronto para tocar ou em conversão (com progresso). Também adianta as próximas aulas.
app.get('/api/playable/:id', async (req, res) => {
  const { idx, lesson, abs } = lessonOf(req);
  if (!lesson.convert) return res.json({ status: 'ready' });
  const state = await transcode.ensure(abs, { priority: true });
  for (const next of idx.lessons.slice(lesson.index + 1, lesson.index + 3)) {
    if (next.convert) transcode.ensure(path.join(catalog.courseAbs(idx.course), ...next.file.split('/'))).catch(() => {});
  }
  const { file, ...rest } = state;
  res.json(rest);
});

app.get('/media/:id/video', async (req, res, next) => {
  const { lesson, abs } = lessonOf(req);
  let file = abs;
  if (lesson.convert) {
    const state = await transcode.ensure(abs, { priority: true });
    if (state.status !== 'ready') return res.status(409).json({ error: 'Vídeo ainda em conversão.', ...state });
    file = state.file;
  }
  res.sendFile(file, sendOpts, (err) => err && next(err.status === 404 ? bad(404, 'Arquivo não encontrado no disco.') : err));
});

app.get('/api/cache', async (req, res) => res.json(await transcode.cacheStats()));
app.delete('/api/cache', async (req, res) => {
  await transcode.clearCache();
  res.json({ ok: true });
});

app.get('/media/:id/cover', (req, res, next) => {
  const idx = catalog.courseIndex(req.params.id);
  if (!idx || !idx.course.cover) throw bad(404, 'Sem capa.');
  res.set('Cache-Control', 'public, max-age=86400');
  res.sendFile(path.join(catalog.courseAbs(idx.course), idx.course.cover), sendOpts, (err) => err && next(err));
});

const INLINE = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.mp3', '.m4a', '.aac', '.wav', '.ogg', '.oga', '.opus', '.flac']);
const TEXT = new Set(['.txt', '.md', '.json', '.csv', '.lua', '.js', '.py', '.sql', '.log']);
app.get('/media/:id/file', (req, res, next) => {
  const abs = mediaPath(req, (i) => i.materials);
  const ext = path.extname(abs).toLowerCase();
  if (TEXT.has(ext)) res.type('text/plain; charset=utf-8');
  else if (!INLINE.has(ext)) res.attachment(path.basename(abs));
  res.set('Content-Security-Policy', "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'");
  res.sendFile(abs, { ...sendOpts, headers: TEXT.has(ext) ? { 'Content-Type': 'text/plain; charset=utf-8' } : undefined }, (err) => err && next(err));
});

const srtToVtt = (txt) =>
  'WEBVTT\n\n' + txt.replace(/\r/g, '').replace(/^\d+\n(?=\d\d:\d\d)/gm, '').replace(/(\d\d:\d\d:\d\d),(\d\d\d)/g, '$1.$2');

app.get('/media/:id/sub', async (req, res) => {
  const abs = mediaPath(req, (i) => i.subs);
  const buf = await fsp.readFile(abs);
  let txt;
  try {
    txt = new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    txt = new TextDecoder('windows-1252').decode(buf);
  }
  txt = txt.replace(/^\uFEFF/, '');
  res.type('text/vtt; charset=utf-8').send(abs.toLowerCase().endsWith('.srt') ? srtToVtt(txt) : txt);
});

// ---------- Front-end ----------
app.get('/sw.js', (req, res, next) => {
  res.set('Cache-Control', 'no-cache');
  res.set('Service-Worker-Allowed', '/');
  next();
});
app.use(express.static(path.join(APP_ROOT, 'public'), { extensions: ['html'] }));

app.use((req, res) => res.status(404).json({ error: 'Não encontrado.' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  if (res.headersSent) return res.end();
  res.status(status).json({ error: status >= 500 && !err.status ? 'Erro interno.' : err.message });
});

if (TLS) {
  https
    .createServer({ cert: fs.readFileSync(TLS_CERT), key: fs.readFileSync(TLS_KEY) }, app)
    .listen(HTTPS_PORT, HOST, () => console.log(`  🔒 HTTPS ativo na porta ${HTTPS_PORT}`));
}

app.listen(PORT, HOST, () => {
  console.log(`\n  ▶ StreamFlix rodando em http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  if (HOST === '0.0.0.0' && !fs.existsSync('/.dockerenv')) {
    const lan = Object.values(os.networkInterfaces())
      .flat()
      .filter((i) => i && i.family === 'IPv4' && !i.internal)
      .map((i) => `http://${i.address}:${PORT}`);
    if (lan.length) console.log(`  📱 No celular (mesma rede Wi-Fi): ${lan.join('  ou  ')}`);
  }
  console.log('');
  if (SCAN_ON_START) {
    catalog.rescanAll().then(() => console.log('  ✓ Catálogo atualizado.'));
  }
});
