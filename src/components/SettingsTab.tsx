import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  User,
  Palette,
  Image as ImageIcon,
  Upload,
  Sparkles,
} from 'lucide-react';
import type {
  AppearanceSettings,
  BackgroundStyle,
  ThemeMode,
  UserProfile,
} from '../types/media';
import {
  ACCENT_PRESETS,
  DEFAULT_APPEARANCE,
  DEFAULT_FILENAME_TEMPLATE,
  DEFAULT_USER_PROFILE,
  loadFilenameTemplate,
  saveFilenameTemplate,
} from '../utils/storage';

interface SettingsTabProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  appearance: AppearanceSettings;
  onChangeAppearance: (next: AppearanceSettings) => void;
  profile: UserProfile;
  onChangeProfile: (next: UserProfile) => void;
}

interface HealthStatus {
  ok: boolean;
  ytDlpAvailable: boolean;
}

const TEMPLATE_PRESETS = [
  '{title}-{quality}',
  '{platform}_{author}_{title}',
  '{platform}_{date}_{title}',
];

const AVATAR_EMOJIS = ['⚡', '🚀', '🎧', '🎬', '🔥', '🦊', '👾', '🌙', '💎', '🎨'];

const BG_STYLES: { id: BackgroundStyle; label: string; desc: string }[] = [
  { id: 'orbs', label: 'Default Orbs', desc: 'Cahaya lembut interaktif' },
  { id: 'aurora', label: 'Aurora Mesh', desc: 'Gradasi multi-warna' },
  { id: 'grid', label: 'Cyber Grid', desc: 'Pola grid modern' },
  { id: 'solid', label: 'Minimal Solid', desc: 'Bersih tanpa efek' },
  { id: 'custom', label: 'Custom Wallpaper', desc: 'Gambar pilihanmu' },
];

export function SettingsTab({
  theme,
  onToggleTheme,
  appearance,
  onChangeAppearance,
  profile,
  onChangeProfile,
}: SettingsTabProps) {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [template, setTemplate] = useState<string>(() => loadFilenameTemplate());
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d: HealthStatus) => setHealth(d))
      .catch(() => setHealth({ ok: false, ytDlpAvailable: false }));
  }, []);

  function handleTemplateChange(next: string) {
    setTemplate(next);
    saveFilenameTemplate(next);
  }

  function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeProfile({ ...profile, avatarType: 'image', avatarValue: reader.result });
      }
    };
    reader.readAsDataURL(file);
  }

  function handleBgUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeAppearance({
          ...appearance,
          backgroundStyle: 'custom',
          customBgImage: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
  }

  const samplePreview = (template.trim() || DEFAULT_FILENAME_TEMPLATE)
    .replace(/\{platform\}/gi, 'tiktok')
    .replace(/\{author\}/gi, 'yurapejeje')
    .replace(/\{title\}/gi, 'Preset_AM_Jedag_Jedug')
    .replace(/\{quality\}/gi, '1080p')
    .replace(/\{date\}/gi, new Date().toISOString().slice(0, 10))
    .replace(/\{time\}/gi, '1620');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 1. Profil Pengguna */}
      <section className="card">
        <div className="settings-section-head">
          <User size={18} />
          <h2>Profil Pengguna</h2>
        </div>

        <div className="profile-editor">
          <div className="profile-preview-box">
            <div className="profile-avatar-lg">
              {profile.avatarType === 'image' && profile.avatarValue ? (
                <img src={profile.avatarValue} alt={profile.name} />
              ) : profile.avatarType === 'emoji' ? (
                <span>{profile.avatarValue || '⚡'}</span>
              ) : (
                <span>{(profile.name || 'E').trim().slice(0, 2).toUpperCase()}</span>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 0 }}>
              <input
                type="text"
                className="input-field"
                value={profile.name}
                maxLength={32}
                placeholder="Nama kamu..."
                onChange={(e) => onChangeProfile({ ...profile, name: e.target.value })}
              />
              <input
                type="text"
                className="input-field"
                value={profile.bio}
                maxLength={60}
                placeholder="Bio atau status singkat..."
                onChange={(e) => onChangeProfile({ ...profile, bio: e.target.value })}
              />
            </div>
          </div>

          <div className="avatar-picker-row">
            <button
              type="button"
              className={`chip-btn ${profile.avatarType === 'initials' ? 'is-active' : ''}`}
              onClick={() => onChangeProfile({ ...profile, avatarType: 'initials' })}
            >
              Inisial
            </button>
            {AVATAR_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className={`chip-btn ${
                  profile.avatarType === 'emoji' && profile.avatarValue === emoji ? 'is-active' : ''
                }`}
                onClick={() => onChangeProfile({ ...profile, avatarType: 'emoji', avatarValue: emoji })}
              >
                {emoji}
              </button>
            ))}
            <button
              type="button"
              className="chip-btn"
              onClick={() => avatarInputRef.current?.click()}
            >
              <Upload size={13} /> Upload Foto
            </button>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={handleAvatarUpload}
            />
            <button
              type="button"
              className="chip-btn"
              onClick={() => onChangeProfile(DEFAULT_USER_PROFILE)}
              title="Reset Profil"
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>
      </section>

      {/* 2. Tema & Warna Aksen */}
      <section className="card">
        <div className="settings-section-head">
          <Palette size={18} />
          <h2>Tema &amp; Warna Aksen</h2>
        </div>

        <div className="setting-row">
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Mode Tampilan</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Saat ini: {theme === 'dark' ? 'Gelap (Dark)' : 'Terang (Light)'}
            </div>
          </div>
          <button type="button" className="btn-secondary" onClick={onToggleTheme}>
            Ubah ke {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
        </div>

        <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Warna Aksen</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Pilih preset atau warna bebas ({appearance.accentColor})
              </div>
            </div>
            <label className="color-picker-pill" title="Pilih warna custom">
              <input
                type="color"
                value={appearance.accentColor}
                onChange={(e) => onChangeAppearance({ ...appearance, accentColor: e.target.value })}
              />
              <span>Custom</span>
            </label>
          </div>

          <div className="accent-swatches">
            {ACCENT_PRESETS.map((preset) => {
              const active = appearance.accentColor.toLowerCase() === preset.color.toLowerCase();
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`accent-swatch ${active ? 'is-active' : ''}`}
                  onClick={() => onChangeAppearance({ ...appearance, accentColor: preset.color })}
                  title={preset.label}
                >
                  <span className="swatch-dot" style={{ background: preset.color }} />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Background & Suasana */}
      <section className="card">
        <div className="settings-section-head">
          <ImageIcon size={18} />
          <h2>Background &amp; Suasana</h2>
        </div>

        <div className="bg-style-grid">
          {BG_STYLES.map((item) => {
            const active = appearance.backgroundStyle === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`bg-style-card ${active ? 'is-active' : ''}`}
                onClick={() => onChangeAppearance({ ...appearance, backgroundStyle: item.id })}
              >
                <div className="bg-style-title">
                  <Sparkles size={14} />
                  <span>{item.label}</span>
                </div>
                <div className="bg-style-desc">{item.desc}</div>
              </button>
            );
          })}
        </div>

        {appearance.backgroundStyle === 'custom' && (
          <div className="custom-bg-controls">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                type="url"
                className="input-field"
                style={{ flex: 1, minWidth: 180 }}
                placeholder="Tempel URL gambar (https://...) atau upload dari device"
                value={appearance.customBgImage.startsWith('data:') ? '' : appearance.customBgImage}
                onChange={(e) =>
                  onChangeAppearance({ ...appearance, customBgImage: e.target.value })
                }
              />
              <button
                type="button"
                className="btn-secondary"
                onClick={() => bgInputRef.current?.click()}
              >
                <Upload size={14} /> Upload Gambar
              </button>
              <input
                ref={bgInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handleBgUpload}
              />
            </div>

            <div className="slider-grid">
              <label className="slider-item">
                <span>Blur: {appearance.bgBlur}px</span>
                <input
                  type="range"
                  min={0}
                  max={24}
                  value={appearance.bgBlur}
                  onChange={(e) =>
                    onChangeAppearance({ ...appearance, bgBlur: Number(e.target.value) })
                  }
                />
              </label>
              <label className="slider-item">
                <span>Gelap (Overlay): {appearance.bgDim}%</span>
                <input
                  type="range"
                  min={0}
                  max={85}
                  value={appearance.bgDim}
                  onChange={(e) =>
                    onChangeAppearance({ ...appearance, bgDim: Number(e.target.value) })
                  }
                />
              </label>
            </div>
          </div>
        )}

        <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ fontSize: '0.78rem', padding: '6px 10px' }}
            onClick={() => onChangeAppearance(DEFAULT_APPEARANCE)}
          >
            <RotateCcw size={13} /> Reset Tampilan Default
          </button>
        </div>
      </section>

      {/* 4. Pengaturan Unduhan & Status Backend */}
      <section className="card">
        <h2 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: 6 }}>
          Unduhan &amp; Status Backend
        </h2>

        <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Template Nama File Unduhan</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Token: {'{platform}'}, {'{author}'}, {'{title}'}, {'{quality}'}, {'{date}'}, {'{time}'}
              </div>
            </div>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '5px 9px', fontSize: '0.75rem' }}
              onClick={() => handleTemplateChange(DEFAULT_FILENAME_TEMPLATE)}
              title="Reset ke default"
            >
              <RotateCcw size={13} /> Reset
            </button>
          </div>

          <input
            type="text"
            className="input-field"
            value={template}
            onChange={(e) => handleTemplateChange(e.target.value)}
            placeholder={DEFAULT_FILENAME_TEMPLATE}
          />

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {TEMPLATE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className="btn-secondary"
                style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                onClick={() => handleTemplateChange(preset)}
              >
                {preset}
              </button>
            ))}
          </div>

          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            Preview: <code style={{ color: 'var(--accent)' }}>{samplePreview}.mp4</code>
          </div>
        </div>

        <div className="setting-row">
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Status Backend API</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {health ? (health.ok ? 'Terhubung ke server' : 'Tidak terhubung') : 'Memeriksa...'}
            </div>
          </div>
          {health?.ok ? (
            <span className="status-pill ok">
              <CheckCircle2 size={14} /> Online
            </span>
          ) : (
            <span className="status-pill warn">
              <AlertTriangle size={14} /> Offline
            </span>
          )}
        </div>

        <div className="setting-row">
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Mesin yt-dlp Lokal</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {health?.ytDlpAvailable
                ? 'Aktif — Mendukung YouTube, Instagram, X, dll.'
                : 'Tidak terdeteksi — Hanya extractor bawaan (TikTok, Reddit, Pinterest, OG)'}
            </div>
          </div>
          {health?.ytDlpAvailable ? (
            <span className="status-pill ok">Aktif</span>
          ) : (
            <span className="status-pill warn">Opsional</span>
          )}
        </div>
      </section>
    </div>
  );
}
