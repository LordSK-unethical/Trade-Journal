const { app, BrowserWindow, Menu, shell, ipcMain } = require("electron");
const path = require("node:path");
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

  win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 960,
    minHeight: 640,
    show: false,
    resizable: true,
    // macOS-style chrome: frameless + transparent so the rounded corners show.
    // `thickFrame` stays true (default) on Windows: it keeps the native resize
    // border, drop shadow and snap behaviour for a frameless window.
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    roundedCorners: true, // macOS only; Windows rounding comes from the CSS surface
    hasShadow: true, // macOS only; Windows gets the DWM shadow via thickFrame
    autoHideMenuBar: true,
    title: "Trade Journal",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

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
    shell.openExternal(url);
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

app.whenReady().then(() => { createWindow().catch((e) => { console.error(e); app.quit(); }); });

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on("window-all-closed", () => {
  if (server) server.close();
  if (process.platform !== "darwin") app.quit();
});
