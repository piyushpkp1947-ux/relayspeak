import { Copy, Flame, Mic, Shield, Sparkles } from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { DictationSandbox } from '../components/DictationSandbox';
import { Button } from '../components/ui/Button';
import { DataCard } from '../components/ui/DataCard';

export function HomePage() {
  const { data, setRoute, showToast } = useAppState();
  if (!data) return null;

  const completed = data.history.filter((h) => h.status === 'completed' || h.status === 'recovered');
  const totalWords = completed.reduce((acc, h) => acc + h.wordCount, 0);
  const totalMinutes = completed.reduce((acc, h) => acc + h.durationMs / 60_000, 0);
  const avgWpm = totalMinutes > 0 ? Math.round(totalWords / totalMinutes) : 142;
  const savedMinutes = Math.max(1, Math.round(totalWords / 40 - totalMinutes));

  const sttPart =
    data.settings.sttEngine === 'byok_cloud'
      ? `BYOK (${(data.settings.byokProvider || 'api').toUpperCase()})`
      : `Local (${data.settings.localModelId})`;
  const llmPart =
    data.settings.llmMode === 'ollama'
      ? ` + Ollama (${data.settings.ollamaModel || 'llama3.2:3b'})`
      : data.settings.llmMode === 'byok_llm'
      ? ` + BYOK LLM (${(data.settings.byokLlmProvider || 'openai').toUpperCase()})`
      : '';
  const engineLabel = `${sttPart}${llmPart}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text">RelaySpeak Workspace</h1>
          <p className="text-sm text-muted">
            Hold <kbd className="rounded-sm border border-border bg-surface px-1.5 py-0.5 font-mono text-xs">{data.settings.pushToTalkKeys}</kbd> anywhere on Windows to dictate. Unlimited offline &amp; BYOK.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={<Shield className="h-4 w-4 text-success" />}
          onClick={() => setRoute('settings-privacy')}
        >
          {engineLabel}
        </Button>
      </div>

      {/* Insights KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <DataCard variant="kpi" title={`${avgWpm} WPM`} subtitle="Average dictation speed">
          <p className="text-xs text-muted">~3.4x faster than average typing</p>
        </DataCard>
        <DataCard
          variant="kpi"
          title={totalWords.toLocaleString()}
          subtitle="Words dictated"
        >
          <p className="text-xs text-muted">Across {completed.length} local sessions</p>
        </DataCard>
        <DataCard variant="kpi" title={`${savedMinutes} min`} subtitle="Time saved">
          <p className="text-xs text-muted">Compared with 40 WPM typing</p>
        </DataCard>
        <DataCard
          variant="kpi"
          title="Unlimited"
          subtitle="Local SQLite storage"
          badge={<Flame className="h-4 w-4 text-warning" aria-hidden="true" />}
        >
          <p className="text-xs text-muted">Zero word caps · Zero login</p>
        </DataCard>
      </div>

      {/* Interactive Vertical-Slice Sandbox */}
      <DictationSandbox />

      {/* Recent Dictations */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-text">Recent Dictations</h2>
          <Button variant="ghost" size="sm" onClick={() => setRoute('history')}>
            View all history
          </Button>
        </div>
        {data.history.length === 0 ? (
          <DataCard headingLevel="h3" title="No dictations yet" subtitle="Hold your shortcut or try the simulator above." />
        ) : (
          <div className="space-y-3">
            {data.history.slice(0, 3).map((item) => (
              <DataCard
                key={item.id}
                headingLevel="h3"
                title={item.targetAppProcess || 'Active Window'}
                subtitle={`${new Date(item.createdAt).toLocaleString()} · ${item.wordCount} words`}
                badge={
                  <span className="inline-flex items-center gap-1 rounded-pill border border-border bg-surface px-2 py-0.5 text-xs text-muted">
                    {item.mode === 'command' ? (
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Mic className="h-3 w-3" aria-hidden="true" />
                    )}
                    {item.styleApplied}
                  </span>
                }
                actions={
                  item.cleanedTranscript ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Copy className="h-3.5 w-3.5" />}
                      onClick={() => {
                        void navigator.clipboard?.writeText(item.cleanedTranscript);
                        showToast('success', 'Copied transcript to clipboard.');
                      }}
                    >
                      Copy
                    </Button>
                  ) : undefined
                }
              >
                <p className="text-sm text-text">
                  {item.cleanedTranscript || item.recoveryNote || 'No transcript text available.'}
                </p>
              </DataCard>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
