const APP_SLUG = 'cebirci-kelebek';
const APP_NAME = 'Cebirci Kelebek';
const { app, BrowserWindow, Menu, screen, shell, session, ipcMain, protocol, dialog, net } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { exec } = require('child_process');

// Özel app:// protokolünü app.whenReady() öncesinde kaydet (WASM + fetch için zorunlu)
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
]);

// Pardus / Linux akıllı tahta donanım hızlandırma ve dokunmatik iyileştirmeleri
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('touch-events', 'enabled');
app.commandLine.appendSwitch('disable-touch-adjustment');

function ensureWritableDir(dirPath) {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    const probe = path.join(dirPath, `.write_probe_${process.pid}`);
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    return true;
  } catch (_) {
    return false;
  }
}

const appDataDir = app.getPath('appData');
let customUserData = path.join(appDataDir, 'cebirci_kelebek');
const legacyUserData = path.join(appDataDir, 'cebirci_ogretmen');
if (!fs.existsSync(customUserData) && fs.existsSync(legacyUserData)) {
  try {
    fs.cpSync(legacyUserData, customUserData, { recursive: true });
  } catch (_) {}
}
if (!ensureWritableDir(customUserData)) {
  const fallbackDir = path.join(os.homedir(), '.cebirci_kelebek');
  const legacyFallbackDir = path.join(os.homedir(), '.cebirci_ogretmen');
  if (!fs.existsSync(fallbackDir) && fs.existsSync(legacyFallbackDir)) {
    try {
      fs.cpSync(legacyFallbackDir, fallbackDir, { recursive: true });
    } catch (_) {}
  }
  if (ensureWritableDir(fallbackDir)) {
    customUserData = fallbackDir;
  }
}
app.setPath('userData', customUserData);

let mainWindow = null;
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
  });
}

const globalSettingsFile = path.join(customUserData, 'cebirci-global-settings.json');
const globalSettingsBackupFile = path.join(customUserData, 'cebirci-global-settings.json.bak');

function readGlobalSettingsFromDisk() {
  for (const candidate of [globalSettingsFile, globalSettingsBackupFile]) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const raw = fs.readFileSync(candidate, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch (err) {
      console.warn('Ayar dosyası okunamadı:', candidate, err);
    }
  }
  return null;
}

function writeGlobalSettingsToDisk(data) {
  if (!data || typeof data !== 'object') return false;
  const tmpFile = `${globalSettingsFile}.tmp.${process.pid}`;
  try {
    fs.mkdirSync(customUserData, { recursive: true });
    const payload = JSON.stringify(data);
    const fd = fs.openSync(tmpFile, 'w', 0o600);
    try {
      fs.writeFileSync(fd, payload, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmpFile, globalSettingsFile);
    try { fs.copyFileSync(globalSettingsFile, globalSettingsBackupFile); } catch (_) {}
    return true;
  } catch (err) {
    try { if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile); } catch (_) {}
    console.error('Ayar dosyası yazılamadı:', err);
    return false;
  }
}

ipcMain.on('cebirci:load-global-settings', (event) => {
  event.returnValue = readGlobalSettingsFromDisk();
});

ipcMain.on('cebirci:save-global-settings', (event, data) => {
  event.returnValue = writeGlobalSettingsToDisk(data);
});

ipcMain.handle('cebirci:wipe-global-settings', async () => {
  try {
    for (const f of [globalSettingsFile, globalSettingsBackupFile]) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch (_) {}
    }
    try {
      await session.defaultSession.clearStorageData({
        storages: ['localstorage', 'indexdb', 'websql', 'cookies', 'cachestorage']
      });
    } catch (_) {}
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('cebirci:save-backup-file', async (event, { defaultName, content }) => {
  try {
    const win = BrowserWindow.fromWebContents(event.sender);
    const downloadsDir = app.getPath('downloads');
    const safeName = String(defaultName || 'Cebirci_Kelebek_Yedek.json').replace(/[\\/:*?"<>|]/g, '_');
    const result = await dialog.showSaveDialog(win, {
      title: 'Yedek Dosyasını Kaydet',
      defaultPath: path.join(downloadsDir, safeName),
      filters: [{ name: 'JSON Yedek Dosyası', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePath) {
      return { ok: false, canceled: true };
    }
    const tmpPath = `${result.filePath}.tmp.${process.pid}`;
    fs.writeFileSync(tmpPath, String(content || ''), 'utf8');
    fs.renameSync(tmpPath, result.filePath);
    return { ok: true, filePath: result.filePath };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('cebirci:open-external', async (_event, url) => {
  try {
    const target = new URL(String(url || ''));
    if (target.protocol !== 'https:' && target.protocol !== 'http:') return false;
    await shell.openExternal(target.href);
    return true;
  } catch (_) {
    return false;
  }
});

function sanitizeFileName(name, fallback) {
  const cleaned = String(name || '')
    .replace(/:/g, '-')
    .replace(/[\\/*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

ipcMain.handle('cebirci:print-current-window', async (event, options) => {
  const targetWin = BrowserWindow.fromWebContents(event.sender);
  if (!targetWin || targetWin.isDestroyed()) {
    return { ok: false, error: 'Pencere bulunamadı.' };
  }
  const rawTitle = (options && options.title) || targetWin.webContents.getTitle() || 'Cebirci_Kelebek_Rapor';
  const safeTitle = sanitizeFileName(rawTitle, 'Cebirci_Kelebek_Rapor');

  async function saveAsPdfFlow() {
    const downloadsDir = app.getPath('downloads');
    const defaultPath = path.join(downloadsDir, `${safeTitle}.pdf`);
    const saveRes = await dialog.showSaveDialog(targetWin, {
      title: 'PDF Olarak Kaydet',
      defaultPath,
      filters: [{ name: 'PDF Belgesi', extensions: ['pdf'] }]
    });
    if (saveRes.canceled || !saveRes.filePath) {
      return { ok: false, canceled: true };
    }
    const pdfData = await targetWin.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true
    });
    const tmpPath = `${saveRes.filePath}.tmp.${process.pid}`;
    fs.writeFileSync(tmpPath, pdfData);
    fs.renameSync(tmpPath, saveRes.filePath);
    return { ok: true, mode: 'pdf', filePath: saveRes.filePath };
  }

  try {
    let printers = [];
    try {
      if (typeof targetWin.webContents.getPrintersAsync === 'function') {
        printers = await targetWin.webContents.getPrintersAsync();
      }
    } catch (_) {
      printers = [];
    }

    const detailText = printers.length > 0
      ? 'PDF olarak İndirilenler klasörüne kaydedebilir veya yazıcıya gönderebilirsiniz.'
      : 'Sistemde kurulu yazıcı bulunamadı. Belgeyi "PDF Olarak Kaydet" ile doğrudan PDF olarak kaydedebilirsiniz.';

    const choice = await dialog.showMessageBox(targetWin, {
      type: 'question',
      title: 'Yazdır / PDF Kaydet',
      message: safeTitle,
      detail: detailText,
      buttons: ['PDF Olarak Kaydet', 'Yazıcıdan Yazdır', 'İptal'],
      defaultId: 0,
      cancelId: 2
    });

    if (choice.response === 0) {
      return await saveAsPdfFlow();
    }

    if (choice.response === 1) {
      const printRes = await new Promise((resolve) => {
        targetWin.webContents.print({ silent: false, printBackground: true }, (success, failureReason) => {
          resolve({ ok: Boolean(success), mode: 'print', error: failureReason || null });
        });
      });

      if (!printRes.ok && printRes.error !== 'cancelled') {
        const fallback = await dialog.showMessageBox(targetWin, {
          type: 'warning',
          title: 'Yazıcı Penceresi Açılamadı',
          message: 'Sistemde kullanılabilir bir yazıcı bulunamadı veya yazdırma servisi (CUPS) kapalı.',
          detail: 'Belgeyi doğrudan PDF olarak kaydetmek ister misiniz?',
          buttons: ['PDF Olarak Kaydet', 'İptal'],
          defaultId: 0,
          cancelId: 1
        });
        if (fallback.response === 0) {
          return await saveAsPdfFlow();
        }
      }
      return printRes;
    }

    return { ok: false, canceled: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

const ALLOWED_UPDATE_HOSTS = new Set([
  'raw.githubusercontent.com',
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com'
]);

ipcMain.handle('cebirci:fetch-json', async (_event, url) => {
  try {
    const target = new URL(String(url || ''));
    if (target.protocol !== 'https:' || !ALLOWED_UPDATE_HOSTS.has(target.hostname)) {
      return null;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await net.fetch(target.href, { signal: controller.signal, cache: 'no-store' });
      if (!res.ok) return null;
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  } catch (_) {
    return null;
  }
});

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function registerAppProtocol() {
  const rootDir = path.resolve(__dirname);
  protocol.handle('app', (request) => {
    try {
      const reqUrl = new URL(request.url);
      let relPath = decodeURIComponent(reqUrl.pathname || '/');
      if (relPath === '/' || !relPath) relPath = '/index.html';
      const normalized = path.normalize(relPath).replace(/^([/\\])+/, '');
      const fullPath = path.resolve(rootDir, normalized);
      if (!fullPath.startsWith(rootDir + path.sep) && fullPath !== rootDir) {
        return new Response('Forbidden', { status: 403 });
      }
      if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        return new Response('Not Found', { status: 404 });
      }
      const ext = path.extname(fullPath).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      const data = fs.readFileSync(fullPath);
      return new Response(data, {
        status: 200,
        headers: { 'Content-Type': mime }
      });
    } catch (err) {
      return new Response('Internal Error', { status: 500 });
    }
  });
}

function setupLinuxIntegration() {
  if (process.platform !== 'linux') return;
  try {
    const homeDir = os.homedir();
    let iconSource = path.join(__dirname, '../resources_extra/cebirci-kelebek.png');
    if (!fs.existsSync(iconSource)) {
      iconSource = path.join(process.resourcesPath, 'resources_extra', 'cebirci-kelebek.png');
    }
    const iconDir = path.join(homeDir, '.local/share/icons/hicolor/512x512/apps');
    const desktopDir = path.join(homeDir, '.local/share/applications');
    const iconDest = path.join(iconDir, `${APP_SLUG}.png`);
    const desktopDest = path.join(desktopDir, `${APP_SLUG}.desktop`);

    if (!fs.existsSync(iconDir)) fs.mkdirSync(iconDir, { recursive: true });
    if (!fs.existsSync(desktopDir)) fs.mkdirSync(desktopDir, { recursive: true });

    if (fs.existsSync(iconSource)) {
      try {
        const srcSize = fs.statSync(iconSource).size;
        const dstSize = fs.existsSync(iconDest) ? fs.statSync(iconDest).size : -1;
        if (srcSize !== dstSize) {
          fs.copyFileSync(iconSource, iconDest);
          exec(`gtk-update-icon-cache -f -t "${path.join(homeDir, '.local/share/icons/hicolor')}"`, () => {});
        }
      } catch (_) {}
    }

    if (process.env.APPIMAGE) {
      const desktopContent = `[Desktop Entry]
Name=${APP_NAME}
Exec="${process.env.APPIMAGE}" %U
Icon=${APP_SLUG}
Type=Application
Categories=Education;
Terminal=false
StartupWMClass=${APP_SLUG}
Comment=Ortak Sınav Salon ve Kelebek Dağıtım Sistemi`;
      try {
        const existingDesktop = fs.existsSync(desktopDest) ? fs.readFileSync(desktopDest, 'utf8') : '';
        if (existingDesktop !== desktopContent) {
          fs.writeFileSync(desktopDest, desktopContent);
          fs.chmodSync(desktopDest, '755');
          exec(`update-desktop-database "${desktopDir}"`, () => {});
          exec(`gio set "${process.env.APPIMAGE}" metadata::custom-icon "file://${iconDest}"`, () => {});
        }
      } catch (_) {}
    }
  } catch (err) {
    console.error('Linux entegrasyon hatası:', err);
  }
}

const installedIcon = path.join(process.resourcesPath || '', 'resources_extra', 'cebirci-kelebek.png');
const runtimeIcon = fs.existsSync(installedIcon) ? installedIcon : path.join(__dirname, 'cebirci-kelebek.png');

app.on('browser-window-created', (_event, window) => {
  window.setMenuBarVisibility(false);
  try { window.setIcon(runtimeIcon); } catch (_) {}

  window.webContents.on('context-menu', (_e, params) => {
    const editFlags = params.editFlags || {};
    const template = [];

    if (params.isEditable) {
      template.push(
        { label: 'Geri Al', role: 'undo', enabled: Boolean(editFlags.canUndo) },
        { label: 'Yinele', role: 'redo', enabled: Boolean(editFlags.canRedo) },
        { type: 'separator' },
        { label: 'Kes', role: 'cut', enabled: Boolean(editFlags.canCut) },
        { label: 'Kopyala', role: 'copy', enabled: Boolean(editFlags.canCopy) },
        { label: 'Yapıştır', role: 'paste', enabled: Boolean(editFlags.canPaste) },
        { type: 'separator' },
        { label: 'Tümünü Seç', role: 'selectAll', enabled: Boolean(editFlags.canSelectAll) }
      );
    } else if (params.selectionText && params.selectionText.trim()) {
      template.push(
        { label: 'Kopyala', role: 'copy', enabled: Boolean(editFlags.canCopy) }
      );
    }

    if (template.length > 0) {
      Menu.buildFromTemplate(template).popup({ window });
    }
  });
});

function createWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const win = new BrowserWindow({
    width,
    height,
    icon: runtimeIcon,
    autoHideMenuBar: true,
    backgroundColor: '#0b1120',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
      devTools: false
    }
  });
  mainWindow = win;
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  function openExternalSafe(url) {
    try {
      const target = new URL(url);
      if (target.protocol !== 'https:' && target.protocol !== 'http:') return false;
      shell.openExternal(target.href).catch(() => {});
      return true;
    } catch (_) {
      return false;
    }
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      openExternalSafe(url);
      return { action: 'deny' };
    }
    if (!url || url === 'about:blank' || url.startsWith('app://cebirci/')) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          autoHideMenuBar: true,
          width: Math.min(1080, width),
          height: Math.min(860, height),
          icon: runtimeIcon,
          backgroundColor: '#ffffff',
          webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            webSecurity: true,
            spellcheck: false,
            devTools: false
          }
        }
      };
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (targetUrl.startsWith('app://cebirci/')) return;
    event.preventDefault();
    if (targetUrl.startsWith('https://') || targetUrl.startsWith('http://')) {
      openExternalSafe(targetUrl);
    }
  });

  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });

  win.on('close', (event) => {
    if (win.__cebirciClosing) return;
    event.preventDefault();
    win.__cebirciClosing = true;
    try { session.defaultSession.flushStorageData(); } catch (_) {}
    setTimeout(() => {
      if (!win.isDestroyed()) win.destroy();
    }, 80);
  });

  win.loadURL('app://cebirci/index.html');
}

for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
  process.on(sig, () => {
    try { session.defaultSession.flushStorageData(); } catch (_) {}
    app.quit();
  });
}

app.on('before-quit', () => {
  try { session.defaultSession.flushStorageData(); } catch (_) {}
});

app.on('window-all-closed', () => {
  try { session.defaultSession.flushStorageData(); } catch (_) {}
  if (process.platform !== 'darwin') app.quit();
});

if (gotTheLock) {
  app.whenReady().then(() => {
    registerAppProtocol();
    createWindow();
    setTimeout(setupLinuxIntegration, 1500);
  });
}
