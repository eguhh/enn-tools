import { useState } from 'react';
import { Download, Loader2, Scissors, Upload } from 'lucide-react';
import { formatBytes, formatDuration } from '../../utils/platform';
import { encodeAudioBufferToWav } from '../../utils/wavEncoder';

export function AudioTrimmerTool() {
  const [file, setFile] = useState<File | null>(null);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [duration, setDuration] = useState<number>(0);
  const [startSec, setStartSec] = useState<number>(0);
  const [endSec, setEndSec] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trimmedUrl, setTrimmedUrl] = useState<string | null>(null);
  const [trimmedSize, setTrimmedSize] = useState<number>(0);

  async function handleSelectFile(selected: File) {
    setFile(selected);
    setError(null);
    setAudioBuffer(null);
    if (trimmedUrl) {
      URL.revokeObjectURL(trimmedUrl);
      setTrimmedUrl(null);
    }

    setLoading(true);
    let ctx: AudioContext | null = null;
    try {
      const buf = await selected.arrayBuffer();
      ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(buf);
      const dur = Math.max(0.1, Number(decoded.duration.toFixed(1)));
      setAudioBuffer(decoded);
      setDuration(dur);
      setStartSec(0);
      setEndSec(dur);
    } catch {
      setError('Gagal membaca audio dari file ini. Coba gunakan MP3, WAV, M4A, atau MP4.');
    } finally {
      if (ctx) await ctx.close().catch(() => undefined);
      setLoading(false);
    }
  }

  function handleExportTrim() {
    if (!audioBuffer) return;
    const safeStart = Math.max(0, Math.min(startSec, duration - 0.1));
    const safeEnd = Math.max(safeStart + 0.1, Math.min(endSec, duration));

    if (trimmedUrl) URL.revokeObjectURL(trimmedUrl);
    const wavBlob = encodeAudioBufferToWav(audioBuffer, safeStart, safeEnd);
    setTrimmedUrl(URL.createObjectURL(wavBlob));
    setTrimmedSize(wavBlob.size);
  }

  const baseName = file ? file.name.replace(/\.[^.]+$/, '') : 'trimmed-audio';

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div className="tool-title">
          <Scissors size={18} color="var(--accent-2)" />
          <span>Audio &amp; Beat Trimmer (Offline)</span>
        </div>
        <p className="tool-desc">
          Potong bagian lagu atau beat drop dari file video/audio lokal untuk langsung dipakai di Alight Motion atau CapCut.
        </p>
      </div>

      <label className="upload-dropzone">
        <Upload size={22} color="var(--accent)" />
        <span>{file ? file.name : 'Pilih file audio atau video (MP3, WAV, M4A, MP4)'}</span>
        {file && duration > 0 && (
          <small style={{ color: 'var(--text-muted)' }}>
            Durasi total: {formatDuration(duration)} ({duration.toFixed(1)} dtk)
          </small>
        )}
        <input
          type="file"
          accept="audio/*,video/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleSelectFile(f);
          }}
        />
      </label>

      {loading && (
        <div className="preset-scanning">
          <Loader2 size={16} className="spin" />
          <span>Memuat waveform audio...</span>
        </div>
      )}

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}

      {audioBuffer && (
        <div className="tool-result-box">
          <div className="tool-controls-grid">
            <div>
              <label className="field-label">Mulai ({startSec.toFixed(1)} dtk)</label>
              <input
                type="range"
                min={0}
                max={Math.max(0, endSec - 0.5)}
                step={0.1}
                value={startSec}
                onChange={(e) => setStartSec(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <label className="field-label">Selesai ({endSec.toFixed(1)} dtk)</label>
              <input
                type="range"
                min={Math.min(duration, startSec + 0.5)}
                max={duration}
                step={0.1}
                value={endSec}
                onChange={(e) => setEndSec(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </div>
          </div>

          <div className="toolbar-row">
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Durasi potongan: {(endSec - startSec).toFixed(1)} detik
            </span>
            <button type="button" className="btn-primary" onClick={handleExportTrim}>
              <Scissors size={15} />
              <span>Potong Audio</span>
            </button>
          </div>
        </div>
      )}

      {trimmedUrl && (
        <div className="tool-result-box">
          <audio controls src={trimmedUrl} style={{ width: '100%' }} />
          <div className="toolbar-row">
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              WAV 16-bit • {formatBytes(trimmedSize)}
            </span>
            <a
              href={trimmedUrl}
              download={`${baseName}-cut.wav`}
              className="btn-primary"
              style={{ textDecoration: 'none' }}
            >
              <Download size={15} />
              <span>Simpan Potongan</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
