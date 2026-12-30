const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cebirciHost', {
  platform: process.platform,
  isWindowsStore: Boolean(process.windowsStore) || (process.platform === 'win32' && /[\\/]windowsapps[\\/]/i.test(process.execPath || '')),
  loadGlobalSettings: () => {
    try {
      return ipcRenderer.sendSync('cebirci:load-global-settings');
    } catch (_) {
      return null;
    }
  },
  saveGlobalSettings: (data) => {
    try {
      return ipcRenderer.sendSync('cebirci:save-global-settings', data);
    } catch (_) {
      return false;
    }
  },
  saveBackupFile: (defaultName, content) =>
    ipcRenderer.invoke('cebirci:save-backup-file', { defaultName, content }),
  openExternal: (url) =>
    ipcRenderer.invoke('cebirci:open-external', url),
  fetchJson: (url) =>
    ipcRenderer.invoke('cebirci:fetch-json', url),
  printCurrentWindow: (options) =>
    ipcRenderer.invoke('cebirci:print-current-window', options),
  wipeGlobalSettings: () =>
    ipcRenderer.invoke('cebirci:wipe-global-settings')
});
