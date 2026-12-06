import { useMemo, useState } from 'react';
import { Copy, Lock, RotateCcw, Search, Trash2 } from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { Button } from '../components/ui/Button';
import { DataCard } from '../components/ui/DataCard';
import { StatusBanner } from '../components/ui/StatusBanner';

export function HistoryPage() {
  const { data, recoverEntry, deleteHistoryEntry, showToast } = useAppState();
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'interrupted'>('all');

  const entries = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.history.filter((entry) => {
      if (filterMode === 'interrupted' && entry.status !== 'interrupted') return false;
      if (!q) return true;
      return (
        entry.cleanedTranscript.toLowerCase().includes(q) ||
        entry.rawTranscript.toLowerCase().includes(q) ||
        entry.targetAppProcess.toLowerCase().includes(q)
      );
    });
  }, [data, query, filterMode]);

  if (!data) return null;

  const interruptedCount = data.history.filter((h) => h.status === 'interrupted').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text">Dictation History</h1>
          <p className="text-sm text-muted">
            Stored locally in Windows SQLite. Recover encrypted audio buffers with one click.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={filterMode === 'all' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setFilterMode('all')}
          >
            All ({data.history.length})
          </Button>
          <Button
            variant={filterMode === 'interrupted' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setFilterMode('interrupted')}
          >
            Recoverable ({interruptedCount})
          </Button>
        </div>
      </div>

      {interruptedCount > 0 && (
        <StatusBanner
          variant="info"
          title="Interrupted session audio saved locally"
          message={`${interruptedCount} interrupted dictation clip can be recovered offline without losing your words.`}
        />
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" aria-hidden="true" />
        <input
          type="search"
          aria-label="Search dictation history"
          placeholder="Search transcripts or target apps..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full rounded-md border border-border-input bg-bg py-2 pl-9 pr-3 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
        />
      </div>

      {entries.length === 0 ? (
        <DataCard
          title="No matching history entries"
          subtitle={query ? 'Try a different search query.' : 'Your completed dictations will appear here.'}
        />
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => (
            <DataCard
              key={entry.id}
              selected={entry.status === 'interrupted'}
              title={entry.targetAppProcess || 'Desktop App'}
              subtitle={`${new Date(entry.createdAt).toLocaleString()} · ${entry.wordCount} words · ${entry.styleApplied}`}
              badge={
                <span className="inline-flex items-center gap-1 rounded-pill border border-border bg-surface px-2 py-0.5 text-xs text-muted">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  {entry.status === 'interrupted'
                    ? 'Interrupted'
                    : entry.status === 'recovered'
                    ? 'Recovered'
                    : entry.engineUsed === 'byok_cloud'
                    ? 'BYOK'
                    : 'Local Offline'}
                </span>
              }
              actions={
                <>
                  {entry.status === 'interrupted' ? (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<RotateCcw className="h-3.5 w-3.5" />}
                      onClick={() => void recoverEntry(entry.id)}
                    >
                      Retry offline
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Copy className="h-3.5 w-3.5" />}
                      onClick={() => {
                        void navigator.clipboard?.writeText(entry.cleanedTranscript);
                        showToast('success', 'Copied to clipboard.');
                      }}
                    >
                      Copy
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Delete entry"
                    icon={<Trash2 className="h-3.5 w-3.5 text-danger" />}
                    onClick={() => void deleteHistoryEntry(entry.id)}
                  >
                    Delete
                  </Button>
                </>
              }
            >
              <p className="text-sm text-text">
                {entry.cleanedTranscript || entry.recoveryNote}
              </p>
              {entry.cleanedTranscript && entry.recoveryNote && (
                <p className="mt-1 text-xs text-muted">{entry.recoveryNote}</p>
              )}
            </DataCard>
          ))}
        </div>
      )}
    </div>
  );
}
