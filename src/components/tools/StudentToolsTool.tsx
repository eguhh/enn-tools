import { useEffect, useRef, useState } from 'react';
import mammoth from 'mammoth';
import { Document, HeadingLevel, Packer, PageBreak, Paragraph, TextRun } from 'docx';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import {
  BookOpen,
  Check,
  Clock,
  Copy,
  Download,
  FileOutput,
  FileText,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Type,
  Upload,
} from 'lucide-react';
import { formatBytes } from '../../utils/platform';
import { extractPdfPages } from '../../utils/pdfTextExtractor';

type StudentMode = 'word2pdf' | 'pdf2word' | 'citation' | 'study';
type CitationStyle = 'apa' | 'ieee' | 'harvard';
type SourceKind = 'journal' | 'book' | 'website';

function playGentleBeep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // ignore audio block
  }
}

export function StudentToolsTool() {
  const [mode, setMode] = useState<StudentMode>('word2pdf');

  // Word -> PDF state
  const [docxFile, setDocxFile] = useState<File | null>(null);
  const [docxHtml, setDocxHtml] = useState<string>('');
  const [w2pLoading, setW2pLoading] = useState(false);
  const [w2pPdfUrl, setW2pPdfUrl] = useState<string | null>(null);
  const [w2pPdfSize, setW2pPdfSize] = useState<number>(0);
  const [w2pError, setW2pError] = useState<string | null>(null);
  const renderBoxRef = useRef<HTMLDivElement | null>(null);

  // PDF -> Word state
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [p2wLoading, setP2wLoading] = useState(false);
  const [p2wDocxUrl, setP2wDocxUrl] = useState<string | null>(null);
  const [p2wDocxSize, setP2wDocxSize] = useState<number>(0);
  const [p2wStats, setP2wStats] = useState<string>('');
  const [p2wError, setP2wError] = useState<string | null>(null);

  // Citation state
  const [citStyle, setCitStyle] = useState<CitationStyle>('apa');
  const [sourceKind, setSourceKind] = useState<SourceKind>('journal');
  const [citAuthor, setCitAuthor] = useState('');
  const [citYear, setCitYear] = useState('2025');
  const [citTitle, setCitTitle] = useState('');
  const [citVenue, setCitVenue] = useState('');
  const [citVolume, setCitVolume] = useState('');
  const [citUrl, setCitUrl] = useState('');
  const [copiedCit, setCopiedCit] = useState(false);

  // Text & Pomodoro state
  const [studyText, setStudyText] = useState('');
  const [pomoMinutes, setPomoMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [sessionsDone, setSessionsDone] = useState(0);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setSessionsDone((s) => s + 1);
          playGentleBeep();
          return pomoMinutes * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, pomoMinutes]);

  async function handleWordToPdf(file: File) {
    setDocxFile(file);
    setW2pError(null);
    if (w2pPdfUrl) {
      URL.revokeObjectURL(w2pPdfUrl);
      setW2pPdfUrl(null);
    }
    setW2pLoading(true);

    try {
      const arrayBuf = await file.arrayBuffer();
      const { value: html } = await mammoth.convertToHtml({ arrayBuffer: arrayBuf });
      if (!html.trim()) {
        throw new Error('Isi dokumen Word kosong atau tidak terbaca.');
      }
      setDocxHtml(html);

      // Wait one frame for offscreen/preview container to paint
      await new Promise((r) => setTimeout(r, 80));
      const container = renderBoxRef.current;
      if (!container) throw new Error('Container render tidak siap.');

      const canvas = await html2canvas(container, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
      });

      const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 28;
      const contentW = pageW - margin * 2;
      const contentH = pageH - margin * 2;

      const imgW = canvas.width;
      const imgH = canvas.height;
      const pxPerPt = imgW / contentW;
      const slicePxH = Math.floor(contentH * pxPerPt);

      let yOffsetPx = 0;
      let pageIndex = 0;
      while (yOffsetPx < imgH) {
        const currentSliceH = Math.min(slicePxH, imgH - yOffsetPx);
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = imgW;
        pageCanvas.height = currentSliceH;
        const pCtx = pageCanvas.getContext('2d');
        if (!pCtx) break;

        pCtx.fillStyle = '#ffffff';
        pCtx.fillRect(0, 0, imgW, currentSliceH);
        pCtx.drawImage(canvas, 0, yOffsetPx, imgW, currentSliceH, 0, 0, imgW, currentSliceH);

        const sliceDataUrl = pageCanvas.toDataURL('image/jpeg', 0.92);
        const drawH = currentSliceH / pxPerPt;
        if (pageIndex > 0) pdf.addPage();
        pdf.addImage(sliceDataUrl, 'JPEG', margin, margin, contentW, drawH);

        yOffsetPx += currentSliceH;
        pageIndex++;
      }

      const blob = pdf.output('blob');
      setW2pPdfUrl(URL.createObjectURL(blob));
      setW2pPdfSize(blob.size);
    } catch (err) {
      setW2pError(err instanceof Error ? err.message : 'Gagal mengonversi Word ke PDF');
    } finally {
      setW2pLoading(false);
    }
  }

  async function handlePdfToWord(file: File) {
    setPdfFile(file);
    setP2wError(null);
    setP2wStats('');
    if (p2wDocxUrl) {
      URL.revokeObjectURL(p2wDocxUrl);
      setP2wDocxUrl(null);
    }
    setP2wLoading(true);

    try {
      const { pages, totalPages } = await extractPdfPages(file);
      const totalLines = pages.reduce((acc, p) => acc + p.lines.length, 0);

      if (totalLines === 0) {
        throw new Error(
          'PDF ini tidak memiliki teks yang bisa diseleksi (kemungkinan hasil scan/gambar). Gunakan OCR terlebih dahulu.'
        );
      }

      const allSizes = pages.flatMap((p) => p.lines.map((l) => l.fontSize));
      const medianSize =
        allSizes.slice().sort((a, b) => a - b)[Math.floor(allSizes.length / 2)] || 12;

      const children: Paragraph[] = [];
      pages.forEach((page, pIdx) => {
        if (pIdx > 0) {
          children.push(new Paragraph({ children: [new PageBreak()] }));
        }
        page.lines.forEach((line) => {
          const isHeading = line.fontSize >= medianSize * 1.28 && line.text.length <= 120;
          children.push(
            new Paragraph({
              heading: isHeading ? HeadingLevel.HEADING_2 : undefined,
              spacing: { after: isHeading ? 160 : 100 },
              children: [
                new TextRun({
                  text: line.text,
                  bold: isHeading,
                  size: isHeading ? 28 : 22,
                }),
              ],
            })
          );
        });
      });

      const doc = new Document({
        sections: [{ children }],
      });

      const blob = await Packer.toBlob(doc);
      setP2wDocxUrl(URL.createObjectURL(blob));
      setP2wDocxSize(blob.size);
      setP2wStats(`${totalPages} halaman • ${totalLines} baris teks diekstrak`);
    } catch (err) {
      setP2wError(err instanceof Error ? err.message : 'Gagal mengonversi PDF ke Word');
    } finally {
      setP2wLoading(false);
    }
  }

  function buildCitation(): { inText: string; bibliography: string } {
    const author = citAuthor.trim() || 'Nama Penulis';
    const year = citYear.trim() || 'n.d.';
    const title = citTitle.trim() || 'Judul Karya';
    const venue = citVenue.trim() || (sourceKind === 'website' ? 'Nama Situs' : 'Penerbit / Jurnal');
    const vol = citVolume.trim();
    const url = citUrl.trim();

    if (citStyle === 'ieee') {
      const volPart = vol ? `, vol. ${vol}` : '';
      const urlPart = url ? ` [Online]. Tersedia: ${url}` : '';
      return {
        inText: '[1]',
        bibliography: `[1] ${author}, "${title}," ${venue}${volPart}, ${year}.${urlPart}`,
      };
    }

    if (citStyle === 'harvard') {
      const volPart = vol ? `, ${vol}` : '';
      const urlPart = url ? ` Tersedia di: ${url}.` : '';
      return {
        inText: `(${author}, ${year})`,
        bibliography: `${author} (${year}) '${title}', ${venue}${volPart}.${urlPart}`,
      };
    }

    // APA 7th
    const volPart = vol ? `, ${vol}` : '';
    const urlPart = url ? ` ${url}` : '';
    return {
      inText: `(${author}, ${year})`,
      bibliography: `${author}. (${year}). ${title}. ${venue}${volPart}.${urlPart}`,
    };
  }

  const citation = buildCitation();

  async function handleCopyCitation() {
    await navigator.clipboard.writeText(citation.bibliography);
    setCopiedCit(true);
    setTimeout(() => setCopiedCit(false), 1800);
  }

  function cleanPdfCopyPaste() {
    const cleaned = studyText
      .replace(/-\r?\n/g, '')
      .replace(/\r?\n(?!\r?\n)/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .trim();
    setStudyText(cleaned);
  }

  const wordCount = studyText.trim() ? studyText.trim().split(/\s+/).length : 0;
  const charCount = studyText.length;
  const charNoSpace = studyText.replace(/\s+/g, '').length;
  const paragraphCount = studyText.trim()
    ? studyText.trim().split(/\r?\n\s*\r?\n/).length
    : 0;
  const readMinutes = Math.max(1, Math.ceil(wordCount / 180));
  const speakMinutes = Math.max(1, Math.ceil(wordCount / 125));

  const pomoMinStr = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const pomoSecStr = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="tool-panel">
      <div className="submode-tabs" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        <button
          type="button"
          className={`submode-btn ${mode === 'word2pdf' ? 'active' : ''}`}
          onClick={() => setMode('word2pdf')}
        >
          <FileText size={14} />
          <span>Word → PDF</span>
        </button>
        <button
          type="button"
          className={`submode-btn ${mode === 'pdf2word' ? 'active' : ''}`}
          onClick={() => setMode('pdf2word')}
        >
          <FileOutput size={14} />
          <span>PDF → Word</span>
        </button>
        <button
          type="button"
          className={`submode-btn ${mode === 'citation' ? 'active' : ''}`}
          onClick={() => setMode('citation')}
        >
          <BookOpen size={14} />
          <span>Sitasi</span>
        </button>
        <button
          type="button"
          className={`submode-btn ${mode === 'study' ? 'active' : ''}`}
          onClick={() => setMode('study')}
        >
          <Type size={14} />
          <span>Teks &amp; Fokus</span>
        </button>
      </div>

      {mode === 'word2pdf' && (
        <div className="tool-panel">
          <div className="tool-header">
            <div className="tool-title">
              <FileText size={18} color="var(--accent)" />
              <span>Word (.docx) to PDF (Offline)</span>
            </div>
            <p className="tool-desc">
              Ubah dokumen tugas/makalah Word (.docx) menjadi PDF siap kumpul secara lokal di browser tanpa upload ke server.
            </p>
          </div>

          <label className="upload-dropzone">
            <Upload size={22} color="var(--accent)" />
            <span>{docxFile ? docxFile.name : 'Pilih file Microsoft Word (.docx)'}</span>
            {docxFile && (
              <small style={{ color: 'var(--text-muted)' }}>Asli: {formatBytes(docxFile.size)}</small>
            )}
            <input
              type="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleWordToPdf(f);
              }}
            />
          </label>

          {w2pLoading && (
            <div className="preset-scanning">
              <Loader2 size={15} className="spin" />
              <span>Merender dokumen Word menjadi PDF A4...</span>
            </div>
          )}

          {w2pError && (
            <div className="error-banner" role="alert">
              <span>{w2pError}</span>
            </div>
          )}

          {docxHtml && (
            <div className="docx-preview-wrapper">
              <div
                ref={renderBoxRef}
                className="docx-paper"
                dangerouslySetInnerHTML={{ __html: docxHtml }}
              />
            </div>
          )}

          {w2pPdfUrl && (
            <div className="tool-result-box">
              <div className="toolbar-row" style={{ marginTop: 0 }}>
                <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                  PDF Siap • {formatBytes(w2pPdfSize)}
                </span>
                <a
                  href={w2pPdfUrl}
                  download={`${docxFile?.name.replace(/\.docx$/i, '') || 'dokumen'}.pdf`}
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
      )}

      {mode === 'pdf2word' && (
        <div className="tool-panel">
          <div className="tool-header">
            <div className="tool-title">
              <FileOutput size={18} color="var(--accent-2)" />
              <span>PDF to Word (.docx) (Offline)</span>
            </div>
            <p className="tool-desc">
              Ekstrak teks dan struktur judul dari file PDF berbasis teks menjadi dokumen Word (.docx) yang bisa langsung diedit.
            </p>
          </div>

          <label className="upload-dropzone">
            <Upload size={22} color="var(--accent)" />
            <span>{pdfFile ? pdfFile.name : 'Pilih file PDF untuk diubah ke Word (.docx)'}</span>
            {pdfFile && (
              <small style={{ color: 'var(--text-muted)' }}>Asli: {formatBytes(pdfFile.size)}</small>
            )}
            <input
              type="file"
              accept="application/pdf"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handlePdfToWord(f);
              }}
            />
          </label>

          {p2wLoading && (
            <div className="preset-scanning">
              <Loader2 size={15} className="spin" />
              <span>Mengekstrak halaman PDF &amp; menyusun file Word (.docx)...</span>
            </div>
          )}

          {p2wError && (
            <div className="error-banner" role="alert">
              <span>{p2wError}</span>
            </div>
          )}

          {p2wDocxUrl && (
            <div className="tool-result-box">
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 8 }}>
                {p2wStats}
              </div>
              <div className="toolbar-row" style={{ marginTop: 0 }}>
                <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                  File Word Siap • {formatBytes(p2wDocxSize)}
                </span>
                <a
                  href={p2wDocxUrl}
                  download={`${pdfFile?.name.replace(/\.pdf$/i, '') || 'dokumen'}.docx`}
                  className="btn-primary"
                  style={{ textDecoration: 'none' }}
                >
                  <Download size={15} />
                  <span>Unduh DOCX</span>
                </a>
              </div>
            </div>
          )}
        </div>
      )}

      {mode === 'citation' && (
        <div className="tool-panel">
          <div className="tool-header">
            <div className="tool-title">
              <BookOpen size={18} color="var(--accent)" />
              <span>Generator Sitasi &amp; Daftar Pustaka</span>
            </div>
            <p className="tool-desc">
              Buat format Daftar Pustaka otomatis standar APA 7th, IEEE, dan Harvard untuk makalah, jurnal, dan skripsi.
            </p>
          </div>

          <div className="tool-controls-grid">
            <div>
              <label className="field-label">Gaya Sitasi</label>
              <select
                className="field-select"
                value={citStyle}
                onChange={(e) => setCitStyle(e.target.value as CitationStyle)}
              >
                <option value="apa">APA 7th Edition</option>
                <option value="ieee">IEEE (Teknik / IT)</option>
                <option value="harvard">Harvard</option>
              </select>
            </div>
            <div>
              <label className="field-label">Jenis Sumber</label>
              <select
                className="field-select"
                value={sourceKind}
                onChange={(e) => setSourceKind(e.target.value as SourceKind)}
              >
                <option value="journal">Jurnal / Artikel Ilmiah</option>
                <option value="book">Buku</option>
                <option value="website">Website / Blog</option>
              </select>
            </div>
            <div>
              <label className="field-label">Nama Penulis</label>
              <input
                className="field-select"
                placeholder="Contoh: Pratama, R."
                value={citAuthor}
                onChange={(e) => setCitAuthor(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Tahun Terbit</label>
              <input
                className="field-select"
                placeholder="2025"
                value={citYear}
                onChange={(e) => setCitYear(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Judul Karya</label>
              <input
                className="field-select"
                placeholder="Judul artikel / buku / halaman"
                value={citTitle}
                onChange={(e) => setCitTitle(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">
                {sourceKind === 'book' ? 'Penerbit' : sourceKind === 'website' ? 'Nama Situs' : 'Nama Jurnal'}
              </label>
              <input
                className="field-select"
                placeholder="Contoh: Jurnal Teknologi Informasi"
                value={citVenue}
                onChange={(e) => setCitVenue(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Volume / Edisi / Halaman (Opsional)</label>
              <input
                className="field-select"
                placeholder="Contoh: 12(2), 45-56"
                value={citVolume}
                onChange={(e) => setCitVolume(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">DOI atau URL (Opsional)</label>
              <input
                className="field-select"
                placeholder="https://doi.org/..."
                value={citUrl}
                onChange={(e) => setCitUrl(e.target.value)}
              />
            </div>
          </div>

          <div className="tool-result-box">
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: 4 }}>
              Sitasi Dalam Teks: <strong>{citation.inText}</strong>
            </div>
            <div style={{ fontSize: '0.88rem', lineHeight: 1.5, wordBreak: 'break-word', marginBottom: 10 }}>
              {citation.bibliography}
            </div>
            <button type="button" className="btn-primary" onClick={() => void handleCopyCitation()}>
              {copiedCit ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedCit ? 'Tersalin!' : 'Salin Daftar Pustaka'}</span>
            </button>
          </div>
        </div>
      )}

      {mode === 'study' && (
        <div className="tool-panel">
          <div className="tool-header">
            <div className="tool-title">
              <Type size={18} color="var(--accent-2)" />
              <span>Penghitung Kata, Perapi Copy-Paste PDF &amp; Pomodoro</span>
            </div>
            <p className="tool-desc">
              Cek jumlah kata tugas/esai, rapikan baris putus-putus hasil copy dari PDF, sekaligus timer fokus belajar.
            </p>
          </div>

          <textarea
            className="url-textarea"
            placeholder="Tempel teks esai, abstrak, atau teks hasil copy-paste dari PDF di sini..."
            value={studyText}
            onChange={(e) => setStudyText(e.target.value)}
          />

          <div className="stats-mini-grid">
            <div className="stat-mini-box">
              <strong>{wordCount}</strong>
              <span>Kata</span>
            </div>
            <div className="stat-mini-box">
              <strong>{charCount}</strong>
              <span>Karakter</span>
            </div>
            <div className="stat-mini-box">
              <strong>{charNoSpace}</strong>
              <span>Tanpa Spasi</span>
            </div>
            <div className="stat-mini-box">
              <strong>{paragraphCount}</strong>
              <span>Paragraf</span>
            </div>
          </div>

          <div className="toolbar-row" style={{ marginTop: 0 }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Estimasi baca: ~{readMinutes} mnt • Presentasi: ~{speakMinutes} mnt
            </span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-secondary"
                disabled={!studyText}
                onClick={cleanPdfCopyPaste}
              >
                <Type size={14} aria-hidden="true" />
                <span>Rapikan Copy PDF</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={!studyText}
                onClick={() => setStudyText((t) => t.toUpperCase())}
              >
                UPPERCASE
              </button>
            </div>
          </div>

          <div className="tool-result-box" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.92rem' }}>
                <Clock size={16} color="var(--accent)" />
                <span>Pomodoro Timer ({pomoMinStr}:{pomoSecStr})</span>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Sesi fokus selesai: {sessionsDone}×
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <select
                className="field-select"
                style={{ width: 'auto', padding: '6px 8px', fontSize: '0.8rem' }}
                value={pomoMinutes}
                disabled={timerRunning}
                onChange={(e) => {
                  const m = Number(e.target.value);
                  setPomoMinutes(m);
                  setSecondsLeft(m * 60);
                }}
              >
                <option value={15}>15 mnt</option>
                <option value={25}>25 mnt</option>
                <option value={45}>45 mnt</option>
                <option value={50}>50 mnt</option>
              </select>
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '7px 12px', fontSize: '0.82rem' }}
                onClick={() => setTimerRunning((r) => !r)}
              >
                {timerRunning ? <Pause size={14} /> : <Play size={14} />}
                <span>{timerRunning ? 'Jeda' : 'Mulai'}</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setTimerRunning(false);
                  setSecondsLeft(pomoMinutes * 60);
                }}
                title="Reset timer"
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
