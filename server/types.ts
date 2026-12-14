export type PlatformId =
  | 'tiktok'
  | 'instagram'
  | 'youtube'
  | 'twitter'
  | 'facebook'
  | 'pinterest'
  | 'reddit'
  | 'threads'
  | 'generic';

export type MediaKind = 'video' | 'audio' | 'image';

export interface MediaOption {
  id: string;
  label: string;
  quality: string;
  kind: MediaKind;
  ext: string;
  url: string;
  token?: string;
  requiresProxy?: boolean;
  sizeBytes?: number;
  headers?: Record<string, string>;
}

export interface PresetSearchLink {
  label: string;
  url: string;
  kind: 'profile' | 'youtube' | 'google' | 'direct';
}

export interface PresetDetectionInfo {
  detected: boolean;
  matchedTags: string[];
  presetTypes: string[];
  directLinks: string[];
  searchLinks: PresetSearchLink[];
  caption?: string;
  track?: string;
  videoId?: string;
  creatorHandle?: string;
}

export interface PresetFoundLink {
  url: string;
  source: 'caption' | 'comment' | 'reply';
  author: string;
  isCreator: boolean;
  isPinned: boolean;
  contextText: string;
}

export interface PresetCommentMatch {
  author: string;
  isCreator: boolean;
  isPinned: boolean;
  text: string;
  links: string[];
  likes: number;
}

export interface PresetFindResponse {
  scannedComments: number;
  scannedReplies: number;
  foundLinks: PresetFoundLink[];
  creatorComments: PresetCommentMatch[];
  presetMentions: PresetCommentMatch[];
}

export interface MediaResult {
  platform: PlatformId;
  sourceUrl: string;
  title: string;
  author?: string;
  thumbnail?: string;
  durationSec?: number;
  options: MediaOption[];
  engine: string;
  presetInfo?: PresetDetectionInfo;
}

export interface Extractor {
  id: PlatformId;
  name: string;
  matches: (url: URL) => boolean;
  extract: (url: URL) => Promise<MediaResult>;
}
