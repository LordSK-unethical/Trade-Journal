import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";
import { Route, Routes } from "react-router-dom";
import TradeForm from "./TradeForm";
import { renderApp } from "../test/utils";

const postMock = vi.fn();
const getMock = vi.fn();

vi.mock("../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api")>();
  return {
    ...actual,
    default: { get: (...a: any[]) => getMock(...a), post: (...a: any[]) => postMock(...a), patch: vi.fn(), delete: vi.fn() },
  };
});

function axiosErrorWith(status: number, data: any) {
  const response = { status, statusText: "ERR", data, headers: {}, config: { headers: new AxiosHeaders() } } as unknown as AxiosResponse;
  return new AxiosError("Request failed", "ERR_BAD_REQUEST", {} as any, {}, response);
}

describe("TradeForm", () => {
  beforeEach(() => {
    postMock.mockReset();
    getMock.mockReset();
  });

  it("shows the server validation message when creation fails", async () => {
    postMock.mockRejectedValue(
      axiosErrorWith(422, {
        detail: [],
        error: {
          code: "VALIDATION_ERROR",
          message: "One or more fields are invalid.",
          request_id: "r1",
          details: [{ field: "pnl", message: "Decimal input should have no more than 4 decimal places", type: "decimal_places" }],
        },
      })
    );
    const user = userEvent.setup();
    renderApp(<TradeForm />, { route: "/trades/new" });

    await user.type(screen.getByPlaceholderText("EURUSD"), "EURUSD");
    await user.click(screen.getByRole("button", { name: /create trade/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/invalid/i);
  });

  it("warns when a CLOSED trade has no closing date", async () => {
    const user = userEvent.setup();
    renderApp(<TradeForm />, { route: "/trades/new" });
    const selects = document.querySelectorAll("select");
    // selects[0] = direction, [1] = status, [2] = outcome
    await user.selectOptions(selects[1], "CLOSED");
    expect(screen.getByText(/won't appear on the calendar/i)).toBeInTheDocument();
  });

  it("converts datetime-local input (local wall time) to an ISO instant before sending", async () => {
    postMock.mockResolvedValue({ data: { id: 1 } });
    const user = userEvent.setup();
    renderApp(<TradeForm />, { route: "/trades/new" });

    await user.type(screen.getByPlaceholderText("EURUSD"), "EURUSD");
    const closedInput = document.querySelectorAll('input[type="datetime-local"]')[1] as HTMLInputElement;
    fireEvent.change(closedInput, { target: { value: "2026-12-10T14:30" } });
    await user.click(screen.getByRole("button", { name: /create trade/i }));

    await waitFor(() => expect(postMock).toHaveBeenCalled());
    const payload = postMock.mock.calls[0][1];
    // parsed as LOCAL time by the browser, sent as a UTC instant
    expect(payload.closed_at).toBe(new Date("2026-12-10T14:30").toISOString());
    expect(payload.closed_at).toMatch(/Z$/);
  });

  it("prefills timestamps from the backend in local time when editing", async () => {
    getMock.mockResolvedValue({
      data: {
        id: 5, symbol: "EURUSD", direction: "BUY", trade_logic: "", pnl_currency: "USD",
        status: "CLOSED", outcome: "WIN", closed_at: "2026-12-10T10:00:00Z",
      },
    });
    renderApp(
      <Routes>
        <Route path="/trades/:id/edit" element={<TradeForm />} />
      </Routes>,
      { route: "/trades/5/edit" }
    );

    await screen.findByDisplayValue("EURUSD");
    const closedInput = document.querySelectorAll('input[type="datetime-local"]')[1] as HTMLInputElement;
    const d = new Date("2026-12-10T10:00:00Z");
    const p = (n: number) => String(n).padStart(2, "0");
    expect(closedInput.value).toBe(
      `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
    );
  });
});
