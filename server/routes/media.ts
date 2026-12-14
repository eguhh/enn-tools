import { Router } from 'express';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import { Readable } from 'node:stream';
import { resolveMediaUrl } from '../extractors/index.js';
import { isYtDlpAvailable, resolveYtDlpCommand } from '../extractors/generic.js';
import { findPresetInTikTokComments } from '../utils/tiktokComments.js';

export const mediaRouter = Router();

interface CachedDownload {
  url: string;
  headers?: Record<string, string>;
  sourceUrl: string;
  formatId: string;
  useYtDlp: boolean;
  expiresAt: number;
}

const downloadTokenCache = new Map<string, CachedDownload>();
const TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes

function pruneExpiredTokens(): void {
  const now = Date.now();
  for (const [key, entry] of downloadTokenCache.entries()) {
    if (entry.expiresAt <= now) {
      downloadTokenCache.delete(key);
    }
  }
}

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

function getMimeTypeForExt(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  switch (ext) {
    case '.mp4':
      return 'video/mp4';
    case '.webm':
      return 'video/webm';
    case '.mp3':
      return 'audio/mpeg';
    case '.m4a':
      return 'audio/mp4';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    default:
      return 'application/octet-stream';
  }
}

mediaRouter.get('/health', async (_req, res) => {
  const ytDlp = await isYtDlpAvailable();
  res.json({
    ok: true,
    service: 'ENN Tools API',
    ytDlpAvailable: ytDlp,
  });
});

mediaRouter.post('/resolve', async (req, res) => {
  const { url } = req.body as { url?: unknown };
  if (typeof url !== 'string' || !url.trim()) {
    res.status(400).json({ error: 'Field "url" wajib diisi.' });
    return;
  }

  try {
    pruneExpiredTokens();
    const result = await resolveMediaUrl(url);
    const useYtDlp = result.engine === 'yt-dlp Local Engine';

    const sanitizedOptions = result.options.map(({ headers, ...rest }) => {
      const token = crypto.randomUUID();
      downloadTokenCache.set(token, {
        url: rest.url,
        headers,
        sourceUrl: result.sourceUrl,
        formatId: rest.id,
        useYtDlp,
        expiresAt: Date.now() + TOKEN_TTL_MS,
      });
      return { ...rest, token };
    });

    res.json({
      ...result,
      options: sanitizedOptions,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memproses URL';
    res.status(422).json({ error: message });
  }
});

mediaRouter.post('/preset/find', async (req, res) => {
  const { sourceUrl, videoId, creatorHandle, caption } = req.body as {
    sourceUrl?: unknown;
    videoId?: unknown;
    creatorHandle?: unknown;
    caption?: unknown;
  };

  if (typeof sourceUrl !== 'string' || !sourceUrl.trim()) {
    res.status(400).json({ error: 'Field "sourceUrl" wajib diisi.' });
    return;
  }

  try {
    const data = await findPresetInTikTokComments({
      sourceUrl: sourceUrl.trim(),
      videoId: typeof videoId === 'string' ? videoId : undefined,
      creatorHandle: typeof creatorHandle === 'string' ? creatorHandle : undefined,
      caption: typeof caption === 'string' ? caption : undefined,
    });
    res.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mencari link preset di komentar';
    res.status(500).json({ error: message });
  }
});

mediaRouter.get('/download', async (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  const queryUrl = typeof req.query.url === 'string' ? req.query.url : '';
  const filename = typeof req.query.filename === 'string' ? req.query.filename : 'enn-tools-media';
  const isInline = req.query.inline === '1';
  const safeName = filename.replace(/[^\w.\-() ]+/g, '_').slice(0, 120) || 'enn-media';
  const disposition = isInline ? 'inline' : `attachment; filename="${safeName}"`;

  let cached: CachedDownload | undefined;
  let targetUrl = queryUrl;

  if (token) {
    cached = downloadTokenCache.get(token);
    if (!cached || cached.expiresAt <= Date.now()) {
      res.status(410).json({ error: 'Token unduhan sudah kedaluwarsa. Silakan analisis ulang tautan.' });
      return;
    }
    targetUrl = cached.url;
  }

  // Stream directly via yt-dlp when resolved by yt-dlp (avoids CDN TLS/cookie 403 blocks)
  if (cached?.useYtDlp) {
    const runner = await resolveYtDlpCommand();
    if (runner) {
      const args = [...runner.baseArgs, '--no-warnings', '--no-playlist', '-o', '-'];
      if (cached.formatId && cached.formatId !== 'direct') {
        args.push('-f', cached.formatId);
      }
      args.push(cached.sourceUrl);

      const child = spawn(runner.cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      let headersSent = false;
      let totalBytes = 0;

      let stderr = '';
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
      });

      child.stdout.on('data', (chunk: Buffer) => {
        if (!headersSent) {
          headersSent = true;
          res.setHeader('Content-Type', getMimeTypeForExt(safeName));
          res.setHeader('Content-Disposition', disposition);
        }
        totalBytes += chunk.length;
        res.write(chunk);
      });

      child.on('error', (err) => {
        if (!res.headersSent) {
          res.status(500).json({ error: err.message });
        } else if (!res.writableEnded) {
          res.end();
        }
      });

      child.on('close', (code) => {
        if (!headersSent || totalBytes === 0) {
          if (!res.headersSent) {
            res.status(502).json({
              error: stderr.trim() || `yt-dlp tidak menghasilkan data (exit code ${code})`,
            });
          } else if (!res.writableEnded) {
            res.end();
          }
          return;
        }
        if (!res.writableEnded) {
          res.end();
        }
      });

      res.on('close', () => {
        if (!res.writableEnded && !child.killed) {
          child.kill();
        }
      });
      return;
    }
  }

  if (!targetUrl) {
    res.status(400).json({ error: 'Parameter "token" atau "url" wajib diisi.' });
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    res.status(400).json({ error: 'URL unduhan tidak valid.' });
    return;
  }

  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || isPrivateHost(parsed.hostname)) {
    res.status(403).json({ error: 'Target URL tidak diizinkan.' });
    return;
  }

  try {
    const fetchHeaders: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      ...(cached?.headers ?? {}),
    };

    const upstream = await fetch(parsed.toString(), {
      redirect: 'follow',
      headers: fetchHeaders,
    });

    if (!upstream.ok || !upstream.body) {
      res.status(upstream.status || 502).json({ error: `Upstream mengembalikan HTTP ${upstream.status}` });
      return;
    }

    const contentType = upstream.headers.get('content-type') || getMimeTypeForExt(safeName);
    const contentLength = upstream.headers.get('content-length');

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', disposition);
    if (contentLength) {
      res.setHeader('Content-Length', contentLength);
    }

    const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
    nodeStream.pipe(res);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mengunduh stream media';
    if (!res.headersSent) {
      res.status(500).json({ error: message });
    }
  }
});
