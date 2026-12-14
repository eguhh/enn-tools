import { useRef } from 'react';
import type { MouseEvent, ReactNode } from 'react';

interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  asButton?: boolean;
  ariaLabel?: string;
}

export function SpotlightCard({
  children,
  className = '',
  onClick,
  asButton = false,
  ariaLabel,
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);

  function handleMouseMove(e: MouseEvent<HTMLElement>) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = cardRef.current;
    const inner = innerRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    el.style.setProperty('--spot-x', `${x}px`);
    el.style.setProperty('--spot-y', `${y}px`);

    if (inner) {
      const dx = ((x / rect.width) - 0.5) * 6;
      const dy = ((y / rect.height) - 0.5) * 6;
      inner.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    }
  }

  function handleMouseLeave() {
    const inner = innerRef.current;
    if (inner) {
      inner.style.transform = 'translate3d(0, 0, 0)';
    }
  }

  if (asButton) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        className={`spotlight-card spotlight-btn ${className}`}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <div ref={cardRef} className="spotlight-surface">
          <div ref={innerRef} className="spotlight-inner">
            {children}
          </div>
        </div>
      </button>
    );
  }

  return (
    <div
      ref={cardRef}
      className={`spotlight-card spotlight-surface ${className}`}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div ref={innerRef} className="spotlight-inner">
        {children}
      </div>
    </div>
  );
}
