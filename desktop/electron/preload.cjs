const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopBridge', {
  bootstrapLocalState: () => ipcRenderer.invoke('state:bootstrap'),
  saveLocalState: (payload) => ipcRenderer.invoke('state:save', payload),
  registerHotkeys: (combos) => ipcRenderer.invoke('hotkey:register', combos),
  setLaunchAtLogin: (enabled) => ipcRenderer.invoke('os:set-launch-at-login', enabled),
  getLaunchAtLogin: () => ipcRenderer.invoke('os:get-launch-at-login'),
  checkMicPermission: () => ipcRenderer.invoke('audio:check-permission'),
  saveRecoveryClip: (payload) => ipcRenderer.invoke('audio:save-recovery', payload),
  listRecoveryClips: () => ipcRenderer.invoke('audio:list-recovery'),
  retryRecoveryClip: (payload) => ipcRenderer.invoke('audio:retry-recovery', payload),
  getByokStatus: (provider) => ipcRenderer.invoke('byok:get-status', provider),
  setByokKey: (payload) => ipcRenderer.invoke('byok:set-key', payload),
  clearByokKey: (provider) => ipcRenderer.invoke('byok:clear-key', provider),
  transcribeByok: (payload) => ipcRenderer.invoke('byok:transcribe', payload),
  getLocalSttStatus: () => ipcRenderer.invoke('stt:local-status'),
  downloadLocalRuntime: (modelId) => ipcRenderer.invoke('stt:download-runtime', modelId),
  transcribeWavBuffer: (payload) => ipcRenderer.invoke('stt:transcribe-wav-buffer', payload),
  checkOllamaStatus: (url) => ipcRenderer.invoke('llm:ollama-status', url),
  postProcessWithLlm: (payload) => ipcRenderer.invoke('llm:post-process', payload),
  onDownloadProgress: (listener) => {
    const wrapped = (_evt, payload) => listener(payload);
    ipcRenderer.on('stt:download-progress', wrapped);
    return () => ipcRenderer.removeListener('stt:download-progress', wrapped);
  },
  transcribeOffline: (payload) => ipcRenderer.invoke('stt:local-transcribe', payload),
  getForegroundApp: () => ipcRenderer.invoke('os:get-foreground-app'),
  captureSelection: () => ipcRenderer.invoke('os:capture-selection'),
  insertText: (payload) => ipcRenderer.invoke('os:insert-text', payload),
  detectCorrections: (payload) => ipcRenderer.invoke('os:detect-corrections', payload),
  checkClipboardCorrections: (lastText) =>
    ipcRenderer.invoke('os:check-clipboard-corrections', lastText),
  onAutoLearnedTerms: (listener) => {
    const wrapped = (_evt, terms) => listener(terms);
    ipcRenderer.on('dictionary:auto-learned', wrapped);
    return () => ipcRenderer.removeListener('dictionary:auto-learned', wrapped);
  },
  listWasapiEndpoints: () => ipcRenderer.invoke('wasapi:list-endpoints'),
  startWasapiMeeting: (payload) => ipcRenderer.invoke('wasapi:start-meeting', payload),
  finishWasapiMeeting: (payload) => ipcRenderer.invoke('wasapi:finish-meeting', payload),
  setOverlayDock: (dock) => ipcRenderer.invoke('overlay:set-dock', dock),
  setOverlayState: (payload) => ipcRenderer.invoke('overlay:set-state', payload),
  onOverlayState: (listener) => {
    const wrapped = (_evt, payload) => listener(payload);
    ipcRenderer.on('overlay:state', wrapped);
    return () => ipcRenderer.removeListener('overlay:state', wrapped);
  },
  getMemoryMetrics: () => ipcRenderer.invoke('system:memory-metrics'),
  getSyncStatus: () => ipcRenderer.invoke('sync:status'),
  configureSync: (patch) => ipcRenderer.invoke('sync:configure', patch),
  pickSyncFolder: () => ipcRenderer.invoke('sync:pick-folder'),
  syncNow: (localPayload) => ipcRenderer.invoke('sync:run-now', localPayload),
  exportTeamPack: (payload) => ipcRenderer.invoke('sync:export-team-pack', payload),
  importTeamPack: (payload) => ipcRenderer.invoke('sync:import-team-pack', payload),
  pickIdeWorkspace: () => ipcRenderer.invoke('ide:pick-workspace'),
  refreshIdeWorkspace: (folderPath) => ipcRenderer.invoke('ide:refresh-index', folderPath),
  triggerOverlayAction: (action) => ipcRenderer.invoke('overlay:action', action),
  onNativeHotkey: (listener) => {
    const wrapped = (_evt, payload) => listener(payload);
    ipcRenderer.on('hotkey:native-hook', wrapped);
    return () => ipcRenderer.removeListener('hotkey:native-hook', wrapped);
  },
  onNavigateRoute: (listener) => {
    const wrapped = (_evt, route) => listener(route);
    ipcRenderer.on('nav:route', wrapped);
    return () => ipcRenderer.removeListener('nav:route', wrapped);
  },
});
