import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, Upload, Zap } from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { Button } from '../components/ui/Button';
import { DataCard } from '../components/ui/DataCard';
import { ModalDialog } from '../components/ui/ModalDialog';
import { StatusBanner } from '../components/ui/StatusBanner';

export function SnippetsPage() {
  const { data, saveSnippet, bulkImportSnippets, deleteSnippet } = useAppState();
  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [trigger, setTrigger] = useState('');
  const [expansion, setExpansion] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [bulkText, setBulkText] = useState(
    'standup template,Yesterday: ... | Today: ... | Blockers: None\nbug report,Steps to reproduce:\\n1. \\nExpected:\\nActual:'
  );
  const [importError, setImportError] = useState<string | null>(null);

  if (!data) return null;

  const openNew = () => {
    setEditingId(undefined);
    setTrigger('');
    setExpansion('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (id: string, curTrigger: string, curExpansion: string) => {
    setEditingId(id);
    setTrigger(curTrigger);
    setExpansion(curExpansion);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await saveSnippet({ id: editingId, triggerPhrase: trigger, expansionText: expansion });
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save snippet');
    }
  };

  const handleBulkImport = async (e: FormEvent) => {
    e.preventDefault();
    setImportError(null);
    try {
      const rows = bulkText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const commaIdx = line.indexOf(',');
          if (commaIdx === -1) return null;
          return {
            triggerPhrase: line.slice(0, commaIdx).trim(),
            expansionText: line.slice(commaIdx + 1).trim().replace(/\\n/g, '\n'),
          };
        })
        .filter((r): r is { triggerPhrase: string; expansionText: string } => Boolean(r));
      await bulkImportSnippets(rows);
      setImportOpen(false);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Bulk import failed');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text">Voice Snippets</h1>
          <p className="text-sm text-muted">
            Say a trigger phrase anywhere and expand links, templates, or code blocks automatically.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<Upload className="h-4 w-4" />}
            onClick={() => setImportOpen(true)}
          >
            Bulk Import
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Plus className="h-4 w-4" />}
            onClick={openNew}
          >
            Add Snippet
          </Button>
        </div>
      </div>

      {data.snippets.length === 0 ? (
        <DataCard
          title="No snippets configured"
          subtitle="Create a spoken trigger to avoid typing repetitive links or boilerplate."
          badge={<Zap className="h-4 w-4 text-muted" aria-hidden="true" />}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.snippets.map((snip) => (
            <DataCard
              key={snip.id}
              title={`"${snip.triggerPhrase}"`}
              subtitle={`Updated ${new Date(snip.updatedAt).toLocaleDateString()}`}
              actions={
                <>
                  <button
                    type="button"
                    aria-label={`Edit ${snip.triggerPhrase}`}
                    onClick={() => openEdit(snip.id, snip.triggerPhrase, snip.expansionText)}
                    className="rounded-md p-1.5 text-muted hover:bg-surface hover:text-text focus-visible:outline-2 focus-visible:outline-accent cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${snip.triggerPhrase}`}
                    onClick={() => void deleteSnippet(snip.id)}
                    className="rounded-md p-1.5 text-muted hover:bg-surface hover:text-danger focus-visible:outline-2 focus-visible:outline-accent cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              }
            >
              <p className="whitespace-pre-wrap rounded-md bg-surface p-2.5 text-xs text-text font-mono">
                {snip.expansionText}
              </p>
            </DataCard>
          ))}
        </div>
      )}

      <ModalDialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editingId ? 'Edit Snippet' : 'New Voice Snippet'}
        description="Speaking the trigger inserts the full expansion block."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="snippet-form" variant="primary">
              Save snippet
            </Button>
          </>
        }
      >
        <form id="snippet-form" onSubmit={handleSave} className="space-y-3">
          {formError && <StatusBanner variant="error" message={formError} compact />}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor="snip-trigger" className="text-sm font-medium text-text">
                Spoken trigger
              </label>
              <span className="text-xs text-muted">{trigger.length} / 60</span>
            </div>
            <input
              id="snip-trigger"
              type="text"
              required
              value={trigger}
              onChange={(e) => setTrigger(e.target.value)}
              placeholder="e.g., send booking link"
              className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor="snip-expansion" className="text-sm font-medium text-text">
                Expansion text
              </label>
              <span className="text-xs text-muted">{expansion.length} / 4000</span>
            </div>
            <textarea
              id="snip-expansion"
              rows={5}
              required
              value={expansion}
              onChange={(e) => setExpansion(e.target.value)}
              placeholder="Full formatted reply or template..."
              className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Bulk Import Snippets"
        description="Paste CSV lines (trigger,expansion) up to 1,000 items / 3 MB."
        footer={
          <>
            <Button variant="secondary" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="bulk-snippet-form" variant="primary">
              Import rows
            </Button>
          </>
        }
      >
        <form id="bulk-snippet-form" onSubmit={handleBulkImport} className="space-y-3">
          {importError && <StatusBanner variant="error" message={importError} compact />}
          <textarea
            aria-label="CSV snippet rows"
            rows={6}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            className="w-full rounded-md border border-border-input bg-bg px-3 py-2 font-mono text-xs text-text focus-visible:outline-2 focus-visible:outline-accent"
          />
        </form>
      </ModalDialog>
    </div>
  );
}
