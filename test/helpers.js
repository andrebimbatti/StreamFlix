// Ambiente isolado para os testes: pastas temporárias para os cursos e para o banco.
// Precisa ser importado ANTES de qualquer módulo de src/, porque config.js e roots.js
// leem as variáveis de ambiente no momento do import.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'streamflix-test-'));
export const COURSES = path.join(TMP, 'cursos');
export const DRIVE = path.join(TMP, 'unidade-d');
export const DATA = path.join(TMP, 'data');

for (const d of [COURSES, DRIVE, DATA]) fs.mkdirSync(d, { recursive: true });

process.env.DATA_DIR = DATA;
process.env.BROWSE_ROOTS = `Cursos=${COURSES};d:=${DRIVE}`;

/** Cria arquivos a partir de uma lista de caminhos relativos (conteúdo opcional). */
export function makeFiles(base, files) {
  for (const entry of files) {
    const [rel, content = ''] = Array.isArray(entry) ? entry : [entry];
    const abs = path.join(base, ...rel.split('/'));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  }
}

export function cleanup() {
  try {
    fs.rmSync(TMP, { recursive: true, force: true });
  } catch {
    // No Windows o SQLite pode segurar o arquivo até o processo terminar; a pasta é temporária.
  }
}
