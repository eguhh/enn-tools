import type { PlatformId } from '../types/media';

export interface PlatformMeta {
  id: PlatformId;
  label: string;
  color: string;
}

const PLATFORM_META: Record<PlatformId, PlatformMeta> = {
  tiktok: { id: 'tiktok', label: 'TikTok', color: '#ff0050' },
  instagram: { id: 'instagram', label: 'Instagram', color: '#e1306c' },
  youtube: { id: 'youtube', label: 'YouTube', color: '#ff0000' },
  twitter: { id: 'twitter', label: 'X / Twitter', color: '#1da1f2' },
  facebook: { id: 'facebook', label: 'Facebook', color: '#1877f2' },
  pinterest: { id: 'pinterest', label: 'Pinterest', color: '#e60023' },
  reddit: { id: 'reddit', label: 'Reddit', color: '#ff4500' },
  threads: { id: 'threads', label: 'Threads', color: '#8b5cf6' },
  generic: { id: 'generic', label: 'Web Link', color: '#6366f1' },
};

export function detectPlatform(rawUrl: string): PlatformMeta | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const h = url.hostname.toLowerCase();
    if (/(tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com)/.test(h)) return PLATFORM_META.tiktok;
    if (/instagram\.com/.test(h)) return PLATFORM_META.instagram;
    if (/(youtube\.com|youtu\.be)/.test(h)) return PLATFORM_META.youtube;
    if (/(twitter\.com|x\.com)/.test(h)) return PLATFORM_META.twitter;
    if (/(facebook\.com|fb\.watch)/.test(h)) return PLATFORM_META.facebook;
    if (/(pinterest\.|pin\.it)/.test(h)) return PLATFORM_META.pinterest;
    if (/(reddit\.com|redd\.it)/.test(h)) return PLATFORM_META.reddit;
    if (/threads\.(net|com)/.test(h)) return PLATFORM_META.threads;
    return PLATFORM_META.generic;
  } catch {
    return null;
  }
}

export function getPlatformMeta(id: PlatformId): PlatformMeta {
  return PLATFORM_META[id] ?? PLATFORM_META.generic;
}

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds)) return '';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
