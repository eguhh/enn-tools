import { useState } from 'react';
import {
  AtSign,
  CheckCircle2,
  ExternalLink,
  Film,
  HelpCircle,
  Loader2,
  Search,
  Upload,
  User,
  XCircle,
} from 'lucide-react';
import { formatDuration } from '../../utils/platform';

interface LookupToolsProps {
  onAnalyzeUrl: (url: string) => void;
}

type LookupMode = 'tiktok' | 'anime' | 'username';

interface TikTokProfileResponse {
  handle: string;
  displayName: string;
  profileUrl: string;
  videos: Array<{
    id: string;
    title: string;
    url: string;
    duration?: number;
    views?: number;
    likes?: number;
    comments?: number;
    thumbnail?: string;
  }>;
}

interface AnimeMatch {
  title: string;
  nativeTitle?: string;
  episode?: number | string | null;
  fromSec: number;
  toSec: number;
  similarity: number;
  videoUrl?: string;
  imageUrl?: string;
  isAdult: boolean;
}

interface UsernameCheckItem {
  id: string;
  name: string;
  url: string;
  status: 'available' | 'taken' | 'unknown';
}

function formatCompactNum(num?: number): string {
  if (!num) return '0';
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}

export function LookupTools({ onAnalyzeUrl }: LookupToolsProps) {
  const [mode, setMode] = useState<LookupMode>('tiktok');

  // TikTok Profile state
  const [ttInput, setTtInput] = useState('');
  const [ttLoading, setTtLoading] = useState(false);
  const [ttProfile, setTtProfile] = useState<TikTokProfileResponse | null>(null);
  const [ttError, setTtError] = useState<string | null>(null);

  // Anime Scene state
  const [animePreview, setAnimePreview] = useState<string | null>(null);
  const [animeLoading, setAnimeLoading] = useState(false);
  const [animeMatches, setAnimeMatches] = useState<AnimeMatch[]>([]);
  const [animeError, setAnimeError] = useState<string | null>(null);

  // Username Checker state
  const [unameInput, setUnameInput] = useState('');
  const [unameLoading, setUnameLoading] = useState(false);
  const [unameResults, setUnameResults] = useState<UsernameCheckItem[]>([]);
  const [unameError, setUnameError] = useState<string | null>(null);

  async function handleLookupTikTok(e: React.FormEvent) {
    e.preventDefault();
    if (!ttInput.trim()) return;
    setTtLoading(true);
    setTtError(null);
    setTtProfile(null);
    try {
      const res = await fetch('/api/tools/tiktok-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: ttInput.trim() }),
      });
      const data = (await res.json()) as TikTokProfileResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal memuat profil TikTok');
      setTtProfile(data);
    } catch (err) {
      setTtError(err instanceof Error ? err.message : 'Gagal memuat profil TikTok');
    } finally {
      setTtLoading(false);
    }
  }

  async function handleAnimeUpload(file: File) {
    setAnimeError(null);
    setAnimeMatches([]);
    setAnimeLoading(true);

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Gagal membaca gambar'));
        reader.readAsDataURL(file);
      });
      setAnimePreview(dataUrl);

      const res = await fetch('/api/tools/anime-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: dataUrl, mimeType: file.type || 'image/jpeg' }),
      });
      const data = (await res.json()) as { matches?: AnimeMatch[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal mencari scene anime');
      setAnimeMatches(data.matches ?? []);
    } catch (err) {
      setAnimeError(err instanceof Error ? err.message : 'Gagal mencari scene anime');
    } finally {
      setAnimeLoading(false);
    }
  }

  async function handleCheckUsername(e: React.FormEvent) {
    e.preventDefault();
    if (!unameInput.trim()) return;
    setUnameLoading(true);
    setUnameError(null);
    setUnameResults([]);
    try {
      const res = await fetch('/api/tools/username-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: unameInput.trim() }),
      });
      const data = (await res.json()) as { results?: UsernameCheckItem[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal mengecek username');
      setUnameResults(data.results ?? []);
    } catch (err) {
      setUnameError(err instanceof Error ? err.message : 'Gagal mengecek username');
    } finally {
      setUnameLoading(false);
    }
  }

  return (
    <div className="tool-panel">
      <div className="submode-tabs">
        <button
          type="button"
          className={`submode-btn ${mode === 'tiktok' ? 'active' : ''}`}
          onClick={() => setMode('tiktok')}
        >
          <User size={14} />
          <span>Profil TikTok</span>
        </button>
        <button
          type="button"
          className={`submode-btn ${mode === 'anime' ? 'active' : ''}`}
          onClick={() => setMode('anime')}
        >
          <Film size={14} aria-hidden="true" />
          <span>Anime Finder</span>
        </button>
        <button
          type="button"
          className={`submode-btn ${mode === 'username' ? 'active' : ''}`}
          onClick={() => setMode('username')}
        >
          <AtSign size={14} />
          <span>Cek Username</span>
        </button>
      </div>

      {mode === 'tiktok' && (
        <div className="tool-panel">
          <div className="tool-header">
            <div className="tool-title">
              <User size={18} color="var(--accent-2)" />
              <span>TikTok Profile &amp; Recent Videos</span>
            </div>
            <p className="tool-desc">
              Lihat video terbaru dari kreator TikTok (mis. kreator preset AM) dan langsung analisis atau cari link presetnya dalam 1 klik. Jika profil memblokir embed, tempel tautan salah satu videonya.
            </p>
          </div>

          <form onSubmit={(e) => void handleLookupTikTok(e)} className="url-box">
            <input
              type="text"
              aria-label="Username, URL profil, atau tautan video TikTok"
              className="url-input"
              placeholder="Masukkan @username, URL profil, atau link video TikTok..."
              value={ttInput}
              onChange={(e) => setTtInput(e.target.value)}
            />
            <button type="submit" className="btn-primary" disabled={ttLoading}>
              {ttLoading ? <Loader2 size={15} className="spin" /> : <Search size={15} />}
              <span>{ttLoading ? 'Memuat...' : 'Cari'}</span>
            </button>
          </form>

          {ttError && (
            <div className="error-banner" role="alert">
              <span>{ttError}</span>
            </div>
          )}

          {ttProfile && (
            <div className="list-stack">
              <div className="tool-result-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 700 }}>{ttProfile.displayName}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    @{ttProfile.handle} • {ttProfile.videos.length} video terbaru
                  </div>
                </div>
                <a
                  href={ttProfile.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={14} />
                  <span>Buka Profil</span>
                </a>
              </div>

              {ttProfile.videos.map((v) => (
                <div key={v.id || v.url} className="history-item">
                  {v.thumbnail ? (
                    <img className="history-thumb" src={v.thumbnail} alt={v.title} />
                  ) : (
                    <div className="history-thumb" style={{ display: 'grid', placeItems: 'center' }}>
                      <Film size={18} color="var(--text-muted)" />
                    </div>
                  )}
                  <div className="history-info">
                    <div className="history-title">{v.title}</div>
                    <div className="history-sub">
                      {v.duration ? `${formatDuration(v.duration)} • ` : ''}
                      {formatCompactNum(v.views)} views • {formatCompactNum(v.likes)} likes
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ padding: '7px 11px', fontSize: '0.78rem', flexShrink: 0 }}
                    onClick={() => onAnalyzeUrl(v.url)}
                  >
                    <Search size={13} aria-hidden="true" />
                    <span>Analisis</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {mode === 'anime' && (
        <div className="tool-panel">
          <div className="tool-header">
            <div className="tool-title">
              <Film size={18} color="var(--accent)" aria-hidden="true" />
              <span>Anime Scene Finder (trace.moe)</span>
            </div>
            <p className="tool-desc">
              Upload screenshot atau potongan video anime (sering dipakai di edit AM/AMV) untuk mencari judul anime, episode, dan menitnya.
            </p>
          </div>

          <label className="upload-dropzone">
            <Upload size={22} color="var(--accent)" />
            <span>Pilih screenshot anime (JPG, PNG, WebP)</span>
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleAnimeUpload(f);
              }}
            />
          </label>

          {animePreview && (
            <img
              src={animePreview}
              alt="Screenshot anime"
              style={{ maxHeight: 170, borderRadius: 12, objectFit: 'contain', margin: '0 auto' }}
            />
          )}

          {animeLoading && (
            <div className="preset-scanning">
              <Loader2 size={15} className="spin" />
              <span>Mencocokkan scene di database trace.moe...</span>
            </div>
          )}

          {animeError && (
            <div className="error-banner" role="alert">
              <span>{animeError}</span>
            </div>
          )}

          {animeMatches.length > 0 && (
            <div className="list-stack">
              {animeMatches.map((m, i) => (
                <div key={`${m.title}-${i}`} className="tool-result-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{m.title}</div>
                      {m.nativeTitle && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{m.nativeTitle}</div>
                      )}
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>
                        Episode {m.episode ?? '?'} • {formatDuration(m.fromSec)} - {formatDuration(m.toSec)}
                      </div>
                    </div>
                    <span className="preset-creator-chip">{m.similarity}% cocok</span>
                  </div>
                  {m.videoUrl && (
                    <video
                      controls
                      muted
                      src={m.videoUrl}
                      style={{ width: '100%', maxHeight: 180, borderRadius: 10, marginTop: 10 }}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {mode === 'username' && (
        <div className="tool-panel">
          <div className="tool-header">
            <div className="tool-title">
              <AtSign size={18} color="var(--accent)" />
              <span>Username Availability Checker</span>
            </div>
            <p className="tool-desc">
              Cek apakah username impianmu masih tersedia atau sudah dipakai di 15 platform sekaligus.
            </p>
          </div>

          <form onSubmit={(e) => void handleCheckUsername(e)} className="url-box">
            <input
              type="text"
              className="url-input"
              placeholder="Contoh: enntools"
              value={unameInput}
              onChange={(e) => setUnameInput(e.target.value)}
            />
            <button type="submit" className="btn-primary" disabled={unameLoading}>
              {unameLoading ? <Loader2 size={15} className="spin" /> : <Search size={15} />}
              <span>{unameLoading ? 'Mengecek...' : 'Cek'}</span>
            </button>
          </form>

          {unameError && (
            <div className="error-banner" role="alert">
              <span>{unameError}</span>
            </div>
          )}

          {unameResults.length > 0 && (
            <div className="username-grid">
              {unameResults.map((item) => (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="username-card"
                >
                  <span style={{ fontWeight: 600, fontSize: '0.84rem' }}>{item.name}</span>
                  {item.status === 'available' ? (
                    <span style={{ color: 'var(--success)', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.76rem' }}>
                      <CheckCircle2 size={13} /> Tersedia
                    </span>
                  ) : item.status === 'taken' ? (
                    <span style={{ color: 'var(--danger)', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.76rem' }}>
                      <XCircle size={13} /> Terpakai
                    </span>
                  ) : (
                    <span style={{ color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.76rem' }}>
                      <HelpCircle size={13} /> Cek manual
                    </span>
                  )}
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
