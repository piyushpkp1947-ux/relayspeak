import { useState, type ReactNode } from 'react';
import {
  BookText,
  History,
  Home,
  Menu,
  Mic,
  NotebookPen,
  Palette,
  Settings,
  Shield,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useAppState, type AppRoute } from '../hooks/useAppState';
import { Button } from './ui/Button';
import { FloatingStatusBar } from './ui/FloatingStatusBar';
import { SidebarNav, type NavItem } from './ui/SidebarNav';
import { StatusBanner } from './ui/StatusBanner';

export interface AppShellProps {
  children: ReactNode;
  trayDefaultOpen?: boolean;
}

export function AppShell({ children, trayDefaultOpen = false }: AppShellProps) {
  const {
    data,
    route,
    setRoute,
    relayBarState,
    setRelayBarState,
    relayBarMessage,
    toast,
    dismissToast,
    setOnboardingStep,
    runDictation,
  } = useAppState();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(trayDefaultOpen);

  if (!data) return null;

  const engineLabel =
    data.settings.sttEngine === 'byok_cloud'
      ? `BYOK (${(data.settings.byokProvider || 'api').toUpperCase()})`
      : 'Local Offline';

  const dockClassMap: Record<typeof data.settings.relayBarDock, string> = {
    'bottom-center': 'fixed bottom-4 left-1/2 z-30 -translate-x-1/2',
    'bottom-left': 'fixed bottom-4 left-4 z-30 md:left-[248px]',
    'bottom-right': 'fixed bottom-4 right-4 z-30',
    'top-left': 'fixed top-16 left-4 z-30 md:left-[248px]',
    'top-center': 'fixed top-16 left-1/2 z-30 -translate-x-1/2',
    'top-right': 'fixed top-16 right-4 z-30',
    'tray-hidden': 'fixed bottom-4 right-4 z-30',
  };
  const hideOverlay =
    data.settings.relayBarDock === 'tray-hidden' && relayBarState === 'idle';
  const navItems: NavItem[] = [
    { id: 'home', label: 'Home & Insights', icon: <Home /> },
    {
      id: 'history',
      label: 'History',
      icon: <History />,
      badge: data.history.some((h) => h.status === 'interrupted') ? 'Recover' : data.history.length,
    },
    { id: 'dictionary', label: 'Dictionary', icon: <BookText />, badge: data.dictionary.length },
    { id: 'snippets', label: 'Snippets', icon: <Zap />, badge: data.snippets.length },
    { id: 'styles', label: 'Styles', icon: <Palette /> },
    { id: 'scratchpad', label: 'Scratchpad', icon: <NotebookPen /> },
    { id: 'notetaker', label: 'Notetaker', icon: <Users /> },
    { id: 'settings-general', label: 'Settings', icon: <Settings /> },
    { id: 'settings-privacy', label: 'Privacy & Local AI', icon: <Shield /> },
  ];

  const handleSelectRoute = (id: string) => {
    setRoute(id as AppRoute);
    setMobileMenuOpen(false);
    setTrayOpen(false);
  };

  return (
    <div className="flex min-h-screen flex-col bg-bg text-text md:flex-row">
      {/* Desktop sidebar */}
      <div className="hidden md:flex">
        <SidebarNav
          items={navItems}
          activeId={route}
          onSelect={handleSelectRoute}
          header={
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent text-on-accent">
                <Mic className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-text">RelaySpeak</p>
                <p className="truncate text-xs text-muted">{engineLabel}</p>
              </div>
            </div>
          }
          footer={
            <div className="space-y-2">
              <p className="text-xs text-muted">
                Local SQLite · No account required
              </p>
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start"
                icon={<Mic className="h-3.5 w-3.5" />}
                onClick={() => void setOnboardingStep('mic')}
              >
                Mic &amp; Hotkey Setup
              </Button>
            </div>
          }
        />
      </div>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full bg-surface">
            <SidebarNav
              items={navItems}
              activeId={route}
              onSelect={handleSelectRoute}
              header={
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-text">RelaySpeak</span>
                  <button
                    type="button"
                    aria-label="Close navigation menu"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-sm p-1 text-muted hover:text-text cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              }
            />
          </div>
        </div>
      )}

      {/* Main content area */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-bg px-4 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-2 text-text hover:bg-surface focus-visible:outline-2 focus-visible:outline-accent md:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="text-sm font-medium text-muted truncate">
              {navItems.find((n) => n.id === route)?.label || 'Workspace'}
            </span>
          </div>

          <div className="relative flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-pill border border-border bg-surface px-2.5 py-1 text-xs font-medium text-muted">
              <Shield className="h-3 w-3 text-success" aria-hidden="true" />
              {engineLabel} · Unlimited
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setTrayOpen((prev) => !prev)}
              aria-expanded={trayOpen}
              aria-label="System Tray Menu"
            >
              Tray
            </Button>

            {/* S04: System Tray Menu popover */}
            {trayOpen && (
              <div
                role="menu"
                aria-label="Windows system tray quick menu"
                className="absolute right-0 top-11 z-40 w-64 rounded-lg border border-border bg-bg p-2 shadow-pop space-y-1"
              >
                <div className="px-2.5 py-1.5 border-b border-border">
                  <p className="text-xs font-semibold text-text">
                    Status: {relayBarState === 'idle' ? 'Ready' : relayBarState}
                  </p>
                  <p className="text-xs text-muted">
                    Hotkey: {data.settings.pushToTalkKeys}
                  </p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setTrayOpen(false);
                    setRelayBarState(
                      relayBarState === 'listening-waveform' ? 'idle' : 'listening-waveform'
                    );
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-text hover:bg-surface cursor-pointer"
                >
                  <span>
                    {relayBarState === 'listening-waveform' ? 'Stop Dictation' : 'Start Hands-Free'}
                  </span>
                  <span className="font-mono text-muted">{data.settings.handsFreeKeys}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectRoute('scratchpad')}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-text hover:bg-surface cursor-pointer"
                >
                  <span>Open Scratchpad</span>
                  <span className="font-mono text-muted">{data.settings.scratchpadKeys}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectRoute('notetaker')}
                  className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-text hover:bg-surface cursor-pointer"
                >
                  Start Meeting Notetaker
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectRoute('settings-general')}
                  className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-text hover:bg-surface cursor-pointer"
                >
                  Shortcuts &amp; Settings
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1040px] flex-1 space-y-6 px-4 py-6 pb-24 sm:px-6">
          {toast && (
            <StatusBanner
              variant={toast.variant}
              message={toast.message}
              onDismiss={dismissToast}
              compact
            />
          )}
          {children}
        </main>
      </div>

      {/* S05: Floating Relay Bar positioned by dock preference (hidden when idle in tray-hidden mode) */}
      {!hideOverlay && (
        <div className={dockClassMap[data.settings.relayBarDock]}>
          <FloatingStatusBar
            state={relayBarState}
            message={relayBarMessage}
            onStart={() => setRelayBarState('listening-waveform')}
            onCancel={() => setRelayBarState('idle')}
            onStop={() =>
              void runDictation({
                rawText: 'uh quick reminder to share the roadmap update with the team',
                mode: relayBarState === 'command-mode' ? 'command' : 'dictation',
                targetAppProcess: 'Slack.exe',
              })
            }
          />
        </div>
      )}
    </div>
  );
}
