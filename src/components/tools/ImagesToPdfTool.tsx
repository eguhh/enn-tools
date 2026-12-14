import { useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { ArrowDown, ArrowUp, Download, FileText, Loader2, Trash2, Upload } from 'lucide-react';
import { formatBytes } from '../../utils/platform';

interface SelectedImage {
  id: string;
  file: File;
  previewUrl: string;
}

export function ImagesToPdfTool() {
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [pageMode, setPageMode] = useState<'fit' | 'a4'>('fit');
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfSize, setPdfSize] = useState<number>(0);

  function handleAddFiles(fileList: FileList | null) {
    if (!fileList) return;
    setError(null);
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl);
      setPdfUrl(null);
    }

    const next: SelectedImage[] = Array.from(fileList)
      .filter((f) => f.type.startsWith('image/'))
      .map((file) => ({
        id: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
      }));

    setImages((prev) => [...prev, ...next]);
  }

  function moveImage(idx: number, delta: -1 | 1) {
    const target = idx + delta;
    if (target < 0 || target >= images.length) return;
    const copy = [...images];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setImages(copy);
  }

  function removeImage(id: string) {
    setImages((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
  }

  async function toPngBytes(file: File): Promise<{ bytes: Uint8Array; isJpg: boolean }> {
    if (file.type === 'image/jpeg' || file.type === 'image/jpg') {
      return { bytes: new Uint8Array(await file.arrayBuffer()), isJpg: true };
    }
    if (file.type === 'image/png') {
      return { bytes: new Uint8Array(await file.arrayBuffer()), isJpg: false };
    }

    // Convert WebP / GIF / others to PNG via canvas
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Gagal memuat gambar'));
        el.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas tidak tersedia');
      ctx.drawImage(img, 0, 0);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Gagal mengonversi gambar ke PNG');
      return { bytes: new Uint8Array(await blob.arrayBuffer()), isJpg: false };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function handleBuildPdf() {
    if (images.length === 0) return;
    setBuilding(true);
    setError(null);
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl);
      setPdfUrl(null);
    }

    try {
      const doc = await PDFDocument.create();
      for (const item of images) {
        const { bytes, isJpg } = await toPngBytes(item.file);
        const embedded = isJpg ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);

        if (pageMode === 'fit') {
          const page = doc.addPage([embedded.width, embedded.height]);
          page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
        } else {
          // A4 Portrait (595 x 842 pt)
          const pageWidth = 595.28;
          const pageHeight = 841.89;
          const margin = 24;
          const maxW = pageWidth - margin * 2;
          const maxH = pageHeight - margin * 2;
          const ratio = Math.min(maxW / embedded.width, maxH / embedded.height);
          const drawW = embedded.width * ratio;
          const drawH = embedded.height * ratio;
          const page = doc.addPage([pageWidth, pageHeight]);
          page.drawImage(embedded, {
            x: (pageWidth - drawW) / 2,
            y: (pageHeight - drawH) / 2,
            width: drawW,
            height: drawH,
          });
        }
      }

      const pdfBytes = await doc.save();
      const blob = new Blob([pdfBytes as BlobPart], { type: 'application/pdf' });
      setPdfUrl(URL.createObjectURL(blob));
      setPdfSize(blob.size);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat file PDF');
    } finally {
      setBuilding(false);
    }
  }

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div className="tool-title">
          <FileText size={18} color="var(--accent)" />
          <span>Images to PDF (Offline)</span>
        </div>
        <p className="tool-desc">
          Gabungkan banyak foto atau slide menjadi satu file PDF secara lokal tanpa upload ke server.
        </p>
      </div>

      <label className="upload-dropzone">
        <Upload size={22} color="var(--accent)" />
        <span>Pilih satu atau banyak gambar</span>
        <input
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => handleAddFiles(e.target.files)}
        />
      </label>

      {images.length > 0 && (
        <>
          <div className="toolbar-row">
            <select
              className="field-select"
              style={{ width: 'auto' }}
              value={pageMode}
              onChange={(e) => setPageMode(e.target.value as 'fit' | 'a4')}
            >
              <option value="fit">Ukuran Halaman Sesuai Gambar</option>
              <option value="a4">Ukuran A4 Standar</option>
            </select>

            <button
              type="button"
              className="btn-primary"
              disabled={building}
              onClick={() => void handleBuildPdf()}
            >
              {building ? <Loader2 size={15} className="spin" /> : <FileText size={15} />}
              <span>{building ? 'Menyusun PDF...' : `Buat PDF (${images.length} foto)`}</span>
            </button>
          </div>

          <div className="list-stack">
            {images.map((item, idx) => (
              <div key={item.id} className="history-item">
                <img className="history-thumb" src={item.previewUrl} alt={item.file.name} />
                <div className="history-info">
                  <div className="history-title">
                    #{idx + 1} • {item.file.name}
                  </div>
                  <div className="history-sub">{formatBytes(item.file.size)}</div>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={idx === 0}
                  onClick={() => moveImage(idx, -1)}
                  title="Naikkan urutan"
                >
                  <ArrowUp size={14} />
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={idx === images.length - 1}
                  onClick={() => moveImage(idx, 1)}
                  title="Turunkan urutan"
                >
                  <ArrowDown size={14} />
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => removeImage(item.id)}
                  title="Hapus"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}

      {pdfUrl && (
        <div className="tool-result-box">
          <div className="toolbar-row" style={{ marginTop: 0 }}>
            <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>
              PDF Siap ({images.length} halaman • {formatBytes(pdfSize)})
            </span>
            <a
              href={pdfUrl}
              download={`enn-tools-${Date.now()}.pdf`}
              className="btn-primary"
              style={{ textDecoration: 'none' }}
            >
              <Download size={15} />
              <span>Unduh PDF</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
