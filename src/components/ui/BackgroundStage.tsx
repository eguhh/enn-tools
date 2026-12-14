import { useEffect, useRef } from 'react';
import type { AppearanceSettings } from '../../types/media';

interface BackgroundStageProps {
  appearance: AppearanceSettings;
}

export function BackgroundStage({ appearance }: BackgroundStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (appearance.backgroundStyle !== 'orbs') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const stage = stageRef.current;
    if (!stage) return;

    let raf = 0;
    let targetX = 0;
    let targetY = 0;

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      targetX = (e.clientX / window.innerWidth - 0.5) * 28;
      targetY = (e.clientY / window.innerHeight - 0.5) * 22;
      if (!raf) {
        raf = requestAnimationFrame(() => {
          stage.style.setProperty('--orb-mx', `${targetX.toFixed(1)}px`);
          stage.style.setProperty('--orb-my', `${targetY.toFixed(1)}px`);
          raf = 0;
        });
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [appearance.backgroundStyle]);

  const { backgroundStyle, customBgImage, bgBlur, bgDim } = appearance;

  return (
    <>
      <div ref={stageRef} className="bg-stage" aria-hidden="true">
        {backgroundStyle === 'orbs' && (
          <>
            <div className="bg-orb bg-orb-violet" data-parallax="0.12" />
            <div className="bg-orb bg-orb-indigo" data-parallax="-0.08" />
            <div className="bg-orb bg-orb-lime" data-parallax="0.15" />
          </>
        )}

        {backgroundStyle === 'aurora' && <div className="bg-aurora" />}

        {backgroundStyle === 'grid' && <div className="bg-cyber-grid" />}

        {backgroundStyle === 'custom' && customBgImage && (
          <>
            <div
              className="bg-custom-image"
              style={{
                backgroundImage: `url("${customBgImage.replace(/"/g, '\\"')}")`,
                filter: `blur(${bgBlur}px)`,
                transform: bgBlur > 0 ? 'scale(1.06)' : undefined,
              }}
            />
            <div
              className="bg-custom-dim"
              style={{ opacity: Math.min(0.9, Math.max(0, bgDim / 100)) }}
            />
          </>
        )}
      </div>

      {/* Seamless film grain texture overlay */}
      {backgroundStyle !== 'solid' && <div className="bg-grain" aria-hidden="true" />}
    </>
  );
}
