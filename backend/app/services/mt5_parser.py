"""Parser for MetaTrader 5 HTML trade history reports."""

from __future__ import annotations

import html
import re
from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Any


def _decode(raw: bytes) -> str:
    for enc in ("utf-16", "utf-8-sig", "utf-8", "cp1252"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace")


def _strip_tags(s: str) -> str:
    return re.sub(r"<[^>]+>", "", s)


def _norm(s: str) -> str:
    s = _strip_tags(s)
    s = html.unescape(s)
    s = s.replace("\xa0", " ")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def _num(s: str) -> float | None:
    if s is None:
        return None
    s = _norm(s).replace(" ", "").replace(",", "")
    if s == "" or s == "—":
        return None
    try:
        return float(Decimal(s))
    except (InvalidOperation, ValueError):
        # handle trailing percent
        m = re.search(r"-?\d+(?:\.\d+)?", s)
        if m:
            try:
                return float(m.group(0))
            except ValueError:
                return None
        return None


def _field(text: str, label: str) -> str | None:
    # Match "Label:</th>...<b>VALUE</b>" or "Label:</td>...<b>VALUE</b>"
    patterns = [
        rf"{re.escape(label)}\s*:</(?:th|td)[^>]*>\s*<(?:th|td)[^>]*>\s*<b>(.*?)</b>",
        rf"{re.escape(label)}\s*:</(?:th|td)[^>]*>\s*<b>(.*?)</b>",
    ]
    for pat in patterns:
        m = re.search(pat, text, re.S | re.I)
        if m:
            return _norm(m.group(1))
    return None


def parse_mt5_report(raw: bytes) -> dict[str, Any]:
    text = _decode(raw)

    name = _field(text, "Name")
    account_raw = _field(text, "Account")

    mt5_id = None
    currency = "USD"
    broker = None
    account_type = None
    if account_raw:
        # "30275129 (USD, Winprofx-Live, demo, Hedge)"
        m = re.match(r"^(\S+)\s*\((.*)\)\s*$", account_raw)
        if m:
            mt5_id = m.group(1)
            parts = [p.strip() for p in m.group(2).split(",")]
            if len(parts) >= 1:
                currency = parts[0] or currency
            if len(parts) >= 2:
                broker = parts[1]
            if len(parts) >= 3:
                account_type = parts[2]
        else:
            mt5_id = account_raw.split()[0] if account_raw.split() else None

    total_net_profit = _num(_field(text, "Total Net Profit"))
    # win rate from "Profit Trades (% of total): 86 (21.50%)"
    profit_trades_raw = _field(text, "Profit Trades (% of total)")
    win_rate = None
    if profit_trades_raw:
        m = re.search(r"\(\s*([\d.]+)\s*%\s*\)", profit_trades_raw)
        if m:
            win_rate = float(m.group(1))
        else:
            # fallback: maybe "21.50%"
            m = re.search(r"([\d.]+)\s*%", profit_trades_raw)
            if m:
                win_rate = float(m.group(1))

    max_dd = None
    max_dd_raw = _field(text, "Balance Drawdown Maximal")
    if max_dd_raw:
        max_dd = _num(max_dd_raw.split()[0] if max_dd_raw.split() else max_dd_raw)
    if max_dd is None:
        max_dd_raw = _field(text, "Maximal Drawdown")
        if max_dd_raw:
            max_dd = _num(max_dd_raw)

    # Parse trades from the Positions section only.
    trades: list[dict[str, Any]] = []
    start_idx = text.find("Positions")
    end_idx = text.find("Orders")
    section = text[start_idx:end_idx] if start_idx != -1 and end_idx != -1 and end_idx > start_idx else text
    for tr in re.finditer(r"<tr\b[^>]*>(.*?)</tr>", section, re.S | re.I):
        td_matches = re.findall(r"<td(?P<attrs>[^>]*)>(?P<val>.*?)</td>", tr.group(1), re.S | re.I)
        # Skip hidden cells (e.g. expert/comment columns collapsed with colspan).
        tds = [m[1] for m in td_matches if "hidden" not in (m[0] or "").lower()]
        if len(tds) < 13:
            continue
        cells = [_norm(x) for x in tds]
        typ = cells[3].lower()
        if typ not in ("buy", "sell"):
            continue
        symbol = cells[2]
        if not symbol:
            continue
        open_time = cells[0]
        close_time = cells[8]
        position = cells[1]
        volume = _num(cells[4])
        entry_price = _num(cells[5])
        sl = _num(cells[6])
        tp = _num(cells[7])
        exit_price = _num(cells[9])
        commission = _num(cells[10])
        swap = _num(cells[11])
        profit = _num(cells[12])
        try:
            opened_at = datetime.strptime(open_time, "%Y.%m.%d %H:%M:%S")
        except ValueError:
            opened_at = None
        try:
            closed_at = datetime.strptime(close_time, "%Y.%m.%d %H:%M:%S")
        except ValueError:
            closed_at = None

        pnl = profit
        if pnl is None:
            pnl = 0.0
        # include swap in pnl? Report profit usually already net; keep as is.
        outcome = "WIN" if pnl > 0 else ("LOSS" if pnl < 0 else "BREAK_EVEN")

        trades.append({
            "ticket": position,
            "symbol": symbol.upper(),
            "direction": "BUY" if typ == "buy" else "SELL",
            "volume": volume,
            "entry_price": entry_price,
            "exit_price": exit_price,
            "stop_loss": sl,
            "take_profit": tp,
            "commission": commission,
            "swap": swap,
            "pnl": pnl,
            "opened_at": opened_at,
            "closed_at": closed_at,
            "outcome": outcome,
        })

    return {
        "name": name,
        "mt5_id": mt5_id,
        "currency": currency,
        "broker": broker,
        "account_type": account_type,
        "win_rate": win_rate,
        "total_pnl": total_net_profit,
        "max_drawdown": max_dd,
        "trades": trades,
    }
