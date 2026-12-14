import type { PresetDetectionInfo, PresetSearchLink } from '../types.js';

const AM_HASHTAG_PATTERNS = [
  /^#?alightmotion$/i,
  /^#?presetalightmotion$/i,
  /^#?presetam$/i,
  /^#?alightmotionpreset$/i,
  /^#?preset5mb$/i,
  /^#?presetxml$/i,
  /^#?presetdibawah5mb$/i,
  /^#?presetjj$/i,
  /^#?jedagjedug$/i,
  /^#?am$/i,
  /^#?xml$/i,
  /^#?5mb$/i,
  /^#?preset$/i,
  /^#?presetviraltiktok$/i,
  /^#?presetjedagjedug$/i,
  /^#?presetterbaru$/i,
];

const AM_TEXT_PHRASES = [
  'alight motion',
  'alightmotion',
  'preset am',
  'preset 5mb',
  'preset xml',
  'dibawah 5mb',
  'alight.link',
  'xml preset',
  'link preset',
];

export const PRESET_HOST_PRIORITY = [
  'alightcreative.com',
  'alight.link',
  'drive.google.com',
  'mediafire.com',
  'mega.nz',
  'sfl.gl',
  'safelink',
  'bit.ly',
  'tinyurl.com',
  'linktr.ee',
  'beacons.ai',
  't.me',
  'youtu.be',
  'youtube.com',
];

const KNOWN_BARE_DOMAINS = [
  'alightcreative\\.com',
  'alight\\.link',
  'drive\\.google\\.com',
  'mediafire\\.com',
  'mega\\.nz',
  'sfl\\.gl',
  'bit\\.ly',
  'tinyurl\\.com',
  'linktr\\.ee',
  'beacons\\.ai',
  't\\.me',
  'youtu\\.be',
  '(?:www\\.)?youtube\\.com',
  'pastebin\\.com',
];

const BARE_URL_REGEX = new RegExp(
  `(?:https?:\\/\\/|\\b)(?:${KNOWN_BARE_DOMAINS.join('|')})\\/[^\\s<>"')\\]]+`,
  'gi'
);

export function extractLinksFromText(text: string, excludeUrls: string[] = []): string[] {
  if (!text) return [];
  const fullUrls = text.match(/https?:\/\/[^\s<>"')\]]+/gi) ?? [];
  const bareUrls = text.match(BARE_URL_REGEX) ?? [];

  const normalized = [...fullUrls, ...bareUrls]
    .map((raw) => raw.replace(/[.,;!?]+$/, ''))
    .map((u) => (/^https?:\/\//i.test(u) ? u : `https://${u}`));

  const excluded = new Set(excludeUrls.map((u) => u.toLowerCase()));
  return [...new Set(normalized)].filter((u) => !excluded.has(u.toLowerCase()));
}

export function sortLinksByPresetPriority(links: string[]): string[] {
  return [...links].sort((a, b) => {
    const aScore = PRESET_HOST_PRIORITY.findIndex((h) => a.toLowerCase().includes(h));
    const bScore = PRESET_HOST_PRIORITY.findIndex((h) => b.toLowerCase().includes(h));
    return (aScore === -1 ? 99 : aScore) - (bScore === -1 ? 99 : bScore);
  });
}

export interface PresetAnalyzeInput {
  title?: string;
  description?: string;
  author?: string;
  uploaderId?: string;
  webpageUrl?: string;
  videoId?: string;
  track?: string;
  artist?: string;
  sourceUrl: string;
}

function cleanTextForSearch(text: string): string {
  return text
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/#[\p{L}\p{N}_]+/gu, ' ')
    .replace(/[^\p{L}\p{N}\s._-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveCreatorHandle(input: {
  webpageUrl?: string;
  sourceUrl?: string;
  author?: string;
  uploaderId?: string;
}): string | undefined {
  const fromUrl =
    input.webpageUrl?.match(/tiktok\.com\/@([^/?#]+)/i)?.[1] ||
    input.sourceUrl?.match(/tiktok\.com\/@([^/?#]+)/i)?.[1];
  if (fromUrl) return fromUrl.replace(/^@/, '');

  const authorClean = input.author?.replace(/^@/, '').trim();
  if (authorClean && !/^\d{10,}$/.test(authorClean)) return authorClean;

  const uploaderClean = input.uploaderId?.replace(/^@/, '').trim();
  if (uploaderClean && !/^\d{10,}$/.test(uploaderClean)) return uploaderClean;

  return undefined;
}

export function analyzePresetInfo(input: PresetAnalyzeInput): PresetDetectionInfo | undefined {
  const combined = `${input.title || ''}\n${input.description || ''}`.trim();
  const isTikTok = /tiktok\.com/i.test(input.webpageUrl || input.sourceUrl);
  if (!combined && !isTikTok) return undefined;

  const rawTags = combined.match(/#[\p{L}\p{N}_]+/gu) ?? [];
  const uniqueTags = [...new Set(rawTags)];

  const matchedTags = uniqueTags.filter((tag) =>
    AM_HASHTAG_PATTERNS.some((re) => re.test(tag))
  );

  const creatorHandle = resolveCreatorHandle({
    webpageUrl: input.webpageUrl,
    sourceUrl: input.sourceUrl,
    author: input.author,
    uploaderId: input.uploaderId,
  });

  const lowerText = combined.toLowerCase();
  const hasAmPhrase = AM_TEXT_PHRASES.some((phrase) => lowerText.includes(phrase));
  const hasPresetHandle = Boolean(
    creatorHandle && /(prst|preset|alight)/i.test(creatorHandle)
  );
  const detected = matchedTags.length > 0 || hasAmPhrase || hasPresetHandle;

  if (!detected && !isTikTok) return undefined;

  const presetTypes: string[] = [];
  if (/(5\s?mb|dibawah5mb)/i.test(combined)) presetTypes.push('Preset 5MB');
  if (/\bxml\b|#\w*xml\w*/i.test(combined)) presetTypes.push('Preset XML');
  if (/alight\.link/i.test(combined)) presetTypes.push('Alight Link');
  if (presetTypes.length === 0) presetTypes.push('Alight Motion');

  const directLinks = sortLinksByPresetPriority(
    extractLinksFromText(combined, [input.sourceUrl]).filter(
      (u) => !/tiktok\.com\/@/i.test(u)
    )
  );

  const videoId =
    input.videoId ||
    input.webpageUrl?.match(/\/video\/(\d+)/)?.[1] ||
    input.sourceUrl.match(/\/video\/(\d+)/)?.[1];

  const searchLinks: PresetSearchLink[] = [];
  if (creatorHandle && /tiktok\.com/i.test(input.webpageUrl || input.sourceUrl)) {
    searchLinks.push({
      label: `Cek Bio @${creatorHandle}`,
      url: `https://www.tiktok.com/@${encodeURIComponent(creatorHandle)}`,
      kind: 'profile',
    });
  }

  const trackHint =
    input.track && !/original sound|suara asli/i.test(input.track)
      ? input.track
      : '';
  const cleanedTitle = cleanTextForSearch(input.title || '').slice(0, 45);
  const queryParts = [
    creatorHandle || cleanTextForSearch(input.author || ''),
    trackHint || cleanedTitle,
    'preset alight motion',
    presetTypes.includes('Preset XML') ? 'xml' : '',
    presetTypes.includes('Preset 5MB') ? '5mb' : '',
  ]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  const finalQuery = queryParts || 'preset alight motion xml 5mb';

  searchLinks.push({
    label: 'Cari Preset di YouTube',
    url: `https://www.youtube.com/results?search_query=${encodeURIComponent(finalQuery)}`,
    kind: 'youtube',
  });

  searchLinks.push({
    label: 'Cari di Google',
    url: `https://www.google.com/search?q=${encodeURIComponent(finalQuery)}`,
    kind: 'google',
  });

  return {
    detected,
    matchedTags: matchedTags.slice(0, 10),
    presetTypes: detected ? presetTypes : [],
    directLinks,
    searchLinks,
    caption: input.description || input.title,
    track: input.track ? (input.artist ? `${input.track} — ${input.artist}` : input.track) : undefined,
    videoId,
    creatorHandle,
  };
}
