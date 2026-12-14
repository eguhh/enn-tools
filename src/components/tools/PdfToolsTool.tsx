import { useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Download, FileText, Image as ImageIcon, Loader2, Minimize2, Upload } from 'lucide-react';
import { formatBytes } from '../../utils/platform';
import { ImagesToPdfTool } from './ImagesToPdfTool';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

type PdfSubMode = 'img2pdf' | 'pdf2img' | 'compress';

interface RenderedPage {
  pageNumber: number;
  url: string;
  size: number;
}

export function PdfToolsTool() {
  const [mode, setMode] = useState<PdfSubMode>('img2pdf');

  // PDF -> Images state
  const [extractFile, setExtractFile] = useState<File | null>(null);
  const [extractScale, setExtractScale] = useState<number>(1.5);
  const [extracting, setExtracting] = useState(false);
  const [renderedPages, setRenderedPages] = useState<RenderedPage[]>([]);
  const [extractError, setExtractError] = useState<string | null>(null);

  // PDF Compressor state
  const [compressFile, setCompressFile] = useState<File | null>(null);
  const [preset, setPreset] = useState<'low' | 'medium' | 'high'>('medium');
  const [compressing, setCompressing] = useState(false);
  const [compressProgress, setCompressProgress] = useState<string>('');
  const [compressedUrl, setCompressedUrl] = useState<string | null>(null);
  const [compressedSize, setCompressedSize] = useState<number>(0);
  const [compressError, setCompressError] = useState<string | null>(null);

  async function handleExtractPages(file: File, scale: number) {
    setExtractFile(file);
    setExtractError(null);
    renderedPages.forEach((p) => URL.revokeObjectURL(p.url));
    setRenderedPages([]);
    setExtracting(true);

    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
      const pages: RenderedPage[] = [];

      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas tidak tersedia');

        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/png')
        );
        if (blob) {
          pages.push({
            pageNumber: i,
            url: URL.createObjectURL(blob),
            size: blob.size,
          });
        }
      }
      setRenderedPages(pages);
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Gagal mengekstrak halaman PDF');
    } finally {
      setExtracting(false);
    }
  }

  async function handleCompressPdf() {
    if (!compressFile) return;
    setCompressError(null);
    if (compressedUrl) {
      URL.revokeObjectURL(compressedUrl);
      setCompressedUrl(null);
    }
    setCompressing(true);

    const cfg =
      preset === 'low'
        ? { scale: 1.5, quality: 0.8 }
        : preset === 'medium'
          ? { scale: 1.2, quality: 0.6 }
          : { scale: 0.95, quality: 0.42 };

    try {
      const bytes = new Uint8Array(await compressFile.arrayBuffer());
      const srcPdf = await pdfjsLib.getDocument({ data: bytes }).promise;
      const outPdf = await PDFDocument.create();

      for (let i = 1; i <= srcPdf.numPages; i++) {
        setCompressProgress(`Memproses halaman ${i}/${srcPdf.numPages}...`);
        const page = await srcPdf.getPage(i);
        const viewport = page.getViewport({ scale: cfg.scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas tidak tersedia');

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;

        const jpgBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', cfg.quality)
        );
        if (!jpgBlob) continue;

        const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
        const jpgImg = await outPdf.embedJpg(jpgBytes);
        const newPage = outPdf.addPage([jpgImg.width, jpgImg.height]);
        newPage.drawImage(jpgImg, {
          x: 0,
          y: 0,
          width: jpgImg.width,
          height: jpgImg.height,
        });
      }

      const outBytes = await outPdf.save({ useObjectStreams: true });
      const blob = new Blob([outBytes as BlobPart], { type: 'application/pdf' });
      setCompressedUrl(URL.createObjectURL(blob));
      setCompressedSize(blob.size);
    } catch (err) {
      setCompressError(err instanceof Error ? err.message : 'Gagal mengompres PDF');
    } finally {
      setCompressProgress('');
      setCompressing(false);
    }
  }

  const savedPct =
    compressFile && compressedSize > 0
      ? Math.round(((compressFile.size - compressedSize) / compressFile.size) * 100)
      : 0;

  return (
    <div className="tool-panel">
      <div className="submode-tabs">
        <button
          type="button"
          className={`submode-btn ${mode === 'img2pdf' ? 'active' : ''}`}
          onClick={() => setMode('img2pdf')}
        >
          <FileText size={14} />
          <span>Images → PDF</span>
        </button>
        <button
          type="button"
          className={`submode-btn ${mode === 'pdf2img' ? 'active' : ''}`}
          onClick={() => setMode('pdf2img')}
        >
          <ImageIcon size={14} />
          <span>PDF → Images</span>
        </button>
        <button
          type="button"
          className={`submode-btn ${mode === 'compress' ? 'active' : ''}`}
          onClick={() => setMode('compress')}
        >
          <Minimize2 size={14} />
          <span>Compress PDF</span>
        </button>
      </div>

      {mode === 'img2pdf' && <ImagesToPdfTool />}

      {mode === 'pdf2img' && (
        <div className="tool-panel">
          <div className="tool-header">
            <div className="tool-title">
              <ImageIcon size={18} color="var(--accent)" />
              <span>PDF to Images (Offline)</span>
            </div>
            <p className="tool-desc">
              Ubah setiap halaman dokumen PDF menjadi gambar PNG resolusi tajam di perangkatmu.
            </p>
          </div>

          <div>
            <label className="field-label">Resolusi Render</label>
            <select
              className="field-select"
              value={extractScale}
              onChange={(e) => {
                const nextScale = Number(e.target.value);
                setExtractScale(nextScale);
                if (extractFile) void handleExtractPages(extractFile, nextScale);
              }}
            >
              <option value={1}>1.0x (Standar)</option>
              <option value={1.5}>1.5x (Tajam)</option>
              <option value={2}>2.0x (HD)</option>
            </select>
          </div>

          <label className="upload-dropzone">
            <Upload size={22} color="var(--accent)" />
            <span>{extractFile ? extractFile.name : 'Pilih file PDF'}</span>
            <input
              type="file"
              accept="application/pdf"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleExtractPages(f, extractScale);
              }}
            />
          </label>

          {extracting && (
            <div className="preset-scanning">
              <Loader2 size={15} className="spin" />
              <span>Merender halaman PDF menjadi gambar...</span>
            </div>
          )}

          {extractError && (
            <div className="error-banner" role="alert">
              <span>{extractError}</span>
            </div>
          )}

          {renderedPages.length > 0 && (
            <div className="pdf-pages-grid">
              {renderedPages.map((p) => (
                <div key={p.pageNumber} className="pdf-page-card">
                  <img src={p.url} alt={`Halaman ${p.pageNumber}`} />
                  <div className="toolbar-row" style={{ marginTop: 8 }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      Hal. {p.pageNumber} • {formatBytes(p.size)}
                    </span>
                    <a
                      href={p.url}
                      download={`${extractFile?.name.replace(/\.pdf$/i, '') || 'page'}-${p.pageNumber}.png`}
                      className="btn-secondary"
                      style={{ textDecoration: 'none', padding: '5px 10px', fontSize: '0.78rem' }}
                    >
                      <Download size={13} />
                      <span>PNG</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {mode === 'compress' && (
        <div className="tool-panel">
          <div className="tool-header">
            <div className="tool-title">
              <Minimize2 size={18} color="var(--accent-2)" />
              <span>PDF Compressor (Offline)</span>
            </div>
            <p className="tool-desc">
              Perkecil ukuran PDF lokal tanpa mengunggah dokumen rahasia ke internet.
            </p>
          </div>

          <label className="upload-dropzone">
            <Upload size={22} color="var(--accent)" />
            <span>{compressFile ? compressFile.name : 'Pilih file PDF untuk dikompres'}</span>
            {compressFile && (
              <small style={{ color: 'var(--text-muted)' }}>Asli: {formatBytes(compressFile.size)}</small>
            )}
            <input
              type="file"
              accept="application/pdf"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setCompressFile(f);
                  setCompressError(null);
                }
              }}
            />
          </label>

          <div className="toolbar-row" style={{ marginTop: 0 }}>
            <select
              className="field-select"
              style={{ width: 'auto', flex: 1 }}
              value={preset}
              disabled={compressing}
              onChange={(e) => setPreset(e.target.value as 'low' | 'medium' | 'high')}
            >
              <option value="low">Kompresi Ringan (Kualitas Tinggi)</option>
              <option value="medium">Kompresi Sedang (Seimbang)</option>
              <option value="high">Kompresi Maksimal (Ukuran Terkecil)</option>
            </select>

            <button
              type="button"
              className="btn-primary"
              disabled={!compressFile || compressing}
              onClick={() => void handleCompressPdf()}
            >
              {compressing ? <Loader2 size={15} className="spin" /> : <Minimize2 size={15} />}
              <span>{compressing ? 'Mengompres...' : 'Kompres PDF'}</span>
            </button>
          </div>

          {compressing && compressProgress && (
            <div className="preset-scanning">
              <Loader2 size={15} className="spin" />
              <span>{compressProgress}</span>
            </div>
          )}

          {compressError && (
            <div className="error-banner" role="alert">
              <span>{compressError}</span>
            </div>
          )}

          {compressedUrl && (
            <div className="tool-result-box">
              <div className="toolbar-row" style={{ marginTop: 0 }}>
                <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                  Hasil: {formatBytes(compressedSize)}{' '}
                  {savedPct > 0 ? `(Hemat ${savedPct}%)` : '(Sudah optimal)'}
                </span>
                <a
                  href={compressedUrl}
                  download={`${compressFile?.name.replace(/\.pdf$/i, '') || 'document'}-compressed.pdf`}
                  className="btn-primary"
                  style={{ textDecoration: 'none' }}
                >
                  <Download size={15} />
                  <span>Simpan PDF</span>
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
