import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { AlertCircle, RotateCcw } from "lucide-react";
import {
  cardCls,
  directionTone,
  formatPnl,
  outcomeTone,
  statusTone,
  toneCls,
  type Tone,
} from "../lib/ui";
import { normalizeError } from "../lib/api";

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  children,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <div className="mb-1.5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-[color:var(--label-2)]">
            <span className="h-px w-6 bg-gradient-to-r from-accent to-transparent" />
            {eyebrow}
          </div>
        )}
        <h1 className="text-[34px] font-extrabold leading-none tracking-tight text-[color:var(--label)]">
          {title}<span className="text-accent">.</span>
        </h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[color:var(--label-2)]">{subtitle}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}

export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`${cardCls} ${className}`}>{children}</div>;
}

export function SectionHeader({
  icon: Icon,
  title,
  right,
}: {
  icon: LucideIcon;
  title: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2.5 text-sm font-bold tracking-tight text-[color:var(--label)]">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-raised text-accent">
          <Icon size={15} />
        </span>
        {title}
      </h2>
      {right}
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon: Icon,
  sub,
  valueClassName = "",
  accent = false,
}: {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  sub?: string;
  valueClassName?: string;
  accent?: boolean;
}) {
  return (
    <div className={`${cardCls} group p-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[color:var(--label-2)]">{label}</div>
          <div className={`mt-2 truncate text-2xl font-extrabold tabular-nums tracking-tight text-[color:var(--label)] ${valueClassName}`}>
            {value}
          </div>
          {sub && <div className="mt-0.5 truncate text-xs text-[color:var(--label-3)]">{sub}</div>}
        </div>
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ${
            accent
              ? "border-accent/40 bg-accent/15 text-accent"
              : "border-line bg-raised text-[color:var(--label-2)] group-hover:border-linebright group-hover:text-accent"
          }`}
        >
          <Icon size={18} />
        </span>
      </div>
    </div>
  );
}

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${toneCls[tone]}`}>
      {children}
    </span>
  );
}

export function OutcomeBadge({ outcome }: { outcome: string | null | undefined }) {
  if (!outcome) return <span className="text-[color:var(--label-3)]">—</span>;
  return <Badge tone={outcomeTone(outcome)}>{outcome === "BREAK_EVEN" ? "BREAK EVEN" : outcome}</Badge>;
}

export function DirectionBadge({ direction }: { direction: string | null | undefined }) {
  if (!direction) return <span className="text-[color:var(--label-3)]">—</span>;
  return <Badge tone={directionTone(direction)}>{direction}</Badge>;
}

export function StatusBadge({ status }: { status: string | null | undefined }) {
  if (!status) return <span className="text-[color:var(--label-3)]">—</span>;
  return <Badge tone={statusTone(status)}>{status}</Badge>;
}

export function Pnl({ value, className = "" }: { value: unknown; className?: string }) {
  if (value === null || value === undefined || value === "") {
    return <span className={`text-[color:var(--label-3)] ${className}`}>—</span>;
  }
  const n = Number(value);
  const color = Number.isNaN(n) ? "text-[color:var(--label-3)]" : n > 0 ? "text-profit" : n < 0 ? "text-loss" : "text-[color:var(--label)]";
  return <span className={`font-bold tabular-nums tracking-tight ${color} ${className}`}>{formatPnl(value)}</span>;
}

export function EmptyState({
  icon: Icon,
  title,
  hint,
  children,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-linebright bg-card/40 px-6 py-14 text-center">
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-raised text-[color:var(--label-3)]">
        <Icon size={22} />
      </span>
      <div className="text-sm font-bold text-[color:var(--label)]">{title}</div>
      {hint && <div className="mt-1 max-w-sm text-sm text-[color:var(--label-2)]">{hint}</div>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

/** Distinct error state for failed queries (never confused with empty data). */
export function QueryError({
  error,
  onRetry,
  compact = false,
}: {
  error: unknown;
  onRetry?: () => void;
  compact?: boolean;
}) {
  const { message, requestId } = normalizeError(error);
  return (
    <div
      role="alert"
      className={`flex items-center gap-3 rounded-2xl border border-red-500/25 bg-red-500/5 ${
        compact ? "px-4 py-3" : "px-5 py-4"
      }`}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-red-500/25 bg-red-500/10 text-loss">
        <AlertCircle size={17} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-[color:var(--label)]">Couldn't load this data</div>
        <div className="truncate text-xs text-[color:var(--label-2)]">{message}</div>
        {requestId && <div className="mt-0.5 font-mono text-[10px] text-[color:var(--label-3)]">Request {requestId}</div>}
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-raised/70 px-3 py-1.5 text-xs font-semibold text-[color:var(--label-2)] transition hover:border-linebright hover:text-[color:var(--label)]"
        >
          <RotateCcw size={12} /> Retry
        </button>
      )}
    </div>
  );
}

export function Divider({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[color:var(--label-3)]">
      <span className="h-px flex-1 bg-line" />
      {label && <span>{label}</span>}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`shimmer rounded-xl bg-raised/60 ${className}`} />;
}
