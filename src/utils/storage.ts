import type {
  AppearanceSettings,
  HistoryItem,
  MediaOption,
  MediaResult,
  ThemeMode,
  UserProfile,
} from '../types/media';

const HISTORY_KEY = 'enn_tools_history_v1';
const THEME_KEY = 'enn_tools_theme_v1';
const FILENAME_TEMPLATE_KEY = 'enn_tools_filename_template_v1';
const APPEARANCE_KEY = 'enn_tools_appearance_v1';
const PROFILE_KEY = 'enn_tools_profile_v1';

export const DEFAULT_FILENAME_TEMPLATE = '{title}-{quality}';

export const ACCENT_PRESETS = [
  { id: 'lime', label: 'Acid Lime', color: '#c6ff2e' },
  { id: 'cyan', label: 'Cyber Cyan', color: '#22d3ee' },
  { id: 'violet', label: 'Neon Violet', color: '#a78bfa' },
  { id: 'rose', label: 'Hyper Rose', color: '#fb7185' },
  { id: 'amber', label: 'Solar Amber', color: '#fbbf24' },
  { id: 'emerald', label: 'Mint Emerald', color: '#34d399' },
  { id: 'sky', label: 'Electric Sky', color: '#38bdf8' },
  { id: 'orange', label: 'Blaze Orange', color: '#fb923c' },
] as const;

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  accentColor: '#c6ff2e',
  backgroundStyle: 'orbs',
  customBgImage: '',
  bgBlur: 8,
  bgDim: 45,
};

export const DEFAULT_USER_PROFILE: UserProfile = {
  name: 'Pengguna ENN',
  bio: 'Creator & Power User',
  avatarType: 'initials',
  avatarValue: '⚡',
};

export function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as HistoryItem[]) : [];
  } catch {
    return [];
  }
}

export function saveHistory(items: HistoryItem[]): void {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 100)));
}

export function addHistoryItem(item: HistoryItem): HistoryItem[] {
  const existing = loadHistory();
  const updated = [
    item,
    ...existing.filter((x) => x.sourceUrl !== item.sourceUrl || x.formatLabel !== item.formatLabel),
  ];
  saveHistory(updated);
  return updated;
}

export function loadTheme(): ThemeMode {
  const saved = localStorage.getItem(THEME_KEY);
  return saved === 'light' ? 'light' : 'dark';
}

export function saveTheme(theme: ThemeMode): void {
  localStorage.setItem(THEME_KEY, theme);
  document.documentElement.setAttribute('data-theme', theme);
}

export function loadFilenameTemplate(): string {
  return localStorage.getItem(FILENAME_TEMPLATE_KEY) || DEFAULT_FILENAME_TEMPLATE;
}

export function saveFilenameTemplate(template: string): void {
  localStorage.setItem(FILENAME_TEMPLATE_KEY, template.trim() || DEFAULT_FILENAME_TEMPLATE);
}

function sanitizePart(val: string, maxLen = 50): string {
  return val
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '')
    .replace(/\s+/g, '_')
    .trim()
    .slice(0, maxLen);
}

export function formatDownloadFilename(result: MediaResult, option: MediaOption, templateOverride?: string): string {
  const tpl = (templateOverride ?? loadFilenameTemplate()).trim() || DEFAULT_FILENAME_TEMPLATE;
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const timeStr = now.toTimeString().slice(0, 5).replace(':', '');

  const rawName = tpl
    .replace(/\{platform\}/gi, sanitizePart(result.platform, 20) || 'web')
    .replace(/\{author\}/gi, sanitizePart(result.author || 'creator', 30) || 'creator')
    .replace(/\{title\}/gi, sanitizePart(result.title || 'enn-media', 50) || 'enn-media')
    .replace(/\{quality\}/gi, sanitizePart(option.quality || 'std', 15) || 'std')
    .replace(/\{date\}/gi, dateStr)
    .replace(/\{time\}/gi, timeStr);

  const cleaned = sanitizePart(rawName, 90) || 'enn-media';
  return `${cleaned}.${option.ext}`;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function applyAppearance(settings: AppearanceSettings): void {
  const root = document.documentElement;
  const rgb = hexToRgb(settings.accentColor);
  if (rgb) {
    root.style.setProperty('--accent', settings.accentColor);
    root.style.setProperty('--accent-soft', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.14)`);
    // Compute relative luminance to choose dark or light ink for contrast
    const lum = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
    root.style.setProperty('--accent-ink', lum > 0.58 ? '#0b0914' : '#ffffff');
    // Slightly brighter hover
    const hr = Math.min(255, rgb.r + 18);
    const hg = Math.min(255, rgb.g + 18);
    const hb = Math.min(255, rgb.b + 18);
    root.style.setProperty('--accent-hover', `rgb(${hr}, ${hg}, ${hb})`);
  }
}

export function loadAppearance(): AppearanceSettings {
  try {
    const raw = localStorage.getItem(APPEARANCE_KEY);
    if (!raw) return DEFAULT_APPEARANCE;
    return { ...DEFAULT_APPEARANCE, ...(JSON.parse(raw) as Partial<AppearanceSettings>) };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function saveAppearance(settings: AppearanceSettings): void {
  localStorage.setItem(APPEARANCE_KEY, JSON.stringify(settings));
  applyAppearance(settings);
}

export function loadUserProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return DEFAULT_USER_PROFILE;
    return { ...DEFAULT_USER_PROFILE, ...(JSON.parse(raw) as Partial<UserProfile>) };
  } catch {
    return DEFAULT_USER_PROFILE;
  }
}

export function saveUserProfile(profile: UserProfile): void {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}
