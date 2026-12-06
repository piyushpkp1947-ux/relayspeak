import { useState } from 'react';
import { CheckCircle2, Mic, ShieldCheck } from 'lucide-react';
import { AVAILABLE_MICROPHONES } from '../services/seedData';
import { useAppState } from '../hooks/useAppState';
import { DictationSandbox } from '../components/DictationSandbox';
import { AudioLevelMeter, type AudioLevelState } from '../components/ui/AudioLevelMeter';
import { Button } from '../components/ui/Button';
import { KeycapShortcutRecorder } from '../components/ui/KeycapShortcutRecorder';
import { StatusBanner } from '../components/ui/StatusBanner';

export interface OnboardingFlowProps {
  forcedStep?: 'mic' | 'hotkey';
}

export function OnboardingFlow({ forcedStep }: OnboardingFlowProps) {
  const {
    data,
    setOnboardingStep,
    updateSettings,
  } = useAppState();

  const [micPermission, setMicPermission] = useState<'granted' | 'denied'>('granted');
  const [micLevel, setMicLevel] = useState(58);
  const [micState, setMicState] = useState<AudioLevelState>('normal');
  const [hotkeyTested, setHotkeyTested] = useState(false);

  if (!data) return null;

  const step = forcedStep ?? (data.onboardingStep === 'complete' ? 'mic' : data.onboardingStep);

  const runLiveMicTest = async () => {
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        setMicPermission('granted');
        setMicLevel(72);
        setMicState('normal');
        return;
      } catch {
        setMicPermission('denied');
        setMicLevel(0);
        setMicState('mic-muted');
        return;
      }
    }
    setMicPermission('granted');
    setMicLevel(68);
    setMicState('normal');
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-surface px-4 py-8">
      <div className="w-full max-w-[560px] space-y-6 rounded-lg border border-border bg-bg p-6 shadow-pop">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent text-on-accent">
              <Mic className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-base font-semibold text-text">RelaySpeak Setup</h1>
              <p className="text-xs text-muted">
                Step {step === 'mic' ? '1' : '2'} of 2
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted">
            <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
            <span>100% local · Zero login required</span>
          </div>
        </div>

        {/* S02: Microphone Setup */}
        {step === 'mic' && (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-text">Check your microphone</h2>
              <p className="text-sm text-muted">
                Pick an input device and confirm Windows allows microphone access.
              </p>
            </div>

            {micPermission === 'denied' && (
              <StatusBanner
                variant="error"
                title="Windows microphone access blocked"
                message="Open Windows Settings -> Privacy & Security -> Microphone and allow desktop apps."
                action={
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setMicPermission('granted');
                      setMicLevel(64);
                      setMicState('normal');
                    }}
                  >
                    Retry check
                  </Button>
                }
              />
            )}

            <div className="space-y-1.5">
              <label htmlFor="onboarding-mic" className="text-sm font-medium text-text">
                Input device
              </label>
              <select
                id="onboarding-mic"
                value={data.settings.activeMicId}
                onChange={(e) => void updateSettings({ activeMicId: e.target.value })}
                className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
              >
                {AVAILABLE_MICROPHONES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <AudioLevelMeter level={micLevel} state={micState} />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => void runLiveMicTest()}>
                  Test microphone
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setMicPermission('denied');
                    setMicState('mic-muted');
                    setMicLevel(0);
                  }}
                >
                  Simulate denied state
                </Button>
              </div>
              <Button
                variant="primary"
                disabled={micPermission === 'denied'}
                onClick={() => void setOnboardingStep('hotkey')}
              >
                Continue to Hotkey
              </Button>
            </div>
          </div>
        )}

        {/* S03: Hotkey & Try Dictation */}
        {step === 'hotkey' && (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-text">Try your Windows hotkey</h2>
              <p className="text-sm text-muted">
                Hold {data.settings.pushToTalkKeys} to dictate, or use {data.settings.handsFreeKeys} for hands-free mode.
              </p>
            </div>

            <KeycapShortcutRecorder
              label="Push-to-Talk shortcut"
              value={data.settings.pushToTalkKeys}
              onChange={(combo) => void updateSettings({ pushToTalkKeys: combo })}
            />

            <DictationSandbox
              compact
              onDictated={() => setHotkeyTested(true)}
            />

            {hotkeyTested && (
              <div className="flex items-center gap-2 text-xs font-medium text-success">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Test dictation inserted cleanly.</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <Button variant="ghost" size="sm" onClick={() => void setOnboardingStep('mic')}>
                Back
              </Button>
              <Button variant="primary" onClick={() => void setOnboardingStep('complete')}>
                Finish setup
              </Button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
