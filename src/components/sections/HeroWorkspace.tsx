import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import gsap from 'gsap';
import { ArrowDown } from 'lucide-react';
import { MagneticButton } from '../ui/MagneticButton';

interface HeroWorkspaceProps {
  children: ReactNode;
  onStartPrimary: () => void;
  onScrollDirectory: () => void;
}

export function HeroWorkspace({
  children,
  onStartPrimary,
  onScrollDirectory,
}: HeroWorkspaceProps) {
  const heroRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const root = heroRef.current;
    if (!root) return;

    const ctx = gsap.context(() => {
      const lines = root.querySelectorAll('.hero-line-inner');
      const sub = root.querySelector('.hero-sub');
      const ctas = root.querySelector('.hero-ctas');
      const panel = root.querySelector('.workspace-shell');

      if (reduced) {
        gsap.set([lines, sub, ctas, panel], { opacity: 1, y: 0 });
        return;
      }

      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
      tl.fromTo(
        lines,
        { yPercent: 110, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 0.72, stagger: 0.09 }
      )
        .fromTo(
          sub,
          { y: 18, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.52 },
          '-=0.38'
        )
        .fromTo(
          ctas,
          { y: 14, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.45 },
          '-=0.34'
        )
        .fromTo(
          panel,
          { y: 22, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.6 },
          '-=0.3'
        );
    }, heroRef);

    return () => ctx.revert();
  }, []);

  return (
    <section ref={heroRef} id="workspace" className="hero-section">
      <div className="hero-intro">
        <h1 className="hero-headline">
          <span className="hero-line-mask">
            <span className="hero-line-inner">Satu ruang kerja untuk</span>
          </span>
          <span className="hero-line-mask">
            <span className="hero-line-inner">
              media, dokumen, dan <span className="hero-accent-word">preset.</span>
            </span>
          </span>
        </h1>

        <p className="hero-sub">
          Unduh video tanpa watermark, temukan link preset di komentar, ubah Word dan PDF secara lokal, hingga ringkas materi kuliah dalam satu halaman.
        </p>

        <div className="hero-ctas">
          <MagneticButton type="button" variant="primary" onClick={onStartPrimary}>
            <span>Buka Downloader</span>
          </MagneticButton>
          <MagneticButton type="button" variant="secondary" onClick={onScrollDirectory}>
            <span>Lihat Semua Fitur</span>
            <ArrowDown size={15} aria-hidden="true" />
          </MagneticButton>
        </div>
      </div>

      <div className="workspace-shell panel-base">{children}</div>
    </section>
  );
}
