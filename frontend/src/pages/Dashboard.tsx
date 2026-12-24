
import { useQuery } from "@tanstack/react-query";
import api from "../lib/api";
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, CartesianGrid } from "recharts";
import {
  Activity, ArrowDownRight, ArrowUpRight, Flag, Gauge, ListChecks, Percent, Scale,
  Target, TrendingDown, TrendingUp, Trophy, Wallet, ChartLine, ChartColumn, ChartPie, Sparkles,
} from "lucide-react";
import { Card, PageHeader, QueryError, StatCard } from "../components/ui";
import AccountSelector from "../components/AccountSelector";
import { useAccounts } from "../lib/accounts";
import { formatPnl } from "../lib/ui";

const tooltipStyle = {
  backgroundColor: "var(--card-bg)",
  border: "1px solid var(--line-color)",
  borderRadius: 12,
  color: "var(--label)",
  fontSize: 12,
  boxShadow: "var(--shadow)",
} as const;

// currentColor: the chart wrapper sets the text color from the theme token,
// so axis labels stay readable in both light and dark mode.
const axisTick = { fill: "currentColor", fontSize: 10, fontFamily: "JetBrains Mono, monospace" } as const;

// Mid-tone chart colors chosen to pass non-text contrast (>= 3:1) on both
// the light (#f3f4f7) and dark (#05070a) backgrounds.
const CHART_PROFIT = "#059669";
const CHART_LOSS = "#dc2626";
const CHART_NEUTRAL = "#64748b";
const CHART_ACCENT = "#2563eb";
const CHART_VIOLET = "#8b5cf6";

function money(v: any) { return v === null || v === undefined ? "—" : formatPnl(v); }
function valueClass(v: any) {
  const n = Number(v);
  if (v === null || v === undefined || Number.isNaN(n)) return "";
  return n > 0 ? "text-profit" : n < 0 ? "text-loss" : "";
}

function ChartCard({ icon: Icon, title, subtitle, children, right }: { icon: any; title: string; subtitle: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2.5 text-sm font-bold tracking-tight text-[color:var(--label)]">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-raised text-accent">
              <Icon size={15} />
            </span>
            {title}
          </h2>
          <p className="ml-[42px] mt-0.5 text-xs text-[color:var(--label-2)]">{subtitle}</p>
        </div>
        {right}
      </div>
      {children}
    </Card>
  );
}

function EmptyChart({ text }: { text: string }) {
  return (
    <div className="flex h-[260px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-linebright/60 bg-raised/30 text-sm text-[color:var(--label-2)]">
      <Sparkles size={20} className="text-[color:var(--label-3)]" />
      {text}
    </div>
  );
}

/** Distinct loading / error / empty states for a query-backed chart. */
function ChartBody({
  q,
  empty,
  children,
}: {
  q: { isError: boolean; isPending: boolean; error: unknown; data: any; refetch: () => void };
  empty: string;
  children: (data: any[]) => React.ReactNode;
}) {
  if (q.isError) return <QueryError error={q.error} onRetry={() => q.refetch()} compact />;
  if (q.isPending) return <div className="shimmer h-[260px] w-full rounded-xl bg-raised/60" />;
  const d = q.data ?? [];
  if (d.length === 0) return <EmptyChart text={empty} />;
  return <>{children(d)}</>;
}

const OUTCOME_COLORS: Record<string, string> = {
  WIN: CHART_PROFIT, LOSS: CHART_LOSS, BREAK_EVEN: CHART_NEUTRAL, OPEN: CHART_ACCENT,
};
const OUTCOME_FALLBACK = [CHART_PROFIT, CHART_LOSS, CHART_NEUTRAL, CHART_ACCENT, "#d97706"];

export default function Dashboard() {
  const { selectedId } = useAccounts();
  const acct = selectedId ? { params: { account_id: selectedId } } : {};
  const summaryQ = useQuery({ queryKey: ["summary", selectedId], queryFn: async () => (await api.get("/dashboard/summary", acct)).data });
  const equityQ = useQuery({ queryKey: ["equity", selectedId], queryFn: async () => (await api.get("/dashboard/equity-curve", acct)).data });
  const symbolsQ = useQuery({ queryKey: ["symbols", selectedId], queryFn: async () => (await api.get("/dashboard/symbol-performance", acct)).data });
  const dailyQ = useQuery({ queryKey: ["daily", selectedId], queryFn: async () => (await api.get("/dashboard/daily-performance", acct)).data });
  const outcomesQ = useQuery({ queryKey: ["outcomes", selectedId], queryFn: async () => (await api.get("/dashboard/outcome-distribution", acct)).data });

  const summary: any = summaryQ.data;

  const stats = [
    { label: "Total PNL", icon: Wallet, display: money(summary?.total_pnl), cls: valueClass(summary?.total_pnl), accent: true },
    { label: "Total Trades", icon: ListChecks, display: summary?.total_trades ?? "—" },
    { label: "Win Rate", icon: Percent, display: summary?.win_rate != null ? `${Number(summary.win_rate).toFixed(1)}%` : "—" },
    { label: "Profit Factor", icon: Gauge, display:
        summary?.profit_factor != null
          ? Number(summary.profit_factor).toFixed(2)
          : summary && Number(summary.gross_profit) > 0 && Number(summary.gross_loss) === 0
            ? "∞"
            : "—" },
    { label: "Avg Win", icon: TrendingUp, display: money(summary?.average_win), cls: "text-profit" },
    { label: "Avg Loss", icon: TrendingDown, display: money(summary?.average_loss), cls: "text-loss" },
    { label: "Best Trade", icon: Trophy, display: money(summary?.best_trade), cls: valueClass(summary?.best_trade) },
    { label: "Worst Trade", icon: Flag, display: money(summary?.worst_trade), cls: valueClass(summary?.worst_trade) },
    { label: "Max Drawdown", icon: Activity, display: summary?.max_drawdown != null ? Math.abs(Number(summary.max_drawdown)).toFixed(2) : "—", cls: "text-loss" },
    { label: "Gross Profit", icon: ArrowUpRight, display: money(summary?.gross_profit), cls: "text-profit" },
    { label: "Gross Loss", icon: ArrowDownRight, display: summary?.gross_loss != null ? Math.abs(Number(summary.gross_loss)).toFixed(2) : "—", cls: "text-loss" },
    { label: "Break Even", icon: Scale, display: summary?.break_even_trades ?? "—" },
  ];

  const outcomeEntries: Array<[string, any]> = outcomesQ.data ? Object.entries(outcomesQ.data) : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3"><AccountSelector />
      </div>
      <PageHeader eyebrow="Overview" title="Dashboard" subtitle="Your trading performance at a glance — live from your journal." />

      {summaryQ.isError && <QueryError error={summaryQ.error} onRetry={() => summaryQ.refetch()} />}
      {summary?.mixed_currency && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-warn">
          Trades use multiple currencies - totals below combine them without conversion.{" "}
          {Object.entries(summary.pnl_by_currency as Record<string, string>)
            .map(([cur, val]) => `${cur} ${formatPnl(val)}`)
            .join(" · ")}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
        {stats.map((s, i) => (
          <div key={s.label} style={{ animationDelay: `${i * 40}ms` }} className="animate-count">
            <StatCard label={s.label} value={s.display} icon={s.icon} valueClassName={s.cls ?? ""} accent={s.accent} />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard icon={ChartLine} title="Equity Curve" subtitle="Cumulative realized PnL over time" right={<span className="font-mono text-xs text-[color:var(--label-3)]">live</span>}>
          <ChartBody q={equityQ} empty="No closed trades yet — your equity curve will appear here.">
            {(equity) => (
              <ResponsiveContainer width="100%" height={260} className="text-[color:var(--label-2)]">
                <AreaChart data={equity} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="equityFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={CHART_ACCENT} stopOpacity={0.45} />
                      <stop offset="60%" stopColor={CHART_VIOLET} stopOpacity={0.16} />
                      <stop offset="100%" stopColor={CHART_ACCENT} stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="equityStroke" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor={CHART_ACCENT} />
                      <stop offset="100%" stopColor={CHART_VIOLET} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(127,127,127,0.12)" vertical={false} />
                  <XAxis dataKey="date" hide />
                  <YAxis tick={axisTick} axisLine={false} tickLine={false} width={60} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [formatPnl(v), "Equity"]} />
                  <Area type="monotone" dataKey="equity" stroke="url(#equityStroke)" strokeWidth={2.5} fill="url(#equityFill)" dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </ChartBody>
        </ChartCard>

        <ChartCard icon={ChartColumn} title="Daily PNL" subtitle="Realized PnL per day, green for profit, red for loss">
          <ChartBody q={dailyQ} empty="No daily PnL yet — close a trade to see it here.">
            {(daily) => (
              <ResponsiveContainer width="100%" height={260} className="text-[color:var(--label-2)]">
                <BarChart data={daily} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="rgba(127,127,127,0.12)" vertical={false} />
                  <XAxis dataKey="date" hide />
                  <YAxis tick={axisTick} axisLine={false} tickLine={false} width={60} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [formatPnl(v), "PnL"]} cursor={{ fill: "rgba(10,132,255,0.06)" }} />
                  <Bar dataKey="pnl" radius={[6, 6, 0, 0]}>
                    {daily.map((d: any, i: number) => (
                      <Cell key={i} fill={Number(d.pnl) < 0 ? CHART_LOSS : CHART_PROFIT} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartBody>
        </ChartCard>

        <ChartCard icon={Target} title="Symbol Performance" subtitle="Total realized PnL grouped by symbol">
          <ChartBody q={symbolsQ} empty="No symbol data yet — symbols appear once trades are closed.">
            {(symbols) => (
              <ResponsiveContainer width="100%" height={260} className="text-[color:var(--label-2)]">
                <BarChart data={symbols} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} layout="vertical">
                  <CartesianGrid stroke="rgba(127,127,127,0.12)" horizontal={false} />
                  <XAxis type="number" tick={axisTick} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="symbol" tick={{ ...axisTick, fontWeight: 600 }} axisLine={false} tickLine={false} width={70} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [formatPnl(v), "PnL"]} cursor={{ fill: "rgba(10,132,255,0.06)" }} />
                  <Bar dataKey="pnl" radius={[0, 6, 6, 0]}>
                    {symbols.map((d: any, i: number) => (
                      <Cell key={i} fill={Number(d.pnl) < 0 ? CHART_LOSS : Number(d.pnl) > 0 ? CHART_PROFIT : CHART_NEUTRAL} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartBody>
        </ChartCard>

        <ChartCard icon={ChartPie} title="Outcome Distribution" subtitle="How your closed trades ended">
          {outcomesQ.isError ? (
            <QueryError error={outcomesQ.error} onRetry={() => outcomesQ.refetch()} compact />
          ) : outcomesQ.isPending ? (
            <div className="shimmer h-[260px] w-full rounded-xl bg-raised/60" />
          ) : outcomeEntries.length === 0 ? (
            <EmptyChart text="No outcomes yet — they will be summarized here." />
          ) : (
            <>
              <ResponsiveContainer width="100%" height={200} className="text-[color:var(--label-2)]">
                <PieChart>
                  <Pie
                    data={outcomeEntries.map(([k, v]) => ({ name: k, value: Number(v) }))}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={58}
                    outerRadius={86}
                    paddingAngle={4}
                    cornerRadius={8}
                    stroke="none"
                  >
                    {outcomeEntries.map(([k], i) => (
                      <Cell key={i} fill={OUTCOME_COLORS[k] ?? OUTCOME_FALLBACK[i % 5]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-3 flex flex-wrap justify-center gap-x-6 gap-y-2">
                {outcomeEntries.map(([k, v], i) => (
                  <span key={k} className="inline-flex items-center gap-2 text-xs text-[color:var(--label-2)]">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: OUTCOME_COLORS[k] ?? OUTCOME_FALLBACK[i % 5] }} />
                    <span className="font-semibold tracking-wider">{k === "BREAK_EVEN" ? "BREAK EVEN" : k}</span>
                    <span className="font-mono font-bold tabular-nums text-[color:var(--label)]">{String(v)}</span>
                  </span>
                ))}
              </div>
            </>
          )}
        </ChartCard>
      </div>
    </div>
  );
}
