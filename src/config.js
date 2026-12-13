import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const APP_ROOT = path.resolve(here, '..');
export const PORT = Number(process.env.PORT) || 5000;
// Rodando direto no PC, escuta só na própria máquina; no Docker o Dockerfile define HOST=0.0.0.0.
export const HOST = process.env.HOST || '127.0.0.1';
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(APP_ROOT, 'data'));

// Autenticação básica opcional (recomendado se for acessar de outros aparelhos da rede).
export const AUTH_USER = process.env.AUTH_USER || '';
export const AUTH_PASS = process.env.AUTH_PASS || '';

// HTTPS opcional (necessário para instalar como app no Android e em outros aparelhos da rede).
export const TLS_CERT = process.env.TLS_CERT || '';
export const TLS_KEY = process.env.TLS_KEY || '';
// Certificado da autoridade local, oferecido em /streamflix-ca.crt para instalar no celular.
export const CA_CERT = process.env.CA_CERT || '';
export const HTTPS_PORT = Number(process.env.HTTPS_PORT) || 5443;
// Com HTTPS ligado, redireciona http → https (exceto localhost, que já é "seguro" para o navegador).
export const HTTPS_REDIRECT = (process.env.HTTPS_REDIRECT ?? 'true') !== 'false';

export const SCAN_ON_START = (process.env.SCAN_ON_START ?? 'true') !== 'false';

// Todos os formatos de vídeo reconhecidos. Os que não estão em NATIVE_EXT são convertidos
// para MP4 com o ffmpeg na primeira vez que forem assistidos (e ficam em cache).
export const VIDEO_EXT = new Set([
  '.mp4', '.m4v', '.webm', '.mkv', '.mov', '.qt', '.avi', '.wmv', '.asf', '.flv', '.f4v',
  '.ts', '.mts', '.m2ts', '.m2t', '.tp', '.trp', '.mpg', '.mpeg', '.mpe', '.m1v', '.m2v', '.mpv', '.vob',
  '.3gp', '.3g2', '.ogv', '.ogg', '.ogm', '.divx', '.xvid', '.rm', '.rmvb', '.dv', '.mxf', '.nut', '.y4m', '.amv',
]);
// Formatos que os navegadores tocam direto (sem conversão).
export const NATIVE_EXT = new Set(['.mp4', '.m4v', '.webm']);
// Extensões que também são usadas por código (TypeScript): só contam como vídeo se o conteúdo for MPEG-TS.
export const SNIFF_EXT = new Set(['.ts', '.mts']);

export const FFMPEG = process.env.FFMPEG || 'ffmpeg';
export const FFPROBE = process.env.FFPROBE || 'ffprobe';
// Limite do cache de vídeos convertidos (os mais antigos saem primeiro).
export const CACHE_MAX_GB = Number(process.env.CACHE_MAX_GB) || 50;
export const SUB_EXT = new Set(['.vtt', '.srt']);
export const IMG_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
export const COVER_NAMES = new Set(['capa', 'cover', 'folder', 'poster', 'thumb']);
export const SKIP_DIRS = new Set(['$recycle.bin', 'system volume information', 'node_modules', '__macosx', '.git']);
