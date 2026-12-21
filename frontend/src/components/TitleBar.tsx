import { useEffect, type CSSProperties } from "react";
import { Minus, Square, X } from "lucide-react";

declare global {
  interface Window {
    desktop?: {
      minimize: () => void;
      maximize: () => void;
      close: () => void;
      onWindowState?: (callback: (maximized: boolean) => void) => () => void;
      platform: string;
    };
  }
}

const drag: CSSProperties = { WebkitAppRegion: "drag" } as CSSProperties;
const noDrag: CSSProperties = { WebkitAppRegion: "no-drag" } as CSSProperties;

// Windows-style window chrome for the Electron app: a draggable strip with
// minimize / maximize / close caption buttons on the right.
// Renders nothing in the browser.
export default function TitleBar() {
  const desktop = typeof window !== "undefined" ? window.desktop : undefined;

  // Square corners while maximized (macOS/Windows native behaviour).
  useEffect(() => {
    if (!desktop?.onWindowState) return;
    return desktop.onWindowState((maximized) => {
      document.documentElement.classList.toggle("electron-max", maximized);
    });
  }, [desktop]);

  if (!desktop) return null;

  const caption =
    "flex w-11 items-center justify-center text-[color:var(--label-2)] transition hover:bg-[color:var(--label)]/10 hover:text-[color:var(--label)]";

  return (
    <div className="fixed inset-x-0 top-0 z-50 flex h-8 items-stretch" style={drag}>
      <div className="flex-1" />
      <div className="flex items-stretch" style={noDrag}>
        <button onClick={() => desktop.minimize()} className={caption} title="Minimize" aria-label="Minimize window">
          <Minus size={14} strokeWidth={1.5} />
        </button>
        <button onClick={() => desktop.maximize()} className={caption} title="Maximize" aria-label="Maximize window">
          <Square size={11} strokeWidth={1.5} />
        </button>
        <button
          onClick={() => desktop.close()}
          className="flex w-11 items-center justify-center text-[color:var(--label-2)] transition hover:bg-[#e81123] hover:text-white"
          title="Close"
          aria-label="Close window"
        >
          <X size={15} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
