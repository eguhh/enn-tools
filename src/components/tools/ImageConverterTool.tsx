import { useState } from 'react';
import { Download, Image as ImageIcon, Upload } from 'lucide-react';
import { formatBytes } from '../../utils/platform';

type ImageFormat = 'image/webp' | 'image/jpeg' | 'image/png';
type RatioPreset = 'original' | '9:16' | '1:1' | '16:9';

export function ImageConverterTool() {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [format, setFormat] = useState<ImageFormat>('image/webp');
  const [ratio, setRatio] = useState<RatioPreset>('original');
  const [quality, setQuality] = useState<number>(85);
  const [scale, setScale] = useState<number>(100);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [outputSize, setOutputSize] = useState<number>(0);
  const [dimensions, setDimensions] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  async function processImage(
    file: File,
    nextFormat: ImageFormat,
    nextRatio: RatioPreset,
    nextQuality: number,
    nextScale: number
  ) {
    setError(null);
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Gagal memuat gambar'));
        el.src = imgUrl;
      });

      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;

      if (nextRatio !== 'original') {
        const [rw, rh] = nextRatio.split(':').map(Number);
        const targetRatio = rw / rh;
        const currentRatio = sw / sh;
        if (currentRatio > targetRatio) {
          sw = Math.round(sh * targetRatio);
          sx = Math.round((img.naturalWidth - sw) / 2);
        } else {
          sh = Math.round(sw / targetRatio);
          sy = Math.round((img.naturalHeight - sh) / 2);
        }
      }

      const dw = Math.max(1, Math.round((sw * nextScale) / 100));
      const dh = Math.max(1, Math.round((sh * nextScale) / 100));

      const canvas = document.createElement('canvas');
      canvas.width = dw;
      canvas.height = dh;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas tidak tersedia');

      if (nextFormat === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, dw, dh);
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, nextFormat, nextQuality / 100)
      );
      if (!blob) throw new Error('Gagal mengonversi gambar');

      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(blob));
      setOutputSize(blob.size);
      setDimensions(`${dw} × ${dh} px`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses gambar');
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }

  function handleFileChange(file: File) {
    setSourceFile(file);
    void processImage(file, format, ratio, quality, scale);
  }

  function handleOptionChange(
    nextFormat = format,
    nextRatio = ratio,
    nextQuality = quality,
    nextScale = scale
  ) {
    setFormat(nextFormat);
    setRatio(nextRatio);
    setQuality(nextQuality);
    setScale(nextScale);
    if (sourceFile) {
      void processImage(sourceFile, nextFormat, nextRatio, nextQuality, nextScale);
    }
  }

  const ext = format === 'image/webp' ? 'webp' : format === 'image/jpeg' ? 'jpg' : 'png';
  const baseName = sourceFile ? sourceFile.name.replace(/\.[^.]+$/, '') : 'converted';

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div className="tool-title">
          <ImageIcon size={18} color="var(--accent)" />
          <span>Image Converter &amp; Cropper (Offline)</span>
        </div>
        <p className="tool-desc">
          Konversi gambar ke WebP/JPG/PNG, kompres ukuran, atau crop otomatis rasio 9:16, 1:1, dan 16:9 secara lokal.
        </p>
      </div>

      <label className="upload-dropzone">
        <Upload size={22} color="var(--accent)" />
        <span>{sourceFile ? sourceFile.name : 'Pilih gambar (JPG, PNG, WebP, GIF)'}</span>
        {sourceFile && <small style={{ color: 'var(--text-muted)' }}>Asli: {formatBytes(sourceFile.size)}</small>}
        <input
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFileChange(f);
          }}
        />
      </label>

      <div className="tool-controls-grid">
        <div>
          <label className="field-label">Format Output</label>
          <select
            className="field-select"
            value={format}
            onChange={(e) => handleOptionChange(e.target.value as ImageFormat, ratio, quality, scale)}
          >
            <option value="image/webp">WebP (Ukuran terkecil)</option>
            <option value="image/jpeg">JPG (Kompatibel semua app)</option>
            <option value="image/png">PNG (Lossless / Transparan)</option>
          </select>
        </div>

        <div>
          <label className="field-label">Rasio / Crop</label>
          <select
            className="field-select"
            value={ratio}
            onChange={(e) => handleOptionChange(format, e.target.value as RatioPreset, quality, scale)}
          >
            <option value="original">Asli (Tanpa crop)</option>
            <option value="9:16">9:16 (TikTok / Reels / AM)</option>
            <option value="1:1">1:1 (Square)</option>
            <option value="16:9">16:9 (YouTube)</option>
          </select>
        </div>

        <div>
          <label className="field-label">Skala Resolusi ({scale}%)</label>
          <input
            type="range"
            min={25}
            max={100}
            step={5}
            value={scale}
            onChange={(e) => handleOptionChange(format, ratio, quality, Number(e.target.value))}
            style={{ width: '100%' }}
          />
        </div>

        <div>
          <label className="field-label">Kualitas ({quality}%)</label>
          <input
            type="range"
            min={10}
            max={100}
            step={5}
            disabled={format === 'image/png'}
            value={quality}
            onChange={(e) => handleOptionChange(format, ratio, Number(e.target.value), scale)}
            style={{ width: '100%' }}
          />
        </div>
      </div>

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}

      {previewUrl && (
        <div className="tool-result-box">
          <img
            src={previewUrl}
            alt="Hasil konversi"
            style={{
              maxHeight: 240,
              maxWidth: '100%',
              borderRadius: 10,
              display: 'block',
              margin: '0 auto 10px',
            }}
          />
          <div className="toolbar-row">
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {dimensions} • {formatBytes(outputSize)}
            </span>
            <a
              href={previewUrl}
              download={`${baseName}.${ext}`}
              className="btn-primary"
              style={{ textDecoration: 'none' }}
            >
              <Download size={15} />
              <span>Simpan {ext.toUpperCase()}</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
