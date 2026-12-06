import { useState } from 'react';
import { useAppState } from '../hooks/useAppState';
import { Button } from '../components/ui/Button';
import { DataCard } from '../components/ui/DataCard';
import { StatusBanner } from '../components/ui/StatusBanner';
import type { StyleProfile, StyleTone } from '../types/domain';

const TONE_OPTIONS: Array<{ value: StyleTone; label: string; hint: string }> = [
  { value: 'formal', label: 'Formal', hint: 'Full sentences, crisp punctuation' },
  { value: 'casual', label: 'Casual', hint: 'Natural flow, conversational rhythm' },
  { value: 'very_casual', label: 'Very Casual', hint: 'Drops trailing period for quick chat' },
  { value: 'excited', label: 'Excited', hint: 'Upbeat energy for shoutouts' },
  { value: 'technical', label: 'Technical', hint: 'Preserves identifiers & CLI flags' },
];

export function StylesPage() {
  const { data, updateStyle } = useAppState();
  const [drafts, setDrafts] = useState<Record<string, StyleProfile>>({});

  if (!data) return null;

  const nonEnglish = !data.settings.languages.includes('en');

  const getDraft = (orig: StyleProfile) => drafts[orig.id] ?? orig;

  const patchDraft = (orig: StyleProfile, patch: Partial<StyleProfile>) => {
    setDrafts((prev) => ({
      ...prev,
      [orig.id]: { ...getDraft(orig), ...patch },
    }));
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-text">Context Styles</h1>
        <p className="text-sm text-muted">
          Automatically adapt formatting and tone based on the active Windows application.
        </p>
      </div>

      {nonEnglish && (
        <StatusBanner
          variant="info"
          message="Tone style rules are currently optimized for English workflows; other languages keep neutral punctuation cleanup."
          compact
        />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {data.styles.map((style) => {
          const current = getDraft(style);
          const dirty = Boolean(drafts[style.id]);

          return (
            <DataCard
              key={style.id}
              variant="style-card"
              title={`${style.appCategory.charAt(0).toUpperCase() + style.appCategory.slice(1)} Apps`}
              subtitle={`Processes: ${current.appProcessPattern}`}
              actions={
                <Button
                  size="sm"
                  variant={dirty ? 'primary' : 'secondary'}
                  onClick={async () => {
                    await updateStyle(current);
                    setDrafts((prev) => {
                      const next = { ...prev };
                      delete next[style.id];
                      return next;
                    });
                  }}
                >
                  Save
                </Button>
              }
            >
              <div className="space-y-3">
                <div className="space-y-1">
                  <label
                    htmlFor={`tone-${style.id}`}
                    className="text-xs font-medium text-muted"
                  >
                    Formatting tone
                  </label>
                  <select
                    id={`tone-${style.id}`}
                    value={current.tone}
                    onChange={(e) =>
                      patchDraft(style, { tone: e.target.value as StyleTone })
                    }
                    className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    {TONE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label} — {opt.hint}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`proc-${style.id}`}
                    className="text-xs font-medium text-muted"
                  >
                    Matching Windows process names
                  </label>
                  <input
                    id={`proc-${style.id}`}
                    type="text"
                    value={current.appProcessPattern}
                    onChange={(e) =>
                      patchDraft(style, { appProcessPattern: e.target.value })
                    }
                    className="w-full rounded-md border border-border-input bg-bg px-3 py-1.5 font-mono text-xs text-text focus-visible:outline-2 focus-visible:outline-accent"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`inst-${style.id}`}
                    className="text-xs font-medium text-muted"
                  >
                    Style guidance
                  </label>
                  <textarea
                    id={`inst-${style.id}`}
                    rows={2}
                    maxLength={500}
                    value={current.customInstructions}
                    onChange={(e) =>
                      patchDraft(style, { customInstructions: e.target.value })
                    }
                    className="w-full rounded-md border border-border-input bg-bg px-3 py-1.5 text-xs text-text focus-visible:outline-2 focus-visible:outline-accent"
                  />
                </div>
              </div>
            </DataCard>
          );
        })}
      </div>
    </div>
  );
}
