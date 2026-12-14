import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ClipboardPaste,
  Copy,
  Check,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  QrCode,
  X,
} from 'lucide-react';

interface UnshortenResult {
  originalUrl: string;
  finalUrl: string;
  hops: string[];
}

type QrPresetColor = 'classic' | 'indigo' | 'pink';

const QR_COLORS: Record<QrPresetColor, { label: string; dark: string; light: string }> = {
  classic: { label: 'Hitam Klasik', dark: '#0f172a', light: '#ffffff' },
  indigo: { label: 'Indigo ENN', dark: '#4f46e5', light: '#ffffff' },
  pink: { label: 'Pink Magenta', dark: '#db2777', light: '#ffffff' },
};

export function LinkQrTool() {
  const [inputText, setInputText] = useState('');
  const [qrSize, setQrSize] = useState<number>(512);
  const [qrColor, setQrColor] = useState<QrPresetColor>('classic');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [unshortening, setUnshortening] = useState(false);
  const [unshortenResult, setUnshortenResult] = useState<UnshortenResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const trimmed = inputText.trim();
  const looksLikeUrl = /^https?:\/\/\S+/i.test(trimmed);

  useEffect(() => {
    if (!trimmed) {
      setQrDataUrl(null);
      setQrSvg(null);
      return;
    }

    const palette = QR_COLORS[qrColor];
    let cancelled = false;

    Promise.all([
      QRCode.toDataURL(trimmed, {
        width: qrSize,
        margin: 2,
        color: { dark: palette.dark, light: palette.light },
      }),
      QRCode.toString(trimmed, {
        type: 'svg',
        margin: 2,
        color: { dark: palette.dark, light: palette.light },
      }),
    ])
      .then(([dataUrl, svgStr]) => {
        if (!cancelled) {
          setQrDataUrl(dataUrl);
          setQrSvg(svgStr);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrDataUrl(null);
          setQrSvg(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [trimmed, qrSize, qrColor]);

  async function handlePaste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setInputText(text.trim());
    } catch {
      setError('Izin clipboard ditolak browser. Silakan tempel teks secara manual.');
    }
  }

  async function handleUnshorten() {
    if (!trimmed) {
      setError('Masukkan URL terlebih dahulu.');
      return;
    }
    setError(null);
    setUnshortenResult(null);
    setUnshortening(true);
    try {
      const target = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const res = await fetch('/api/tools/unshorten', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target }),
      });
      const data = (await res.json()) as UnshortenResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Gagal melacak URL (${res.status})`);
      }
      setUnshortenResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal melacak shortlink');
    } finally {
      setUnshortening(false);
    }
  }

  async function handleCopy(text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleDownloadSvg() {
    if (!qrSvg) return;
    const blob = new Blob([qrSvg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'enn-tools-qr.svg';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div className="tool-title">
          <QrCode size={18} color="var(--accent-2)" />
          <span>Universal QR Code &amp; Link Resolver</span>
        </div>
        <p className="tool-desc">
          Ubah link atau teks apa saja menjadi QR Code siap scan/unduh (PNG &amp; SVG), atau lacak URL tujuan asli dari shortlink (vt.tiktok.com, bit.ly, tinyurl.com, dll.).
        </p>
      </div>

      <div className="url-box">
        <input
          type="text"
          className="url-input"
          placeholder="Tempel link website, sosmed, atau teks apa saja..."
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
        />
        {inputText && (
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setInputText('');
              setUnshortenResult(null);
              setError(null);
            }}
            aria-label="Hapus input"
            style={{ border: 'none', background: 'transparent' }}
          >
            <X size={16} />
          </button>
        )}
        <button type="button" className="btn-secondary" onClick={() => void handlePaste()}>
          <ClipboardPaste size={15} />
          <span>Tempel</span>
        </button>
      </div>

      <div className="tool-controls-grid">
        <div>
          <label className="field-label">Warna QR</label>
          <select
            className="field-select"
            value={qrColor}
            onChange={(e) => setQrColor(e.target.value as QrPresetColor)}
          >
            {Object.entries(QR_COLORS).map(([key, cfg]) => (
              <option key={key} value={key}>
                {cfg.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="field-label">Resolusi Download PNG</label>
          <select
            className="field-select"
            value={qrSize}
            onChange={(e) => setQrSize(Number(e.target.value))}
          >
            <option value={256}>256 × 256 px</option>
            <option value={512}>512 × 512 px (Standar)</option>
            <option value={1024}>1024 × 1024 px (HD Cetak)</option>
          </select>
        </div>
      </div>

      {looksLikeUrl && (
        <div className="toolbar-row" style={{ marginTop: 0 }}>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Ingin cek redirect asli dari tautan pendek ini?
          </span>
          <button
            type="button"
            className="btn-secondary"
            disabled={unshortening}
            onClick={() => void handleUnshorten()}
          >
            {unshortening ? <Loader2 size={14} className="spin" /> : <Link2 size={14} />}
            <span>Cek Tujuan Link</span>
          </button>
        </div>
      )}

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}

      {unshortenResult && (
        <div className="tool-result-box">
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 4 }}>
            URL Tujuan Akhir ({unshortenResult.hops.length - 1} redirect):
          </div>
          <div
            style={{
              fontSize: '0.86rem',
              fontWeight: 600,
              wordBreak: 'break-all',
              marginBottom: 10,
            }}
          >
            {unshortenResult.finalUrl}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void handleCopy(unshortenResult.finalUrl)}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? 'Tersalin' : 'Salin URL'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setInputText(unshortenResult.finalUrl)}
            >
              <QrCode size={14} />
              <span>Jadikan QR</span>
            </button>
            <a
              href={unshortenResult.finalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary"
              style={{ textDecoration: 'none', padding: '8px 12px', fontSize: '0.83rem' }}
            >
              <ExternalLink size={14} />
              <span>Buka</span>
            </a>
          </div>
        </div>
      )}

      {qrDataUrl && (
        <div className="tool-result-box" style={{ textAlign: 'center' }}>
          <img
            src={qrDataUrl}
            alt="QR Code"
            style={{ width: 210, height: 210, borderRadius: 12, background: '#fff', padding: 6 }}
          />
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <a
              href={qrDataUrl}
              download={`enn-tools-qr-${qrSize}.png`}
              className="btn-primary"
              style={{ textDecoration: 'none', padding: '8px 14px', fontSize: '0.84rem' }}
            >
              <Download size={14} />
              <span>Simpan PNG ({qrSize}px)</span>
            </a>
            {qrSvg && (
              <button type="button" className="btn-secondary" onClick={handleDownloadSvg}>
                <Download size={14} />
                <span>Simpan SVG</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
