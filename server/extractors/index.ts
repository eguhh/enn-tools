import type { Extractor, MediaResult } from '../types.js';
import { tiktokExtractor } from './tiktok.js';
import { redditExtractor } from './reddit.js';
import { pinterestExtractor } from './pinterest.js';
import { genericExtractor } from './generic.js';

const extractors: Extractor[] = [
  tiktokExtractor,
  redditExtractor,
  pinterestExtractor,
  genericExtractor,
];

export async function resolveMediaUrl(rawUrl: string): Promise<MediaResult> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL tidak valid. Pastikan diawali http:// atau https://');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Hanya protokol HTTP dan HTTPS yang didukung');
  }

  for (const extractor of extractors) {
    if (extractor.matches(parsed)) {
      return extractor.extract(parsed);
    }
  }

  return genericExtractor.extract(parsed);
}
