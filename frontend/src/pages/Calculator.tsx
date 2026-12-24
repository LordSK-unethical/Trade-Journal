import React from "react";
import { useMemo, useState } from "react";
import { Card, PageHeader } from "../components/ui";
import { inputCls, labelCls } from "../lib/ui";
import { Info, X } from "lucide-react";

function n(v: string): number {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      {children}
    </div>
  );
}

function Out({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-raised/40 p-3">
      <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[color:var(--label-2)]">{label}</div>
      <div className="mt-1 text-lg font-bold tabular-nums text-[color:var(--label)]">{value}</div>
    </div>
  );
}

const CALCS = [
  { id: "position", label: "Position Size / Lot Size", info: "Position Size Calculator: determines how many lots to trade based on your account balance, risk percentage, stop-loss distance, and pip value. Use it to keep risk consistent across trades." },
  { id: "pip", label: "Pip Value", info: "Pip Calculator: calculates the monetary value of one pip for a given lot size and instrument. Use it to understand how much each pip movement is worth in your account currency." },
  { id: "margin", label: "Margin", info: "Margin Calculator: estimates the margin required to open a position. Use it to ensure you have enough free margin and avoid margin calls." },
  { id: "fib", label: "Fibonacci Levels", info: "Fibonacci Calculator: generates retracement and extension levels from a high and low. Use them to identify potential support/resistance and profit targets." },
  { id: "pivot", label: "Pivot Points", info: "Pivot Point Calculator: computes pivot and support/resistance levels from the previous period's high, low, and close. Use them to plan entries and exits." },
  { id: "ror", label: "Risk of Ruin", info: "Risk of Ruin Calculator: estimates the probability of losing a large portion of capital given win rate and risk per trade. Use it to size risk sustainably." },
  { id: "compound", label: "Compounding", info: "Compounding Calculator: projects account growth over repeated trades. Use it to understand the effect of consistent returns." },
  { id: "drawdown", label: "Drawdown", info: "Drawdown Calculator: measures the decline from a peak balance. Use it to assess risk tolerance and strategy resilience." },
  { id: "leverage", label: "Leverage", info: "Leverage Calculator: shows maximum position size and margin required for a given leverage. Use it to manage exposure." },
  { id: "profit", label: "Profit", info: "Profit Calculator: estimates trade profit from entry/exit, size, and direction. Use it to set targets before executing." },
  { id: "rebate", label: "Rebate", info: "Rebate Calculator: estimates rebates earned from trading volume. Use it to track additional income from broker programs." },
  { id: "swap", label: "Swap / Rollover", info: "Swap Calculator: estimates overnight financing costs or gains. Use it to plan holding periods." },
  { id: "consistency", label: "Consistency (Prop)", info: "Consistency Calculator: compares your best day to total profit for prop-firm rules. Use it to stay compliant with consistency requirements." },
  { id: "converter", label: "Currency Converter", info: "Currency Converter: converts amounts between currencies using a given rate. Use it for quick FX conversions." },
];

export default function CalculatorPage() {
  const [selected, setSelected] = useState("position");
  const [infoOpen, setInfoOpen] = useState(false);

  // Position size / lot size
  const [psBalance, setPsBalance] = useState("10000");
  const [psRisk, setPsRisk] = useState("1");
  const [psSl, setPsSl] = useState("20");
  const [psPipValue, setPsPipValue] = useState("10");

  // Pip value
  const [pipLots, setPipLots] = useState("1");
  const [pipSize, setPipSize] = useState("0.0001");
  const [pipContract, setPipContract] = useState("100000");
  const [pipRate, setPipRate] = useState("1");

  // Margin
  const [mgLots, setMgLots] = useState("1");
  const [mgContract, setMgContract] = useState("100000");
  const [mgPrice, setMgPrice] = useState("1.1");
  const [mgLev, setMgLev] = useState("100");

  // Fibonacci
  const [fibHigh, setFibHigh] = useState("1.1000");
  const [fibLow, setFibLow] = useState("1.0800");

  // Pivot
  const [pvH, setPvH] = useState("1.1000");
  const [pvL, setPvL] = useState("1.0800");
  const [pvC, setPvC] = useState("1.0900");

  // Risk of ruin
  const [rorWin, setRorWin] = useState("55");
  const [rorCapital, setRorCapital] = useState("10000");
  const [rorRisk, setRorRisk] = useState("1");

  // Compounding
  const [cmpBalance, setCmpBalance] = useState("10000");
  const [cmpGain, setCmpGain] = useState("2");
  const [cmpTrades, setCmpTrades] = useState("20");

  // Drawdown
  const [ddPeak, setDdPeak] = useState("10000");
  const [ddTrough, setDdTrough] = useState("8500");

  // Leverage
  const [lvAccount, setLvAccount] = useState("10000");
  const [lvLev, setLvLev] = useState("100");
  const [lvPosition, setLvPosition] = useState("50000");

  // Profit
  const [pfEntry, setPfEntry] = useState("1.1000");
  const [pfExit, setPfExit] = useState("1.1050");
  const [pfLots, setPfLots] = useState("1");
  const [pfContract, setPfContract] = useState("100000");
  const [pfDir, setPfDir] = useState("BUY");
  const [pfConv, setPfConv] = useState("1");

  // Rebate
  const [rbLots, setRbLots] = useState("10");
  const [rbRebate, setRbRebate] = useState("5");

  // Swap
  const [swLots, setSwLots] = useState("1");
  const [swRate, setSwRate] = useState("-0.5");
  const [swDays, setSwDays] = useState("1");
  const [swPipValue, setSwPipValue] = useState("10");

  // Consistency
  const [csBest, setCsBest] = useState("500");
  const [csTotal, setCsTotal] = useState("2000");
  const [csRule, setCsRule] = useState("30");

  // Currency converter
  const [ccAmount, setCcAmount] = useState("100");
  const [ccRate, setCcRate] = useState("1.1");

  const psLots = useMemo(() => {
    const riskMoney = (n(psBalance) * n(psRisk)) / 100;
    const denom = n(psSl) * n(psPipValue);
    return denom ? riskMoney / denom : 0;
  }, [psBalance, psRisk, psSl, psPipValue]);

  const pipValue = useMemo(() => n(pipLots) * n(pipContract) * n(pipSize) * n(pipRate), [pipLots, pipContract, pipSize, pipRate]);
  const margin = useMemo(() => (n(mgLots) * n(mgContract) * n(mgPrice)) / (n(mgLev) || 1), [mgLots, mgContract, mgPrice, mgLev]);

  const fibRange = n(fibHigh) - n(fibLow);
  const fibLevels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.618, 2.0, 2.618].map((r) => ({ r, v: n(fibLow) + fibRange * r }));

  const pivot = (n(pvH) + n(pvL) + n(pvC)) / 3;
  const pivotLevels = {
    pivot,
    r1: 2 * pivot - n(pvL),
    s1: 2 * pivot - n(pvH),
    r2: pivot + (n(pvH) - n(pvL)),
    s2: pivot - (n(pvH) - n(pvL)),
    r3: n(pvH) + 2 * (pivot - n(pvL)),
    s3: n(pvL) - 2 * (n(pvH) - pivot),
  };

  const ror = useMemo(() => {
    const p = n(rorWin) / 100;
    const units = n(rorCapital) / (n(rorRisk) || 1);
    if (p <= 0 || p >= 1 || units <= 0) return 0;
    return Math.pow((1 - p) / p, units) * 100;
  }, [rorWin, rorCapital, rorRisk]);

  const cmpFinal = useMemo(() => n(cmpBalance) * Math.pow(1 + n(cmpGain) / 100, n(cmpTrades)), [cmpBalance, cmpGain, cmpTrades]);
  const ddAmount = n(ddPeak) - n(ddTrough);
  const ddPct = n(ddPeak) ? (ddAmount / n(ddPeak)) * 100 : 0;

  const maxPosition = n(lvAccount) * n(lvLev);
  const lvMargin = n(lvPosition) / (n(lvLev) || 1);

  const pfProfit = useMemo(() => {
    const diff = n(pfExit) - n(pfEntry);
    const signed = pfDir === "BUY" ? diff : -diff;
    return signed * n(pfLots) * n(pfContract) * n(pfConv);
  }, [pfEntry, pfExit, pfLots, pfContract, pfDir, pfConv]);

  const rebate = n(rbLots) * n(rbRebate);
  const swapTotal = n(swLots) * n(swRate) * n(swDays) * n(swPipValue);
  const csScore = n(csTotal) ? (n(csBest) / n(csTotal)) * 100 : 0;
  const csPass = csScore <= n(csRule);
  const ccResult = n(ccAmount) * n(ccRate);

  const info = CALCS.find((c) => c.id === selected)?.info || "";

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Tools" title="Calculators" subtitle="Forex calculators for position sizing, risk, and analysis." />

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <label htmlFor="calc-select" className="text-xs font-bold uppercase tracking-[0.16em] text-[color:var(--label-2)]">Calculator</label>
        <select id="calc-select" className={`${inputCls} w-auto min-w-[260px]`} value={selected} onChange={(e) => setSelected(e.target.value)}>
          {CALCS.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
        <button
          onClick={() => setInfoOpen(true)}
          title="How and why to use this calculator"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-raised/60 text-[color:var(--label-2)] transition hover:border-linebright hover:text-[color:var(--label)]"
        >
          <Info size={16} />
        </button>
        <div className="ml-auto text-xs text-[color:var(--label-3)]">Select one calculator at a time</div>
      </Card>

      {selected === "position" && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[color:var(--label)]">Position Size / Lot Size</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Account balance"><input className={inputCls} value={psBalance} onChange={(e) => setPsBalance(e.target.value)} /></Field>
            <Field label="Risk %"><input className={inputCls} value={psRisk} onChange={(e) => setPsRisk(e.target.value)} /></Field>
            <Field label="Stop loss (pips)"><input className={inputCls} value={psSl} onChange={(e) => setPsSl(e.target.value)} /></Field>
            <Field label="Pip value per lot"><input className={inputCls} value={psPipValue} onChange={(e) => setPsPipValue(e.target.value)} /></Field>
          </div>
          <Out label="Position size (lots)" value={psLots.toFixed(4)} />
        </Card>
      )}

      {selected === "pip" && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[color:var(--label)]">Pip Value</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Lots"><input className={inputCls} value={pipLots} onChange={(e) => setPipLots(e.target.value)} /></Field>
            <Field label="Contract size"><input className={inputCls} value={pipContract} onChange={(e) => setPipContract(e.target.value)} /></Field>
            <Field label="Pip size"><input className={inputCls} value={pipSize} onChange={(e) => setPipSize(e.target.value)} /></Field>
            <Field label="Conversion rate"><input className={inputCls} value={pipRate} onChange={(e) => setPipRate(e.target.value)} /></Field>
          </div>
          <Out label="Pip value" value={pipValue.toFixed(4)} />
        </Card>
      )}

      {selected === "margin" && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[color:var(--label)]">Margin</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Lots"><input className={inputCls} value={mgLots} onChange={(e) => setMgLots(e.target.value)} /></Field>
            <Field label="Contract size"><input className={inputCls} value={mgContract} onChange={(e) => setMgContract(e.target.value)} /></Field>
            <Field label="Price"><input className={inputCls} value={mgPrice} onChange={(e) => setMgPrice(e.target.value)} /></Field>
            <Field label="Leverage"><input className={inputCls} value={mgLev} onChange={(e) => setMgLev(e.target.value)} /></Field>
          </div>
          <Out label="Required margin" value={margin.toFixed(2)} />
        </Card>
      )}

      {selected === "fib" && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[color:var(--label)]">Fibonacci Levels</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="High"><input className={inputCls} value={fibHigh} onChange={(e) => setFibHigh(e.target.value)} /></Field>
            <Field label="Low"><input className={inputCls} value={fibLow} onChange={(e) => setFibLow(e.target.value)} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {fibLevels.map((l) => (
              <div key={l.r} className="flex justify-between rounded-lg border border-line bg-raised/40 px-3 py-1.5">
                <span className="text-[color:var(--label-2)]">{(l.r * 100).toFixed(1)}%</span>
                <span className="font-mono tabular-nums text-[color:var(--label)]">{l.v.toFixed(5)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {selected === "pivot" && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[color:var(--label)]">Pivot Points</h2>
          <div className="grid grid-cols-3 gap-3">
            <Field label="High"><input className={inputCls} value={pvH} onChange={(e) => setPvH(e.target.value)} /></Field>
            <Field label="Low"><input className={inputCls} value={pvL} onChange={(e) => setPvL(e.target.value)} /></Field>
            <Field label="Close"><input className={inputCls} value={pvC} onChange={(e) => setPvC(e.target.value)} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {Object.entries(pivotLevels).map(([k, v]) => (
              <div key={k} className="flex justify-between rounded-lg border border-line bg-raised/40 px-3 py-1.5">
                <span className="uppercase text-[color:var(--label-2)]">{k}</span>
                <span className="font-mono tabular-nums text-[color:var(--label)]">{v.toFixed(5)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {selected === "ror" && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[color:var(--label)]">Risk of Ruin</h2>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Win rate %"><input className={inputCls} value={rorWin} onChange={(e) => setRorWin(e.target.value)} /></Field>
            <Field label="Capital"><input className={inputCls} value={rorCapital} onChange={(e) => setRorCapital(e.target.value)} /></Field>
            <Field label="Risk per trade"><input className={inputCls} value={rorRisk} onChange={(e) => setRorRisk(e.target.value)} /></Field>
          </div>
          <Out label="Risk of ruin %" value={`${ror.toFixed(2)}%`} />
        </Card>
      )}

      {selected === "compound" && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[color:var(--label)]">Compounding</h2>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Initial balance"><input className={inputCls} value={cmpBalance} onChange={(e) => setCmpBalance(e.target.value)} /></Field>
            <Field label="Gain % per trade"><input className={inputCls} value={cmpGain} onChange={(e) => setCmpGain(e.target.value)} /></Field>
            <Field label="# trades"><input className={inputCls} value={cmpTrades} onChange={(e) => setCmpTrades(e.target.value)} /></Field>
          </div>
          <Out label="Final balance" value={cmpFinal.toFixed(2)} />
        </Card>
      )}

      {selected === "drawdown" && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[color:var(--label)]">Drawdown</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Peak balance"><input className={inputCls} value={ddPeak} onChange={(e) => setDdPeak(e.target.value)} /></Field>
            <Field label="Trough balance"><input className={inputCls} value={ddTrough} onChange={(e) => setDdTrough(e.target.value)} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Out label="Drawdown amount" value={ddAmount.toFixed(2)} />
            <Out label="Drawdown %" value={`${ddPct.toFixed(2)}%`} />
          </div>
        </Card>
      )}

      {selected === "leverage" && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[color:var(--label)]">Leverage</h2>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Account size"><input className={inputCls} value={lvAccount} onChange={(e) => setLvAccount(e.target.value)} /></Field>
            <Field label="Leverage"><input className={inputCls} value={lvLev} onChange={(e) => setLvLev(e.target.value)} /></Field>
            <Field label="Position size"><input className={inputCls} value={lvPosition} onChange={(e) => setLvPosition(e.target.value)} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Out label="Max position" value={maxPosition.toFixed(2)} />
            <Out label="Margin required" value={lvMargin.toFixed(2)} />
          </div>
        </Card>
      )}

      {selected === "profit" && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[color:var(--label)]">Profit</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Entry"><input className={inputCls} value={pfEntry} onChange={(e) => setPfEntry(e.target.value)} /></Field>
            <Field label="Exit"><input className={inputCls} value={pfExit} onChange={(e) => setPfExit(e.target.value)} /></Field>
            <Field label="Lots"><input className={inputCls} value={pfLots} onChange={(e) => setPfLots(e.target.value)} /></Field>
            <Field label="Contract size"><input className={inputCls} value={pfContract} onChange={(e) => setPfContract(e.target.value)} /></Field>
            <Field label="Direction">
              <select className={inputCls} value={pfDir} onChange={(e) => setPfDir(e.target.value)}>
                <option>BUY</option><option>SELL</option>
              </select>
            </Field>
            <Field label="Conversion rate"><input className={inputCls} value={pfConv} onChange={(e) => setPfConv(e.target.value)} /></Field>
          </div>
          <Out label="Estimated profit" value={pfProfit.toFixed(2)} />
        </Card>
      )}

      {selected === "rebate" && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[color:var(--label)]">Rebate</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Volume (lots)"><input className={inputCls} value={rbLots} onChange={(e) => setRbLots(e.target.value)} /></Field>
            <Field label="Rebate per lot"><input className={inputCls} value={rbRebate} onChange={(e) => setRbRebate(e.target.value)} /></Field>
          </div>
          <Out label="Rebate" value={rebate.toFixed(2)} />
        </Card>
      )}

      {selected === "swap" && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[color:var(--label)]">Swap / Rollover</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Lots"><input className={inputCls} value={swLots} onChange={(e) => setSwLots(e.target.value)} /></Field>
            <Field label="Swap rate (per lot/night)"><input className={inputCls} value={swRate} onChange={(e) => setSwRate(e.target.value)} /></Field>
            <Field label="Days held"><input className={inputCls} value={swDays} onChange={(e) => setSwDays(e.target.value)} /></Field>
            <Field label="Pip value per lot"><input className={inputCls} value={swPipValue} onChange={(e) => setSwPipValue(e.target.value)} /></Field>
          </div>
          <Out label="Total swap" value={swapTotal.toFixed(2)} />
        </Card>
      )}

      {selected === "consistency" && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[color:var(--label)]">Consistency (Prop)</h2>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Best day profit"><input className={inputCls} value={csBest} onChange={(e) => setCsBest(e.target.value)} /></Field>
            <Field label="Total profit"><input className={inputCls} value={csTotal} onChange={(e) => setCsTotal(e.target.value)} /></Field>
            <Field label="Rule %"><input className={inputCls} value={csRule} onChange={(e) => setCsRule(e.target.value)} /></Field>
          </div>
          <Out label="Consistency score" value={`${csScore.toFixed(2)}%`} />
          <div className={`text-sm font-semibold ${csPass ? "text-profit" : "text-loss"}`}>{csPass ? "Passes rule" : "Fails rule"}</div>
        </Card>
      )}

      {selected === "converter" && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[color:var(--label)]">Currency Converter</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount"><input className={inputCls} value={ccAmount} onChange={(e) => setCcAmount(e.target.value)} /></Field>
            <Field label="Rate"><input className={inputCls} value={ccRate} onChange={(e) => setCcRate(e.target.value)} /></Field>
          </div>
          <Out label="Converted" value={ccResult.toFixed(2)} />
        </Card>
      )}

      {infoOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setInfoOpen(false)}>
          <div role="dialog" aria-modal="true" className="w-full max-w-lg rounded-2xl border border-line bg-card p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[color:var(--label)]">How & why to use</h2>
              <button onClick={() => setInfoOpen(false)} className="flex h-8 w-8 items-center justify-center rounded-lg text-[color:var(--label-3)] hover:bg-raised">
                <X size={16} />
              </button>
            </div>
            <p className="text-sm leading-relaxed text-[color:var(--label-2)]">{info}</p>
          </div>
        </div>
      )}
    </div>
  );
}
