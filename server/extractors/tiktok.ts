import type { Extractor, MediaOption, MediaResult } from '../types.js';
import { isYtDlpAvailable, tryYtDlp } from './generic.js';
import { analyzePresetInfo } from '../utils/presetDetector.js';

interface TikWmResponse {
  code: number;
  msg?: string;
  data?: {
    id?: string;
    title?: string;
    cover?: string;
    duration?: number;
    play?: string;
    hdplay?: string;
    wmplay?: string;
    music?: string;
    images?: string[];
    author?: {
      nickname?: string;
      unique_id?: string;
    };
  };
}

async function tryTikWm(url: URL): Promise<MediaResult> {
  const res = await fetch('https://www.tikwm.com/api/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Origin: 'https://www.tikwm.com',
      Referer: 'https://www.tikwm.com/',
      Accept: 'application/json',
    },
    body: `url=${encodeURIComponent(url.toString())}&hd=1`,
  });

  if (!res.ok) {
    throw new Error(`TikTok provider returned HTTP ${res.status}`);
  }

  const json = (await res.json()) as TikWmResponse;
  if (json.code !== 0 || !json.data) {
    throw new Error(json.msg || 'Failed to resolve TikTok media');
  }

  const d = json.data;
  const options: MediaOption[] = [];

  if (Array.isArray(d.images) && d.images.length > 0) {
    d.images.forEach((imgUrl, idx) => {
      options.push({
        id: `slide-${idx + 1}`,
        label: `Photo Slide #${idx + 1}`,
        quality: 'HD',
        kind: 'image',
        ext: 'jpg',
        url: imgUrl,
      });
    });
  } else {
    if (d.hdplay) {
      options.push({
        id: 'hd-no-wm',
        label: 'Video HD (No Watermark)',
        quality: 'HD',
        kind: 'video',
        ext: 'mp4',
        url: d.hdplay,
      });
    }
    if (d.play) {
      options.push({
        id: 'sd-no-wm',
        label: 'Video SD (No Watermark)',
        quality: 'SD',
        kind: 'video',
        ext: 'mp4',
        url: d.play,
      });
    }
    if (d.wmplay) {
      options.push({
        id: 'wm',
        label: 'Video (Watermark)',
        quality: 'Standard',
        kind: 'video',
        ext: 'mp4',
        url: d.wmplay,
      });
    }
  }

  if (d.music) {
    options.push({
      id: 'audio-mp3',
      label: 'Original Sound (MP3)',
      quality: 'Audio',
      kind: 'audio',
      ext: 'mp3',
      url: d.music,
    });
  }

  if (options.length === 0) {
    throw new Error('No downloadable media found for this TikTok link');
  }

  const sourceUrl = url.toString();
  const presetInfo = analyzePresetInfo({
    title: d.title,
    description: d.title,
    author: d.author?.unique_id || d.author?.nickname,
    uploaderId: d.author?.unique_id,
    videoId: d.id,
    sourceUrl,
  });

  return {
    platform: 'tiktok',
    sourceUrl,
    title: d.title?.trim() || 'TikTok Media',
    author: d.author?.unique_id ? `@${d.author.unique_id}` : d.author?.nickname,
    thumbnail: d.cover,
    durationSec: d.duration,
    options,
    engine: 'TikWM API',
    presetInfo,
  };
}

export const tiktokExtractor: Extractor = {
  id: 'tiktok',
  name: 'TikTok',
  matches: (url) => /(^|\.)(tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com)$/i.test(url.hostname),
  async extract(url): Promise<MediaResult> {
    // 1. Prefer local yt-dlp if installed (reliable & no Cloudflare 403)
    try {
      const ytResult = await tryYtDlp(url);
      if (ytResult) return ytResult;
    } catch {
      // Fall through to web provider
    }

    // 2. Fallback to TikWM web provider
    try {
      return await tryTikWm(url);
    } catch (err) {
      const hasYtDlp = await isYtDlpAvailable();
      const baseMsg = err instanceof Error ? err.message : 'Gagal memproses TikTok';
      if (!hasYtDlp && baseMsg.includes('403')) {
        throw new Error(
          'Provider web TikTok memblokir request server (HTTP 403 / Cloudflare). Install yt-dlp dengan "winget install yt-dlp.yt-dlp" lalu restart server agar TikTok, YouTube, IG, dan X berjalan lokal.'
        );
      }
      throw err;
    }
  },
};
