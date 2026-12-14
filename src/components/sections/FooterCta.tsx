import { MagneticButton } from '../ui/MagneticButton';
import { NAV_ROUTES } from '../Navbar';
import type { TabId } from '../../types/media';

interface FooterCtaProps {
  onSelectTab: (tab: TabId) => void;
}

export function FooterCta({ onSelectTab }: FooterCtaProps) {
  return (
    <footer className="panel-base footer-panel">
      <div className="footer-cta-block">
        <div>
          <span className="section-kicker">Siap Dipakai Langsung</span>
          <h2 className="footer-headline">Selesaikan urusan media dan dokumen dalam satu tempat.</h2>
        </div>

        <MagneticButton type="button" variant="primary" onClick={() => onSelectTab('download')}>
          <span>Kembali ke Workspace</span>
        </MagneticButton>
      </div>

      <div className="footer-bottom">
        <div className="footer-brand-note">
          <img
            src="/logo.png"
            alt="ENN Project"
            width={72}
            height={40}
            className="nav-brand-logo"
            style={{ alignSelf: 'flex-start', marginBottom: 4 }}
          />
          <span>Dibangun untuk kebutuhan kreator, mahasiswa, dan pengguna harian.</span>
        </div>

        <nav className="footer-links" aria-label="Tautan Cepat">
          {NAV_ROUTES.map((route) => (
            <button
              key={route.id}
              type="button"
              className="footer-link-btn"
              onClick={() => onSelectTab(route.id)}
            >
              {route.label}
            </button>
          ))}
        </nav>
      </div>
    </footer>
  );
}
