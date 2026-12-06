export type SttEngineMode = 'local_whisper' | 'byok_cloud';
export type LlmPostProcessMode = 'off' | 'ollama' | 'byok_llm';
export type ByokLlmProvider = 'openai' | 'groq' | 'gemini';
export type SyncMode = 'off' | 'folder' | 'webdav';

export interface SyncConfig {
  mode: SyncMode;
  folderPath: string;
  endpointUrl: string;
  syncHistory: boolean;
  passphraseStored: boolean;
  lastSyncedAt: string | null;
  deviceId: string;
}
export type LocalModelId =
  | 'whisper-tiny.en'
  | 'whisper-base.en'
  | 'whisper-small.en'
  | 'whisper-large-v3-turbo-q5_0';
export type ByokProvider = 'openai' | 'deepgram' | 'groq' | 'gemini';
export type RelayBarDockPosition =
  | 'bottom-center'
  | 'bottom-left'
  | 'bottom-right'
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'tray-hidden';

export type DictationMode = 'dictation' | 'hands_free' | 'command';
export type DictationStatus = 'completed' | 'interrupted' | 'recovered' | 'failed';
export type CleanupIntensity = 'light' | 'standard' | 'polished';

export type AppCategory = 'messaging' | 'email' | 'code' | 'document' | 'other';
export type StyleTone = 'formal' | 'casual' | 'very_casual' | 'excited' | 'technical';

export type ScreenId =
  | 'S02'
  | 'S03'
  | 'S04'
  | 'S05'
  | 'S06'
  | 'S07'
  | 'S08'
  | 'S09'
  | 'S10'
  | 'S11'
  | 'S12'
  | 'S13'
  | 'S14';

export interface AppSettings {
  activeMicId: string;
  launchAtLogin: boolean;
  micOnlyWhileHolding: boolean;
  sttEngine: SttEngineMode;
  localModelId: LocalModelId;
  byokProvider: ByokProvider | null;
  byokKeyStored: boolean;
  byokKeyLast4: string;
  llmMode: LlmPostProcessMode;
  ollamaUrl: string;
  ollamaModel: string;
  byokLlmProvider: ByokLlmProvider;
  pushToTalkKeys: string;
  handsFreeKeys: string;
  commandModeKeys: string;
  scratchpadKeys: string;
  commandModeEnabled: boolean;
  cleanupIntensity: CleanupIntensity;
  streamingInsertEnabled: boolean;
  preserveMathAndCode: boolean;
  autoLearnDictionary: boolean;
  wasapiLoopbackEnabled: boolean;
  suspendOverlayWhenIdle: boolean;
  languages: string[];
  terminalSafePaste: boolean;
  restoreClipboard: boolean;
  ideSymbolTagging: boolean;
  ideWorkspacePath: string;
  ideIndexedFiles: string[];
  ideIndexedSymbols: string[];
  relayBarDock: RelayBarDockPosition;
}

export interface DictationEntry {
  id: string;
  mode: DictationMode;
  rawTranscript: string;
  cleanedTranscript: string;
  targetAppProcess: string;
  styleApplied: string;
  engineUsed: SttEngineMode;
  language: string;
  wordCount: number;
  durationMs: number;
  status: DictationStatus;
  hasEncryptedAudio?: boolean;
  createdAt: string;
  recoveryNote?: string;
}

export interface DictionaryEntry {
  id: string;
  term: string;
  phoneticHint: string;
  source: 'manual' | 'auto_learned';
  isStarred: boolean;
  createdAt: string;
}

export interface Snippet {
  id: string;
  triggerPhrase: string;
  expansionText: string;
  createdAt: string;
  updatedAt: string;
}

export interface StyleProfile {
  id: string;
  appCategory: AppCategory;
  appProcessPattern: string;
  tone: StyleTone;
  customInstructions: string;
}

export interface ScratchpadVersion {
  id: string;
  savedAt: string;
  contentMarkdown: string;
}

export interface ScratchpadNote {
  id: string;
  title: string;
  contentMarkdown: string;
  tabOrder: number;
  updatedAt: string;
  versions: ScratchpadVersion[];
}

export interface MeetingSegment {
  id: string;
  speaker: string;
  timestamp: string;
  text: string;
}

export interface ActionItem {
  id: string;
  owner: string;
  task: string;
  done: boolean;
}

export interface MeetingNote {
  id: string;
  title: string;
  startedAt: string;
  endedAt: string | null;
  status: 'recording' | 'processing' | 'ready' | 'failed';
  transcriptSegments: MeetingSegment[];
  summaryMd: string;
  actionItems: ActionItem[];
  audioPath?: string;
}

export interface LocalRuntimeStatus {
  available: boolean;
  binaryInstalled: boolean;
  runtime: string;
  modelsDir: string;
  models: LocalModelId[];
}

export interface BootstrapPayload {
  onboardingStep: 'mic' | 'hotkey' | 'complete';
  settings: AppSettings;
  history: DictationEntry[];
  dictionary: DictionaryEntry[];
  snippets: Snippet[];
  styles: StyleProfile[];
  scratchpad: ScratchpadNote[];
  meetings: MeetingNote[];
}
