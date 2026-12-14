import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Download,
  History,
  Moon,
  Settings,
  Smartphone,
  Sun,
  Wrench,
} from 'lucide-react';
import type { TabId, ThemeMode, UserProfile } from '../types/media';

export interface NavRoute {
  id: TabId;
  label: string;
  icon: typeof Download;
}

export const NAV_ROUTES: NavRoute[] = [
  { id: 'download', label: 'Unduh', icon: Download },
  { id: 'tools', label: 'Tools', icon: Wrench },
  { id: 'history', label: 'Riwayat', icon: History },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

interface NavbarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  profile: UserProfile;
}

export function Navbar({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  canInstallPwa,
  onInstallPwa,
  profile,
}: NavbarProps) {
  const [hidden, setHidden] = useState(false);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    let lastY = window.scrollY;
    let ticking = false;

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const currentY = window.scrollY;
        const delta = currentY - lastY;
        setCompact(currentY > 40);
        if (currentY > 140 && delta > 6) {
          setHidden(true);
        } else if (delta < -6 || currentY <= 90) {
          setHidden(false);
        }
        lastY = currentY;
        ticking = false;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <>
      {/* Desktop floating glass pill navbar */}
      <header
        className={`desktop-nav glass-floating ${hidden ? 'is-hidden' : ''} ${compact ? 'is-compact' : ''}`}
      >
        <a
          href="#workspace"
          className="nav-brand"
          aria-label="ENN Project, kembali ke ruang kerja"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('download');
          }}
        >
          <img
            src="/logo.png"
            alt="ENN Project"
            width={68}
            height={38}
            className="nav-brand-logo"
          />
        </a>

        <nav className="desktop-nav-links" aria-label="Navigasi Utama">
          {NAV_ROUTES.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`desktop-nav-item ${active ? 'is-active' : ''}`}
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
              >
                {active && (
                  <motion.span
                    layoutId="desktop-nav-pill"
                    className="nav-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                )}
                <span className="nav-item-label">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="nav-actions">
          {canInstallPwa && (
            <button
              type="button"
              className="nav-icon-btn"
              onClick={onInstallPwa}
              aria-label="Pasang aplikasi PWA"
              title="Pasang Aplikasi"
            >
              <Smartphone size={16} aria-hidden="true" />
              <span>Pasang</span>
            </button>
          )}
          <button
            type="button"
            className="nav-icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Ubah ke mode terang' : 'Ubah ke mode gelap'}
            title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
          >
            {theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="nav-profile-btn"
            onClick={() => onSelectTab('settings')}
            aria-label={`Profil: ${profile.name}`}
            title={`${profile.name} — Buka Pengaturan`}
          >
            {profile.avatarType === 'image' && profile.avatarValue ? (
              <img src={profile.avatarValue} alt={profile.name} className="nav-profile-img" />
            ) : profile.avatarType === 'emoji' ? (
              <span className="nav-profile-emoji">{profile.avatarValue || '⚡'}</span>
            ) : (
              <span className="nav-profile-initials">
                {(profile.name || 'E').trim().slice(0, 2).toUpperCase()}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Mobile compact top brand bar */}
      <div className="mobile-topbar">
        <a
          href="#workspace"
          className="nav-brand"
          aria-label="ENN Project, kembali ke ruang kerja"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('download');
          }}
        >
          <img
            src="/logo.png"
            alt="ENN Project"
            width={68}
            height={38}
            className="nav-brand-logo"
          />
        </a>

        <div className="nav-actions">
          {canInstallPwa && (
            <button
              type="button"
              className="nav-icon-btn"
              onClick={onInstallPwa}
              aria-label="Pasang aplikasi PWA"
            >
              <Smartphone size={16} aria-hidden="true" />
              <span>Pasang</span>
            </button>
          )}
          <button
            type="button"
            className="nav-icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Ubah ke mode terang' : 'Ubah ke mode gelap'}
          >
            {theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile fixed bottom glass tab bar */}
      <nav className="mobile-bottom-nav glass-floating" aria-label="Navigasi Bawah">
        {NAV_ROUTES.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-tab-btn ${active ? 'is-active' : ''}`}
              onClick={() => onSelectTab(item.id)}
              aria-current={active ? 'page' : undefined}
            >
              {active && (
                <motion.span
                  layoutId="mobile-nav-pill"
                  className="mobile-active-pill"
                  transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                />
              )}
              <Icon size={18} aria-hidden="true" className="mobile-tab-icon" />
              <span className="mobile-tab-label">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
