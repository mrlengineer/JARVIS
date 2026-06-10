const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('jarvis', {
  minimize: () => ipcRenderer.invoke('minimize-window'),
  maximize: () => ipcRenderer.invoke('maximize-window'),
  close: () => ipcRenderer.invoke('close-window'),

  getSystemInfo: () => ipcRenderer.invoke('get-system-info'),
  executeCommand: (cmd) => ipcRenderer.invoke('execute-command', cmd),
  listProcesses: () => ipcRenderer.invoke('list-processes'),
  getFiles: (dirPath) => ipcRenderer.invoke('get-files', dirPath),
  sendToPython: (data) => ipcRenderer.invoke('send-to-python', data),

  // OpenCode AI Engine
  opencodeRun: (opts) => ipcRenderer.invoke('opencode-run', opts),
  opencodeReset: () => ipcRenderer.invoke('opencode-reset'),
  onOpenCodeStream: (callback) => {
    ipcRenderer.on('opencode-stream', (event, data) => callback(data));
  },

  // Edge-TTS
  speakText: (opts) => ipcRenderer.invoke('speak-text', opts),
  speakTextStream: (opts) => ipcRenderer.invoke('speak-text-stream', opts),
  getVoices: () => ipcRenderer.invoke('get-voices'),

  onPythonMessage: (callback) => {
    ipcRenderer.on('python-message', (event, data) => callback(data));
  },
});
