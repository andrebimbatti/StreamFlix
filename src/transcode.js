// Conversão sob demanda de vídeos que o navegador não toca (.ts, .avi, .wmv, .mkv...).
// - Se o vídeo já é H.264 (8 bits) e o áudio é AAC/MP3: só troca a "embalagem" para MP4 (rápido, sem perda).
// - Senão: recodifica para H.264 + AAC.
// O resultado fica em DATA_DIR/cache/videos; uma conversão por vez; o cache respeita CACHE_MAX_GB.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR, FFMPEG, FFPROBE, CACHE_MAX_GB } from './config.js';

const CACHE_DIR = path.join(DATA_DIR, 'cache', 'videos');
fs.mkdirSync(CACHE_DIR, { recursive: true });

// Limpa conversões que ficaram pela metade (ex.: servidor desligado no meio).
for (const f of fs.readdirSync(CACHE_DIR)) if (f.endsWith('.part')) fs.rmSync(path.join(CACHE_DIR, f), { force: true });

const jobs = new Map(); // key -> { key, src, status, progress, error, mode, waiters }
const queue = [];
let running = null;

async function cacheKey(src) {
  const st = await fsp.stat(src);
  return crypto.createHash('sha1').update(`${src}|${st.size}|${st.mtimeMs}`).digest('hex');
}
const cachePath = (key) => path.join(CACHE_DIR, `${key}.mp4`);

function run(cmd, args, onLine) {
  return new Promise((resolve, reject) => {
    let p;
    try {
      p = spawn(cmd, args, { windowsHide: true });
    } catch (err) {
      return reject(err);
    }
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => {
      out += d;
      if (onLine) {
        const lines = out.split('\n');
        out = lines.pop();
        lines.forEach(onLine);
      }
    });
    p.stderr.on('data', (d) => (err = (err + d).slice(-4000)));
    p.on('error', (e) =>
      reject(e.code === 'ENOENT' ? new Error(`O ffmpeg não foi encontrado ("${cmd}"). Instale o ffmpeg para assistir este formato.`) : e)
    );
    p.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(err.trim().split('\n').pop() || `${cmd} saiu com código ${code}`))));
  });
}

async function probe(src) {
  const json = await run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', src]);
  const info = JSON.parse(json);
  const v = info.streams.find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1);
  const a = info.streams.find((s) => s.codec_type === 'audio');
  return { v, a, duration: Number(info.format?.duration) || 0 };
}

async function convert(job) {
  const { v, a, duration } = await probe(job.src);
  if (!v) throw new Error('Nenhuma faixa de vídeo encontrada no arquivo.');
  const copyVideo = v.codec_name === 'h264' && (!v.pix_fmt || v.pix_fmt === 'yuv420p' || v.pix_fmt === 'yuvj420p');
  const copyAudio = a && ['aac', 'mp3'].includes(a.codec_name);
  job.mode = copyVideo ? 'remux' : 'transcode';

  const tmp = cachePath(job.key) + '.part';
  const args = ['-hide_banner', '-nostdin', '-y', '-i', job.src, '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn'];
  if (copyVideo) args.push('-c:v', 'copy');
  else args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2');
  if (copyAudio) args.push('-c:a', 'copy');
  else args.push('-c:a', 'aac', '-b:a', '160k', '-ac', '2');
  args.push('-movflags', '+faststart', '-progress', 'pipe:1', '-nostats', '-f', 'mp4', tmp);

  await run(FFMPEG, args, (line) => {
    const m = line.match(/^out_time_(?:us|ms)=(\d+)/);
    if (m && duration) job.progress = Math.min(99, Math.round((Number(m[1]) / 1e6 / duration) * 100));
  });
  await fsp.rename(tmp, cachePath(job.key));
}

async function pump() {
  if (running || !queue.length) return;
  const job = queue.shift();
  running = job;
  job.status = 'converting';
  const t0 = Date.now();
  try {
    await convert(job);
    job.status = 'ready';
    job.progress = 100;
    console.log(`  ✓ Convertido (${job.mode}, ${Math.round((Date.now() - t0) / 1000)} s): ${path.basename(job.src)}`);
    trimCache().catch(() => {});
  } catch (err) {
    job.status = 'error';
    job.error = err.message;
    console.warn(`  ✗ Falha ao converter ${path.basename(job.src)}: ${err.message}`);
    await fsp.rm(cachePath(job.key) + '.part', { force: true });
  } finally {
    running = null;
    setTimeout(() => jobs.get(job.key)?.status !== 'converting' && jobs.delete(job.key), 60_000);
    pump();
  }
}

/**
 * Estado de um vídeo que precisa de conversão. Enfileira se ainda não existe.
 * priority: vai para a frente da fila (o vídeo que a pessoa quer assistir agora).
 */
export async function ensure(src, { priority = false } = {}) {
  const key = await cacheKey(src);
  const file = cachePath(key);
  if (fs.existsSync(file)) {
    const now = new Date();
    fsp.utimes(file, now, now).catch(() => {}); // marca como usado recentemente
    return { status: 'ready', file };
  }
  let job = jobs.get(key);
  if (!job || job.status === 'error') {
    if (job?.status === 'error' && !priority) return { status: 'error', error: job.error };
    job = { key, src, status: 'queued', progress: 0 };
    jobs.set(key, job);
    priority ? queue.unshift(job) : queue.push(job);
    pump();
  } else if (priority && job.status === 'queued') {
    queue.splice(queue.indexOf(job), 1);
    queue.unshift(job);
  }
  return {
    status: job.status,
    progress: job.progress,
    mode: job.mode,
    error: job.error,
    position: job.status === 'queued' ? queue.indexOf(job) + 1 : 0,
  };
}

async function trimCache() {
  const max = CACHE_MAX_GB * 1024 ** 3;
  const files = [];
  for (const f of await fsp.readdir(CACHE_DIR)) {
    if (!f.endsWith('.mp4')) continue;
    const st = await fsp.stat(path.join(CACHE_DIR, f));
    files.push({ f, size: st.size, t: st.mtimeMs });
  }
  let total = files.reduce((n, x) => n + x.size, 0);
  files.sort((x, y) => x.t - y.t);
  for (const x of files) {
    if (total <= max) break;
    await fsp.rm(path.join(CACHE_DIR, x.f), { force: true });
    total -= x.size;
  }
}

export async function cacheStats() {
  let size = 0;
  let count = 0;
  for (const f of await fsp.readdir(CACHE_DIR)) {
    if (!f.endsWith('.mp4')) continue;
    size += (await fsp.stat(path.join(CACHE_DIR, f))).size;
    count++;
  }
  return { size, count, maxGB: CACHE_MAX_GB, converting: running ? path.basename(running.src) : null, queued: queue.length };
}

export async function clearCache() {
  for (const f of await fsp.readdir(CACHE_DIR)) {
    if (f.endsWith('.mp4')) await fsp.rm(path.join(CACHE_DIR, f), { force: true });
  }
}
