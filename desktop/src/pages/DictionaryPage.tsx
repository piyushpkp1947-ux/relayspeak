import { useMemo, useState, type FormEvent } from 'react';
import { BookText, Plus, Search, Sparkles, Star, Trash2 } from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { Button } from '../components/ui/Button';
import { DataCard } from '../components/ui/DataCard';
import { ModalDialog } from '../components/ui/ModalDialog';
import { StatusBanner } from '../components/ui/StatusBanner';

export function DictionaryPage() {
  const { data, addDictionaryTerm, toggleDictionaryStar, deleteDictionaryTerm } = useAppState();
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'manual' | 'auto_learned'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [phonetic, setPhonetic] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const items = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.dictionary.filter((entry) => {
      if (sourceFilter !== 'all' && entry.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        entry.term.toLowerCase().includes(q) ||
        entry.phoneticHint.toLowerCase().includes(q)
      );
    });
  }, [data, query, sourceFilter]);

  if (!data) return null;

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await addDictionaryTerm(term, phonetic);
      setTerm('');
      setPhonetic('');
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to add term');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text">Personal Dictionary</h1>
          <p className="text-sm text-muted">
            Custom names, acronyms, and symbols applied locally after every dictation — plus terms auto-learned when you fix a paste.
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          icon={<Plus className="h-4 w-4" />}
          onClick={() => setModalOpen(true)}
        >
          Add Term
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search dictionary"
            placeholder="Filter custom vocabulary..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-md border border-border-input bg-bg py-2 pl-9 pr-3 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
          />
        </div>
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'manual', label: 'Manual' },
              { id: 'auto_learned', label: 'Auto-learned' },
            ] as const
          ).map((tab) => (
            <Button
              key={tab.id}
              size="sm"
              variant={sourceFilter === tab.id ? 'primary' : 'secondary'}
              onClick={() => setSourceFilter(tab.id)}
            >
              {tab.label}
            </Button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <DataCard
          title="No dictionary entries found"
          subtitle="Add acronyms, teammates' names, or specialized jargon for exact casing."
          badge={<BookText className="h-4 w-4 text-muted" aria-hidden="true" />}
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((entry) => (
            <DataCard
              key={entry.id}
              title={entry.term}
              subtitle={entry.phoneticHint ? `Sounds like: ${entry.phoneticHint}` : 'Exact casing rule'}
              badge={
                entry.source === 'auto_learned' ? (
                  <span className="inline-flex items-center gap-1 rounded-pill border border-border bg-surface px-2 py-0.5 text-xs text-muted">
                    <Sparkles className="h-3 w-3 text-accent" aria-hidden="true" />
                    Auto-learned
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-pill border border-border bg-surface px-2 py-0.5 text-xs text-muted">
                    Manual
                  </span>
                )
              }
              actions={
                <>
                  <button
                    type="button"
                    aria-label={entry.isStarred ? `Unstar ${entry.term}` : `Star ${entry.term}`}
                    onClick={() => void toggleDictionaryStar(entry.id)}
                    className="rounded-md p-1.5 text-muted hover:bg-surface hover:text-text focus-visible:outline-2 focus-visible:outline-accent cursor-pointer"
                  >
                    <Star
                      className={`h-4 w-4 ${entry.isStarred ? 'fill-current text-warning' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${entry.term}`}
                    onClick={() => void deleteDictionaryTerm(entry.id)}
                    className="rounded-md p-1.5 text-muted hover:bg-surface hover:text-danger focus-visible:outline-2 focus-visible:outline-accent cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              }
            />
          ))}
        </div>
      )}

      <ModalDialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title="Add Dictionary Term"
        description="Custom spelling applies automatically during post-dictation cleanup."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-dictionary-form" variant="primary">
              Save term
            </Button>
          </>
        }
      >
        <form id="add-dictionary-form" onSubmit={handleAdd} className="space-y-3">
          {formError && <StatusBanner variant="error" message={formError} compact />}
          <div className="space-y-1">
            <label htmlFor="dict-term" className="text-sm font-medium text-text">
              Term
            </label>
            <input
              id="dict-term"
              type="text"
              required
              maxLength={120}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="e.g., Kubernetes"
              className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="dict-hint" className="text-sm font-medium text-text">
              Phonetic hint (optional)
            </label>
            <input
              id="dict-hint"
              type="text"
              value={phonetic}
              onChange={(e) => setPhonetic(e.target.value)}
              placeholder="e.g., coo ber net eez"
              className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
