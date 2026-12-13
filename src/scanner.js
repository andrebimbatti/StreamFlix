import fsp from 'node:fs/promises';
import path from 'node:path';
import { VIDEO_EXT, NATIVE_EXT, SNIFF_EXT, SUB_EXT, IMG_EXT, COVER_NAMES, SKIP_DIRS } from './config.js';

export const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
const MAX_DEPTH = 10;

const ext = (name) => path.extname(name).toLowerCase();
export const isVideo = (name) => VIDEO_EXT.has(ext(name));
export const needsConvert = (name) => !NATIVE_EXT.has(ext(name));

/** Para .ts/.mts: confirma que é vídeo MPEG-TS (byte de sincronismo 0x47 a cada 188 bytes) e não código. */
async function looksLikeMpegTs(abs) {
  let fh;
  try {
    fh = await fsp.open(abs, 'r');
    const buf = Buffer.alloc(188 * 3 + 4);
    const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
    const at = (o, step) => bytesRead > o + step * 2 && buf[o] === 0x47 && buf[o + step] === 0x47 && buf[o + step * 2] === 0x47;
    return at(0, 188) || at(4, 192); // TS comum ou M2TS (pacotes de 192 bytes)
  } catch {
    return false;
  } finally {
    await fh?.close();
  }
}

async function videoFiles(dirAbs, files) {
  const out = [];
  for (const f of files) {
    if (!isVideo(f)) continue;
    if (SNIFF_EXT.has(ext(f)) && !(await looksLikeMpegTs(path.join(dirAbs, f)))) continue;
    out.push(f);
  }
  return out;
}
const JUNK = new Set(['desktop.ini', 'thumbs.db', '.ds_store']);
// .ts/.mts que não forem vídeo (código TypeScript) continuam aparecendo como material.
const isMaterial = (name) => !(isVideo(name) && !SNIFF_EXT.has(ext(name))) && !SUB_EXT.has(ext(name)) && !JUNK.has(name.toLowerCase()) && !/\.(part|crdownload|tmp)$/i.test(name);

/** Lê uma pasta separando subpastas e arquivos (com fallback para sistemas sem d_type, ex.: alguns bind mounts). */
export async function readDir(abs) {
  const entries = await fsp.readdir(abs, { withFileTypes: true });
  const dirs = [];
  const files = [];
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    let isDir = e.isDirectory();
    let isFile = e.isFile();
    if (!isDir && !isFile) {
      try {
        const st = await fsp.stat(path.join(abs, e.name));
        isDir = st.isDirectory();
        isFile = st.isFile();
      } catch {
        continue;
      }
    }
    if (isDir && !SKIP_DIRS.has(e.name.toLowerCase())) dirs.push(e.name);
    else if (isFile) files.push(e.name);
  }
  dirs.sort(collator.compare);
  files.sort(collator.compare);
  return { dirs, files };
}

const LANGS = {
  pt: 'Português', 'pt-br': 'Português', ptbr: 'Português', por: 'Português', portugues: 'Português', 'português': 'Português',
  en: 'Inglês', eng: 'Inglês', english: 'Inglês', 'en-us': 'Inglês', 'en-gb': 'Inglês',
  es: 'Espanhol', spa: 'Espanhol', spanish: 'Espanhol', espanol: 'Espanhol', 'español': 'Espanhol',
  fr: 'Francês', fre: 'Francês', fra: 'Francês', de: 'Alemão', ger: 'Alemão', deu: 'Alemão', it: 'Italiano', ita: 'Italiano',
};
const norm = (s) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * A legenda pertence ao vídeo se o nome for igual ou igual + separador + sufixo de idioma:
 * "aula.srt", "aula.pt-BR.srt", "aula_en.srt", "aula - Português.srt", "aula [en].vtt".
 * Retorna o sufixo ('' se nome idêntico) ou null se não pertence.
 */
function subSuffix(subName, videoBase) {
  const sb = norm(path.parse(subName).name);
  const vb = norm(videoBase);
  if (sb === vb) return '';
  if (!sb.startsWith(vb)) return null;
  const rest = sb.slice(vb.length);
  const m = rest.match(/^[\s._\-\[(]+([^\s].*?)[\])]?$/);
  // O sufixo precisa parecer idioma/rótulo curto (evita "Aula 1" casar com "Aula 10.srt").
  return m && m[1].length <= 24 && !/^\d/.test(m[1]) ? m[1] : null;
}

function subInfo(suffix) {
  const key = suffix.replace(/[\s._]+/g, '-');
  const label = LANGS[key] || (suffix ? suffix.toUpperCase() : 'Legenda');
  const lang = /^(pt|en|es|fr|de|it)/.test(key) ? key.slice(0, 2) : (Object.entries({ Português: 'pt', Inglês: 'en', Espanhol: 'es', Francês: 'fr', Alemão: 'de', Italiano: 'it' }).find(([n]) => n === label)?.[1] || 'pt');
  return { label, lang };
}

/**
 * Varre a pasta de um curso.
 * Cada pasta que contém vídeos vira um módulo (subpastas aninhadas viram "A / B").
 * Vídeos soltos na raiz do curso ficam no módulo "Aulas iniciais".
 */
export async function scanCourse(absRoot) {
  const records = []; // uma entrada por pasta com vídeos, em pré-ordem
  let cover = null;

  // Retorna os materiais (pdf, txt, zip...) de subárvores sem vídeo, para serem anexados à pasta acima.
  async function walk(dirAbs, relParts, depth) {
    let listing;
    try {
      listing = await readDir(dirAbs);
    } catch (err) {
      if (depth === 0) throw err;
      return [];
    }
    const { dirs, files } = listing;

    if (depth === 0) {
      cover = files.find((f) => IMG_EXT.has(ext(f)) && COVER_NAMES.has(path.parse(f).name.toLowerCase())) || null;
    }

    const videos = await videoFiles(dirAbs, files);
    const subs = files.filter((f) => SUB_EXT.has(ext(f)));
    const own = files
      .filter((f) => isMaterial(f) && !videos.includes(f) && !(depth === 0 && f === cover))
      .map((f) => ({ file: [...relParts, f].join('/'), name: f }));

    const record = videos.length
      ? {
          relParts,
          materials: own,
          lessons: videos.map((v) => {
            const base = path.parse(v).name;
            return {
              title: base,
              file: [...relParts, v].join('/'),
              ...(needsConvert(v) ? { convert: true } : {}),
              subs: subs
                .map((s) => ({ s, suffix: subSuffix(s, base) }))
                // Se houver vídeos com nomes que são prefixo de outros ("Aula 1" e "Aula 1 - parte 2"), fica com o mais específico.
                .filter(({ s, suffix }) => suffix !== null && !videos.some((o) => o !== v && path.parse(o).name.length > base.length && subSuffix(s, path.parse(o).name) !== null))
                .map(({ s, suffix }) => ({ file: [...relParts, s].join('/'), ...subInfo(suffix) })),
            };
          }),
        }
      : null;
    if (record && videos.length === 1 && subs.length && !record.lessons[0].subs.length) {
      record.lessons[0].subs = subs.map((s) => ({ file: [...relParts, s].join('/'), label: 'Legenda', lang: 'pt' }));
    }
    if (record) records.push(record);

    const orphans = [];
    if (depth < MAX_DEPTH) {
      for (const d of dirs) orphans.push(...(await walk(path.join(dirAbs, d), [...relParts, d], depth + 1)));
    }
    if (record) {
      record.materials.push(...orphans);
      return [];
    }
    return depth === 0 ? [] : [...own, ...orphans];
  }

  await walk(absRoot, [], 0);

  // Cursos onde cada aula está numa pasta própria ("01 - Intro/01 - Boas-vindas/aula.mp4"):
  // se 2+ pastas-irmãs têm um único vídeo e nenhuma subpasta, elas viram aulas do módulo pai,
  // com o nome da pasta como título.
  const key = (parts) => parts.join('/');
  const isAncestor = (a, b) => b.relParts.length > a.relParts.length && a.relParts.every((p, i) => b.relParts[i] === p);
  for (const r of records) r.leaf = !records.some((o) => isAncestor(r, o));
  const single = (r) => r.leaf && r.lessons.length === 1 && r.relParts.length > 0;
  const siblings = new Map();
  for (const r of records) if (single(r)) siblings.set(key(r.relParts.slice(0, -1)), (siblings.get(key(r.relParts.slice(0, -1))) || 0) + 1);

  const byKey = new Map();
  const moduleFor = (parts) => {
    const k = key(parts);
    if (!byKey.has(k)) byKey.set(k, { name: parts.length ? parts.join(' / ') : 'Aulas iniciais', lessons: [], materials: [] });
    return byKey.get(k);
  };
  for (const r of records) {
    const parent = r.relParts.slice(0, -1);
    if (single(r) && siblings.get(key(parent)) >= 2) {
      moduleFor(parent).lessons.push({ ...r.lessons[0], title: r.relParts[r.relParts.length - 1], materials: r.materials });
    } else {
      const m = moduleFor(r.relParts);
      m.lessons.push(...r.lessons);
      m.materials.push(...r.materials);
    }
  }
  const modules = [...byKey.values()];
  const lessonCount = modules.reduce((n, m) => n + m.lessons.length, 0);
  return { modules, cover, lessonCount };
}
