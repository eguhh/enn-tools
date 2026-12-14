import { useEffect, useState } from 'react';
import { AlertCircle, ClipboardPaste, Layers, Loader2, Search, X } from 'lucide-react';
import type { MediaOption, MediaResult } from '../types/media';
import { detectPlatform } from '../utils/platform';
import { formatDownloadFilename } from '../utils/storage';
import { ResultCard } from './ResultCard';
import { ResultSkeleton } from './ui/Skeleton';

interface DownloaderProps {
  externalRequest?: { url: string; nonce: number } | null;
  onDownloadComplete: (result: MediaResult, option: MediaOption) => void;
}

export function Downloader({ externalRequest, onDownloadComplete }: DownloaderProps) {
  const [urlInput, setUrlInput] = useState('');
  const [batchMode, setBatchMode] = useState(false);
  const [batchInput, setBatchInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadStatusText, setDownloadStatusText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<MediaResult[]>([]);

  const detected = !batchMode ? detectPlatform(urlInput) : null;

  async function handlePaste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        if (batchMode) {
          setBatchInput((prev) => (prev ? `${prev}\n${text}` : text));
        } else {
          setUrlInput(text.trim());
        }
      }
    } catch {
      setError('Izin clipboard ditolak browser. Silakan tempel link secara manual.');
    }
  }

  async function resolveSingle(targetUrl: string): Promise<MediaResult> {
    const res = await fetch('/api/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: targetUrl }),
    });
    const data = (await res.json()) as MediaResult & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || `Gagal memproses URL (${res.status})`);
    }
    return data;
  }

  async function analyzeUrls(urls: string[]) {
    setError(null);
    setResults([]);
    if (urls.length === 0) {
      setError('Masukkan minimal satu tautan media terlebih dahulu.');
      return;
    }

    setLoading(true);
    try {
      const settled = await Promise.allSettled(urls.map((u) => resolveSingle(u)));
      const fulfilled: MediaResult[] = [];
      const errors: string[] = [];

      settled.forEach((item, idx) => {
        if (item.status === 'fulfilled') {
          fulfilled.push(item.value);
        } else {
          errors.push(`Link #${idx + 1}: ${item.reason instanceof Error ? item.reason.message : 'Gagal'}`);
        }
      });

      setResults(fulfilled);
      if (errors.length > 0) {
        setError(errors.join(' | '));
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!externalRequest?.url) return;
    setBatchMode(false);
    setUrlInput(externalRequest.url);
    void analyzeUrls([externalRequest.url]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalRequest?.nonce]);

  async function handleAnalyze(e: React.FormEvent) {
    e.preventDefault();
    const urls = batchMode
      ? batchInput
          .split(/\r?\n/)
          .map((u) => u.trim())
          .filter(Boolean)
      : [urlInput.trim()].filter(Boolean);

    await analyzeUrls(urls);
  }

  async function handleDownload(result: MediaResult, option: MediaOption) {
    const key = `${result.sourceUrl}::${option.id}`;
    const filename = formatDownloadFilename(result, option);
    const proxyUrl = option.token
      ? `/api/download?token=${encodeURIComponent(option.token)}&filename=${encodeURIComponent(filename)}`
      : `/api/download?url=${encodeURIComponent(option.url)}&filename=${encodeURIComponent(filename)}`;

    setError(null);
    setDownloadingKey(key);
    setDownloadStatusText('Menyiapkan...');

    try {
      const res = await fetch(proxyUrl);
      if (!res.ok) {
        let errMsg = `Gagal mengunduh (HTTP ${res.status})`;
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) errMsg = errJson.error;
        } catch {
          // ignore non-json error body
        }
        throw new Error(errMsg);
      }

      const reader = res.body?.getReader();
      if (!reader) {
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objectUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(objectUrl);
      } else {
        const chunks: BlobPart[] = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            setDownloadStatusText(`${(received / (1024 * 1024)).toFixed(1)} MB`);
          }
        }
        const blob = new Blob(chunks, { type: res.headers.get('content-type') || 'application/octet-stream' });
        const objectUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objectUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(objectUrl);
      }

      onDownloadComplete(result, option);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh file');
    } finally {
      setDownloadingKey(null);
      setDownloadStatusText(null);
    }
  }

  return (
    <section>
      <div className="card">
        <div className="hero-text">
          <h2>Downloader &amp; Preset Finder</h2>
          <p>Tempel tautan TikTok, Instagram, YouTube, Reddit, Pinterest, atau tautan web lainnya.</p>
        </div>

        <form onSubmit={handleAnalyze}>
          {batchMode ? (
            <textarea
              aria-label="Daftar tautan media untuk mode batch"
              className="url-textarea"
              placeholder="Tempel banyak tautan (satu URL per baris)..."
              value={batchInput}
              onChange={(e) => setBatchInput(e.target.value)}
            />
          ) : (
            <div className="url-box">
              <input
                type="url"
                aria-label="Tautan media"
                className="url-input"
                placeholder="https://www.tiktok.com/..."
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
              />
              {urlInput && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setUrlInput('')}
                  aria-label="Hapus URL"
                  style={{ border: 'none', background: 'transparent' }}
                >
                  <X size={16} />
                </button>
              )}
              <button type="submit" className="btn-primary" disabled={loading}>
                {loading ? <Loader2 size={17} className="spin" /> : <Search size={17} />}
                <span>{loading ? 'Proses...' : 'Analisis'}</span>
              </button>
            </div>
          )}

          <div className="toolbar-row">
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button type="button" className="btn-secondary" onClick={handlePaste}>
                <ClipboardPaste size={15} />
                <span>Tempel</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setBatchMode((b) => !b)}
                style={batchMode ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
              >
                <Layers size={15} />
                <span>{batchMode ? 'Mode Tunggal' : 'Mode Batch'}</span>
              </button>
            </div>

            {detected && (
              <div className="platform-pill">
                <span className="platform-dot" style={{ background: detected.color }} />
                <span>{detected.label}</span>
              </div>
            )}

            {batchMode && (
              <button type="submit" className="btn-primary" disabled={loading}>
                {loading ? <Loader2 size={17} className="spin" /> : <Search size={17} />}
                <span>{loading ? 'Memproses...' : 'Analisis Semua'}</span>
              </button>
            )}
          </div>
        </form>

        {error && (
          <div className="error-banner" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        )}
      </div>

      {loading && <ResultSkeleton />}

      {results.map((res, idx) => (
        <ResultCard
          key={`${res.sourceUrl}-${idx}`}
          result={res}
          downloadingKey={downloadingKey}
          downloadStatusText={downloadStatusText}
          onDownload={handleDownload}
        />
      ))}
    </section>
  );
}
