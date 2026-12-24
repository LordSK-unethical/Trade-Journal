import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import api, { errorMessage } from "../lib/api";
import { Check, Crosshair, Image as ImageIcon, ListChecks, StickyNote, Timer, TrendingUp } from "lucide-react";
import { Card, PageHeader, QueryError, SectionHeader } from "../components/ui";
import { btnGhostCls, btnPrimaryCls, inputCls, labelCls } from "../lib/ui";
import { useAccounts } from "../lib/accounts";

const schema = z.object({
  symbol: z.string().min(1),
  direction: z.enum(["BUY", "SELL"]),
  trade_logic: z.string().optional().default(""),
  notes: z.string().optional(),
  entry_price: z.string().optional(),
  exit_price: z.string().optional(),
  pnl: z.string().optional(),
  pnl_currency: z.string().optional(),
  commission: z.string().optional(),
  stop_loss_pips: z.string().optional(),
  take_profit_pips: z.string().optional(),
  status: z.enum(["OPEN", "CLOSED"]),
  outcome: z.enum(["WIN", "LOSS", "BREAK_EVEN", "OPEN"]),
  opened_at: z.string().optional(),
  closed_at: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

// <input type="datetime-local"> is local wall time with no offset. The backend
// stores UTC, so convert on the way out and back in - never send it raw.
function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function toIsoInstant(local: string | undefined): string | null {
  if (!local) return null;
  const d = new Date(local); // parsed as local time, per the HTML spec
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export default function TradeForm() {
  const { id } = useParams();
  const isEdit = !!id;
  const navg = useNavigate();
  const qc = useQueryClient();
  const { selectedId } = useAccounts();
  const [files, setFiles] = useState<File[]>([]);

  const existingQ = useQuery({
    queryKey: ["trade", id],
    queryFn: async () => (await api.get(`/trades/${id}`)).data,
    enabled: isEdit,
  });
  const existing = existingQ.data;

  // Allow pasting screenshots directly from the clipboard.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pasted: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.type && it.type.startsWith("image/")) {
          const f = it.getAsFile();
          if (f) pasted.push(f);
        }
      }
      if (pasted.length) {
        setFiles((prev) => [...prev, ...pasted]);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const { register, handleSubmit, reset, watch } = useForm<any>({
    resolver: zodResolver(schema),
    defaultValues: { symbol: "", direction: "BUY", trade_logic: "", status: "OPEN", outcome: "OPEN", pnl_currency: "USD" },
  });

  useEffect(() => {
    if (existing) {
      reset({
        symbol: existing.symbol,
        direction: existing.direction,
        trade_logic: existing.trade_logic || "",
        notes: existing.notes || "",
        entry_price: existing.entry_price ?? "",
        exit_price: existing.exit_price ?? "",
        pnl: existing.pnl ?? "",
        pnl_currency: existing.pnl_currency,
        commission: existing.commission ?? "",
        stop_loss_pips: existing.stop_loss_pips ?? "",
        take_profit_pips: existing.take_profit_pips ?? "",
        status: existing.status,
        outcome: existing.outcome,
        opened_at: toLocalInput(existing.opened_at),
        closed_at: toLocalInput(existing.closed_at),
      });
    }
  }, [existing, reset]);

  const createMut = useMutation({
    mutationFn: async (vals: FormValues) => {
      const payload: any = { ...vals };
      for (const k of ["entry_price", "exit_price", "pnl", "commission", "stop_loss_pips", "take_profit_pips"]) {
        if (payload[k] === "") payload[k] = null;
      }
      payload.opened_at = toIsoInstant(payload.opened_at);
      payload.closed_at = toIsoInstant(payload.closed_at);
      if (selectedId) payload.account_id = selectedId;
      const r = await api.post("/trades", payload);
      const tid = r.data.id;
      if (files.length) {
        for (const f of files) {
          const fd = new FormData();
          fd.append("file", f);
          await api.post(`/trades/${tid}/screenshots`, fd);
        }
      }
      return r.data;
    },
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ["trades"] });
      navg(`/trades/${d.id}`);
    },
  });

  const updateMut = useMutation({
    mutationFn: async (vals: FormValues) => {
      const payload: any = { ...vals };
      for (const k of ["entry_price", "exit_price", "pnl", "commission", "stop_loss_pips", "take_profit_pips"]) {
        if (payload[k] === "") payload[k] = null;
      }
      payload.opened_at = toIsoInstant(payload.opened_at);
      payload.closed_at = toIsoInstant(payload.closed_at);
      await api.patch(`/trades/${id}`, payload);
      if (files.length) {
        for (const f of files) {
          const fd = new FormData();
          fd.append("file", f);
          await api.post(`/trades/${id}/screenshots`, fd);
        }
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["trades"] });
      qc.invalidateQueries({ queryKey: ["trade", id] });
      navg(`/trades/${id}`);
    },
  });

  const onSubmit = (vals: any) => {
    if (isEdit) updateMut.mutate(vals);
    else createMut.mutate(vals);
  };

  const busy = createMut.isPending || updateMut.isPending;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isEdit ? "Edit" : "New"}
        title={isEdit ? "Edit Trade" : "Add Trade"}
        subtitle={isEdit ? "Update the details of this trade" : "Log a new trade — planned, open, or closed"}
      />

      {isEdit && existingQ.isError && (
        <div className="max-w-4xl">
          <QueryError error={existingQ.error} onRetry={() => existingQ.refetch()} />
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="max-w-4xl space-y-5">
        <Card className="p-6">
          <SectionHeader icon={TrendingUp} title="The trade" />
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Symbol</label>
              <input {...register("symbol")} className={inputCls} placeholder="EURUSD" />
            </div>
            <div>
              <label className={labelCls}>Direction</label>
              <select {...register("direction")} className={inputCls}>
                <option>BUY</option>
                <option>SELL</option>
              </select>
            </div>
          </div>
          <div className="mt-4">
            <label className={labelCls}>Trade logic</label>
            <textarea
              {...register("trade_logic")}
              rows={5}
              className={`${inputCls} resize-y leading-relaxed`}
              placeholder="Why did you take this trade? Setup, confluences, plan..."
            />
          </div>
        </Card>

        <Card className="p-6">
          <SectionHeader icon={Crosshair} title="Pricing &amp; risk" />
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <div>
              <label className={labelCls}>PNL</label>
              <input {...register("pnl")} className={inputCls} placeholder="0.00" inputMode="decimal" />
            </div>
            <div>
              <label className={labelCls}>SL (pips)</label>
              <input {...register("stop_loss_pips")} className={inputCls} placeholder="20" inputMode="decimal" />
            </div>
            <div>
              <label className={labelCls}>TP (pips)</label>
              <input {...register("take_profit_pips")} className={inputCls} placeholder="40" inputMode="decimal" />
            </div>
            <div>
              <label className={labelCls}>Entry price</label>
              <input {...register("entry_price")} className={inputCls} placeholder="1.0850" inputMode="decimal" />
            </div>
            <div>
              <label className={labelCls}>Exit price</label>
              <input {...register("exit_price")} className={inputCls} placeholder="1.0890" inputMode="decimal" />
            </div>
            <div>
              <label className={labelCls}>Commission</label>
              <input {...register("commission")} className={inputCls} placeholder="0" inputMode="decimal" />
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <SectionHeader icon={ListChecks} title="Status &amp; outcome" />
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Status</label>
              <select {...register("status")} className={inputCls}>
                <option>OPEN</option>
                <option>CLOSED</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Outcome</label>
              <select {...register("outcome")} className={inputCls}>
                <option>OPEN</option>
                <option>WIN</option>
                <option>LOSS</option>
                <option>BREAK_EVEN</option>
              </select>
            </div>
          </div>
          <div className="mt-5">
            <SectionHeader icon={Timer} title="Timing" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Opened at</label>
              <input type="datetime-local" {...register("opened_at")} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Closed at</label>
              <input type="datetime-local" {...register("closed_at")} className={inputCls} />
            </div>
          </div>
          {watch("status") === "CLOSED" && !watch("closed_at") && (
            <p className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-xs text-warn">
              No closing date: this trade will count in the dashboard totals but won't appear on the calendar.
            </p>
          )}
        </Card>

        <Card className="p-6">
          <SectionHeader icon={StickyNote} title="Notes &amp; screenshots" />
          <div>
            <label className={labelCls}>Notes</label>
            <textarea
              {...register("notes")}
              rows={3}
              className={`${inputCls} resize-y leading-relaxed`}
              placeholder="Execution notes, emotions, lessons learned..."
            />
          </div>
          <div className="mt-4">
            <label className={labelCls}>Screenshots</label>
            <label className="group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-linebright bg-raised/30 px-4 py-8 text-center transition hover:border-accent/60 hover:bg-raised/50">
              <ImageIcon size={24} className="text-[color:var(--label-3)] transition group-hover:text-accent" />
              <span className="text-sm text-[color:var(--label-2)]">
                {files?.length ? `${files.length} file${files.length > 1 ? "s" : ""} selected` : "Click to attach chart screenshots"}
              </span>
              <input
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => setFiles(Array.from(e.target.files || []))}
              />
            </label>
          </div>
        </Card>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy} className={btnPrimaryCls}>
            <Check size={16} /> {isEdit ? "Save changes" : "Create trade"}
          </button>
          <Link to={isEdit ? `/trades/${id}` : "/trades"} className={btnGhostCls}>Cancel</Link>
          {(createMut.isError || updateMut.isError) && (
            <span role="alert" className="text-sm text-loss">
              {errorMessage(createMut.error ?? updateMut.error)}
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
