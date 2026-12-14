import type { Extractor, MediaOption, MediaResult } from '../types.js';

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

export const pinterestExtractor: Extractor = {
  id: 'pinterest',
  name: 'Pinterest',
  matches: (url) => /(^|\.)(pinterest\.[a-z.]+|pin\.it)$/i.test(url.hostname),
  async extract(url): Promise<MediaResult> {
    const res = await fetch(url.toString(), {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    if (!res.ok) {
      throw new Error(`Pinterest returned HTTP ${res.status}`);
    }

    const html = await res.text();
    const options: MediaOption[] = [];

    const titleMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
    const title = titleMatch ? decodeHtmlEntities(titleMatch[1]) : 'Pinterest Pin';

    // Look for MP4 video URLs in embedded JSON
    const videoMatches = html.match(/https:\/\/v1\.pinimg\.com\/videos\/[^"'\s\\]+\.mp4/gi);
    if (videoMatches && videoMatches.length > 0) {
      const uniqueVideos = [...new Set(videoMatches)];
      uniqueVideos.forEach((vUrl, i) => {
        options.push({
          id: `pin-video-${i + 1}`,
          label: i === 0 ? 'Video HD (MP4)' : `Video Stream #${i + 1}`,
          quality: 'HD',
          kind: 'video',
          ext: 'mp4',
          url: vUrl,
        });
      });
    }

    // Look for original / 736x pinimg images
    const ogImageMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    const originalsMatch = html.match(/https:\/\/i\.pinimg\.com\/originals\/[^"'\s\\]+\.(jpg|jpeg|png|webp)/gi);

    if (originalsMatch && originalsMatch.length > 0) {
      const origUrl = originalsMatch[0];
      const ext = origUrl.split('.').pop()?.toLowerCase() || 'jpg';
      options.push({
        id: 'pin-orig',
        label: 'Original Image',
        quality: 'Original',
        kind: 'image',
        ext,
        url: origUrl,
      });
    } else if (ogImageMatch?.[1]) {
      const imgUrl = decodeHtmlEntities(ogImageMatch[1]);
      options.push({
        id: 'pin-og',
        label: 'Pin Image',
        quality: 'HD',
        kind: 'image',
        ext: 'jpg',
        url: imgUrl,
      });
    }

    if (options.length === 0) {
      throw new Error('Could not find downloadable media on this Pinterest URL');
    }

    return {
      platform: 'pinterest',
      sourceUrl: url.toString(),
      title,
      thumbnail: ogImageMatch?.[1] ? decodeHtmlEntities(ogImageMatch[1]) : undefined,
      options,
      engine: 'Pinterest Direct Parser',
    };
  },
};
