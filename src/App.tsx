import { useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type {
  AppearanceSettings,
  HistoryItem,
  MediaOption,
  MediaResult,
  TabId,
  ThemeMode,
  UserProfile,
} from './types/media';
import {
  addHistoryItem,
  applyAppearance,
  loadAppearance,
  loadHistory,
  loadTheme,
  loadUserProfile,
  saveAppearance,
  saveHistory,
  saveTheme,
  saveUserProfile,
} from './utils/storage';
import { BackgroundStage } from './components/ui/BackgroundStage';
import { Navbar } from './components/Navbar';
import { HeroWorkspace } from './components/sections/HeroWorkspace';
import { ToolsShowcaseGrid } from './components/sections/ToolsShowcaseGrid';
import { FooterCta } from './components/sections/FooterCta';
import { Downloader } from './components/Downloader';
import { ToolsTab, type ToolId } from './components/ToolsTab';
import { HistoryTab } from './components/HistoryTab';
import { SettingsTab } from './components/SettingsTab';

gsap.registerPlugin(ScrollTrigger);

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

export function App() {
  const [tab, setTab] = useState<TabId>('download');
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [appearance, setAppearance] = useState<AppearanceSettings>(() => loadAppearance());
  const [profile, setProfile] = useState<UserProfile>(() => loadUserProfile());
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [externalRequest, setExternalRequest] = useState<{ url: string; nonce: number } | null>(null);
  const [toolRequest, setToolRequest] = useState<{ tool: ToolId; nonce: number } | null>(null);

  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    applyAppearance(appearance);
  }, [appearance]);

  function handleChangeAppearance(next: AppearanceSettings) {
    setAppearance(next);
    saveAppearance(next);
  }

  function handleChangeProfile(next: UserProfile) {
    setProfile(next);
    saveUserProfile(next);
  }

  useEffect(() => {
    const id = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(id);
  }, [tab]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Initialize Lenis smooth scroll + GSAP ScrollTrigger + subtle orb parallax
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    lenis.on('scroll', ScrollTrigger.update);

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // Subtle parallax on decorative background orbs (max ~15% movement)
    const orbEls = document.querySelectorAll<HTMLElement>('.bg-orb[data-parallax]');
    const orbCtx = gsap.context(() => {
      orbEls.forEach((orb) => {
        const speed = Number(orb.dataset.parallax || 0.1);
        gsap.to(orb, {
          yPercent: speed * 100,
          ease: 'none',
          scrollTrigger: {
            trigger: document.body,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.6,
          },
        });
      });
    });

    return () => {
      orbCtx.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  function scrollToElement(selector: string) {
    const target = document.querySelector<HTMLElement>(selector);
    if (!target) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, { offset: -78 });
    } else {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function handleSelectTab(nextTab: TabId, nextTool?: ToolId) {
    setTab(nextTab);
    if (nextTool) {
      setToolRequest({ tool: nextTool, nonce: Date.now() });
    }
    scrollToElement('#workspace');
  }

  function handleAnalyzeFromTools(url: string) {
    setExternalRequest({ url, nonce: Date.now() });
    setTab('download');
    scrollToElement('#workspace');
  }

  function handleToggleTheme() {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }

  async function handleInstallPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  }

  function handleDownloadComplete(result: MediaResult, option: MediaOption) {
    const next = addHistoryItem({
      id: crypto.randomUUID(),
      platform: result.platform,
      title: result.title,
      author: result.author,
      sourceUrl: result.sourceUrl,
      thumbnail: result.thumbnail,
      downloadedAt: new Date().toISOString(),
      formatLabel: option.label,
    });
    setHistory(next);
  }

  function handleClearHistory() {
    saveHistory([]);
    setHistory([]);
  }

  function handleRemoveHistoryItem(id: string) {
    const next = history.filter((item) => item.id !== id);
    saveHistory(next);
    setHistory(next);
  }

  return (
    <>
      <BackgroundStage appearance={appearance} />

      <Navbar
        activeTab={tab}
        onSelectTab={(t) => handleSelectTab(t)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        canInstallPwa={Boolean(installPrompt)}
        onInstallPwa={handleInstallPwa}
        profile={profile}
      />

      <main className="app-page">
        <HeroWorkspace
          onStartPrimary={() => {
            setTab('download');
            const input = document.querySelector<HTMLInputElement>('#workspace .url-input');
            input?.focus();
          }}
          onScrollDirectory={() => scrollToElement('#tools-directory')}
        >
          {tab === 'download' && (
            <Downloader
              externalRequest={externalRequest}
              onDownloadComplete={handleDownloadComplete}
            />
          )}
          {tab === 'tools' && (
            <ToolsTab
              activeToolRequest={toolRequest}
              onAnalyzeUrl={handleAnalyzeFromTools}
            />
          )}

          {tab === 'history' && (
            <HistoryTab
              items={history}
              onClearAll={handleClearHistory}
              onRemoveItem={handleRemoveHistoryItem}
            />
          )}
          {tab === 'settings' && (
            <SettingsTab
              theme={theme}
              onToggleTheme={handleToggleTheme}
              appearance={appearance}
              onChangeAppearance={handleChangeAppearance}
              profile={profile}
              onChangeProfile={handleChangeProfile}
            />
          )}
        </HeroWorkspace>

        <ToolsShowcaseGrid
          onOpenDestination={(nextTab, nextTool) => handleSelectTab(nextTab, nextTool)}
        />

        <FooterCta onSelectTab={(t) => handleSelectTab(t)} />
      </main>
    </>
  );
}

export default App;
