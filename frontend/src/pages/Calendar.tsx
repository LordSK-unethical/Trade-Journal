import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import api from "../lib/api";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Card, DirectionBadge, EmptyState, Pnl, QueryError, SectionHeader } from "../components/ui";
import AccountSelector from "../components/AccountSelector";
import { useAccounts } from "../lib/accounts";
import { GlassPanel } from "../components/GlassPanel";
import { normalizeError } from "../lib/api";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

type DayInfo = { date: Date; iso: string; inMonth: boolean };

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function isoOf(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Monday-first month grid: array of weeks, each week 7 days (other-month days included). */
function buildWeeks(year: number, month: number): DayInfo[][] {
  const first = new Date(year, month - 1, 1);
  const offset = (first.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(year, month, 0).getDate();
  const weekCount = Math.ceil((offset + daysInMonth) / 7);
  const weeks: DayInfo[][] = [];
  for (let w = 0; w < weekCount; w++) {
    const row: DayInfo[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(year, month - 1, 1 - offset + w * 7 + i);
      row.push({ date: d, iso: isoOf(d), inMonth: d.getMonth() === month - 1 });
    }
    weeks.push(row);
  }
  return weeks;
}

function money(v: number, alwaysSign = false) {
  const sign = v < 0 ? "-" : alwaysSign || v > 0 ? "+" : "";
  return `${sign}$${Math.abs(v).toFixed(2)}`;
}

function moneyTone(v: number) {
  if (v > 0) return "text-profit";
  if (v < 0) return "text-loss";
  return "text-[color:var(--label-2)]";
}

// Deterministic scattered dot positions (matches the reference design).
const DOT_POS = [
  { left: "22%", bottom: "16%" },
  { left: "54%", bottom: "26%" },
  { left: "76%", bottom: "12%" },
];

export default function CalendarPage() {
  const { selectedId } = useAccounts();
  const [ym, setYm] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  });
  const [selected, setSelected] = useState<any>(null);

  const monthQ = useQuery({
    queryKey: ["calendar", ym.year, ym.month, selectedId],
    queryFn: async () => (await api.get(`/calendar/monthly-summary`, { params: { year: ym.year, month: ym.month, account_id: selectedId || undefined } })).data,
  });
  const data = monthQ.data;

  const byDate = useMemo(() => {
    const m = new Map<string, any>();
    for (const d of data?.days || []) m.set(d.date, d);
    return m;
  }, [data]);

  const weeks = useMemo(() => buildWeeks(ym.year, ym.month), [ym]);
  const monthTotal = (data?.days || []).reduce((s: number, d: any) => s + Number(d.pnl), 0);
  const [todayIso] = useState(() => isoOf(new Date()));

  const shift = (delta: number) => {
    setYm((s) => {
      const d = new Date(s.year, s.month - 1 + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() + 1 };
    });
    setSelected(null);
  };

  const goToday = () => {
    const d = new Date();
    setYm({ year: d.getFullYear(), month: d.getMonth() + 1 });
    setSelected(null);
  };

  const handleDateClick = async (iso: string) => {
    try {
      const r = await api.get(`/calendar/day/${iso}`, { params: { account_id: selectedId || undefined } });
      setSelected(r.data);
    } catch (err) {
      // An error is NOT an empty day - keep them visually distinct.
      setSelected({ date: iso, trades: [], total_pnl: 0, error: normalizeError(err).message });
    }
  };

  const selectedDateLabel = selected?.date
    ? new Date(`${selected.date}T00:00:00`).toLocaleDateString(undefined, {
        weekday: "long", month: "long", day: "numeric", year: "numeric",
      })
    : "";

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3"><AccountSelector />
      </div>
      <Card className="p-4 sm:p-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-extrabold tracking-tight text-[color:var(--label)]">Monthly P&amp;L</h1>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-[color:var(--label-2)]">
              Monthly:{" "}
              <span className={`font-semibold tabular-nums ${moneyTone(monthTotal)}`}>{money(monthTotal, true)}</span>
            </span>
            <GlassPanel refract radius={999} className="flex items-center gap-1 p-1">
              <button
                onClick={() => shift(-1)}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[color:var(--label-2)] transition hover:bg-[color:var(--label)]/5 hover:text-[color:var(--label)]"
                title="Previous month"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                onClick={goToday}
                className="min-w-[128px] text-center text-sm font-bold tabular-nums text-[color:var(--label)]"
                title="Jump to current month"
              >
                {MONTHS[ym.month - 1]} {ym.year}
              </button>
              <button
                onClick={() => shift(1)}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[color:var(--label-2)] transition hover:bg-[color:var(--label)]/5 hover:text-[color:var(--label)]"
                title="Next month"
              >
                <ChevronRight size={15} />
              </button>
            </GlassPanel>
          </div>
        </div>

        {monthQ.isError && (
          <div className="mt-4">
            <QueryError error={monthQ.error} onRetry={() => monthQ.refetch()} compact />
          </div>
        )}

        {/* Weekday header */}
        <div className="mt-5 grid grid-cols-7 gap-1.5 md:grid-cols-8 md:gap-2">
          {WEEKDAYS.map((d, i) => (
            <div key={i} className="text-center text-[10px] font-bold uppercase tracking-[0.18em] text-[color:var(--label-2)]">
              {d}
            </div>
          ))}
          <div className="hidden text-center text-[10px] font-bold uppercase tracking-[0.18em] text-[color:var(--label-2)] md:block">
            Weekly
          </div>
        </div>

        {/* Grid */}
        <div className="mt-1.5 space-y-1.5 md:space-y-2">
          {weeks.map((week, wi) => {
            const inMonthDays = week.filter((d) => d.inMonth);
            const weekPnl = inMonthDays.reduce((s, d) => s + Number(byDate.get(d.iso)?.pnl ?? 0), 0);
            const tradedDays = inMonthDays.filter((d) => (byDate.get(d.iso)?.trades ?? 0) > 0).length;

            return (
              <div key={wi} className="grid grid-cols-7 gap-1.5 md:grid-cols-8 md:gap-2">
                {week.map((day) => {
                  const info = byDate.get(day.iso);
                  const trades = Number(info?.trades ?? 0);
                  const pnl = Number(info?.pnl ?? 0);
                  const isToday = day.iso === todayIso;
                  const dotColor = pnl > 0 ? "var(--color-profit)" : pnl < 0 ? "var(--color-loss)" : "#6e7683";
                  const dotCount = Math.min(trades, DOT_POS.length);
                  const isSelected = selected?.date === day.iso;
                  const pnlTone =
                    pnl > 0
                      ? "border-profit/30 bg-profit/10 hover:border-profit/50"
                      : pnl < 0
                        ? "border-loss/30 bg-loss/10 hover:border-loss/50"
                        : "border-line bg-raised/40 hover:border-linebright";

                  return (
                    <button
                      key={day.iso}
                      onClick={() => handleDateClick(day.iso)}
                      className={`ios-day-card group relative z-0 flex min-h-[52px] flex-col items-start overflow-hidden rounded-xl border p-1.5 text-left transition-colors md:min-h-[76px] md:p-2 ${pnlTone} ${
                        isSelected ? "ring-1 ring-accent/40" : ""
                      } ${!day.inMonth ? "opacity-40" : ""}`}
                      title={trades > 0 ? `${day.iso} · ${money(pnl, true)}` : day.iso}
                    >
                      {day.inMonth && (
                        <span className="flex items-center gap-1 leading-none">
                          <span className={`text-[11px] font-semibold leading-none md:text-xs ${
                            isToday ? "text-accent" : "text-[color:var(--label-2)] group-hover:text-[color:var(--label)]"
                          }`}>
                            {day.date.getDate()}
                          </span>
                          {isToday && <span className="h-1 w-1 rounded-full bg-accent" />}
                        </span>
                      )}
                      {day.inMonth && trades > 0 && (
                        <span className={`mt-0.5 max-w-full truncate text-[9px] font-bold leading-none tabular-nums md:mt-1 md:text-[11px] ${moneyTone(pnl)}`}>
                          {money(pnl, true)}
                        </span>
                      )}

                      {dotCount > 0 && (
                        <span className="pointer-events-none absolute inset-0">
                          {Array.from({ length: dotCount }).map((_, i) => (
                            <span
                              key={i}
                              className="absolute h-1 w-1 rounded-full"
                              style={{ ...DOT_POS[i], backgroundColor: dotColor }}
                            />
                          ))}
                        </span>
                      )}
                      {trades > DOT_POS.length && (
                        <span className="absolute bottom-1 right-1.5 text-[8px] font-bold text-[color:var(--label-3)]">
                          +{trades - DOT_POS.length}
                        </span>
                      )}
                    </button>
                  );
                })}

                {/* Weekly summary card */}
                <div className="hidden flex-col items-center justify-center rounded-xl border border-line bg-raised/40 p-1 text-center md:flex">
                  <span className="text-[8px] font-bold uppercase tracking-[0.14em] text-[color:var(--label-2)]">Weekly</span>
                  <span className={`text-sm font-bold tabular-nums ${moneyTone(weekPnl)}`}>{money(weekPnl)}</span>
                  <span className="text-[8px] text-[color:var(--label-3)]">
                    Traded Days {tradedDays}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Legend */}
        <div className="mt-5 flex items-center justify-center gap-6 text-xs text-[color:var(--label-2)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-profit" /> Profit
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-loss" /> Loss
          </span>
        </div>
        {Number(data?.closed_without_date) > 0 && (
          <p className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-center text-xs text-warn">
            {data.closed_without_date} closed {data.closed_without_date === 1 ? "trade has" : "trades have"} no closing date and cannot be shown on the calendar.
          </p>
        )}
      </Card>

      {selected && (
        <Card className="p-5">
          <SectionHeader
            icon={CalendarDays}
            title={selectedDateLabel || selected.date}
            right={<Pnl value={selected.total_pnl} className="text-2xl" />}
          />
          {selected.trades?.length ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <MiniStat label="Trades" value={selected.trades.length} />
                <MiniStat label="Wins" value={selected.trades.filter((t: any) => t.outcome === "WIN").length} tone="green" />
                <MiniStat label="Losses" value={selected.trades.filter((t: any) => t.outcome === "LOSS").length} tone="red" />
              </div>
              <ul className="space-y-1.5">
                {selected.trades.map((t: any) => (
                  <li key={t.id}>
                    <Link
                      to={`/trades/${t.id}`}
                      className="group flex items-center gap-3 rounded-xl border border-line bg-raised/40 px-4 py-2.5 transition hover:border-linebright hover:bg-raised/60"
                    >
                      <span className="font-bold text-[color:var(--label)]">{t.symbol}</span>
                      <DirectionBadge direction={t.direction} />
                      <span className="text-sm text-[color:var(--label-2)]">{t.outcome === "BREAK_EVEN" ? "BREAK EVEN" : t.outcome}</span>
                      <span className="ml-auto"><Pnl value={t.pnl} className="text-base" /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : selected.error ? (
            <div role="alert" className="rounded-xl border border-red-500/25 bg-red-500/5 px-4 py-3 text-sm text-loss">
              Could not load this day: {selected.error}
            </div>
          ) : (
            <EmptyState
              icon={CalendarDays}
              title="No closed trades on this day"
              hint="Click another day or log a trade with this closed date."
            />
          )}
          {selected.trades?.length > 0 && (
            <p className="mt-3 text-right font-mono text-xs tabular-nums text-[color:var(--label-3)]">
              {selected.trades.length} {selected.trades.length === 1 ? "trade" : "trades"} &middot; total <Pnl value={selected.total_pnl} className="text-xs" />
            </p>
          )}
        </Card>
      )}
    </div>
  );
}

function MiniStat({ label, value, tone = "gray" }: { label: string; value: React.ReactNode; tone?: "green" | "red" | "gray" }) {
  const color = tone === "green" ? "text-profit" : tone === "red" ? "text-loss" : "text-[color:var(--label)]";
  return (
    <div className="rounded-xl border border-line bg-raised/40 p-3">
      <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[color:var(--label-2)]">{label}</div>
      <div className={`mt-1 font-mono text-lg font-bold tabular-nums ${color}`}>{value}</div>
    </div>
  );
}
