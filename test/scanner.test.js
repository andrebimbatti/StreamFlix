import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { COURSES, makeFiles, cleanup } from './helpers.js';

const { scanCourse } = await import('../src/scanner.js');

after(cleanup);

// Pacote MPEG-TS mínimo: byte de sincronismo 0x47 a cada 188 bytes.
const mpegTs = () => {
  const buf = Buffer.alloc(188 * 4);
  for (let i = 0; i < 4; i++) buf[i * 188] = 0x47;
  return buf;
};

const titles = (m) => m.lessons.map((l) => l.title);

test('organiza subpastas em módulos com ordenação natural', async () => {
  const dir = path.join(COURSES, 'Ordem');
  makeFiles(dir, [
    'capa.jpg',
    'Introducao.mp4',
    '10. Avancado/1. Fim.mp4',
    '2. Basico/10. Aula dez.mp4',
    '2. Basico/2. Aula dois.mp4',
    '2. Basico/1. Aula um.mp4',
  ]);

  const r = await scanCourse(dir);

  assert.equal(r.cover, 'capa.jpg');
  assert.equal(r.lessonCount, 5);
  assert.deepEqual(r.modules.map((m) => m.name), ['Aulas iniciais', '2. Basico', '10. Avancado']);
  assert.deepEqual(titles(r.modules[1]), ['1. Aula um', '2. Aula dois', '10. Aula dez']);
  assert.equal(r.modules[1].lessons[2].file, '2. Basico/10. Aula dez.mp4');
});

test('marca para conversão só os formatos que o navegador não toca', async () => {
  const dir = path.join(COURSES, 'Formatos');
  makeFiles(dir, ['a.mp4', 'b.webm', 'c.mkv', 'd.avi']);

  const [mod] = (await scanCourse(dir)).modules;
  const convert = Object.fromEntries(mod.lessons.map((l) => [l.title, !!l.convert]));

  assert.deepEqual(convert, { a: false, b: false, c: true, d: true });
});

test('.ts de código TypeScript vira material; .ts de vídeo vira aula', async () => {
  const dir = path.join(COURSES, 'TypeScript');
  makeFiles(dir, [
    ['Modulo/01. Aula.ts', mpegTs()],
    ['Modulo/exemplo.ts', 'export const x: number = 1;\n'],
  ]);

  const [mod] = (await scanCourse(dir)).modules;

  assert.deepEqual(titles(mod), ['01. Aula']);
  assert.equal(mod.lessons[0].convert, true);
  assert.deepEqual(mod.materials.map((m) => m.name), ['exemplo.ts']);
});

test('liga legendas pelo nome e reconhece o idioma', async () => {
  const dir = path.join(COURSES, 'Legendas');
  makeFiles(dir, [
    'M/Aula 1.mp4',
    'M/Aula 1.srt',
    'M/Aula 1.pt-BR.srt',
    'M/Aula 1_en.vtt',
    'M/Aula 10.mp4',
    'M/Aula 10.srt',
  ]);

  const [mod] = (await scanCourse(dir)).modules;
  const aula1 = mod.lessons.find((l) => l.title === 'Aula 1');
  const aula10 = mod.lessons.find((l) => l.title === 'Aula 10');

  assert.deepEqual(aula1.subs.map((s) => s.file).sort(), ['M/Aula 1.pt-BR.srt', 'M/Aula 1.srt', 'M/Aula 1_en.vtt']);
  assert.equal(aula1.subs.find((s) => s.file.endsWith('_en.vtt')).lang, 'en');
  assert.equal(aula1.subs.find((s) => s.file.endsWith('.pt-BR.srt')).label, 'Português');
  // "Aula 1" não pode pegar a legenda da "Aula 10".
  assert.deepEqual(aula10.subs.map((s) => s.file), ['M/Aula 10.srt']);
});

test('curso com uma pasta por aula: as pastas viram aulas e "extra/" vira material da aula', async () => {
  const dir = path.join(COURSES, 'Pasta por aula');
  makeFiles(dir, [
    '01 - Intro/01 - Boas-vindas/video.mp4',
    '01 - Intro/01 - Boas-vindas/extra/links.txt',
    '01 - Intro/02 - Instalação/video.mp4',
    '01 - Intro/02 - Instalação/extra/comandos.txt',
  ]);

  const r = await scanCourse(dir);

  assert.equal(r.modules.length, 1);
  assert.equal(r.modules[0].name, '01 - Intro');
  assert.deepEqual(titles(r.modules[0]), ['01 - Boas-vindas', '02 - Instalação']);
  assert.deepEqual(r.modules[0].lessons[0].materials.map((m) => m.file), ['01 - Intro/01 - Boas-vindas/extra/links.txt']);
});

test('ignora arquivos de sistema e downloads incompletos', async () => {
  const dir = path.join(COURSES, 'Lixo');
  makeFiles(dir, ['M/aula.mp4', 'M/Thumbs.db', 'M/desktop.ini', 'M/apostila.pdf', 'M/video.mp4.part', 'M/.oculto.txt']);

  const [mod] = (await scanCourse(dir)).modules;

  assert.deepEqual(titles(mod), ['aula']);
  assert.deepEqual(mod.materials.map((m) => m.name), ['apostila.pdf']);
});
