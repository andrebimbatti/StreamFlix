import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { COURSES, DRIVE, cleanup } from './helpers.js';

const roots = await import('../src/roots.js');

after(cleanup);

test('lista as raízes configuradas, com letra de unidade em maiúscula', () => {
  assert.deepEqual(roots.list().map((r) => r.label), ['Cursos', 'D:']);
  assert.ok(roots.list().every((r) => r.available));
});

test('aceita caminho pelo rótulo, com barra normal ou invertida', () => {
  assert.deepEqual(roots.parse('Cursos/Fotografia/01. Fundamentos'), { root: 'Cursos', rel: 'Fotografia/01. Fundamentos' });
  assert.deepEqual(roots.parse('d:\\Cursos\\Python'), { root: 'D:', rel: 'Cursos/Python' });
  assert.deepEqual(roots.parse('"D:"'), { root: 'D:', rel: '' });
});

test('aceita o caminho real e devolve o rótulo (o mesmo banco serve com e sem Docker)', () => {
  assert.deepEqual(roots.parse(path.join(DRIVE, 'Cursos', 'Python')), { root: 'D:', rel: 'Cursos/Python' });
});

test('display e resolve fazem o caminho de volta', () => {
  assert.equal(roots.display('D:', 'Cursos/Python'), 'D:/Cursos/Python');
  assert.equal(roots.resolve('Cursos', 'A/B'), path.join(COURSES, 'A', 'B'));
  assert.equal(roots.resolve('d:', ''), path.join(DRIVE));
});

test('bloqueia ".." para não sair da pasta liberada', () => {
  assert.throws(() => roots.parse('Cursos/../../segredo'), { status: 400 });
  assert.throws(() => roots.resolve('Cursos', '../fora'), { status: 400 });
});

test('recusa caminhos fora das raízes e unidades desconhecidas', () => {
  assert.throws(() => roots.parse('Z:/qualquer'), { status: 400 });
  assert.throws(() => roots.resolve('Z:', ''), { status: 404 });
});
