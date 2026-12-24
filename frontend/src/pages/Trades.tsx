import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import api from "../lib/api";
import { BookOpen, ChevronLeft, ChevronRight, Plus, Search, Trash2, Filter } from "lucide-react";
import { Card, DirectionBadge, EmptyState, OutcomeBadge, PageHeader, Pnl, QueryError } from "../components/ui";
import AccountSelector from "../components/AccountSelector";
import { useAccounts } from "../lib/accounts";
import { btnGhostCls, btnPrimaryCls, inputCls } from "../lib/ui";
import { errorMessage } from "../lib/api";

export default function Trades() {
  const qc = useQueryClient();
  const { selectedId } = useAccounts();
  const [page, setPage] = useState(1);
  const [symbol, setSymbol] = useState("");
  const [outcome, setOutcome] = useState("");

  const tradesQ = useQuery({
    queryKey: ["trades", page, symbol, outcome, selectedId],
    queryFn: async () => (await api.get("/trades", { params: { page, page_size: 20, symbol: symbol || undefined, outcome: outcome || undefined, account_id: selectedId || undefined } })).data,
  });
  const data = tradesQ.data;

  const del = useMutation({
    mutationFn: async (id: number) => api.delete(`/trades/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["trades"] }),
  });

  const total = data?.total ?? 0;
  const pages = Math.ceil(total / 20) || 1;
  const items = data?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3"><AccountSelector />
      </div>
      <PageHeader eyebrow="Journal" title="Trade Journal" subtitle="Every trade you've logged, newest first">
        <Link to="/trades/new" className={btnPrimaryCls}>
          <Plus size={16} /> New trade
        </Link>
      </PageHeader>

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <div className="relative min-w-[240px] flex-1 sm:max-w-xs">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--label-2)]" />
          <input
            placeholder="Filter by symbol..."
            value={symbol}
            onChange={(e) => { setSymbol(e.target.value); setPage(1); }}
            className={`${inputCls} pl-10`}
          />
        </div>
        <div className="relative">
          <Filter size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--label-2)]" />
          <select
            value={outcome}
            onChange={(e) => { setOutcome(e.target.value); setPage(1); }}
            className={`${inputCls} pl-10 sm:w-44`}
          >
            <option value="">All outcomes</option>
            <option value="WIN">WIN</option>
            <option value="LOSS">LOSS</option>
            <option value="BREAK_EVEN">BREAK EVEN</option>
            <option value="OPEN">OPEN</option>
          </select>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className="font-mono text-2xl font-bold tabular-nums text-[color:var(--label)]">{total}</span>
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[color:var(--label-2)]">{total === 1 ? "trade" : "trades"}</span>
        </div>
      </Card>

      {tradesQ.isError ? (
        <QueryError error={tradesQ.error} onRetry={() => tradesQ.refetch()} />
      ) : data && items.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={total === 0 && !symbol && !outcome ? "No trades logged yet" : "No trades match your filters"}
          hint={total === 0 && !symbol && !outcome
            ? "Log your first trade to start building your journal, equity curve, and performance stats."
            : "Try a different symbol or outcome filter."}
        >
          {total === 0 && !symbol && !outcome && (
            <Link to="/trades/new" className={btnPrimaryCls}><Plus size={16} /> Add your first trade</Link>
          )}
        </EmptyState>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[700px] text-sm">
            <thead>
              <tr className="border-b border-line bg-white/[0.02]">
                {["Symbol", "Direction", "Outcome", "PNL", "Closed", ""].map((h) => (
                  <th key={h || "actions"} className="px-5 py-3.5 text-left text-[10px] font-bold uppercase tracking-[0.16em] text-[color:var(--label-2)]">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((t: any, i: number) => (
                <tr
                  key={t.id}
                  style={{ animationDelay: `${i * 30}ms` }}
                  className="animate-count border-b border-line/40 transition last:border-0 hover:bg-white/[0.03]"
                >
                  <td className="px-5 py-4">
                    <Link to={`/trades/${t.id}`} className="font-bold text-[color:var(--label)] transition hover:text-accent">
                      {t.symbol}
                    </Link>
                  </td>
                  <td className="px-5 py-4"><DirectionBadge direction={t.direction} /></td>
                  <td className="px-5 py-4"><OutcomeBadge outcome={t.outcome} /></td>
                  <td className="px-5 py-4"><Pnl value={t.pnl} className="text-base" /></td>
                  <td className="whitespace-nowrap px-5 py-4 font-mono text-xs text-[color:var(--label-2)]">
                    {t.closed_at ? new Date(t.closed_at).toLocaleDateString() : "—"}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      onClick={() => { if (confirm("Delete this trade?")) del.mutate(t.id); }}
                      title="Delete trade"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[color:var(--label-2)] transition hover:bg-red-500/10 hover:text-loss"
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
              {!data && (
                <tr><td colSpan={6} className="px-5 py-12 text-center text-[color:var(--label-2)]">Loading trades...</td></tr>
              )}
            </tbody>
          </table>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-3 text-sm text-[color:var(--label-2)]">
        <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={btnGhostCls}>
          <ChevronLeft size={15} /> Prev
        </button>
        <span className="font-mono tabular-nums">Page {page} / {pages}</span>
        <button disabled={page * 20 >= total} onClick={() => setPage((p) => p + 1)} className={btnGhostCls}>
          Next <ChevronRight size={15} />
        </button>
        {del.isError && <span className="text-xs font-medium text-loss">{errorMessage(del.error)}</span>}
      </div>
    </div>
  );
}
