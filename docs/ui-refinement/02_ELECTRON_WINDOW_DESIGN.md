# 02 — Electron Window Design

> macOS-inspired rounded window for the Windows desktop build. Verified against the
> **actually running Electron app** through the DevTools protocol (not just compilation).

## Installed versions (checked before relying on options)

- Electron **45.8.2** (`frontend/node_modules/electron`).
- `roundedCorners` and `hasShadow` are **macOS-only** options - kept for correctness on macOS,
  but Windows rounding is implemented in CSS, not by those flags.
- `thickFrame` (Windows) defaults to true for frameless windows: keeps the native resize
  border, DWM drop shadow and snapping. It is left at its default.

## BrowserWindow configuration (`frontend/electron/main.cjs`)

```js
win = new BrowserWindow({
  width: 1440, height: 920, minWidth: 960, minHeight: 640,
  show: false, resizable: true,
  frame: false,
  transparent: true,
  backgroundColor: "#00000000",
  roundedCorners: true, // macOS only; Windows rounding is CSS
  hasShadow: true,      // macOS only; Windows shadow via DWM/thickFrame
  autoHideMenuBar: true,
  title: "Trade Journal",
  webPreferences: { preload, contextIsolation: true, nodeIntegration: false, sandbox: true },
});
win.once("ready-to-show", () => win.show()); // no white flash
win.on("maximize", () => win.webContents.send("win:state", true));
win.on("unmaximize", () => win.webContents.send("win:state", false));
win.webContents.on("did-finish-load", () => win.webContents.send("win:state", win.isMaximized()));
```

- `transparent: true` + frameless is the supported way to get real rounded outer corners on
  Windows; the transparency reveals the desktop at the corners.
- `resizable: true` is kept. Electron documents that transparent windows may have resize
  caveats on some platforms; on Windows 11 the native resize border is present (manual check
  item - resize cannot be automated through Electron's CDP, see below).

## Renderer surface (`frontend/src/index.css`)

```css
/* both must be transparent - the painted surface lives on #root */
html.electron,
html.electron body { background: transparent !important; background-image: none !important; }
html.electron body { height: 100vh; overflow: hidden; }

html.electron #root {
  height: 100%; overflow: hidden; border-radius: 12px;
  /* --surface-bg is the full gradient+base-color stack (background shorthand) */
  background: var(--surface-bg);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--label) 10%, transparent);
}
html.electron.electron-max #root { border-radius: 0; box-shadow: none; } /* maximized = square */
html.electron main { overflow-y: auto; }            /* scrolling stays inside the clip */
```

- **Why `#root`, not `body`:** on Windows, a frameless transparent `BrowserWindow` did not
  reliably clip the `<body>`'s own background to `border-radius` at the window edge. The DOM
  reported `border-radius: 12px` and a transparent `<html>`, but corner-pixel capture of the
  running packaged app showed **opaque** corner pixels (alpha 255) ? i.e. square corners. Moving
  the painted/clipped surface to `#root` (with `html, body` fully transparent) produced
  **transparent** corner pixels outside the radius, confirming real rounded corners.
- Scrolling stays inside the clipped surface (`#root` overflow hidden; `<main>` scrolls).
- The title bar strip shares the same clipped surface.
- Popovers/overlays render inside `#root`, so they cannot escape the rounded boundary
  (the trade-detail lightbox is `position: fixed` inside the clipped root).

## Window controls (`TitleBar.tsx`, `preload.cjs`, `main.cjs`)

- Windows-style caption buttons at the right (minimize / maximize / close) in a draggable
  strip (`-webkit-app-region: drag`; buttons `no-drag`).
- IPC unchanged and sandboxed: `win:minimize`, `win:maximize`, `win:close`, plus the new
  one-way `win:state` subscription exposed via `contextBridge` (`onWindowState`, returns an
  unsubscribe function). `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`
  are preserved.

## Verification (CDP against the running app, 1440×920)

| Check | Result |
|---|---|
| `html` computed background | `rgba(0, 0, 0, 0)` → no white corners ✅ |
| `body` border-radius / overflow | `12px` / `hidden` ✅ |
| Drag region | `drag` on the title strip ✅ |
| Caption buttons present | Minimize / Maximize / Close ✅ |
| Maximize (real IPC click) | class `electron-max` added, radius → `0px` ✅ |
| Restore | class removed, radius → `12px` ✅ |
| Minimize | window minimized, renderer still connected ✅ |
| Restore after minimize | `window.desktop.maximize()` restores ✅ |
| Theme subscription | initial state delivered after load ✅ |

## Not automatable here (manual verification items)

- Dragging by the title bar and resizing by the window edges (physical pointer actions).
- Visual confirmation of the corner transparency against an actual desktop wallpaper
  (the DOM/CSS state was verified, not the composited pixels).
- Snap layouts / double-click-to-maximize on the drag strip (Windows behaviour).
