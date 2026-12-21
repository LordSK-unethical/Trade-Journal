import { describe, expect, it, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { AxiosError } from "axios";
import Trades from "./Trades";
import { renderApp } from "../test/utils";

const getMock = vi.fn();
const deleteMock = vi.fn();

vi.mock("../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api")>();
  return {
    ...actual,
    default: { get: (...a: any[]) => getMock(...a), delete: (...a: any[]) => deleteMock(...a), post: vi.fn(), patch: vi.fn() },
  };
});

describe("Trades page states", () => {
  beforeEach(() => {
    getMock.mockReset();
    deleteMock.mockReset();
  });

  it("shows a distinct error state (not an empty state) when the query fails", async () => {
    getMock.mockRejectedValue(new AxiosError("Network Error", "ERR_NETWORK"));
    renderApp(<Trades />, { route: "/trades" });
    expect(await screen.findByText(/couldn't load this data/i)).toBeInTheDocument();
    expect(screen.getByText(/cannot reach the server/i)).toBeInTheDocument();
    expect(screen.queryByText(/no trades logged yet/i)).not.toBeInTheDocument();
  });

  it("shows the empty state when the query succeeds with no trades", async () => {
    getMock.mockResolvedValue({ data: { items: [], total: 0, page: 1, page_size: 20 } });
    renderApp(<Trades />, { route: "/trades" });
    expect(await screen.findByText(/no trades logged yet/i)).toBeInTheDocument();
  });

  it("renders trades when data loads", async () => {
    getMock.mockResolvedValue({
      data: {
        items: [{ id: 1, symbol: "EURUSD", direction: "BUY", outcome: "WIN", pnl: "25.50", closed_at: "2026-12-10T10:00:00Z" }],
        total: 1, page: 1, page_size: 20,
      },
    });
    renderApp(<Trades />, { route: "/trades" });
    expect(await screen.findByText("EURUSD")).toBeInTheDocument();
    expect(screen.getByText("+25.50")).toBeInTheDocument();
  });

  it("retry button refetches after a failure", async () => {
    getMock.mockRejectedValueOnce(new AxiosError("Network Error", "ERR_NETWORK"));
    getMock.mockResolvedValue({ data: { items: [], total: 0, page: 1, page_size: 20 } });
    const user = (await import("@testing-library/user-event")).default.setup();
    renderApp(<Trades />, { route: "/trades" });
    const retry = await screen.findByRole("button", { name: /retry/i });
    await user.click(retry);
    expect(await screen.findByText(/no trades logged yet/i)).toBeInTheDocument();
  });
});
