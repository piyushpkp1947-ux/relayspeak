import { useEffect, useState } from 'react';
import { Copy, History, Mic, Plus, Save, Trash2 } from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { Button } from '../components/ui/Button';
import { DataCard } from '../components/ui/DataCard';

export function ScratchpadPage() {
  const {
    data,
    createScratchpadTab,
    saveScratchpadTab,
    deleteScratchpadTab,
    runDictation,
    showToast,
  } = useAppState();
  const [activeId, setActiveId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  const activeNote =
    data?.scratchpad.find((n) => n.id === activeId) || data?.scratchpad[0] || null;

  useEffect(() => {
    if (activeNote) {
      setActiveId(activeNote.id);
      setTitle(activeNote.title);
      setContent(activeNote.contentMarkdown);
    }
  }, [activeNote?.id]);

  if (!data || !activeNote) return null;

  const appendDictatedNote = async () => {
    const cleaned = await runDictation({
      rawText: 'uh action item verify shortcut conflicts before packaging the windows installer',
      mode: 'dictation',
      targetAppProcess: 'Scratchpad',
    });
    if (!cleaned) return;
    const nextContent = content ? `${content}\n- ${cleaned}` : `- ${cleaned}`;
    setContent(nextContent);
    await saveScratchpadTab(activeNote.id, title, nextContent, false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text">Scratchpad</h1>
          <p className="text-sm text-muted">
            Tabbed drafting notepad synced across sessions ({data.settings.scratchpadKeys}).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<History className="h-3.5 w-3.5" />}
            onClick={() => setShowHistory((p) => !p)}
          >
            Versions ({activeNote.versions.length})
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={async () => {
              const id = await createScratchpadTab();
              setActiveId(id);
            }}
          >
            New tab
          </Button>
        </div>
      </div>

      {/* Tab strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
        <div role="tablist" aria-label="Scratchpad tabs" className="flex flex-wrap gap-1.5">
          {data.scratchpad.map((tab) => {
            const active = tab.id === activeNote.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveId(tab.id);
                  setTitle(tab.title);
                  setContent(tab.contentMarkdown);
                }}
                className={[
                  'rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer',
                  active
                    ? 'bg-accent text-on-accent'
                    : 'bg-surface text-muted hover:bg-surface-subtle hover:text-text',
                ].join(' ')}
              >
                {tab.title || 'Untitled Note'}
              </button>
            );
          })}
        </div>
        {data.scratchpad.length > 1 && (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Close tab: ${activeNote.title || 'Untitled Note'}`}
            icon={<Trash2 className="h-3.5 w-3.5 text-danger" />}
            onClick={() => void deleteScratchpadTab(activeNote.id)}
          >
            Close tab
          </Button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className={`${showHistory ? 'lg:col-span-2' : 'lg:col-span-3'} space-y-3 rounded-lg border border-border bg-bg p-4 shadow-card`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              aria-label="Note title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="flex-1 min-w-[180px] rounded-md border border-border-input bg-bg px-3 py-1.5 text-sm font-semibold text-text focus-visible:outline-2 focus-visible:outline-accent"
            />
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={<Mic className="h-3.5 w-3.5" />}
                onClick={() => void appendDictatedNote()}
              >
                Dictate line
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={<Copy className="h-3.5 w-3.5" />}
                onClick={() => {
                  void navigator.clipboard?.writeText(content);
                  showToast('success', 'Copied note markdown.');
                }}
              >
                Copy
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={<Save className="h-3.5 w-3.5" />}
                onClick={() => void saveScratchpadTab(activeNote.id, title, content, true)}
              >
                Save snapshot
              </Button>
            </div>
          </div>

          <textarea
            aria-label="Scratchpad markdown editor"
            rows={12}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onBlur={() => void saveScratchpadTab(activeNote.id, title, content, false)}
            placeholder="Start dictating or typing notes..."
            className="w-full rounded-md border border-border-input bg-surface p-3 font-mono text-xs text-text focus-visible:outline-2 focus-visible:outline-accent"
          />
        </div>

        {showHistory && (
          <aside className="space-y-3">
            <h2 className="text-sm font-semibold text-text">Version History</h2>
            {activeNote.versions.length === 0 ? (
              <DataCard headingLevel="h3" title="No saved snapshots yet" subtitle="Click Save snapshot to store a revision." />
            ) : (
              activeNote.versions.map((ver) => (
                <DataCard
                  key={ver.id}
                  headingLevel="h3"
                  title={new Date(ver.savedAt).toLocaleString()}
                  actions={
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setContent(ver.contentMarkdown);
                        void saveScratchpadTab(activeNote.id, title, ver.contentMarkdown, false);
                        showToast('info', 'Restored snapshot.');
                      }}
                    >
                      Restore
                    </Button>
                  }
                >
                  <p className="line-clamp-3 text-xs text-muted">{ver.contentMarkdown}</p>
                </DataCard>
              ))
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
