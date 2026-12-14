import { useState } from 'react';
import { Download, Loader2, Music, Upload } from 'lucide-react';
import { formatBytes } from '../../utils/platform';
import { encodeAudioBufferToWav } from '../../utils/wavEncoder';

export function AudioExtractorTool() {
  const [file, setFile] = useState<File | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [outputSize, setOutputSize] = useState<number>(0);

  async function handleExtract(selectedFile: File) {
    setFile(selectedFile);
    setError(null);
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }

    setProcessing(true);
    let ctx: AudioContext | null = null;
    try {
      const arrayBuf = await selectedFile.arrayBuffer();
      ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(arrayBuf);
      const wavBlob = encodeAudioBufferToWav(decoded);
      const url = URL.createObjectURL(wavBlob);
      setAudioUrl(url);
      setOutputSize(wavBlob.size);
    } catch {
      setError('Gagal mendekode audio dari video ini. Pastikan file berisi trek audio yang didukung browser (MP4/WebM/MOV/MP3).');
    } finally {
      if (ctx) {
        await ctx.close().catch(() => undefined);
      }
      setProcessing(false);
    }
  }

  const baseName = file ? file.name.replace(/\.[^.]+$/, '') : 'extracted-audio';

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div className="tool-title">
          <Music size={18} color="var(--accent-2)" />
          <span>Video to Audio Extractor (Offline)</span>
        </div>
        <p className="tool-desc">
          Ekstrak sound atau audio langsung dari file video lokal menjadi WAV berkualitas tinggi untuk Alight Motion atau editor lainnya, 100% di browser.
        </p>
      </div>

      <label className="upload-dropzone">
        <Upload size={22} color="var(--accent)" />
        <span>{file ? file.name : 'Pilih file video (MP4, WebM, MOV, MKV)'}</span>
        {file && <small style={{ color: 'var(--text-muted)' }}>Ukuran asli: {formatBytes(file.size)}</small>}
        <input
          type="file"
          accept="video/*,audio/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleExtract(f);
          }}
        />
      </label>

      {processing && (
        <div className="preset-scanning" style={{ marginTop: 12 }}>
          <Loader2 size={16} className="spin" />
          <span>Mendekode dan mengekstrak audio secara lokal...</span>
        </div>
      )}

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}

      {audioUrl && (
        <div className="tool-result-box">
          <audio controls src={audioUrl} style={{ width: '100%' }} />
          <div className="toolbar-row" style={{ marginTop: 10 }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Format: WAV 16-bit PCM • {formatBytes(outputSize)}
            </span>
            <a href={audioUrl} download={`${baseName}.wav`} className="btn-primary" style={{ textDecoration: 'none' }}>
              <Download size={15} />
              <span>Simpan WAV</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
