import { useState } from 'react';
import {
  BookText,
  Copy,
  History,
  Home,
  Mic,
  NotebookPen,
  Palette,
  Plus,
  RotateCcw,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import { AudioLevelMeter } from '../components/ui/AudioLevelMeter';
import { Button } from '../components/ui/Button';
import { DataCard } from '../components/ui/DataCard';
import { FloatingStatusBar } from '../components/ui/FloatingStatusBar';
import { KeycapShortcutRecorder } from '../components/ui/KeycapShortcutRecorder';
import { ModalDialog } from '../components/ui/ModalDialog';
import { SidebarNav, type NavItem } from '../components/ui/SidebarNav';
import { StatusBanner } from '../components/ui/StatusBanner';
import { ToggleSwitch } from '../components/ui/ToggleSwitch';

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', icon: <Home /> },
  { id: 'history', label: 'History', icon: <History />, badge: 12 },
  { id: 'dictionary', label: 'Dictionary', icon: <BookText /> },
  { id: 'snippets', label: 'Snippets', icon: <Zap /> },
  { id: 'styles', label: 'Styles', icon: <Palette /> },
  { id: 'scratchpad', label: 'Scratchpad', icon: <NotebookPen /> },
  { id: 'notetaker', label: 'Notetaker', icon: <Users /> },
  { id: 'settings', label: 'Settings', icon: <Settings /> },
];

export function DesignSystemPage() {
  const [activeNav, setActiveNav] = useState('home');
  const [shortcut, setShortcut] = useState('Ctrl+Win');
  const [commandMode, setCommandMode] = useState(true);
  const [autoLearn, setAutoLearn] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(true);

  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-14 max-w-[1040px] items-center justify-between px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-accent text-on-accent">
              <Mic className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-sm font-semibold text-text">
                RelaySpeak Design System
              </h1>
              <p className="text-xs text-muted">
                Warm Paper &amp; Burnt Copper token showcase — /design isolation check
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-pill border border-border bg-bg px-2.5 py-1 text-xs font-medium text-muted">
            <Shield className="h-3 w-3 text-success" aria-hidden="true" />
            Local Offline · Unlimited
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-[1040px] space-y-10 px-6 py-8">
        {/* Floating Status Bar (S05) */}
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-text">
              Floating Status Bar (Overlay Pill)
            </h2>
            <p className="text-sm text-muted">
              Always-on-top non-focus-stealing bar across all runtime states.
            </p>
          </div>
          <div className="grid gap-4 rounded-lg border border-border bg-surface p-6 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted">Idle</p>
              <FloatingStatusBar state="idle" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted">Listening Waveform</p>
              <FloatingStatusBar state="listening-waveform" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted">Processing</p>
              <FloatingStatusBar state="processing" message="Cleaning..." />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted">Command Mode</p>
              <FloatingStatusBar state="command-mode" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted">Expanded Dock</p>
              <FloatingStatusBar state="idle" variant="expanded-dock" message="Ready" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted">Error</p>
              <FloatingStatusBar state="error" message="Mic muted" />
            </div>
          </div>
        </section>

        {/* Buttons & Badges */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-text">Buttons & Actions</h2>
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-5 shadow-card">
            <Button variant="primary" icon={<Plus className="h-4 w-4" />}>
              Add Term
            </Button>
            <Button variant="secondary" icon={<Copy className="h-4 w-4" />}>
              Copy Transcript
            </Button>
            <Button variant="ghost" icon={<RotateCcw className="h-4 w-4" />}>
              Retry
            </Button>
            <Button variant="danger" icon={<Trash2 className="h-4 w-4" />}>
              Delete
            </Button>
            <Button variant="primary" loading>
              Inserting
            </Button>
            <Button variant="secondary" onClick={() => setModalOpen(true)}>
              Open Modal Dialog
            </Button>
          </div>
        </section>

        {/* Banners */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-text">Status Banners</h2>
          <div className="space-y-3">
            {bannerVisible && (
              <StatusBanner
                variant="warning"
                title="Administrator Window Detected"
                message="Copied to clipboard because Admin apps block auto-paste."
                onDismiss={() => setBannerVisible(false)}
              />
            )}
            <StatusBanner
              variant="success"
              message="Microphone connected and tested cleanly."
              compact
            />
            <StatusBanner
              variant="error"
              message="Microphone access is disabled in Windows Privacy settings."
              compact
            />
          </div>
        </section>

        {/* Controls: Shortcuts, Audio Meter, Toggles */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-lg border border-border p-5 shadow-card">
            <h2 className="text-lg font-semibold text-text">
              Shortcuts &amp; Audio Input
            </h2>
            <KeycapShortcutRecorder
              label="Push-to-Talk"
              value={shortcut}
              onChange={setShortcut}
            />
            <KeycapShortcutRecorder
              label="Command Mode"
              value="Ctrl+Win+Alt"
              onChange={() => {}}
              conflictMessage="Already assigned to another action"
            />
            <AudioLevelMeter level={68} state="normal" />
            <AudioLevelMeter level={96} state="clipping" />
          </div>

          <div className="space-y-2 rounded-lg border border-border p-5 shadow-card">
            <h2 className="text-lg font-semibold text-text">Switches</h2>
            <ToggleSwitch
              label="Command Mode"
              description="Highlight text and speak an instruction to rewrite inline."
              checked={commandMode}
              onCheckedChange={setCommandMode}
            />
            <ToggleSwitch
              label="Post-paste dictionary auto-learn"
              description="Automatically remember spelling corrections made right after dictation."
              checked={autoLearn}
              onCheckedChange={setAutoLearn}
            />
          </div>
        </section>

        {/* Sidebar + Data Cards */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-text">
            Navigation &amp; Data Cards
          </h2>
          <div className="flex overflow-hidden rounded-lg border border-border shadow-card">
            <SidebarNav
              items={NAV_ITEMS}
              activeId={activeNav}
              onSelect={setActiveNav}
              header={<p className="text-xs font-semibold uppercase tracking-wide text-muted">Workspace</p>}
              footer={<p className="text-xs text-muted">Local SQLite</p>}
            />
            <div className="flex-1 space-y-4 bg-bg p-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <DataCard variant="kpi" title="142 WPM" subtitle="Average speed" />
                <DataCard variant="kpi" title="18,450" subtitle="Words dictated" />
                <DataCard variant="kpi" title="3.8 hrs" subtitle="Time saved" />
              </div>

              <DataCard
                variant="transcript-entry"
                title="Slack — #product-launch"
                subtitle="2 minutes ago · 44 words"
                badge={
                  <span className="inline-flex items-center gap-1 rounded-pill border border-border bg-surface px-2 py-0.5 text-xs text-muted">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Casual Style
                  </span>
                }
                actions={
                  <Button variant="ghost" size="sm" icon={<Copy className="h-3.5 w-3.5" />}>
                    Copy
                  </Button>
                }
              >
                <p className="text-sm text-text">
                  Hey team, let&apos;s ship the v1 Windows build at 2 PM today and share the test recording right after standup.
                </p>
              </DataCard>
            </div>
          </div>
        </section>
      </main>

      <ModalDialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title="Add Dictionary Term"
        description="Teach RelaySpeak custom names, acronyms, and formatting."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => setModalOpen(false)}>
              Save term
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-text">Term or Phrase</span>
            <input
              type="text"
              defaultValue="Kubernetes"
              className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
            />
          </label>
        </div>
      </ModalDialog>
    </div>
  );
}
