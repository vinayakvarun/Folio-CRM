'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  screen,
  shell,
} = require('electron');
const {
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  isAllowedExternalUrl,
  isSameAppNavigation,
  resolveAppTarget,
  sanitizeWindowBounds,
} = require('./helpers.cjs');

/**
 * Live Vercel Deployment URL
 * ---------------------------------------------------------------------------
 * Set APP_URL to your deployed Vercel URL (for example:
 * 'https://folio-crm.vercel.app') before running `npm run build:exe` so all
 * desktop users automatically receive UI updates without reinstalling.
 *
 * Leave empty ('') — or omit FOLIO_APP_URL — to load the bundled local
 * `dist/index.html` build directly inside the desktop window.
 */
const APP_URL =
  process.env.FOLIO_APP_URL || 'https://folio-crm-alpha.vercel.app';

const LOCAL_INDEX_PATH = path.join(__dirname, '..', 'dist', 'index.html');
const SPLASH_HTML_PATH = path.join(__dirname, 'splash.html');
const ICON_PATH = path.join(__dirname, '..', 'build', 'icon.ico');
const WINDOW_STATE_FILE = 'window-state.json';

let mainWindow = null;
let splashWindow = null;

function getWindowIconPath() {
  return fs.existsSync(ICON_PATH) ? ICON_PATH : undefined;
}

function createSplashWindow() {
  if (!fs.existsSync(SPLASH_HTML_PATH)) return null;

  const splash = new BrowserWindow({
    width: 480,
    height: 290,
    frame: false,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    center: true,
    show: false,
    skipTaskbar: true,
    backgroundColor: '#343C2C',
    icon: getWindowIconPath(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  splash.once('ready-to-show', () => {
    if (!splash.isDestroyed()) {
      splash.show();
    }
  });

  void splash.loadFile(SPLASH_HTML_PATH);
  return splash;
}

function closeSplashWindow() {
  if (splashWindow && !splashWindow.isDestroyed()) {
    splashWindow.close();
  }
  splashWindow = null;
}

function getWindowStatePath() {
  return path.join(app.getPath('userData'), WINDOW_STATE_FILE);
}

function loadWindowState() {
  try {
    const raw = fs.readFileSync(getWindowStatePath(), 'utf8');
    const parsed = JSON.parse(raw);
    return sanitizeWindowBounds(parsed, screen.getAllDisplays());
  } catch {
    return sanitizeWindowBounds(null, screen.getAllDisplays());
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
    const payload = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      isMaximized,
    };
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(getWindowStatePath(), JSON.stringify(payload, null, 2));
  } catch {
    // Ignore filesystem errors on shutdown
  }
}

function openExternalSafely(rawUrl) {
  if (!isAllowedExternalUrl(rawUrl)) return;
  void shell.openExternal(rawUrl);
}

function buildApplicationMenu() {
  const isMac = process.platform === 'darwin';

  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Print / Save as PDF',
          accelerator: 'CmdOrCtrl+P',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.print({
                silent: false,
                printBackground: true,
              });
            }
          },
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'pasteAndMatchStyle' },
        { role: 'delete' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        ...(isMac ? [{ type: 'separator' }, { role: 'front' }] : []),
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createMainWindow() {
  const initialState = loadWindowState();
  const target = resolveAppTarget(APP_URL, LOCAL_INDEX_PATH);
  const splashStartedAt = Date.now();
  splashWindow = createSplashWindow();

  const win = new BrowserWindow({
    x: initialState.x,
    y: initialState.y,
    width: initialState.width,
    height: initialState.height,
    minWidth: MIN_WINDOW_WIDTH,
    minHeight: MIN_WINDOW_HEIGHT,
    title: 'Folio — Client CRM & Knowledgebase',
    backgroundColor: '#343C2C',
    icon: getWindowIconPath(),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  let revealedMain = false;
  const revealMainWindow = () => {
    if (revealedMain || win.isDestroyed()) return;
    revealedMain = true;
    const elapsed = Date.now() - splashStartedAt;
    const minSplashDurationMs = 950;
    const remainingDelay = Math.max(0, minSplashDurationMs - elapsed);

    setTimeout(() => {
      if (!win.isDestroyed()) {
        if (initialState.isMaximized) {
          win.maximize();
        }
        win.show();
        win.focus();
      }
      closeSplashWindow();
    }, remainingDelay);
  };

  win.once('ready-to-show', revealMainWindow);
  win.webContents.once('did-finish-load', revealMainWindow);

  // Persist window geometry on move/resize (debounced) and close
  let persistTimer = null;
  const scheduleSaveBounds = () => {
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      saveWindowState(win);
    }, 300);
  };

  win.on('resize', scheduleSaveBounds);
  win.on('move', scheduleSaveBounds);
  win.on('close', () => {
    if (persistTimer) clearTimeout(persistTimer);
    saveWindowState(win);
  });

  // Open target="_blank" and window.open() URLs in the user's default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafely(url);
    return { action: 'deny' };
  });

  // Prevent in-window navigation to external sites; launch default browser instead
  win.webContents.on('will-navigate', (event, url) => {
    const activeAppUrl = target.mode === 'remote' ? target.url : '';
    if (!isSameAppNavigation(url, activeAppUrl)) {
      event.preventDefault();
      openExternalSafely(url);
    }
  });

  // Native right-click Cut/Copy/Paste context menu for inputs and document editor
  win.webContents.on('context-menu', (_event, params) => {
    const items = [];
    if (params.isEditable) {
      items.push(
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { type: 'separator' },
        { role: 'selectAll' },
      );
    } else if (params.selectionText && params.selectionText.trim().length > 0) {
      items.push({ role: 'copy' });
    }

    if (items.length > 0) {
      Menu.buildFromTemplate(items).popup({ window: win });
    }
  });

  // Load live Vercel URL if configured, with automatic fallback to local dist/index.html
  if (target.mode === 'remote') {
    let fellBackToLocal = false;

    win.webContents.on(
      'did-fail-load',
      (_event, errorCode, _errorDesc, _validatedURL, isMainFrame) => {
        if (!isMainFrame || errorCode === -3 || fellBackToLocal) return;
        if (fs.existsSync(LOCAL_INDEX_PATH)) {
          fellBackToLocal = true;
          void win.loadFile(LOCAL_INDEX_PATH);
        }
      },
    );

    void win.loadURL(target.url);
  } else {
    void win.loadFile(target.filePath);
  }

  mainWindow = win;
}

// Handle print requests triggered from DocumentEditor -> Export -> Print / Save as PDF
ipcMain.on('folio:print', (event) => {
  event.sender.print({
    silent: false,
    printBackground: true,
  });
});

// Single-instance lock so clicking the desktop shortcut focuses the existing window
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    buildApplicationMenu();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
