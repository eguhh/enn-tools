import { useRef, useState } from 'react';
import { Download, Film, Loader2, Upload, XCircle } from 'lucide-react';
import { formatBytes } from '../../utils/platform';

type TargetHeight = 'original' | '720' | '480' | '360';

export function VideoCompressorTool() {
  const [file, setFile] = useState<File | null>(null);
  const [targetHeight, setTargetHeight] = useState<TargetHeight>('720');
  const [bitrateMbps, setBitrateMbps] = useState<number>(1.5);
  const [stripAudio, setStripAudio] = useState<boolean>(false);
  const [compressing, setCompressing] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [outputSize, setOutputSize] = useState<number>(0);

  const cancelRef = useRef<boolean>(false);

  async function handleCompress() {
    if (!file) return;
    setError(null);
    setProgress(0);
    cancelRef.current = false;
    if (outputUrl) {
      URL.revokeObjectURL(outputUrl);
      setOutputUrl(null);
    }

    setCompressing(true);
    const srcUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.src = srcUrl;
    video.muted = stripAudio;
    video.playsInline = true;

    let audioCtx: AudioContext | null = null;
    try {
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () => reject(new Error('Format video tidak didukung oleh browser ini'));
      });

      const origW = video.videoWidth || 720;
      const origH = video.videoHeight || 1280;
      let outH = origH;
      let outW = origW;

      if (targetHeight !== 'original') {
        const desiredH = Number(targetHeight);
        if (origH > desiredH) {
          outH = desiredH;
          outW = Math.round((origW * desiredH) / origH);
        }
      }
      // Keep even dimensions
      outW = outW % 2 === 0 ? outW : outW - 1;
      outH = outH % 2 === 0 ? outH : outH - 1;

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D tidak tersedia');

      const canvasStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      if (!stripAudio) {
        try {
          audioCtx = new AudioContext();
          const source = audioCtx.createMediaElementSource(video);
          const dest = audioCtx.createMediaStreamDestination();
          source.connect(dest);
          const audioTrack = dest.stream.getAudioTracks()[0];
          if (audioTrack) tracks.push(audioTrack);
        } catch {
          // Video may not contain an audio track; proceed video-only
        }
      }

      const combinedStream = new MediaStream(tracks);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
          ? 'video/webm;codecs=vp8,opus'
          : 'video/webm';

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: Math.round(bitrateMbps * 1_000_000),
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const recordingDone = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      recorder.start(250);
      await video.play();

      const drawFrame = () => {
        if (cancelRef.current || video.paused || video.ended) {
          if (recorder.state === 'recording') recorder.stop();
          return;
        }
        ctx.drawImage(video, 0, 0, outW, outH);
        if (video.duration > 0) {
          setProgress(Math.min(99, Math.round((video.currentTime / video.duration) * 100)));
        }
        requestAnimationFrame(drawFrame);
      };
      requestAnimationFrame(drawFrame);

      const blob = await recordingDone;
      if (!cancelRef.current) {
        setProgress(100);
        setOutputUrl(URL.createObjectURL(blob));
        setOutputSize(blob.size);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengompres video');
    } finally {
      video.pause();
      URL.revokeObjectURL(srcUrl);
      if (audioCtx) await audioCtx.close().catch(() => undefined);
      setCompressing(false);
    }
  }

  function handleCancel() {
    cancelRef.current = true;
    setCompressing(false);
  }

  const baseName = file ? file.name.replace(/\.[^.]+$/, '') : 'compressed';
  const savedPct =
    file && outputSize > 0 ? Math.round(((file.size - outputSize) / file.size) * 100) : 0;

  return (
    <div className="tool-panel">
      <div className="tool-header">
        <div className="tool-title">
          <Film size={18} color="var(--accent)" />
          <span>Video Compressor (Offline)</span>
        </div>
        <p className="tool-desc">
          Perkecil ukuran video lokal langsung di browser dengan target resolusi dan bitrate (output WebM).
        </p>
      </div>

      <label className="upload-dropzone">
        <Upload size={22} color="var(--accent)" />
        <span>{file ? file.name : 'Pilih video lokal (MP4, WebM, MOV)'}</span>
        {file && <small style={{ color: 'var(--text-muted)' }}>Ukuran asli: {formatBytes(file.size)}</small>}
        <input
          type="file"
          accept="video/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              setFile(f);
              setError(null);
            }
          }}
        />
      </label>

      <div className="tool-controls-grid">
        <div>
          <label className="field-label">Resolusi Maksimal</label>
          <select
            className="field-select"
            value={targetHeight}
            onChange={(e) => setTargetHeight(e.target.value as TargetHeight)}
            disabled={compressing}
          >
            <option value="original">Asli</option>
            <option value="720">720p (HD)</option>
            <option value="480">480p (Hemat)</option>
            <option value="360">360p (Super Kecil)</option>
          </select>
        </div>

        <div>
          <label className="field-label">Target Bitrate ({bitrateMbps} Mbps)</label>
          <input
            type="range"
            min={0.5}
            max={5}
            step={0.5}
            value={bitrateMbps}
            disabled={compressing}
            onChange={(e) => setBitrateMbps(Number(e.target.value))}
            style={{ width: '100%' }}
          />
        </div>
      </div>

      <div className="toolbar-row" style={{ marginTop: 0 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={stripAudio}
            disabled={compressing}
            onChange={(e) => setStripAudio(e.target.checked)}
          />
          <span>Hapus audio (mute)</span>
        </label>

        {compressing ? (
          <button type="button" className="btn-secondary" onClick={handleCancel} style={{ color: 'var(--danger)' }}>
            <XCircle size={15} />
            <span>Batalkan ({progress}%)</span>
          </button>
        ) : (
          <button
            type="button"
            className="btn-primary"
            disabled={!file}
            onClick={() => void handleCompress()}
          >
            <Film size={15} />
            <span>Kompres Video</span>
          </button>
        )}
      </div>

      {compressing && (
        <div className="preset-scanning">
          <Loader2 size={15} className="spin" />
          <span>Mengompres video secara real-time... {progress}%</span>
        </div>
      )}

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}

      {outputUrl && (
        <div className="tool-result-box">
          <video controls src={outputUrl} style={{ width: '100%', maxHeight: 260, borderRadius: 10 }} />
          <div className="toolbar-row">
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Hasil: {formatBytes(outputSize)} {savedPct > 0 ? `(Hemat ${savedPct}%)` : ''}
            </span>
            <a
              href={outputUrl}
              download={`${baseName}-compressed.webm`}
              className="btn-primary"
              style={{ textDecoration: 'none' }}
            >
              <Download size={15} />
              <span>Simpan Video</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
