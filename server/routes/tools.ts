import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Router } from 'express';
import { resolveYtDlpCommand } from '../extractors/generic.js';

const execFileAsync = promisify(execFile);

export const toolsRouter = Router();

function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
  );
}

// 1. Shortlink unwrapper
toolsRouter.post('/unshorten', async (req, res) => {
  const { url } = req.body as { url?: unknown };
  if (typeof url !== 'string' || !url.trim()) {
    res.status(400).json({ error: 'Field "url" wajib diisi.' });
    return;
  }

  let currentUrl: URL;
  try {
    currentUrl = new URL(url.trim());
  } catch {
    res.status(400).json({ error: 'URL tidak valid.' });
    return;
  }

  if ((currentUrl.protocol !== 'http:' && currentUrl.protocol !== 'https:') || isPrivateHost(currentUrl.hostname)) {
    res.status(403).json({ error: 'URL tidak diizinkan.' });
    return;
  }

  try {
    const chain: string[] = [currentUrl.toString()];
    let nextUrl = currentUrl.toString();

    for (let hop = 0; hop < 8; hop++) {
      const parsedHop = new URL(nextUrl);
      if ((parsedHop.protocol !== 'http:' && parsedHop.protocol !== 'https:') || isPrivateHost(parsedHop.hostname)) {
        break;
      }

      const resp = await fetch(nextUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
      });

      const location = resp.headers.get('location');
      if (!location || resp.status < 300 || resp.status >= 400) {
        break;
      }

      const resolved = new URL(location, nextUrl).toString();
      if (chain.includes(resolved)) break;
      chain.push(resolved);
      nextUrl = resolved;
    }

    res.json({
      originalUrl: currentUrl.toString(),
      finalUrl: chain[chain.length - 1],
      hops: chain,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal melacak redirect URL';
    res.status(502).json({ error: message });
  }
});

// 2. TikTok Profile & Recent Videos Viewer (via yt-dlp flat-playlist)
interface FlatTikTokEntry {
  id?: string;
  title?: string;
  url?: string;
  duration?: number;
  view_count?: number;
  like_count?: number;
  comment_count?: number;
  channel?: string;
  uploader?: string;
  uploader_url?: string;
  thumbnails?: Array<{ url?: string }>;
}

toolsRouter.post('/tiktok-profile', async (req, res) => {
  const { username } = req.body as { username?: unknown };
  if (typeof username !== 'string' || !username.trim()) {
    res.status(400).json({ error: 'Username TikTok wajib diisi.' });
    return;
  }

  const rawInput = username.trim();
  const isVideoUrl = /tiktok\.com\/@[^/]+\/video\/\d+|(?:vt|vm)\.tiktok\.com\//i.test(rawInput);

  const runner = await resolveYtDlpCommand();
  if (!runner) {
    res.status(503).json({ error: 'Engine yt-dlp tidak tersedia di server.' });
    return;
  }

  let handle = isVideoUrl
    ? ''
    : rawInput
        .replace(/^https?:\/\/(www\.)?tiktok\.com\/@/i, '')
        .split(/[/?#]/)[0]
        .replace(/^@/, '')
        .trim();

  let targetInput = '';

  try {
    // If user pasted a video/short link, resolve channel_id + handle first
    if (isVideoUrl) {
      const { stdout: vidOut } = await execFileAsync(
        runner.cmd,
        [...runner.baseArgs, '--dump-single-json', '--no-warnings', '--no-playlist', rawInput],
        { timeout: 60000, maxBuffer: 10 * 1024 * 1024 }
      );
      const vidMeta = JSON.parse(vidOut) as { channel_id?: string; uploader?: string };
      if (vidMeta.uploader) handle = vidMeta.uploader;
      if (vidMeta.channel_id) {
        targetInput = `tiktokuser:${vidMeta.channel_id}`;
      }
    }

    if (!targetInput) {
      if (!handle || !/^[a-zA-Z0-9._]{1,40}$/.test(handle)) {
        res.status(400).json({ error: 'Format username atau URL TikTok tidak valid.' });
        return;
      }
      targetInput = `https://www.tiktok.com/@${handle}`;
    }

    const { stdout } = await execFileAsync(
      runner.cmd,
      [
        ...runner.baseArgs,
        '--dump-single-json',
        '--flat-playlist',
        '--playlist-items',
        '1-6',
        '--no-warnings',
        targetInput,
      ],
      { timeout: 90000, maxBuffer: 10 * 1024 * 1024 }
    );

    const data = JSON.parse(stdout) as {
      title?: string;
      entries?: FlatTikTokEntry[];
    };

    const entries = Array.isArray(data.entries) ? data.entries : [];
    const first = entries[0];
    const resolvedHandle = first?.uploader || handle;

    res.json({
      handle: resolvedHandle,
      displayName: first?.channel || data.title || resolvedHandle,
      profileUrl: `https://www.tiktok.com/@${resolvedHandle}`,
      videos: entries.map((v) => ({
        id: v.id || '',
        title: v.title || 'TikTok Video',
        url: v.url || '',
        duration: v.duration,
        views: v.view_count,
        likes: v.like_count,
        comments: v.comment_count,
        thumbnail: v.thumbnails?.[0]?.url,
      })),
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : '';
    const who = handle ? `@${handle}` : 'tersebut';
    if (/Unable to extract secondary user ID|private|embedding disabled/i.test(rawMsg)) {
      res.status(422).json({
        error: `Profil ${who} tidak dapat dimuat (akun tidak ditemukan, bersifat privat, belum ada video publik, atau embed profil dinonaktifkan). Coba tempel tautan salah satu videonya langsung di kolom ini atau di tab Unduh.`,
      });
      return;
    }
    res.status(502).json({
      error: `Gagal memuat profil TikTok ${who}. Pastikan username atau URL benar dan akun bersifat publik.`,
    });
  }
});

// 3. Username Availability Checker across 15 platforms
interface PlatformCheckSpec {
  id: string;
  name: string;
  url: (u: string) => string;
  mode: 'status' | 'json-not-found' | 'tiktok';
}

const USERNAME_PLATFORMS: PlatformCheckSpec[] = [
  { id: 'github', name: 'GitHub', url: (u) => `https://github.com/${u}`, mode: 'status' },
  { id: 'gitlab', name: 'GitLab', url: (u) => `https://gitlab.com/${u}`, mode: 'status' },
  { id: 'reddit', name: 'Reddit', url: (u) => `https://www.reddit.com/user/${u}/about.json`, mode: 'json-not-found' },
  { id: 'youtube', name: 'YouTube', url: (u) => `https://www.youtube.com/@${u}`, mode: 'status' },
  { id: 'twitch', name: 'Twitch', url: (u) => `https://www.twitch.tv/${u}`, mode: 'status' },
  { id: 'npm', name: 'npm', url: (u) => `https://registry.npmjs.org/-/user/org.couchdb.user:${u}`, mode: 'status' },
  { id: 'pypi', name: 'PyPI', url: (u) => `https://pypi.org/user/${u}/`, mode: 'status' },
  { id: 'medium', name: 'Medium', url: (u) => `https://medium.com/@${u}`, mode: 'status' },
  { id: 'devto', name: 'DEV.to', url: (u) => `https://dev.to/${u}`, mode: 'status' },
  { id: 'behance', name: 'Behance', url: (u) => `https://www.behance.net/${u}`, mode: 'status' },
  { id: 'deviantart', name: 'DeviantArt', url: (u) => `https://www.deviantart.com/${u}`, mode: 'status' },
  { id: 'codepen', name: 'CodePen', url: (u) => `https://codepen.io/${u}`, mode: 'status' },
  { id: 'replit', name: 'Replit', url: (u) => `https://replit.com/@${u}`, mode: 'status' },
  { id: 'rubygems', name: 'RubyGems', url: (u) => `https://rubygems.org/profiles/${u}`, mode: 'status' },
  { id: 'dockerhub', name: 'Docker Hub', url: (u) => `https://hub.docker.com/v2/users/${u}/`, mode: 'status' },
];

toolsRouter.post('/username-check', async (req, res) => {
  const { username } = req.body as { username?: unknown };
  if (typeof username !== 'string' || !username.trim()) {
    res.status(400).json({ error: 'Username wajib diisi.' });
    return;
  }

  const clean = username.trim().replace(/^@/, '');
  if (!/^[a-zA-Z0-9._-]{2,32}$/.test(clean)) {
    res.status(400).json({ error: 'Username hanya boleh huruf, angka, titik, garis bawah, atau strip (2–32 karakter).' });
    return;
  }

  const checks = await Promise.all(
    USERNAME_PLATFORMS.map(async (p) => {
      const targetUrl = p.url(encodeURIComponent(clean));
      const publicUrl =
        p.id === 'reddit'
          ? `https://www.reddit.com/user/${encodeURIComponent(clean)}`
          : p.id === 'npm'
            ? `https://www.npmjs.com/~${encodeURIComponent(clean)}`
            : p.id === 'dockerhub'
              ? `https://hub.docker.com/u/${encodeURIComponent(clean)}`
              : targetUrl;

      try {
        const r = await fetch(targetUrl, {
          method: 'GET',
          redirect: 'follow',
          signal: AbortSignal.timeout(5500),
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
        });

        let status: 'available' | 'taken' | 'unknown' = 'unknown';
        if (r.status === 404) {
          status = 'available';
        } else if (r.status >= 200 && r.status < 300) {
          if (p.mode === 'json-not-found') {
            const json = (await r.json().catch(() => null)) as { error?: number } | null;
            status = json?.error === 404 ? 'available' : 'taken';
          } else {
            status = 'taken';
          }
        }
        return { id: p.id, name: p.name, url: publicUrl, status };
      } catch {
        return { id: p.id, name: p.name, url: publicUrl, status: 'unknown' as const };
      }
    })
  );

  res.json({ username: clean, results: checks });
});

// 4. Anime Scene Finder via trace.moe
interface TraceMoeItem {
  anilist?: {
    id?: number;
    title?: {
      native?: string;
      romaji?: string;
      english?: string;
    };
    isAdult?: boolean;
  };
  filename?: string;
  episode?: number | string | null;
  from?: number;
  to?: number;
  similarity?: number;
  video?: string;
  image?: string;
}

toolsRouter.post('/anime-search', async (req, res) => {
  const { imageBase64, mimeType } = req.body as {
    imageBase64?: unknown;
    mimeType?: unknown;
  };

  if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
    res.status(400).json({ error: 'Gambar wajib diunggah.' });
    return;
  }

  try {
    const cleanB64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanB64, 'base64');
    if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'Ukuran gambar maksimal 10 MB.' });
      return;
    }

    const r = await fetch('https://api.trace.moe/search?cutBorders&anilistInfo', {
      method: 'POST',
      headers: {
        'Content-Type': typeof mimeType === 'string' && mimeType ? mimeType : 'image/jpeg',
      },
      body: buffer,
      signal: AbortSignal.timeout(20000),
    });

    if (!r.ok) {
      const txt = await r.text();
      res.status(r.status).json({ error: txt || `trace.moe error HTTP ${r.status}` });
      return;
    }

    const data = (await r.json()) as { error?: string; result?: TraceMoeItem[] };
    if (data.error) {
      res.status(422).json({ error: data.error });
      return;
    }

    const matches = (data.result ?? []).slice(0, 5).map((m) => ({
      title:
        m.anilist?.title?.english ||
        m.anilist?.title?.romaji ||
        m.anilist?.title?.native ||
        m.filename ||
        'Unknown Anime',
      nativeTitle: m.anilist?.title?.native,
      episode: m.episode,
      fromSec: m.from ?? 0,
      toSec: m.to ?? 0,
      similarity: Math.round((m.similarity ?? 0) * 1000) / 10,
      videoUrl: m.video,
      imageUrl: m.image,
      isAdult: Boolean(m.anilist?.isAdult),
    }));

    res.json({ matches });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mencari scene anime';
    res.status(502).json({ error: message });
  }
});
