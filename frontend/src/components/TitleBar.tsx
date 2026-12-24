import React, { useEffect, type CSSProperties } from "react";
import { Minus, Square, X, Copy } from "lucide-react";

declare global {
  interface Window {
    desktop?: {
      minimize: () => void;
      maximize: () => void;
      close: () => void;
      onWindowState?: (callback: (maximized: boolean) => void) => () => void;
      setTitleBarOverlay?: (opts: { color: string; symbolColor: string; height?: number }) => Promise<void>;
      platform: string;
    };
  }
}

const drag: CSSProperties = { WebkitAppRegion: "drag" } as CSSProperties;
const noDrag: CSSProperties = { WebkitAppRegion: "no-drag" } as CSSProperties;

export default function TitleBar() {
  const desktop = typeof window !== "undefined" ? window.desktop : undefined;
  const isWin = desktop?.platform === "win32";

  useEffect(() => {
    if (!desktop?.onWindowState) return;
    return desktop.onWindowState((maximized) => {
      document.documentElement.classList.toggle("electron-max", maximized);
    });
  }, [desktop]);

  // Dim the title bar when the window loses focus.
  useEffect(() => {
    const onBlur = () => document.documentElement.classList.add("window-blur");
    const onFocus = () => document.documentElement.classList.remove("window-blur");
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  // Keep the native Windows overlay colors in sync with the theme.
  useEffect(() => {
    if (!isWin || !desktop?.setTitleBarOverlay) return;
    const apply = () => {
      const dark = document.documentElement.classList.contains("dark");
      desktop.setTitleBarOverlay?.({
        color: "#00000000",
        symbolColor: dark ? "#ffffff" : "#16191e",
        height: 44,
      });
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [desktop, isWin]);

  const [maximized, setMaximized] = React.useState(false);
  useEffect(() => {
    if (!desktop?.onWindowState) return;
    return desktop.onWindowState(setMaximized);
  }, [desktop]);

  if (!desktop) return null;

  const caption =
    "flex w-11 items-center justify-center text-[color:var(--label-2)] transition hover:bg-[color:var(--label)]/10 hover:text-[color:var(--label)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--color-accent)]";

  return (
    <div
      className="titlebar fixed inset-x-0 top-0 z-50 flex h-11 items-stretch transition-opacity duration-150"
      style={{ ...drag, paddingRight: isWin ? "env(titlebar-area-width, 150px)" : undefined }}
    >
      <div className="flex-1" />
      {!isWin && (
        <div className="flex items-stretch" style={noDrag}>
          <button onClick={() => desktop.minimize()} className={caption} title="Minimize" aria-label="Minimize window">
            <Minus size={14} strokeWidth={1.5} />
          </button>
          <button onClick={() => desktop.maximize()} className={caption} title="Maximize" aria-label="Maximize or restore window">
            {maximized ? <Copy size={12} strokeWidth={1.5} /> : <Square size={11} strokeWidth={1.5} />}
          </button>
          <button
            onClick={() => desktop.close()}
            className="flex w-11 items-center justify-center text-[color:var(--label-2)] transition hover:bg-[#C42B1C] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--color-accent)]"
            title="Close"
            aria-label="Close window"
          >
            <X size={15} strokeWidth={1.5} />
          </button>
        </div>
      )}
    </div>
  );
}
