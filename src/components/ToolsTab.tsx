import { useEffect, useState } from 'react';
import {
  FileText,
  Film,
  GraduationCap,
  Image as ImageIcon,
  Music,
  QrCode,
  Scissors,
  Search,
} from 'lucide-react';
import { StudentToolsTool } from './tools/StudentToolsTool';
import { AudioExtractorTool } from './tools/AudioExtractorTool';
import { AudioTrimmerTool } from './tools/AudioTrimmerTool';
import { VideoCompressorTool } from './tools/VideoCompressorTool';
import { ImageConverterTool } from './tools/ImageConverterTool';
import { PdfToolsTool } from './tools/PdfToolsTool';
import { LinkQrTool } from './tools/LinkQrTool';
import { LookupTools } from './tools/LookupTools';

export type ToolId =
  | 'student'
  | 'audio'
  | 'trimmer'
  | 'video'
  | 'image'
  | 'pdf'
  | 'qr'
  | 'lookup';

interface ToolsTabProps {
  activeToolRequest?: { tool: ToolId; nonce: number } | null;
  onAnalyzeUrl: (url: string) => void;
}

const TOOLS: Array<{ id: ToolId; label: string; icon: typeof Music }> = [
  { id: 'student', label: 'Mahasiswa', icon: GraduationCap },
  { id: 'pdf', label: 'PDF Suite', icon: FileText },
  { id: 'audio', label: 'Video ke Audio', icon: Music },
  { id: 'trimmer', label: 'Audio Cutter', icon: Scissors },
  { id: 'video', label: 'Video Compress', icon: Film },
  { id: 'image', label: 'Image Tools', icon: ImageIcon },
  { id: 'qr', label: 'QR Universal', icon: QrCode },
  { id: 'lookup', label: 'Lookup Suite', icon: Search },
];

export function ToolsTab({ activeToolRequest, onAnalyzeUrl }: ToolsTabProps) {
  const [activeTool, setActiveTool] = useState<ToolId>('student');

  useEffect(() => {
    if (activeToolRequest?.tool) {
      setActiveTool(activeToolRequest.tool);
    }
  }, [activeToolRequest?.nonce, activeToolRequest?.tool]);

  return (
    <section>
      <div className="card" style={{ marginBottom: 14 }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: 4 }}>ENN Tools Suite</h2>
        <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
          Utilitas mahasiswa, dokumen Word dan PDF, editor media, serta alat pencarian langsung di browser.
        </p>

        <div className="tools-chip-grid" role="tablist" aria-label="Pilih alat">
          {TOOLS.map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`tool-chip ${active ? 'active' : ''}`}
                onClick={() => setActiveTool(tool.id)}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="card">
        {activeTool === 'student' && <StudentToolsTool />}
        {activeTool === 'pdf' && <PdfToolsTool />}
        {activeTool === 'audio' && <AudioExtractorTool />}
        {activeTool === 'trimmer' && <AudioTrimmerTool />}
        {activeTool === 'video' && <VideoCompressorTool />}
        {activeTool === 'image' && <ImageConverterTool />}
        {activeTool === 'qr' && <LinkQrTool />}
        {activeTool === 'lookup' && <LookupTools onAnalyzeUrl={onAnalyzeUrl} />}
      </div>
    </section>
  );
}
