const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktop", {
  minimize: () => ipcRenderer.send("win:minimize"),
  maximize: () => ipcRenderer.send("win:maximize"),
  close: () => ipcRenderer.send("win:close"),
  setTitleBarOverlay: (opts) => ipcRenderer.invoke("win:set-title-bar-overlay", opts),
  // Subscribe to maximize/unmaximize state; returns an unsubscribe function.
  onWindowState: (callback) => {
    const listener = (_event, maximized) => callback(maximized);
    ipcRenderer.on("win:state", listener);
    return () => ipcRenderer.removeListener("win:state", listener);
  },
  platform: process.platform,
});
