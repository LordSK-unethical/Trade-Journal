import { describe, expect, it, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { AxiosError } from "axios";
import { QueryClient } from "@tanstack/react-query";
import CalendarPage from "./Calendar";
import { renderApp } from "../test/utils";

const getMock = vi.fn();

vi.mock("../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api")>();
  return { ...actual, default: { get: (...a: any[]) => getMock(...a), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } };
});

vi.mock("../components/GlassPanel", () => ({
  GlassPanel: ({ children }: any) => <div>{children}</div>,
}));

describe("Calendar page", () => {
  beforeEach(() => getMock.mockReset());

  it("shows an error state with retry when the month query is in error", async () => {
    // Seed the cache with an error state: deterministic, no stray rejection.
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, retryOnMount: false } } });
    const now = new Date();
    const query = qc.getQueryCache().build(qc, { queryKey: ["calendar", now.getFullYear(), now.getMonth() + 1] });
    query.setState({ status: "error", error: new AxiosError("Network Error", "ERR_NETWORK") });

    renderApp(<CalendarPage />, { route: "/calendar", queryClient: qc });

    expect(await screen.findByText(/couldn't load this data/i)).toBeInTheDocument();
    expect(screen.getByText(/cannot reach the server/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("renders the month grid when the summary loads", async () => {
    getMock.mockResolvedValue({ data: { year: 2026, month: 12, days: [{ date: "2026-12-10", pnl: 25.5, trades: 1, wins: 1, losses: 0 }], closed_without_date: 0 } });
    renderApp(<CalendarPage />, { route: "/calendar" });
    expect(await screen.findByText(/Monthly P&L/i)).toBeInTheDocument();
    expect(screen.queryByText(/couldn't load this data/i)).not.toBeInTheDocument();
  });

  it("warns about closed trades without a closing date", async () => {
    getMock.mockResolvedValue({ data: { year: 2026, month: 12, days: [], closed_without_date: 2 } });
    renderApp(<CalendarPage />, { route: "/calendar" });
    expect(await screen.findByText(/2 closed trades have no closing date/i)).toBeInTheDocument();
  });
});
