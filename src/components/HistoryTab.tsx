import { Trash2, ExternalLink, Clock } from 'lucide-react';
import type { HistoryItem } from '../types/media';
import { getPlatformMeta } from '../utils/platform';

interface HistoryTabProps {
  items: HistoryItem[];
  onClearAll: () => void;
  onRemoveItem: (id: string) => void;
}

export function HistoryTab({ items, onClearAll, onRemoveItem }: HistoryTabProps) {
  return (
    <section>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Riwayat Unduhan</h2>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Tersimpan lokal di perangkatmu ({items.length} item)
          </p>
        </div>
        {items.length > 0 && (
          <button type="button" className="btn-secondary" onClick={onClearAll} style={{ color: 'var(--danger)' }}>
            <Trash2 size={15} />
            <span>Bersihkan</span>
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="card" style={{ marginTop: 14, textAlign: 'center', padding: '40px 20px' }}>
          <Clock size={36} color="var(--text-muted)" style={{ margin: '0 auto 10px' }} />
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Belum ada riwayat unduhan.</p>
        </div>
      ) : (
        <div className="list-stack">
          {items.map((item) => {
            const meta = getPlatformMeta(item.platform);
            return (
              <div key={item.id} className="history-item">
                {item.thumbnail ? (
                  <img className="history-thumb" src={item.thumbnail} alt={item.title} width={54} height={54} />
                ) : (
                  <div className="history-thumb" />
                )}
                <div className="history-info">
                  <div className="history-title">{item.title}</div>
                  <div className="history-sub">
                    {meta.label} • {item.formatLabel} • {new Date(item.downloadedAt).toLocaleDateString('id-ID')}
                  </div>
                </div>
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary"
                  title="Buka link asli"
                >
                  <ExternalLink size={15} />
                </a>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onRemoveItem(item.id)}
                  aria-label="Hapus item"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
