import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowUpRight,
  Bot,
  Download,
  FileText,
  GraduationCap,
  QrCode,
  Scissors,
} from 'lucide-react';
import { SpotlightCard } from '../ui/SpotlightCard';
import type { TabId } from '../../types/media';
import type { ToolId } from '../ToolsTab';

gsap.registerPlugin(ScrollTrigger);

interface ToolGridEntry {
  id: string;
  title: string;
  summary: string;
  targetTab: TabId;
  targetTool?: ToolId;
  icon: typeof Download;
  featured?: boolean;
}

const TOOL_ITEMS: ToolGridEntry[] = [
  {
    id: 'downloader',
    title: 'Media Downloader & Preset Finder',
    summary:
      'Unduh video/audio TikTok, YouTube, IG, Reddit, dan Pinterest sekaligus scan komentar untuk mencari link preset Alight Motion.',
    targetTab: 'download',
    icon: Download,
    featured: true,
  },
  {
    id: 'student',
    title: 'Suite Dokumen Mahasiswa',
    summary:
      'Konversi Word (.docx) ke PDF, PDF ke Word, generator sitasi APA/IEEE/Harvard, perapi teks copy-paste PDF, dan timer Pomodoro.',
    targetTab: 'tools',
    targetTool: 'student',
    icon: GraduationCap,
    featured: true,
  },
  {
    id: 'audio-video',
    title: 'Audio Cutter & Video Compress',
    summary: 'Ekstrak audio WAV dari video, potong durasi beat, atau perkecil ukuran video offline.',
    targetTab: 'tools',
    targetTool: 'trimmer',
    icon: Scissors,
  },
  {
    id: 'pdf-suite',
    title: 'PDF Suite Offline',
    summary: 'Gabungkan gambar ke PDF, ekstrak halaman PDF ke PNG, atau kompres dokumen.',
    targetTab: 'tools',
    targetTool: 'pdf',
    icon: FileText,
  },
  {
    id: 'qr-lookup',
    title: 'QR Universal & Lookup',
    summary: 'Buat QR PNG/SVG, lacak shortlink, cari scene anime, dan cek username di 15 situs.',
    targetTab: 'tools',
    targetTool: 'qr',
    icon: QrCode,
  },
  {
    id: 'enn-ai',
    title: 'ENN AI Study Companion',
    summary: 'Ringkas materi PDF kuliah, susun outline presentasi, dan rapikan paragraf makalah.',
    targetTab: 'ai',
    icon: Bot,
  },
];

interface ToolsShowcaseGridProps {
  onOpenDestination: (tab: TabId, tool?: ToolId) => void;
}

export function ToolsShowcaseGrid({ onOpenDestination }: ToolsShowcaseGridProps) {
  const gridRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const root = gridRef.current;
    if (!root || reduced) return;

    const ctx = gsap.context(() => {
      const cards = root.querySelectorAll('.bento-item');
      gsap.fromTo(
        cards,
        { y: 26, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.65,
          stagger: 0.08,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: root,
            start: 'top 82%',
            once: true,
          },
        }
      );
    }, gridRef);

    return () => ctx.revert();
  }, []);

  return (
    <section ref={gridRef} id="tools-directory" className="directory-section">
      <div className="directory-header">
        <div>
          <span className="section-kicker">Direktori Fitur</span>
          <h2 className="section-title">Pilih alat sesuai kebutuhanmu.</h2>
        </div>
        <p className="directory-lead">
          Klik salah satu kartu untuk langsung membuka modulnya di ruang kerja utama.
        </p>
      </div>

      <div className="directory-grid">
        {TOOL_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.id}
              className={`bento-item ${item.featured ? 'is-featured' : ''}`}
            >
              <SpotlightCard
                asButton
                onClick={() => onOpenDestination(item.targetTab, item.targetTool)}
                ariaLabel={`Buka ${item.title}`}
              >
                <div className="tool-grid-top">
                  <span className="tool-grid-icon">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <span className="tool-grid-arrow" aria-hidden="true">
                    <ArrowUpRight size={17} />
                  </span>
                </div>
                <h3 className="tool-grid-title">{item.title}</h3>
                <p className="tool-grid-summary">{item.summary}</p>
              </SpotlightCard>
            </div>
          );
        })}
      </div>
    </section>
  );
}
