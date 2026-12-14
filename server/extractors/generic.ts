import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Extractor, MediaOption, MediaResult, PlatformId } from '../types.js';
import { analyzePresetInfo } from '../utils/presetDetector.js';

const execFileAsync = promisify(execFile);

export interface YtDlpCommand {
  cmd: string;
  baseArgs: string[];
}

let ytDlpCmdCache: YtDlpCommand | null | undefined = undefined;

export async function resolveYtDlpCommand(): Promise<YtDlpCommand | null> {
  if (ytDlpCmdCache !== undefined) return ytDlpCmdCache;

  // 1. Prefer Python module (avoids PyInstaller --onefile 10-15s cold-start on Windows)
  const pythonCandidates: YtDlpCommand[] = [
    { cmd: 'python', baseArgs: ['-m', 'yt_dlp'] },
    { cmd: 'py', baseArgs: ['-m', 'yt_dlp'] },
    { cmd: 'python3', baseArgs: ['-m', 'yt_dlp'] },
  ];

  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    const pyDir = path.join(process.env.LOCALAPPDATA, 'Python');
    try {
      const entries = fs.readdirSync(pyDir);
      for (const entry of entries) {
        const exePath = path.join(pyDir, entry, 'python.exe');
        if (fs.existsSync(exePath)) {
          pythonCandidates.push({ cmd: exePath, baseArgs: ['-m', 'yt_dlp'] });
        }
      }
    } catch {
      // Ignore if Python dir does not exist
    }
  }

  for (const candidate of pythonCandidates) {
    try {
      await execFileAsync(candidate.cmd, [...candidate.baseArgs, '--version'], { timeout: 8000 });
      ytDlpCmdCache = candidate;
      return candidate;
    } catch {
      // Try next python candidate
    }
  }

  // 2. Fallback to standalone yt-dlp binary
  const binCandidates: string[] = ['yt-dlp'];

  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    const wingetBase = path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet');
    binCandidates.push(path.join(wingetBase, 'Links', 'yt-dlp.exe'));

    const packagesDir = path.join(wingetBase, 'Packages');
    try {
      const entries = fs.readdirSync(packagesDir);
      for (const entry of entries) {
        if (entry.startsWith('yt-dlp.yt-dlp')) {
          binCandidates.push(path.join(packagesDir, entry, 'yt-dlp.exe'));
        }
      }
    } catch {
      // Ignore if WinGet Packages directory does not exist
    }
  }

  for (const bin of binCandidates) {
    if (path.isAbsolute(bin)) {
      if (fs.existsSync(bin)) {
        ytDlpCmdCache = { cmd: bin, baseArgs: [] };
        return ytDlpCmdCache;
      }
      continue;
    }

    try {
      await execFileAsync(bin, ['--version'], { timeout: 15000 });
      ytDlpCmdCache = { cmd: bin, baseArgs: [] };
      return ytDlpCmdCache;
    } catch {
      // Try next candidate
    }
  }

  ytDlpCmdCache = null;
  return null;
}

export async function isYtDlpAvailable(): Promise<boolean> {
  return (await resolveYtDlpCommand()) !== null;
}

function detectPlatformFromHost(hostname: string): PlatformId {
  const h = hostname.toLowerCase();
  if (/(youtube\.com|youtu\.be)/.test(h)) return 'youtube';
  if (/instagram\.com/.test(h)) return 'instagram';
  if (/(twitter\.com|x\.com)/.test(h)) return 'twitter';
  if (/(facebook\.com|fb\.watch)/.test(h)) return 'facebook';
  if (/threads\.(net|com)/.test(h)) return 'threads';
  if (/(tiktok\.com)/.test(h)) return 'tiktok';
  if (/pinterest\.|pin\.it/.test(h)) return 'pinterest';
  if (/reddit\.com|redd\.it/.test(h)) return 'reddit';
  return 'generic';
}

interface YtDlpFormat {
  format_id?: string;
  ext?: string;
  url?: string;
  vcodec?: string;
  acodec?: string;
  height?: number;
  abr?: number;
  filesize?: number;
  filesize_approx?: number;
  format_note?: string;
  http_headers?: Record<string, string>;
}

interface YtDlpJson {
  id?: string;
  webpage_url?: string;
  title?: string;
  description?: string;
  uploader?: string;
  uploader_id?: string;
  channel?: string;
  track?: string;
  artist?: string;
  thumbnail?: string;
  duration?: number;
  formats?: YtDlpFormat[];
  url?: string;
  ext?: string;
  http_headers?: Record<string, string>;
}

export async function tryYtDlp(url: URL): Promise<MediaResult | null> {
  const runner = await resolveYtDlpCommand();
  if (!runner) return null;

  const { stdout } = await execFileAsync(
    runner.cmd,
    [...runner.baseArgs, '--dump-single-json', '--no-warnings', '--no-playlist', url.toString()],
    { timeout: 45000, maxBuffer: 10 * 1024 * 1024 }
  );

  const info = JSON.parse(stdout) as YtDlpJson;
  const options: MediaOption[] = [];

  if (Array.isArray(info.formats)) {
    // Combined video+audio streams first
    const combined = info.formats
      .filter((f) => f.url && f.vcodec && f.vcodec !== 'none' && f.acodec && f.acodec !== 'none')
      .sort((a, b) => (b.height ?? 0) - (a.height ?? 0));

    const seenHeights = new Set<number>();
    for (const f of combined) {
      const h = f.height ?? 0;
      if (seenHeights.has(h)) continue;
      seenHeights.add(h);
      const headers = f.http_headers || info.http_headers;
      options.push({
        id: f.format_id || `vid-${h}`,
        label: `Video ${h ? `${h}p` : f.format_note || 'MP4'} (${(f.ext || 'mp4').toUpperCase()})`,
        quality: h ? `${h}p` : 'HD',
        kind: 'video',
        ext: f.ext || 'mp4',
        url: f.url!,
        sizeBytes: f.filesize || f.filesize_approx,
        headers,
        requiresProxy: Boolean(headers?.Cookie || headers?.cookie || headers?.Referer || headers?.referer),
      });
      if (options.length >= 4) break;
    }

    // Best audio-only stream
    const audioOnly = info.formats
      .filter((f) => f.url && (!f.vcodec || f.vcodec === 'none') && f.acodec && f.acodec !== 'none')
      .sort((a, b) => (b.abr ?? 0) - (a.abr ?? 0));

    if (audioOnly[0]?.url) {
      const a = audioOnly[0];
      const headers = a.http_headers || info.http_headers;
      options.push({
        id: a.format_id || 'audio-best',
        label: `Audio (${(a.ext || 'm4a').toUpperCase()}${a.abr ? ` ${Math.round(a.abr)}kbps` : ''})`,
        quality: 'Audio',
        kind: 'audio',
        ext: a.ext || 'm4a',
        url: a.url!,
        sizeBytes: a.filesize || a.filesize_approx,
        headers,
        requiresProxy: Boolean(headers?.Cookie || headers?.cookie || headers?.Referer || headers?.referer),
      });
    }
  } else if (info.url) {
    options.push({
      id: 'direct',
      label: 'Direct Media',
      quality: 'Standard',
      kind: 'video',
      ext: info.ext || 'mp4',
      url: info.url,
      headers: info.http_headers,
      requiresProxy: Boolean(
        info.http_headers?.Cookie ||
          info.http_headers?.cookie ||
          info.http_headers?.Referer ||
          info.http_headers?.referer
      ),
    });
  }

  if (options.length === 0) return null;

  const sourceUrl = url.toString();
  const presetInfo = analyzePresetInfo({
    title: info.title,
    description: info.description,
    author: info.uploader || info.channel,
    uploaderId: info.uploader_id,
    webpageUrl: info.webpage_url,
    videoId: info.id,
    track: info.track,
    artist: info.artist,
    sourceUrl,
  });

  return {
    platform: detectPlatformFromHost(url.hostname),
    sourceUrl,
    title: info.title || 'Media Download',
    author: info.uploader || info.channel,
    thumbnail: info.thumbnail,
    durationSec: info.duration,
    options,
    engine: 'yt-dlp Local Engine',
    presetInfo,
  };
}

function matchMeta(html: string, prop: string): string | undefined {
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i');
  return html.match(re1)?.[1] || html.match(re2)?.[1];
}

export const genericExtractor: Extractor = {
  id: 'generic',
  name: 'Generic / yt-dlp',
  matches: () => true,
  async extract(url): Promise<MediaResult> {
    // 1. Try yt-dlp if installed on host
    try {
      const ytResult = await tryYtDlp(url);
      if (ytResult) return ytResult;
    } catch {
      // Fall through to OpenGraph check
    }

    // 2. Fallback: OpenGraph meta extraction
    const res = await fetch(url.toString(), {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    if (!res.ok) {
      throw new Error(`Target site returned HTTP ${res.status}`);
    }

    const html = await res.text();
    const title = matchMeta(html, 'og:title') || 'Web Media';
    const thumbnail = matchMeta(html, 'og:image');
    const ogVideo = matchMeta(html, 'og:video:secure_url') || matchMeta(html, 'og:video');
    const ogAudio = matchMeta(html, 'og:audio:secure_url') || matchMeta(html, 'og:audio');

    const options: MediaOption[] = [];
    if (ogVideo) {
      options.push({
        id: 'og-video',
        label: 'Video (OpenGraph)',
        quality: 'Standard',
        kind: 'video',
        ext: 'mp4',
        url: ogVideo,
      });
    }
    if (ogAudio) {
      options.push({
        id: 'og-audio',
        label: 'Audio (OpenGraph)',
        quality: 'Audio',
        kind: 'audio',
        ext: 'mp3',
        url: ogAudio,
      });
    }
    if (!ogVideo && !ogAudio && thumbnail) {
      options.push({
        id: 'og-image',
        label: 'Preview Image',
        quality: 'Original',
        kind: 'image',
        ext: 'jpg',
        url: thumbnail,
      });
    }

    if (options.length === 0) {
      const platform = detectPlatformFromHost(url.hostname);
      const hint = !(await isYtDlpAvailable())
        ? ' (Tip: install yt-dlp on this machine to unlock YouTube, Instagram, X, and 1000+ sites)'
        : '';
      throw new Error(`No direct media stream found for ${platform}${hint}`);
    }

    return {
      platform: detectPlatformFromHost(url.hostname),
      sourceUrl: url.toString(),
      title,
      thumbnail,
      options,
      engine: 'OpenGraph Meta Parser',
    };
  },
};
