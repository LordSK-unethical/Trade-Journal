
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, Link } from "react-router-dom";
import api from "../lib/api";
import { ArrowLeft, Brain, ChevronLeft, ChevronRight, Image as ImageIcon, Pencil, StickyNote, Trash2, X } from "lucide-react";
import { Card, DirectionBadge, EmptyState, OutcomeBadge, Pnl, QueryError, SectionHeader, StatusBadge } from "../components/ui";
import { btnGhostCls } from "../lib/ui";
import { errorMessage, normalizeError } from "../lib/api";

export default function TradeDetail() {
  const { id } = useParams();
  const qc = useQueryClient();
  const tradeQ = useQuery({ queryKey: ["trade", id], queryFn: async () => (await api.get(`/trades/${id}`)).data });
  const trade = tradeQ.data;

  const [viewer, setViewer] = useState<number | null>(null);
  const [pasteError, setPasteError] = useState("");

  const shots: number[] = trade?.screenshot_ids || [];

  const uploadShot = useMutation({
    mutationFn: async (blob: Blob) => {
      const ext = blob.type === "image/jpeg" ? "jpg" : blob.type === "image/webp" ? "webp" : "png";
      const fd = new FormData();
      fd.append("file", new File([blob], `pasted.${ext}`, { type: blob.type }));
      await api.post(`/trades/${id}/screenshots`, fd);
    },
    onSuccess: () => {
      setPasteError("");
      qc.invalidateQueries({ queryKey: ["trade", id] });
    },
    onError: () => setPasteError("Upload failed - the backend rejected the image."),
  });

  const deleteShot = useMutation({
    mutationFn: async (sid: number) => api.delete(`/screenshots/${sid}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["trade", id] });
      setViewer(null);
    },
  });

  // Paste button: only images are accepted from the clipboard.
  const pasteImage = async () => {
    setPasteError("");
    if (!navigator.clipboard?.read) {
      setPasteError("Clipboard API unavailable - press Ctrl+V instead.");
      return;
    }
    try {
      // The read() promise can hang on a permission prompt, so cap the wait.
      const items = await Promise.race([
        navigator.clipboard.read(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 2000)),
      ]);
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) {
          uploadShot.mutate(await item.getType(type));
          return;
        }
      }
      setPasteError("Clipboard has no image - copy an image first (text is not accepted).");
    } catch {
      setPasteError("No image pasted - press Ctrl+V with an image on the clipboard.");
    }
  };

  // Ctrl+V anywhere on the page also works; anything that is not an image is rejected.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items || items.length === 0) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            setPasteError("");
            uploadShot.mutate(file);
          }
          return;
        }
      }
      e.preventDefault();
      setPasteError("Only images can be attached - text was rejected.");
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [uploadShot]);

  // Viewer keyboard controls: Esc closes, arrows navigate.
  useEffect(() => {
    if (viewer === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setViewer(null);
      if (e.key === "ArrowRight") setViewer((i) => (i === null ? i : Math.min(shots.length - 1, i + 1)));
      if (e.key === "ArrowLeft") setViewer((i) => (i === null ? i : Math.max(0, i - 1)));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewer, shots.length]);

  if (tradeQ.isError) {
    const notFound = normalizeError(tradeQ.error).status === 404;
    return (
      <div className="space-y-4 py-6">
        {notFound ? (
          <EmptyState icon={ImageIcon} title="Trade not found" hint="It may have been deleted, or it belongs to another account.">
            <Link to="/trades" className={btnGhostCls}><ArrowLeft size={16} /> Back to journal</Link>
          </EmptyState>
        ) : (
          <QueryError error={tradeQ.error} onRetry={() => tradeQ.refetch()} />
        )}
      </div>
    );
  }

  if (!trade) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-[color:var(--label-2)]">
        <span className="animate-pulse">Loading trade...</span>
      </div>
    );
  }

  const fmtNum = (v: any) => (v === null || v === undefined || v === "" ? "—" : String(Number(v)));

  const stats: Array<[string, React.ReactNode]> = [
    ["Outcome", <OutcomeBadge key="o" outcome={trade.outcome} />],
    ["PNL", <Pnl key="p" value={trade.pnl} className="text-lg" />],
    ["SL (pips)", fmtNum(trade.stop_loss_pips)],
    ["TP (pips)", fmtNum(trade.take_profit_pips)],
    ["Status", <StatusBadge key="s" status={trade.status} />],
    ["Entry", fmtNum(trade.entry_price)],
    ["Exit", fmtNum(trade.exit_price)],
    ["Closed", trade.closed_at ? new Date(trade.closed_at).toLocaleString() : "—"],
  ];

  return (
    <div className="space-y-6">
      <Link to="/trades" className="inline-flex items-center gap-1.5 text-sm font-medium text-[color:var(--label-2)] transition hover:text-[color:var(--label)]">
        <ArrowLeft size={16} /> Back to journal
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-4xl font-bold tracking-tight text-[color:var(--label)]">{trade.symbol}</h1>
          <DirectionBadge direction={trade.direction} />
          <OutcomeBadge outcome={trade.outcome} />
          <StatusBadge status={trade.status} />
        </div>
        <Link to={`/trades/${id}/edit`} className={btnGhostCls}>
          <Pencil size={15} /> Edit trade
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(([k, v]) => (
          <div key={k} className="group rounded-2xl border border-line bg-card p-4 transition hover:border-linebright">
            <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[color:var(--label-2)]">{k}</div>
            <div className="mt-2 truncate font-mono text-lg font-bold tabular-nums text-[color:var(--label)]">{v}</div>
          </div>
        ))}
      </div>

      <Card className="p-6">
        <SectionHeader icon={Brain} title="Trade Logic" />
        {trade.trade_logic ? (
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-[color:var(--label)]">{trade.trade_logic}</p>
        ) : (
          <p className="text-sm italic text-[color:var(--label-3)]">No trade logic recorded.</p>
        )}
      </Card>

      {trade.notes && (
        <Card className="p-6">
          <SectionHeader icon={StickyNote} title="Notes" />
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-[color:var(--label)]">{trade.notes}</p>
        </Card>
      )}

      <div>
        <SectionHeader
          icon={ImageIcon}
          title="Screenshots"
          right={
            <div className="flex flex-wrap items-center justify-end gap-3">
              <span className="font-mono text-xs text-[color:var(--label-2)]">{shots.length} attached</span>
              <button onClick={pasteImage} disabled={uploadShot.isPending} className={btnGhostCls} title="Paste an image from the clipboard">
                <ImageIcon size={14} /> {uploadShot.isPending ? "Pasting..." : "Paste image"}
              </button>
              {pasteError && (
                <span role="alert" className="max-w-[280px] text-xs font-medium text-loss">
                  {pasteError}
                </span>
              )}
            </div>
          }
        />
        {shots.length ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {shots.map((sid: number, i: number) => (
              <button
                key={sid}
                onClick={() => setViewer(i)}
                className="group relative overflow-hidden rounded-2xl border border-line text-left transition hover:border-linebright focus-visible:outline-2 focus-visible:outline-accent"
                title="Open image viewer"
              >
                <img
                  src={`/api/v1/screenshots/${sid}`}
                  alt="Trade screenshot"
                  className="aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-[1.06]"
                />
                <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition group-hover:bg-black/30 group-hover:opacity-100">
                  <ImageIcon size={22} />
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-linebright/60 bg-card/40 px-5 py-10 text-center text-sm text-[color:var(--label-2)]">
            No screenshots attached to this trade.
          </p>
        )}
      </div>

      {/* Image viewer */}
      {viewer !== null && shots[viewer] !== undefined && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setViewer(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Image viewer"
        >
          <div className="relative flex max-h-full w-full max-w-6xl flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
            <img
              src={`/api/v1/screenshots/${shots[viewer]}`}
              alt="Trade screenshot"
              className="max-h-[78vh] w-auto max-w-full rounded-2xl border border-white/15 object-contain shadow-2xl"
            />
            <div className="flex items-center gap-3 rounded-full bg-white/10 px-4 py-2 text-white backdrop-blur">
              <button
                disabled={viewer === 0}
                onClick={() => setViewer((i) => Math.max(0, (i ?? 0) - 1))}
                className="rounded-full p-1 transition hover:bg-white/15 disabled:opacity-30"
                title="Previous image"
                aria-label="Previous image"
              >
                <ChevronLeft size={18} />
              </button>
              <span className="min-w-[52px] text-center font-mono text-sm tabular-nums">{viewer + 1} / {shots.length}</span>
              <button
                disabled={viewer >= shots.length - 1}
                onClick={() => setViewer((i) => Math.min(shots.length - 1, (i ?? 0) + 1))}
                className="rounded-full p-1 transition hover:bg-white/15 disabled:opacity-30"
                title="Next image"
                aria-label="Next image"
              >
                <ChevronRight size={18} />
              </button>
              <span className="h-5 w-px bg-white/20" />
              <button
                onClick={() => { if (confirm("Delete this screenshot?")) deleteShot.mutate(shots[viewer]); }}
                className="rounded-full p-1 transition hover:bg-red-500/30 hover:text-red-200"
                title="Delete image"
                aria-label="Delete image"
              >
                <Trash2 size={17} />
              </button>
              <button
                onClick={() => setViewer(null)}
                className="rounded-full p-1 transition hover:bg-white/15"
                title="Close (Esc)"
                aria-label="Close viewer"
              >
                <X size={18} />
              </button>
            </div>
            {deleteShot.isError && (
              <p role="alert" className="text-xs font-medium text-red-300">{errorMessage(deleteShot.error)}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
