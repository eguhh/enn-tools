import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Download,
  Film,
  Image as ImageIcon,
  Music,
  ExternalLink,
  Loader2,
  Search,
  User,
  Link2,
  MessageSquare,
  RefreshCw,
  QrCode,
  Play,
  X,
} from 'lucide-react';
import type { MediaOption, MediaResult, PresetFindResponse } from '../types/media';
import { formatBytes, formatDuration, getPlatformMeta } from '../utils/platform';
import { Skeleton } from './ui/Skeleton';

interface ResultCardProps {
  result: MediaResult;
  downloadingKey: string | null;
  downloadStatusText: string | null;
  onDownload: (result: MediaResult, option: MediaOption) => void;
}

function KindIcon({ kind }: { kind: MediaOption['kind'] }) {
  if (kind === 'audio') return <Music size={18} />;
  if (kind === 'image') return <ImageIcon size={18} />;
  return <Film size={18} />;
}

export function ResultCard({ result, downloadingKey, downloadStatusText, onDownload }: ResultCardProps) {
  const meta = getPlatformMeta(result.platform);
  const duration = formatDuration(result.durationSec);
  const preset = result.presetInfo ?? null;
  const isAmDetected = Boolean(preset?.detected);
  const showPresetPanel = Boolean(preset && (preset.detected || result.platform === 'tiktok'));

  const [scanningPreset, setScanningPreset] = useState(false);
  const [presetScan, setPresetScan] = useState<PresetFindResponse | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [activeQrUrl, setActiveQrUrl] = useState<string | null>(null);
  const [activeQrImg, setActiveQrImg] = useState<string | null>(null);
  const [previewOption, setPreviewOption] = useState<MediaOption | null>(null);

  function getPreviewSrc(opt: MediaOption): string {
    if (opt.token) {
      return `/api/download?token=${encodeURIComponent(opt.token)}&filename=${encodeURIComponent(`preview.${opt.ext}`)}&inline=1`;
    }
    return opt.url;
  }

  async function toggleQrForUrl(url: string) {
    if (activeQrUrl === url) {
      setActiveQrUrl(null);
      setActiveQrImg(null);
      return;
    }
    try {
      const dataUrl = await QRCode.toDataURL(url, {
        width: 180,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      setActiveQrUrl(url);
      setActiveQrImg(dataUrl);
    } catch {
      // ignore QR generation failure
    }
  }

  async function runFindLinkPreset() {
    if (!preset) return;
    setScanningPreset(true);
    setScanError(null);
    try {
      const res = await fetch('/api/preset/find', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceUrl: result.sourceUrl,
          videoId: preset.videoId,
          creatorHandle: preset.creatorHandle,
          caption: preset.caption,
        }),
      });
      const data = (await res.json()) as PresetFindResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Gagal memindai komentar (${res.status})`);
      }
      setPresetScan(data);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Gagal mencari link preset');
    } finally {
      setScanningPreset(false);
    }
  }

  useEffect(() => {
    setPresetScan(null);
    setScanError(null);
    setPreviewOption(null);
    if (isAmDetected && result.platform === 'tiktok') {
      void runFindLinkPreset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result.sourceUrl]);

  return (
    <div className="card result-card">
      <div className="result-header">
        {result.thumbnail ? (
          <img className="result-thumb" src={result.thumbnail} alt={result.title} width={96} height={96} />
        ) : (
          <div className="result-thumb" style={{ display: 'grid', placeItems: 'center' }}>
            <Film size={28} color="var(--text-muted)" />
          </div>
        )}

        <div className="result-meta">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            <div className="platform-pill">
              <span className="platform-dot" style={{ background: meta.color }} />
              <span>{meta.label}</span>
            </div>
            {isAmDetected && (
              <div className="preset-badge">
                <Link2 size={13} aria-hidden="true" />
                <span>Alight Motion Preset</span>
              </div>
            )}
          </div>
          <h2 className="result-title">{result.title}</h2>
          <div className="result-sub">
            {result.author && <span>{result.author}</span>}
            {duration && <span>• {duration}</span>}
            <span>• {result.engine}</span>
          </div>
        </div>
      </div>

      {showPresetPanel && preset && (
        <div className="preset-panel">
          <div className="preset-panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.92rem' }}>
              <Search size={16} color="var(--accent)" aria-hidden="true" />
              <span>Find Link Preset</span>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              {preset.presetTypes.map((typeLabel) => (
                <span key={typeLabel} className="preset-type-chip">
                  {typeLabel}
                </span>
              ))}
              {result.platform === 'tiktok' && (
                <button
                  type="button"
                  className={presetScan ? 'btn-secondary' : 'btn-primary'}
                  disabled={scanningPreset}
                  onClick={() => void runFindLinkPreset()}
                  style={{ padding: '5px 10px', fontSize: '0.76rem' }}
                  title="Pindai komentar & balasan untuk link preset"
                >
                  <RefreshCw size={12} className={scanningPreset ? 'spin' : undefined} />
                  <span>
                    {scanningPreset
                      ? 'Memindai...'
                      : presetScan
                        ? 'Scan Ulang'
                        : 'Cari di Komentar'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {preset.track && (
            <div className="preset-track">
              <Music size={13} />
              <span>Sound: {preset.track}</span>
            </div>
          )}

          {preset.matchedTags.length > 0 && (
            <div className="preset-tags">
              {preset.matchedTags.map((tag) => (
                <span key={tag} className="preset-tag">
                  {tag}
                </span>
              ))}
            </div>
          )}

          {scanningPreset && (
            <div className="preset-scanning" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Loader2 size={15} className="spin" aria-hidden="true" />
                <span>Mencari link preset otomatis di caption, komentar, dan balasan kreator...</span>
              </div>
              <Skeleton height={48} radius="var(--r-sm)" />
            </div>
          )}

          {scanError && (
            <div style={{ fontSize: '0.8rem', color: 'var(--danger)' }}>{scanError}</div>
          )}

          {presetScan && (
            <div className="preset-links-group">
              <div className="preset-section-label">
                Hasil Scan ({presetScan.scannedComments} komentar &amp; {presetScan.scannedReplies} balasan):
              </div>

              {presetScan.foundLinks.length > 0 ? (
                <div className="preset-found-list">
                  {presetScan.foundLinks.map((found) => {
                    let host = found.url;
                    try {
                      host = new URL(found.url).hostname.replace(/^www\./, '');
                    } catch {
                      // keep full url
                    }
                    return (
                      <div key={found.url} className="preset-found-card" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                              <span className="preset-source-chip">
                                {found.source === 'caption'
                                  ? 'Caption'
                                  : found.source === 'reply'
                                    ? 'Balasan'
                                    : 'Komentar'}
                              </span>
                              {found.isCreator && <span className="preset-creator-chip">Kreator</span>}
                              {found.isPinned && <span className="preset-creator-chip">Pinned</span>}
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                {found.author}
                              </span>
                            </div>
                            <div className="preset-context">{found.contextText}</div>
                          </div>

                          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => void toggleQrForUrl(found.url)}
                              title="Scan QR di HP"
                              style={{ padding: '7px 9px' }}
                            >
                              <QrCode size={14} />
                            </button>
                            <a
                              href={found.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-primary"
                              style={{ padding: '7px 12px', fontSize: '0.8rem', textDecoration: 'none' }}
                            >
                              <Link2 size={14} />
                              <span>Buka ({host})</span>
                            </a>
                          </div>
                        </div>

                        {activeQrUrl === found.url && activeQrImg && (
                          <div style={{ textAlign: 'center', paddingTop: 6 }}>
                            <img
                              src={activeQrImg}
                              alt="QR Preset Link"
                              style={{ width: 150, height: 150, borderRadius: 10, background: '#fff', padding: 4 }}
                            />
                            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 4 }}>
                              Scan dari kamera HP untuk langsung buka di Alight Motion
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Belum ada URL preset ditemukan di {presetScan.scannedComments} komentar teratas.
                </div>
              )}

              {presetScan.creatorComments.length > 0 && (
                <div className="preset-comments-box">
                  <div className="preset-section-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <MessageSquare size={13} />
                    <span>Komentar Kreator / Pinned:</span>
                  </div>
                  {presetScan.creatorComments.slice(0, 3).map((c, idx) => (
                    <div key={`${c.author}-${idx}`} className="preset-comment-item">
                      <strong>{c.author}</strong>
                      {c.isPinned ? ' (Pinned)' : ''}: {c.text}
                    </div>
                  ))}
                </div>
              )}

              {presetScan.foundLinks.length === 0 && presetScan.presetMentions.length > 0 && (
                <div className="preset-comments-box">
                  <div className="preset-section-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <MessageSquare size={13} />
                    <span>Petunjuk di Komentar:</span>
                  </div>
                  {presetScan.presetMentions.slice(0, 3).map((c, idx) => (
                    <div key={`${c.author}-${idx}`} className="preset-comment-item">
                      <strong>{c.author}</strong>: {c.text}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {!presetScan && preset.directLinks.length > 0 && (
            <div className="preset-links-group">
              <div className="preset-section-label">Link Preset di Caption:</div>
              <div className="preset-actions">
                {preset.directLinks.map((link) => (
                  <a
                    key={link}
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary"
                    style={{ padding: '7px 12px', fontSize: '0.8rem', textDecoration: 'none' }}
                  >
                    <Link2 size={14} />
                    <span>Buka Link ({new URL(link).hostname.replace(/^www\./, '')})</span>
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="preset-links-group">
            <div className="preset-section-label">Cari cepat di bio kreator / YouTube / Google:</div>
            <div className="preset-actions">
              {preset.searchLinks.map((item) => (
                <a
                  key={item.url}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary"
                  style={{ fontSize: '0.8rem', textDecoration: 'none' }}
                >
                  {item.kind === 'profile' ? <User size={14} /> : <Search size={14} />}
                  <span>{item.label}</span>
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="options-list">
        {result.options.map((opt) => {
          const itemKey = `${result.sourceUrl}::${opt.id}`;
          const isDownloading = downloadingKey === itemKey;
          return (
            <div key={opt.id} className="option-row">
              <div className="option-info">
                <KindIcon kind={opt.kind} />
                <div>
                  <div className="option-label">{opt.label}</div>
                  <div className="option-sub">
                    {opt.ext.toUpperCase()} • {opt.quality}
                    {opt.sizeBytes ? ` • ${formatBytes(opt.sizeBytes)}` : ''}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                {(opt.kind === 'video' || opt.kind === 'audio') && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() =>
                      setPreviewOption((prev) => (prev?.id === opt.id ? null : opt))
                    }
                    title="Preview media sebelum unduh"
                    style={
                      previewOption?.id === opt.id
                        ? { borderColor: 'var(--accent)', color: 'var(--accent)' }
                        : undefined
                    }
                  >
                    {previewOption?.id === opt.id ? <X size={15} /> : <Play size={15} />}
                  </button>
                )}
                {!opt.requiresProxy && (
                  <a
                    href={opt.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary"
                    title="Buka URL langsung"
                  >
                    <ExternalLink size={15} />
                  </a>
                )}
                <button
                  type="button"
                  className="btn-primary"
                  disabled={downloadingKey !== null}
                  onClick={() => onDownload(result, opt)}
                  style={{ padding: '8px 14px', fontSize: '0.84rem' }}
                >
                  {isDownloading ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
                  <span>{isDownloading ? downloadStatusText || 'Menyiapkan...' : 'Unduh'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {previewOption && (
        <div className="tool-result-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Preview: {previewOption.label}
            </span>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '4px 8px', fontSize: '0.75rem' }}
              onClick={() => setPreviewOption(null)}
            >
              Tutup
            </button>
          </div>
          {previewOption.kind === 'audio' ? (
            <audio controls autoPlay src={getPreviewSrc(previewOption)} style={{ width: '100%' }} />
          ) : (
            <video
              controls
              autoPlay
              playsInline
              src={getPreviewSrc(previewOption)}
              style={{ width: '100%', maxHeight: 340, borderRadius: 10, background: '#000' }}
            />
          )}
        </div>
      )}
    </div>
  );
}
