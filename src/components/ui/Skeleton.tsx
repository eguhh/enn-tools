import type { CSSProperties } from 'react';

interface SkeletonProps {
  width?: string | number;
  height?: string | number;
  radius?: string | number;
  className?: string;
  style?: CSSProperties;
}

export function Skeleton({
  width = '100%',
  height = 16,
  radius = 'var(--r-sm)',
  className = '',
  style,
}: SkeletonProps) {
  return (
    <div
      className={`enn-skeleton ${className}`}
      aria-hidden="true"
      style={{
        width,
        height,
        borderRadius: radius,
        ...style,
      }}
    />
  );
}

export function ResultSkeleton() {
  return (
    <div className="card-raised result-card" aria-busy="true" aria-label="Memuat hasil analisis media">
      <div className="result-header">
        <Skeleton width={96} height={96} radius="var(--r-sm)" style={{ flexShrink: 0 }} />
        <div className="result-meta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Skeleton width={96} height={24} radius="var(--r-pill)" />
          <Skeleton width="88%" height={22} />
          <Skeleton width="54%" height={15} />
        </div>
      </div>

      <div className="options-list">
        <div className="option-row">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
            <Skeleton width="42%" height={16} />
            <Skeleton width="28%" height={12} />
          </div>
          <Skeleton width={96} height={44} radius="var(--r-sm)" />
        </div>
        <div className="option-row">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
            <Skeleton width="35%" height={16} />
            <Skeleton width="24%" height={12} />
          </div>
          <Skeleton width={96} height={44} radius="var(--r-sm)" />
        </div>
      </div>
    </div>
  );
}
