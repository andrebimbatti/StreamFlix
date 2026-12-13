import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { COURSES, makeFiles, cleanup } from './helpers.js';

makeFiles(path.join(COURSES, 'Curso Teste'), ['01. Modulo/1. Um.mp4', '01. Modulo/2. Dois.mp4', '01. Modulo/3. Tres.mp4']);

const { db } = await import('../src/db.js');
const catalog = await import('../src/catalog.js');
const progress = await import('../src/progress.js');

after(() => {
  db.close();
  cleanup();
});

const PROFILE = 1; // perfil "Principal", criado pelo db.js
const course = await catalog.addCourse('Cursos', 'Curso Teste');
const [L1, L2, L3] = ['01. Modulo/1. Um.mp4', '01. Modulo/2. Dois.mp4', '01. Modulo/3. Tres.mp4'];

test('o curso é cadastrado com as aulas encontradas', () => {
  assert.equal(course.name, 'Curso Teste');
  assert.equal(course.lesson_count, 3);
});

test('a aula só conta como concluída a partir de 92% assistidos', () => {
  assert.equal(progress.saveProgress(PROFILE, course.id, L1, { position: 91, duration: 100 }).completed, false);
  assert.equal(progress.saveProgress(PROFILE, course.id, L1, { position: 92, duration: 100 }).completed, true);
});

test('voltar o vídeo não desmarca a aula; desmarcar na mão sim', () => {
  assert.equal(progress.saveProgress(PROFILE, course.id, L1, { position: 10 }).completed, true);
  assert.equal(progress.saveProgress(PROFILE, course.id, L1, { completed: false }).completed, false);
  assert.equal(progress.saveProgress(PROFILE, course.id, L1, { completed: true }).completed, true);
});

test('"continuar assistindo" sugere a próxima aula depois da concluída', () => {
  const [item] = progress.continueWatching(PROFILE);
  assert.equal(item.courseId, course.id);
  assert.equal(item.file, L2);
});

test('"continuar assistindo" retoma do segundo em que parou', () => {
  progress.saveProgress(PROFILE, course.id, L2, { position: 42.5, duration: 600 });
  const [item] = progress.continueWatching(PROFILE);
  assert.equal(item.file, L2);
  assert.equal(item.position, 42.5);
});

test('arquivos fora do catálogo do curso são recusados', () => {
  assert.equal(progress.saveProgress(PROFILE, course.id, '../../segredo.mp4', { position: 1 }), null);
  assert.equal(progress.saveProgress(PROFILE, course.id, '01. Modulo/nao-existe.mp4', { position: 1 }), null);
});

test('marcar várias aulas de uma vez e ver o resumo do curso', () => {
  assert.equal(progress.markMany(PROFILE, course.id, [L2, L3, 'invalida.mp4'], true), 2);
  const detail = progress.courseDetail(course.id, PROFILE);
  assert.equal(detail.completed, 3);
  assert.equal(detail.lessons, 3);
  assert.deepEqual(progress.continueWatching(PROFILE), []); // tudo concluído
});

test('importa o progress.json da versão antiga (Python/Flask)', () => {
  progress.clearCourse(PROFILE, course.id);
  const r = progress.importLegacy(
    {
      [`Curso Teste/${L1}`]: { completed: true, time: 0 },
      [`Curso Teste/${L2}`]: { completed: false, time: 75 },
      'Outro Curso/aula.mp4': { completed: true, time: 0 },
    },
    PROFILE
  );
  assert.equal(r.imported, 2);
  assert.deepEqual(r.unmatched, ['Outro Curso/aula.mp4']);
  const detail = progress.courseDetail(course.id, PROFILE);
  assert.equal(detail.progress[L1].completed, true);
  assert.equal(detail.progress[L2].position, 75);
});
