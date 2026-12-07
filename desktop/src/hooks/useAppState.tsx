import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { LiveWavRecorder } from '../services/audioRecorder';
import { dataLayer, type DownloadProgressEvent } from '../services/dataLayer';
import type { RelayBarState } from '../components/ui/FloatingStatusBar';
import type {
  AppSettings,
  BootstrapPayload,
  ByokProvider,
  DictationMode,
  LocalModelId,
  LocalRuntimeStatus,
  StyleProfile,
  SyncConfig,
  SyncMode,
} from '../types/domain';

export type AppRoute =
  | 'home'
  | 'history'
  | 'dictionary'
  | 'snippets'
  | 'styles'
  | 'scratchpad'
  | 'notetaker'
  | 'settings-general'
  | 'settings-privacy';

interface AppContextValue {
  data: BootstrapPayload | null;
  loading: boolean;
  route: AppRoute;
  setRoute: (r: AppRoute) => void;
  relayBarState: RelayBarState;
  setRelayBarState: (s: RelayBarState) => void;
  relayBarMessage: string | undefined;
  toast: { variant: 'info' | 'success' | 'warning' | 'error'; message: string } | null;
  dismissToast: () => void;
  showToast: (variant: 'info' | 'success' | 'warning' | 'error', message: string) => void;
  setOnboardingStep: (step: BootstrapPayload['onboardingStep']) => Promise<void>;
  runDictation: (input: {
    rawText: string;
    mode: DictationMode;
    targetAppProcess: string;
    selectedText?: string;
    simulateDrop?: boolean;
  }) => Promise<string | null>;
  recoverEntry: (id: string) => Promise<void>;
  deleteHistoryEntry: (id: string) => Promise<void>;
  clearAllHistory: () => Promise<void>;
  saveByokKey: (provider: ByokProvider, apiKey: string) => Promise<void>;
  clearByokKey: () => Promise<void>;
  addDictionaryTerm: (term: string, phoneticHint?: string) => Promise<void>;
  learnTermsFromCorrection: (insertedText: string, editedText: string) => Promise<string[]>;
  toggleDictionaryStar: (id: string) => Promise<void>;
  deleteDictionaryTerm: (id: string) => Promise<void>;
  saveSnippet: (input: { id?: string; triggerPhrase: string; expansionText: string }) => Promise<void>;
  bulkImportSnippets: (rows: Array<{ triggerPhrase: string; expansionText: string }>) => Promise<{ inserted: number; skipped: number }>;
  deleteSnippet: (id: string) => Promise<void>;
  updateStyle: (profile: StyleProfile) => Promise<void>;
  createScratchpadTab: () => Promise<string>;
  saveScratchpadTab: (id: string, title: string, contentMarkdown: string, snapshot?: boolean) => Promise<void>;
  deleteScratchpadTab: (id: string) => Promise<void>;
  createMeetingRecording: (title: string, audioBytes?: Uint8Array) => Promise<void>;
  toggleMeetingActionItem: (meetingId: string, itemId: string) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  getLocalRuntimeStatus: () => Promise<LocalRuntimeStatus>;
  downloadLocalRuntime: (
    modelId: LocalModelId,
    onProgress?: (evt: DownloadProgressEvent) => void
  ) => Promise<LocalRuntimeStatus>;
  checkOllamaStatus: (url?: string) => Promise<{ running: boolean; url: string; models: string[]; error?: string }>;
  pickIdeWorkspace: () => Promise<void>;
  getSyncStatus: () => Promise<SyncConfig>;
  configureSync: (patch: { mode?: SyncMode; folderPath?: string; endpointUrl?: string; syncHistory?: boolean; passphrase?: string }) => Promise<SyncConfig>;
  pickSyncFolder: () => Promise<SyncConfig | null>;
  runSyncNow: () => Promise<SyncConfig>;
  exportTeamPack: (passphrase?: string) => Promise<{ canceled: boolean; filePath?: string; json?: string }>;
  importTeamPack: (passphrase?: string) => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [route, setRoute] = useState<AppRoute>('home');
  const [relayBarState, setRelayBarState] = useState<RelayBarState>('idle');
  const [relayBarMessage, setRelayBarMessage] = useState<string | undefined>(undefined);
  const [toast, setToast] = useState<AppContextValue['toast']>(null);
  const dataRef = useRef<BootstrapPayload | null>(null);
  dataRef.current = data;
  const recorderRef = useRef<LiveWavRecorder | null>(null);
  const liveModeRef = useRef<DictationMode>('dictation');

  const showToast = useCallback(
    (variant: 'info' | 'success' | 'warning' | 'error', message: string) => {
      setToast({ variant, message });
    },
    []
  );

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    let mounted = true;
    dataLayer.bootstrap().then((payload) => {
      if (!mounted) return;
      setData(payload);
      setLoading(false);
    });
    const bridge = (
      window as unknown as {
        desktopBridge?: {
          onNativeHotkey?: (cb: (evt: { action: string; state: string; combo: string }) => void) => () => void;
          onNavigateRoute?: (cb: (r: AppRoute) => void) => () => void;
          onAutoLearnedTerms?: (cb: (terms: string[]) => void) => () => void;
          setOverlayState?: (payload: { state: string; level?: number; message?: string }) => Promise<void>;
          transcribeWavBuffer?: (payload: {
            wavBuffer: Uint8Array;
            durationMs: number;
            sttEngine: string;
            modelId: string;
            byokProvider: string | null;
            language: string;
            isCommand: boolean;
          }) => Promise<{
            rawText: string;
            error?: string;
            targetAppProcess: string;
            isElevated: boolean;
            selectedText: string;
          }>;
          insertText?: (payload: {
            text: string;
            restoreClipboard: boolean;
            terminalSafe: boolean;
          }) => Promise<{ inserted: boolean; method: string }>;
        };
      }
    ).desktopBridge;

    const finishLiveCapture = async () => {
      const rec = recorderRef.current;
      if (!rec || !rec.isRecording()) return;
      const { wavBuffer, durationMs } = await rec.stop();
      if (durationMs < 250 || wavBuffer.length < 800) {
        setRelayBarState('idle');
        setRelayBarMessage(undefined);
        void bridge?.setOverlayState?.({ state: 'idle' });
        return;
      }

      setRelayBarState('processing');
      setRelayBarMessage('Transcribing...');
      void bridge?.setOverlayState?.({ state: 'processing', message: 'Transcribing...' });

      const cur = dataRef.current;
      if (!cur || !bridge?.transcribeWavBuffer) {
        setRelayBarState('idle');
        setRelayBarMessage(undefined);
        void bridge?.setOverlayState?.({ state: 'idle' });
        return;
      }

      const sttRes = await bridge.transcribeWavBuffer({
        wavBuffer,
        durationMs,
        sttEngine: cur.settings.sttEngine,
        modelId: cur.settings.localModelId,
        byokProvider: cur.settings.byokProvider,
        language: cur.settings.languages[0] || 'en',
        isCommand: liveModeRef.current === 'command',
      });

      if (sttRes.error) {
        setRelayBarState('error');
        setRelayBarMessage(sttRes.error);
        void bridge?.setOverlayState?.({ state: 'error', message: sttRes.error });
        showToast('error', sttRes.error);
        return;
      }

      if (!sttRes.rawText?.trim()) {
        setRelayBarState('idle');
        setRelayBarMessage(undefined);
        void bridge?.setOverlayState?.({ state: 'idle' });
        showToast('info', 'No speech detected.');
        return;
      }

      const dictRes = await dataLayer.dictate({
        rawText: sttRes.rawText,
        mode: liveModeRef.current,
        targetAppProcess: sttRes.targetAppProcess,
        selectedText: sttRes.selectedText,
        durationMs,
      });

      setData((prev) => (prev ? { ...prev, history: [dictRes.entry, ...prev.history] } : prev));
      const output = dictRes.entry.cleanedTranscript;

      if (output && bridge.insertText) {
        const ins = await bridge.insertText({
          text: output,
          restoreClipboard: cur.settings.restoreClipboard,
          terminalSafe: cur.settings.terminalSafePaste,
        });
        if (!ins.inserted) {
          showToast('warning', `Copied ${dictRes.entry.wordCount} words to clipboard (paste manually).`);
        } else {
          showToast('success', `Inserted ${dictRes.entry.wordCount} words into ${sttRes.targetAppProcess}.`);
        }
      }

      setRelayBarState('idle');
      setRelayBarMessage(undefined);
      void bridge?.setOverlayState?.({ state: 'idle' });
    };

    const unsubHotkey = bridge?.onNativeHotkey?.((evt) => {
      if (evt.state === 'cancel') {
        if (recorderRef.current?.isRecording()) {
          void recorderRef.current.stop().catch(() => undefined);
        }
        setRelayBarState('idle');
        setRelayBarMessage(undefined);
        void bridge?.setOverlayState?.({ state: 'idle' });
        return;
      }
      const isStart = evt.state === 'down' || (evt.state === 'toggle' && !recorderRef.current?.isRecording());
      const isStop = evt.state === 'up' || (evt.state === 'toggle' && Boolean(recorderRef.current?.isRecording()));

      if (isStart) {
        liveModeRef.current =
          evt.action === 'command' ? 'command' : evt.action === 'handsFree' ? 'hands_free' : 'dictation';
        const barState = evt.action === 'command' ? 'command-mode' : 'listening-waveform';
        setRelayBarState(barState);
        setRelayBarMessage(`Listening (${evt.combo})...`);
        void bridge?.setOverlayState?.({ state: barState, message: `Listening (${evt.combo})...` });
        if (!recorderRef.current) recorderRef.current = new LiveWavRecorder();
        void recorderRef.current
          .start((lvl) => {
            void bridge?.setOverlayState?.({ state: barState, level: lvl, message: `Listening (${evt.combo})...` });
          })
          .catch((err) => {
          const msg = err instanceof Error ? err.message : 'Microphone capture failed';
          setRelayBarState('error');
          setRelayBarMessage(msg);
          showToast('error', msg);
          void bridge?.setOverlayState?.({ state: 'error', message: msg });
        });
      } else if (isStop) {
        void finishLiveCapture();
      }
    });
    const unsubNav = bridge?.onNavigateRoute?.((targetRoute) => {
      setRoute(targetRoute);
    });
    const unsubAutoLearn = bridge?.onAutoLearnedTerms?.((terms) => {
      if (!terms || terms.length === 0) return;
      void (async () => {
        let updated = null;
        for (const t of terms) {
          try {
            updated = await dataLayer.addDictionaryTerm({ term: t, source: 'auto_learned' });
          } catch {
            // already exists
          }
        }
        if (updated) {
          setData((prev) => (prev ? { ...prev, dictionary: updated } : prev));
          showToast('info', `Auto-learned dictionary terms: ${terms.join(', ')}`);
        }
      })();
    });
    return () => {
      mounted = false;
      unsubHotkey?.();
      unsubNav?.();
      unsubAutoLearn?.();
    };
  }, [showToast]);

  const setOnboardingStep = useCallback(async (step: BootstrapPayload['onboardingStep']) => {
    await dataLayer.setOnboardingStep(step);
    setData((prev) => (prev ? { ...prev, onboardingStep: step } : prev));
  }, []);

  const runDictation = useCallback(
    async (input: {
      rawText: string;
      mode: DictationMode;
      targetAppProcess: string;
      selectedText?: string;
      simulateDrop?: boolean;
    }) => {
      setRelayBarState('processing');
      setRelayBarMessage('Cleaning & inserting...');
      try {
        const res = await dataLayer.dictate(input);
        setData((prev) =>
          prev
            ? {
                ...prev,
                history: [res.entry, ...prev.history],
              }
            : prev
        );
        if (res.droppedToRecovery) {
          setRelayBarState('idle');
          setRelayBarMessage(undefined);
          showToast(
            'warning',
            'Audio capture interrupted — encrypted raw clip saved locally for 1-click offline retry.'
          );
          return null;
        }
        if (input.targetAppProcess.toLowerCase().includes('admin')) {
          showToast('warning', 'Elevated window detected — text copied to clipboard for manual paste.');
        } else {
          showToast('success', `Inserted ${res.entry.wordCount} words (${res.entry.styleApplied} style).`);
        }
        setRelayBarState('idle');
        setRelayBarMessage(undefined);
        return res.entry.cleanedTranscript;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Dictation failed';
        setRelayBarState('error');
        setRelayBarMessage(msg);
        showToast('error', msg);
        return null;
      }
    },
    [showToast]
  );

  const recoverEntry = useCallback(async (id: string) => {
    const res = await dataLayer.recoverInterruptedDictation(id);
    setData((prev) =>
      prev
        ? {
            ...prev,
            history: prev.history.map((h) => (h.id === id ? { ...res.entry } : h)),
          }
        : prev
    );
    showToast('success', 'Recovered offline from encrypted audio clip into transcript history.');
  }, [showToast]);

  const deleteHistoryEntry = useCallback(async (id: string) => {
    const history = await dataLayer.deleteHistoryEntry(id);
    setData((prev) => (prev ? { ...prev, history } : prev));
  }, []);

  const clearAllHistory = useCallback(async () => {
    const history = await dataLayer.clearAllHistory();
    setData((prev) => (prev ? { ...prev, history } : prev));
    showToast('success', 'Cleared all local SQLite dictation history.');
  }, [showToast]);

  const addDictionaryTerm = useCallback(async (term: string, phoneticHint?: string) => {
    const dictionary = await dataLayer.addDictionaryTerm({ term, phoneticHint, source: 'manual' });
    setData((prev) => (prev ? { ...prev, dictionary } : prev));
    showToast('success', `Added "${term.trim()}" to dictionary.`);
  }, [showToast]);

  const learnTermsFromCorrection = useCallback(
    async (insertedText: string, editedText: string) => {
      const res = await dataLayer.learnTermsFromCorrection(insertedText, editedText);
      setData((prev) => (prev ? { ...prev, dictionary: res.dictionary } : prev));
      if (res.added.length > 0) {
        showToast('success', `Auto-learned: ${res.added.join(', ')}`);
      }
      return res.added;
    },
    [showToast]
  );

  const toggleDictionaryStar = useCallback(async (id: string) => {
    const dictionary = await dataLayer.toggleDictionaryStar(id);
    setData((prev) => (prev ? { ...prev, dictionary } : prev));
  }, []);

  const deleteDictionaryTerm = useCallback(async (id: string) => {
    const dictionary = await dataLayer.deleteDictionaryTerm(id);
    setData((prev) => (prev ? { ...prev, dictionary } : prev));
  }, []);

  const saveSnippet = useCallback(
    async (input: { id?: string; triggerPhrase: string; expansionText: string }) => {
      const snippets = await dataLayer.saveSnippet(input);
      setData((prev) => (prev ? { ...prev, snippets } : prev));
      showToast('success', `Saved snippet "${input.triggerPhrase.trim()}".`);
    },
    [showToast]
  );

  const bulkImportSnippets = useCallback(
    async (rows: Array<{ triggerPhrase: string; expansionText: string }>) => {
      const res = await dataLayer.bulkImportSnippets(rows);
      setData((prev) => (prev ? { ...prev, snippets: res.snippets } : prev));
      showToast('success', `Imported ${res.inserted} snippets (${res.skipped} skipped).`);
      return { inserted: res.inserted, skipped: res.skipped };
    },
    [showToast]
  );

  const deleteSnippet = useCallback(async (id: string) => {
    const snippets = await dataLayer.deleteSnippet(id);
    setData((prev) => (prev ? { ...prev, snippets } : prev));
  }, []);

  const updateStyle = useCallback(async (profile: StyleProfile) => {
    const styles = await dataLayer.updateStyle(profile);
    setData((prev) => (prev ? { ...prev, styles } : prev));
    showToast('success', `Saved ${profile.appCategory} style profile.`);
  }, [showToast]);

  const createScratchpadTab = useCallback(async () => {
    const res = await dataLayer.createScratchpadTab();
    setData((prev) => (prev ? { ...prev, scratchpad: res.tabs } : prev));
    return res.activeId;
  }, []);

  const saveScratchpadTab = useCallback(
    async (id: string, title: string, contentMarkdown: string, snapshot = false) => {
      const scratchpad = await dataLayer.saveScratchpadTab(id, title, contentMarkdown, snapshot);
      setData((prev) => (prev ? { ...prev, scratchpad } : prev));
      if (snapshot) showToast('success', 'Saved version snapshot.');
    },
    [showToast]
  );

  const deleteScratchpadTab = useCallback(async (id: string) => {
    const scratchpad = await dataLayer.deleteScratchpadTab(id);
    setData((prev) => (prev ? { ...prev, scratchpad } : prev));
  }, []);

  const createMeetingRecording = useCallback(async (title: string, audioBytes?: Uint8Array) => {
    const meetings = await dataLayer.createMeetingRecording(title, audioBytes);
    setData((prev) => (prev ? { ...prev, meetings } : prev));
    showToast('success', 'Meeting saved locally with summary and action items.');
  }, [showToast]);

  const toggleMeetingActionItem = useCallback(async (meetingId: string, itemId: string) => {
    const meetings = await dataLayer.toggleMeetingActionItem(meetingId, itemId);
    setData((prev) => (prev ? { ...prev, meetings } : prev));
  }, []);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const settings = await dataLayer.updateSettings(patch);
    setData((prev) => (prev ? { ...prev, settings } : prev));
  }, []);

  const saveByokKey = useCallback(async (provider: ByokProvider, apiKey: string) => {
    const settings = await dataLayer.saveByokKey(provider, apiKey);
    setData((prev) => (prev ? { ...prev, settings } : prev));
    showToast('success', `Saved ${provider.toUpperCase()} API key to local Windows Credential Store.`);
  }, [showToast]);

  const clearByokKey = useCallback(async () => {
    const settings = await dataLayer.clearByokKey();
    setData((prev) => (prev ? { ...prev, settings } : prev));
    showToast('info', 'Removed saved BYOK key and switched to Local Whisper.');
  }, [showToast]);

  const getLocalRuntimeStatus = useCallback(() => dataLayer.getLocalRuntimeStatus(), []);
  const checkOllamaStatus = useCallback((url?: string) => dataLayer.checkOllamaStatus(url), []);
  const pickIdeWorkspace = useCallback(async () => {
    const res = await dataLayer.pickIdeWorkspace();
    if (!res.canceled && res.settings) {
      setData((prev) => (prev ? { ...prev, settings: res.settings! } : prev));
      showToast(
        'success',
        `Indexed ${res.settings.ideIndexedFiles.length} files & ${res.settings.ideIndexedSymbols.length} symbols.`
      );
    }
  }, [showToast]);

  const downloadLocalRuntime = useCallback(
    (modelId: LocalModelId, onProgress?: (evt: DownloadProgressEvent) => void) =>
      dataLayer.downloadLocalRuntime(modelId, onProgress),
    []
  );

  const getSyncStatus = useCallback(() => dataLayer.getSyncStatus(), []);
  const configureSync = useCallback(
    async (patch: { mode?: SyncMode; folderPath?: string; endpointUrl?: string; syncHistory?: boolean; passphrase?: string }) => {
      const cfg = await dataLayer.configureSync(patch);
      showToast('success', 'Saved E2EE sync configuration locally.');
      return cfg;
    },
    [showToast]
  );
  const pickSyncFolder = useCallback(async () => {
    const res = await dataLayer.pickSyncFolder();
    if (!res.canceled && res.config) {
      showToast('success', `Selected sync folder: ${res.config.folderPath}`);
      return res.config;
    }
    return null;
  }, [showToast]);
  const runSyncNow = useCallback(async () => {
    const res = await dataLayer.syncNow();
    setData(res.merged);
    showToast('success', 'Encrypted E2EE sync completed cleanly.');
    return res.config;
  }, [showToast]);
  const exportTeamPack = useCallback(
    async (passphrase?: string) => {
      const res = await dataLayer.exportTeamPack(passphrase);
      if (!res.canceled) {
        showToast('success', res.filePath ? `Exported team pack to ${res.filePath}` : 'Generated team pack.');
      }
      return res;
    },
    [showToast]
  );
  const importTeamPack = useCallback(
    async (passphrase?: string) => {
      const res = await dataLayer.importTeamPack(passphrase);
      if (!res.canceled && res.merged) {
        setData(res.merged);
        showToast('success', 'Merged shared team dictionary, snippets, and styles.');
      }
    },
    [showToast]
  );

  const resetDemoData = useCallback(async () => {
    const fresh = await dataLayer.resetDemoData();
    setData(fresh);
    setRoute('home');
    showToast('info', 'Reset local SQLite demo workspace state.');
  }, [showToast]);

  return (
    <AppContext.Provider
      value={{
        data,
        loading,
        route,
        setRoute,
        relayBarState,
        setRelayBarState,
        relayBarMessage,
        toast,
        dismissToast,
        showToast,
        setOnboardingStep,
        runDictation,
        recoverEntry,
        deleteHistoryEntry,
        clearAllHistory,
        saveByokKey,
        clearByokKey,
        addDictionaryTerm,
        learnTermsFromCorrection,
        toggleDictionaryStar,
        deleteDictionaryTerm,
        saveSnippet,
        bulkImportSnippets,
        deleteSnippet,
        updateStyle,
        createScratchpadTab,
        saveScratchpadTab,
        deleteScratchpadTab,
        createMeetingRecording,
        toggleMeetingActionItem,
        updateSettings,
        getLocalRuntimeStatus,
        downloadLocalRuntime,
        checkOllamaStatus,
        pickIdeWorkspace,
        getSyncStatus,
        configureSync,
        pickSyncFolder,
        runSyncNow,
        exportTeamPack,
        importTeamPack,
        resetDemoData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppState(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppState must be used within AppProvider');
  return ctx;
}
