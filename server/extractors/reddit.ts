import type { Extractor, MediaOption, MediaResult } from '../types.js';

export const redditExtractor: Extractor = {
  id: 'reddit',
  name: 'Reddit',
  matches: (url) => /(^|\.)(reddit\.com|redd\.it)$/i.test(url.hostname),
  async extract(url): Promise<MediaResult> {
    // Follow redirects for redd.it shortlinks
    const resolvedRes = await fetch(url.toString(), {
      redirect: 'follow',
      headers: {
        'User-Agent': 'ENN-Tools/1.0 (+https://github.com)',
      },
    });
    const finalUrl = new URL(resolvedRes.url);
    const cleanPath = finalUrl.pathname.replace(/\/$/, '');
    const jsonUrl = `${finalUrl.origin}${cleanPath}.json`;

    const res = await fetch(jsonUrl, {
      headers: {
        'User-Agent': 'ENN-Tools/1.0 (+https://github.com)',
        Accept: 'application/json',
      },
    });

    if (!res.ok) {
      throw new Error(`Reddit returned HTTP ${res.status}`);
    }

    const payload = (await res.json()) as Array<{
      data?: { children?: Array<{ data?: Record<string, unknown> }> };
    }>;

    const post = payload?.[0]?.data?.children?.[0]?.data;
    if (!post) {
      throw new Error('Reddit post data not found');
    }

    const title = String(post.title || 'Reddit Media');
    const author = post.author ? `u/${String(post.author)}` : undefined;
    const thumbnail =
      typeof post.thumbnail === 'string' && post.thumbnail.startsWith('http')
        ? post.thumbnail
        : undefined;

    const options: MediaOption[] = [];

    const media = post.media as { reddit_video?: { fallback_url?: string; height?: number; duration?: number } } | undefined;
    const redditVideo = media?.reddit_video;
    if (redditVideo?.fallback_url) {
      options.push({
        id: 'reddit-video',
        label: `Reddit Video (${redditVideo.height ?? 'HD'}p)`,
        quality: `${redditVideo.height ?? 'HD'}p`,
        kind: 'video',
        ext: 'mp4',
        url: redditVideo.fallback_url.replace(/&amp;/g, '&'),
      });
    }

    const postUrl = typeof post.url_overridden_by_dest === 'string' ? post.url_overridden_by_dest : '';
    if (/\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(postUrl)) {
      const extMatch = postUrl.match(/\.(jpg|jpeg|png|webp|gif)/i);
      options.push({
        id: 'reddit-image',
        label: 'Original Image',
        quality: 'Original',
        kind: 'image',
        ext: extMatch ? extMatch[1].toLowerCase() : 'jpg',
        url: postUrl,
      });
    }

    // Gallery posts
    const mediaMetadata = post.media_metadata as Record<string, { s?: { u?: string; gif?: string } }> | undefined;
    if (mediaMetadata) {
      let idx = 1;
      for (const item of Object.values(mediaMetadata)) {
        const rawUrl = item?.s?.u || item?.s?.gif;
        if (rawUrl) {
          options.push({
            id: `gallery-${idx}`,
            label: `Gallery Image #${idx}`,
            quality: 'Original',
            kind: 'image',
            ext: item?.s?.gif ? 'gif' : 'jpg',
            url: rawUrl.replace(/&amp;/g, '&'),
          });
          idx++;
        }
      }
    }

    if (options.length === 0) {
      throw new Error('No direct video or image found in this Reddit post');
    }

    return {
      platform: 'reddit',
      sourceUrl: url.toString(),
      title,
      author,
      thumbnail,
      durationSec: redditVideo?.duration,
      options,
      engine: 'Reddit Direct JSON API',
    };
  },
};
