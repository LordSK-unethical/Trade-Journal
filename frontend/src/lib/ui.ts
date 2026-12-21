// Shared primitives. Glass is ONLY for navigation/control layer.
// Content uses solid theme-aware surfaces (card-bg / raised-bg / line-color).

export const cardCls =
  "rounded-2xl border border-line bg-card shadow-[0_1px_2px_rgba(0,0,0,0.12),0_4px_12px_rgba(0,0,0,0.08)]";

export const inputCls =
  "w-full rounded-xl border border-line bg-raised/70 px-3.5 py-2.5 text-sm text-[color:var(--label)] shadow-inner outline-none transition placeholder:text-[color:var(--label-3)] focus:border-accent/70 focus:ring-2 focus:ring-accent/25";

export const labelCls =
  "mb-1.5 block text-[10px] font-bold uppercase tracking-[0.16em] text-[color:var(--label-2)]";

export const btnPrimaryCls =
  "inline-flex items-center justify-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white shadow-[0_4px_16px_color-mix(in_srgb,var(--color-accent)_40%,transparent)] transition hover:opacity-90 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50";

export const btnGhostCls =
  "inline-flex items-center justify-center gap-1.5 rounded-full border border-line bg-raised/70 px-3 py-1.5 text-sm font-medium text-[color:var(--label-2)] backdrop-blur transition hover:border-linebright hover:bg-raised hover:text-[color:var(--label)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40";

export const btnDangerCls =
  "inline-flex items-center justify-center gap-1.5 rounded-full border border-red-500/25 bg-red-500/5 px-3 py-1.5 text-sm font-medium text-red-500 transition hover:border-red-500/45 hover:bg-red-500/10 active:scale-[0.97]";

export type Tone = "green" | "red" | "gray" | "blue" | "amber" | "rose" | "violet";

export const toneCls: Record<Tone, string> = {
  green: "bg-emerald-500/12 text-profit ring-1 ring-inset ring-emerald-500/30",
  red: "bg-red-500/12 text-loss ring-1 ring-inset ring-red-500/30",
  rose: "bg-rose-500/12 text-rose-600 dark:text-rose-300 ring-1 ring-inset ring-rose-500/30",
  gray: "bg-slate-400/10 text-[color:var(--label-2)] ring-1 ring-inset ring-slate-400/25",
  blue: "bg-blue-500/12 text-accent ring-1 ring-inset ring-blue-500/30",
  amber: "bg-amber-500/12 text-warn ring-1 ring-inset ring-amber-500/30",
  violet: "bg-violet-500/12 text-[color:var(--color-violet)] ring-1 ring-inset ring-violet-500/30",
};

export function outcomeTone(outcome: string | null | undefined): Tone {
  switch ((outcome ?? "").toUpperCase()) {
    case "WIN": return "green";
    case "LOSS": return "red";
    case "OPEN": return "blue";
    default: return "gray";
  }
}
export function directionTone(direction: string | null | undefined): Tone {
  return (direction ?? "").toUpperCase() === "SELL" ? "rose" : "green";
}
export function statusTone(status: string | null | undefined): Tone {
  return (status ?? "").toUpperCase() === "CLOSED" ? "gray" : "blue";
}

export function formatPnl(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  if (Number.isNaN(n)) return "—";
  return `${n > 0 ? "+" : ""}${n.toFixed(2)}`;
}
export function formatCompact(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  if (Number.isNaN(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(2)}K`;
  return n.toFixed(2);
}
