// "Raízes" são os pontos de entrada do navegador de pastas.
// No Docker: BROWSE_ROOTS="D:=/host/d;E:=/host/e" (rótulo do PC = caminho dentro do container).
// Rodando direto no Windows: as letras de unidade existentes. No Linux/macOS: "/".
// Os cursos são guardados como { root: "E:", rel: "Cursos/Meu Curso" }, então o mesmo banco
// funciona no Docker e fora dele.
import fs from 'node:fs';
import path from 'node:path';

function normLabel(label) {
  let l = label.trim().replace(/\\/g, '/');
  if (l.length > 1) l = l.replace(/\/+$/, '');
  if (/^[a-z]:$/i.test(l)) l = l.toUpperCase();
  return l || '/';
}

function detectRoots() {
  const env = process.env.BROWSE_ROOTS;
  if (env && env.trim()) {
    return env
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((entry) => {
        const eq = entry.indexOf('=');
        const label = eq >= 0 ? entry.slice(0, eq) : entry;
        const p = eq >= 0 ? entry.slice(eq + 1) : entry;
        return { label: normLabel(label), path: path.resolve(p.trim()) };
      });
  }
  if (process.platform === 'win32') {
    const out = [];
    for (let c = 67; c <= 90; c++) {
      const letter = String.fromCharCode(c);
      if (fs.existsSync(`${letter}:\\`)) out.push({ label: `${letter}:`, path: `${letter}:\\` });
    }
    return out;
  }
  return [{ label: '/', path: '/' }];
}

const roots = detectRoots();

export function list() {
  return roots.map((r) => ({ label: r.label, display: display(r.label, ''), available: fs.existsSync(r.path) }));
}

export function display(label, rel) {
  if (label === '/') return '/' + rel;
  return label + '/' + rel;
}

function findRoot(label) {
  return roots.find((r) => r.label.toUpperCase() === String(label).toUpperCase());
}

function splitRel(rest) {
  const parts = rest.split('/').filter((p) => p && p !== '.');
  if (parts.includes('..')) {
    const err = new Error('Caminho inválido.');
    err.status = 400;
    throw err;
  }
  return parts.join('/');
}

/** Converte o que o usuário digitou/escolheu ("E:\Cursos\X", "/host/e/Cursos/X") em { root, rel }. */
export function parse(input) {
  let s = String(input || '').trim().replace(/^["']|["']$/g, '').replace(/\\/g, '/');
  if (/^[a-z]:$/i.test(s)) s += '/';
  let best = null;
  for (const r of roots) {
    const candidates = [
      { prefix: r.label === '/' ? '/' : r.label + '/', label: r.label },
      { prefix: r.path.replace(/\\/g, '/').replace(/\/?$/, '/'), label: r.label },
    ];
    for (const c of candidates) {
      if (s.toUpperCase().startsWith(c.prefix.toUpperCase()) || (s + '/').toUpperCase() === c.prefix.toUpperCase()) {
        if (!best || c.prefix.length > best.prefix.length) best = { ...c };
      }
    }
  }
  if (!best) {
    const err = new Error(`Esse caminho não está acessível. Unidades disponíveis: ${roots.map((r) => r.label).join(', ') || 'nenhuma'}.`);
    err.status = 400;
    throw err;
  }
  return { root: best.label, rel: splitRel(s.slice(best.prefix.length)) };
}

/** Caminho absoluto real (no sistema onde o servidor roda). */
export function resolve(label, rel) {
  const r = findRoot(label);
  if (!r) {
    const err = new Error(`A unidade "${label}" não está disponível neste servidor.`);
    err.status = 404;
    throw err;
  }
  const clean = splitRel(rel || '');
  const abs = path.join(r.path, ...clean.split('/').filter(Boolean));
  const back = path.relative(r.path, abs);
  if (back.startsWith('..') || path.isAbsolute(back)) {
    const err = new Error('Caminho inválido.');
    err.status = 400;
    throw err;
  }
  return abs;
}
