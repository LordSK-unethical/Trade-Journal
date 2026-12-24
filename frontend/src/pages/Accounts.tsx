import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import api from "../lib/api";
import { useAccounts } from "../lib/accounts";
import { Card, EmptyState, PageHeader, Pnl } from "../components/ui";
import { btnGhostCls, btnPrimaryCls, inputCls, labelCls } from "../lib/ui";
import { errorMessage } from "../lib/api";
import { ArrowDown, ArrowUp, Briefcase, Plus, Trash2, Upload, X } from "lucide-react";


type SortKey = "win_rate" | "total_pnl" | "max_drawdown";

export default function AccountsPage() {
  const qc = useQueryClient();
  const { accounts, loading, refresh, setSelectedId, selectedId } = useAccounts();
  const [sortKey, setSortKey] = useState<SortKey>("total_pnl");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [showCreate, setShowCreate] = useState(false);

  // create form state
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"manual" | "automatic">("manual");
  const [accountId, setAccountId] = useState("");
  const [broker, setBroker] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const sorted = useMemo(() => {
    const arr = [...accounts];
    arr.sort((a, b) => {
      const av = a[sortKey] ?? (sortKey === "max_drawdown" ? 0 : 0);
      const bv = b[sortKey] ?? 0;
      const diff = Number(av) - Number(bv);
      return sortDir === "asc" ? diff : -diff;
    });
    return arr;
  }, [accounts, sortKey, sortDir]);

  const resetForm = () => {
    setName("");
    setMode("manual");
    setAccountId("");
    setBroker("");
    setFile(null);
    setCreateError(null);
    setUploadProgress(null);
  };

  const handleCreate = async () => {
    setCreating(true);
    setCreateError(null);
    setUploadProgress(null);
    try {
      if (mode === "manual") {
        await api.post("/accounts", {
          name: name.trim(),
          mode: "manual",
          account_id: accountId.trim() || null,
          broker: broker.trim() || null,
        });
      } else {
        if (!file) throw new Error("Please choose an MT5 HTML report");
        const fd = new FormData();
        fd.append("file", file);
        fd.append("account_name", name.trim() || "MT5 Account");
        await api.post("/accounts/import-mt5", fd, {
          onUploadProgress: (e) => {
            if (e.total) setUploadProgress(Math.round((e.loaded / e.total) * 100));
          },
        });
      }
      await refresh();
      qc.invalidateQueries();
      setShowCreate(false);
      resetForm();
    } catch (e) {
      setCreateError(errorMessage(e));
    } finally {
      setCreating(false);
      setUploadProgress(null);
    }
  };

  const del = useMutation({
    mutationFn: async (id: number) => api.delete(`/accounts/${id}`),
    onSuccess: async () => {
      await refresh();
      qc.invalidateQueries();
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Accounts" title="Trading Accounts" subtitle="Manage your manual and MT5-imported accounts.">
        <button onClick={() => { resetForm(); setShowCreate(true); }} className={btnPrimaryCls}>
          <Plus size={16} /> New account
        </button>
      </PageHeader>

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <div className="text-xs font-bold uppercase tracking-[0.16em] text-[color:var(--label-2)]">Sort</div>
        <div className="inline-flex items-center rounded-xl border border-line bg-raised/60 p-1">
          {([
            { key: "total_pnl", label: "PNL" },
            { key: "win_rate", label: "Win rate" },
            { key: "max_drawdown", label: "Max DD" },
          ] as const).map((opt) => (
            <button
              key={opt.key}
              onClick={() => setSortKey(opt.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                sortKey === opt.key
                  ? "bg-card text-[color:var(--label)] shadow-sm"
                  : "text-[color:var(--label-2)] hover:text-[color:var(--label)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
          title={sortDir === "asc" ? "Ascending" : "Descending"}
          className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-raised/60 px-3 py-2 text-xs font-semibold text-[color:var(--label-2)] transition hover:border-linebright hover:text-[color:var(--label)]"
        >
          {sortDir === "asc" ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
          {sortDir === "asc" ? "Asc" : "Desc"}
        </button>
        <div className="ml-auto text-xs text-[color:var(--label-3)]">{accounts.length} account{accounts.length === 1 ? "" : "s"}</div>
      </Card>

      {loading ? (
        <div className="text-sm text-[color:var(--label-2)]">Loading accounts...</div>
      ) : sorted.length === 0 ? (
        <EmptyState icon={Briefcase} title="No accounts yet" hint="Create a manual account or import an MT5 report to get started.">
          <button onClick={() => { resetForm(); setShowCreate(true); }} className={btnPrimaryCls}><Plus size={16} /> New account</button>
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sorted.map((a) => (
            <Card key={a.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-lg font-bold text-[color:var(--label)]">{a.name}</div>
                  <div className="mt-0.5 text-xs text-[color:var(--label-2)]">
                    {a.mode === "automatic" ? "Automatic (MT5)" : "Manual"}
                    {a.broker ? ` · ${a.broker}` : ""}
                    {a.mt5_id ? ` · MT5 ${a.mt5_id}` : ""}
                  </div>
                </div>
                <button
                  onClick={() => { if (confirm("Delete this account?")) del.mutate(a.id); }}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[color:var(--label-3)] transition hover:bg-red-500/10 hover:text-loss"
                  title="Delete"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[color:var(--label-2)]">Win rate</div>
                  <div className="mt-1 text-lg font-bold tabular-nums text-[color:var(--label)]">
                    {a.win_rate != null ? `${Number(a.win_rate).toFixed(1)}%` : "—"}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[color:var(--label-2)]">PNL</div>
                  <div className="mt-1 text-lg font-bold tabular-nums"><Pnl value={a.total_pnl} className="text-lg" /></div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[color:var(--label-2)]">Max DD</div>
                  <div className="mt-1 text-lg font-bold tabular-nums text-loss">
                    {a.max_drawdown != null ? Math.abs(Number(a.max_drawdown)).toFixed(2) : "—"}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs text-[color:var(--label-3)]">
                <span>{a.trade_count} trades</span>
                <div className="flex items-center gap-2">
                  {accounts.find((x) => x.id === a.id) && selectedId === a.id && (
                    <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent">Selected</span>
                  )}
                  <button onClick={() => setSelectedId(a.id)} className="font-medium text-accent hover:underline">Select</button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => !creating && setShowCreate(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="new-account-title" className="w-full max-w-lg rounded-2xl border border-line bg-card p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2 id="new-account-title" className="text-lg font-bold text-[color:var(--label)]">New account</h2>
              <button onClick={() => setShowCreate(false)} className="flex h-8 w-8 items-center justify-center rounded-lg text-[color:var(--label-3)] hover:bg-raised">
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="acct-name" className={labelCls}>Account name</label>
                <input id="acct-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="My account" />
              </div>

              <div>
                <label htmlFor="acct-mode" className={labelCls}>Operation mode</label>
                <select id="acct-mode" className={inputCls} value={mode} onChange={(e) => setMode(e.target.value as any)}>
                  <option value="manual">Manual trade entry</option>
                  <option value="automatic">Automatic (MT5 HTML report)</option>
                </select>
              </div>

              {mode === "manual" ? (
                <>
                  <div>
                    <label htmlFor="acct-id" className={labelCls}>Account ID (optional)</label>
                    <input id="acct-id" className={inputCls} value={accountId} onChange={(e) => setAccountId(e.target.value)} placeholder="e.g. 12345" />
                  </div>
                  <div>
                    <label htmlFor="acct-broker" className={labelCls}>Broker (optional)</label>
                    <input id="acct-broker" className={inputCls} value={broker} onChange={(e) => setBroker(e.target.value)} placeholder="Broker name" />
                  </div>
                </>
              ) : (
                <div>
                  <label htmlFor="acct-file" className={labelCls}>MT5 HTML report</label>
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-linebright bg-raised/40 px-4 py-3 text-sm text-[color:var(--label-2)] hover:border-accent/50">
                    <Upload size={16} />
                    <span>{file ? file.name : "Choose .html file"}</span>
                    <input id="acct-file" type="file" accept=".html,text/html" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                  </label>
                </div>
              )}

              {creating && uploadProgress !== null && (
                <div className="space-y-1.5">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-raised">
                    <div
                      className="h-full rounded-full bg-accent transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-[color:var(--label-2)]">
                    <span>Uploading &amp; parsing report… this may take a minute.</span>
                    <span className="font-mono tabular-nums">{uploadProgress}%</span>
                  </div>
                </div>
              )}
              {creating && mode === "automatic" && uploadProgress === null && (
                <div className="text-xs text-[color:var(--label-2)]">Preparing upload… this may take a minute.</div>
              )}
              {createError && <div className="text-sm text-loss">{createError}</div>}

              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setShowCreate(false)} className={btnGhostCls}>Cancel</button>
                <button onClick={handleCreate} disabled={creating || !name.trim() || (mode === "automatic" && !file)} className={btnPrimaryCls}>
                  {creating ? "Creating..." : "Create"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
