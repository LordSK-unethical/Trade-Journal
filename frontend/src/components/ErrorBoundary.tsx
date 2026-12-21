import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { btnPrimaryCls } from "../lib/ui";

type Props = {
  children: ReactNode;
  /** Label used only in diagnostics, e.g. "page" or "app". */
  scope?: string;
  fullScreen?: boolean;
};

type State = { error: Error | null; resetKey: number };

/**
 * Catches rendering errors so one broken screen doesn't blank the whole app.
 * Retry remounts the subtree with a fresh key; if the error is deterministic
 * the boundary simply shows the fallback again (no infinite retry loop).
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: 0 };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Diagnostics only - never user data, tokens or credentials.
    console.error(`[ErrorBoundary:${this.props.scope ?? "component"}]`, error.message, info.componentStack);
  }

  reset = () => this.setState((s) => ({ error: null, resetKey: s.resetKey + 1 }));

  render() {
    if (this.state.error) {
      return (
        <div
          className={`flex flex-col items-center justify-center gap-4 p-10 text-center ${this.props.fullScreen ? "min-h-screen" : "min-h-[50vh]"}`}
          role="alert"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/10 text-loss">
            <AlertTriangle size={24} />
          </span>
          <div>
            <div className="text-lg font-bold text-[color:var(--label)]">Something went wrong</div>
            <p className="mx-auto mt-1 max-w-md text-sm text-[color:var(--label-2)]">
              {this.state.error.message || "An unexpected error occurred while rendering this screen."}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={this.reset} className={btnPrimaryCls}>
              <RotateCcw size={16} /> Try again
            </button>
            <a href="/" className="text-sm text-[color:var(--label-2)] underline-offset-4 hover:underline">
              Go to dashboard
            </a>
          </div>
        </div>
      );
    }
    return <div key={this.state.resetKey} className="contents">{this.props.children}</div>;
  }
}
