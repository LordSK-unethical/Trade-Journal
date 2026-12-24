const { app, BrowserWindow, Menu, shell, ipcMain, screen, nativeTheme } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { startServer } = require("./server.cjs");

// The desktop app connects to the AWS backend automatically.
// Override with TJ_API_URL for local development.
const API_ORIGIN = process.env.TJ_API_URL || "http://13.50.99.13";
const DIST_DIR = path.join(__dirname, "..", "dist");

let server = null;
let win = null;

// Stable port: the login cookie is stored per origin, so the app reopens
// already signed in (straight to the dashboard) when the port stays the same.
const APP_PORT = Number(process.env.TJ_PORT) || 45123;
const STATE_FILE = path.join(app.getPath("userData"), "window-state.json");

function isMicaSupported() {
  if (process.platform !== "win32") return false;
  const release = require("node:os").release(); // e.g. 10.0.22621
  const build = parseInt(release.split(".").pop(), 10);
  return Number.isFinite(build) && build >= 22621;
}

function loadWindowState() {
  try {
    const raw = fs.readFileSync(STATE_FILE, "utf8");
    const state = JSON.parse(raw);
    if (state && typeof state.width === "number" && typeof state.height === "number") {
      // clamp to a visible display
      const displays = screen.getAllDisplays();
      const onScreen = displays.some((d) => {
        const a = d.workArea;
        return state.x >= a.x && state.y >= a.y && state.x + state.width <= a.x + a.width && state.y + state.height <= a.y + a.height;
      });
      if (!onScreen) { delete state.x; delete state.y; }
      return state;
    }
  } catch {}
  return null;
}

function saveWindowState(w) {
  if (!w || w.isDestroyed()) return;
  try {
    const bounds = w.getBounds();
    fs.writeFileSync(STATE_FILE, JSON.stringify(bounds));
  } catch {}
}

async function createWindow() {
  if (server) {
    try { server.close(); } catch {}
    server = null;
  }
  let port;
  try {
    server = await startServer({ distDir: DIST_DIR, apiOrigin: API_ORIGIN, port: APP_PORT });
    port = server.address().port;
  } catch (err) {
    console.error("Failed to start local server:", err);
    app.quit();
    return;
  }

  const isWin = process.platform === "win32";
  const isMac = process.platform === "darwin";
  const mica = isWin && isMicaSupported();
  const saved = loadWindowState();

  const windowOptions = {
    width: saved?.width || 1440,
    height: saved?.height || 920,
    x: saved?.x,
    y: saved?.y,
    minWidth: 960,
    minHeight: 640,
    show: false,
    resizable: true,
    autoHideMenuBar: true,
    title: "Trade Journal",
    roundedCorners: true,
    hasShadow: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  };

  if (isWin) {
    windowOptions.titleBarStyle = "hidden";
    windowOptions.titleBarOverlay = {
      color: "#00000000",
      symbolColor: "#ffffff",
      height: 44,
    };
    if (mica) {
      windowOptions.backgroundMaterial = "mica";
      windowOptions.transparent = true;
      windowOptions.backgroundColor = "#00000000";
    } else {
      windowOptions.backgroundColor = "#0F172A";
    }
  } else if (isMac) {
    windowOptions.titleBarStyle = "hidden";
    windowOptions.backgroundColor = "#0F172A";
  } else {
    windowOptions.frame = false;
    windowOptions.transparent = false;
    windowOptions.backgroundColor = "#0F172A";
  }

  win = new BrowserWindow(windowOptions);

  if (isMac) {
    try { win.setWindowButtonVisibility(false); } catch {}
  }
  if (isWin && !mica) {
    // native rounded corners on Windows 11
  }

  // persist bounds
  win.on("close", () => saveWindowState(win));


  // Avoid a white flash: show only once the UI is painted.
  const showTimeout = setTimeout(() => { if (win && !win.isVisible()) win.show(); }, 5000);
  win.once("ready-to-show", () => { clearTimeout(showTimeout); if (win) win.show(); });

  // Keep the renderer in sync with the window state (square corners when maximized).
  const syncMaximized = (maximized) => {
    if (!win) return;
    win.webContents.send("win:state", maximized);
    win.webContents.executeJavaScript(`document.documentElement.classList.toggle("electron-max", ${maximized});`).catch(() => {});
  };
  win.on("maximize", () => syncMaximized(true));
  win.on("unmaximize", () => syncMaximized(false));
  win.webContents.on("did-finish-load", () => { if (win) syncMaximized(win.isMaximized()); });

  win.loadURL(`http://127.0.0.1:${port}/`);

  // External links open in the default browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const u = new URL(url);
      if (u.protocol === "http:" || u.protocol === "https:") shell.openExternal(url);
    } catch {}
    return { action: "deny" };
  });

  Menu.setApplicationMenu(null);
}

ipcMain.on("win:minimize", (e) => BrowserWindow.fromWebContents(e.sender)?.minimize());
ipcMain.on("win:maximize", (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w) return;
  if (w.isMaximized()) w.unmaximize();
  else w.maximize();
});
ipcMain.on("win:close", (e) => BrowserWindow.fromWebContents(e.sender)?.close());

ipcMain.handle("win:set-title-bar-overlay", (e, opts) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w && process.platform === "win32") {
    try { w.setTitleBarOverlay(opts || {}); } catch {}
  }
});

app.whenReady().then(() => { createWindow().catch((e) => { console.error(e); app.quit(); }); });

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow().catch((e) => { console.error(e); });
});

app.on("window-all-closed", () => {
  if (server) server.close();
  if (process.platform !== "darwin") app.quit();
});
