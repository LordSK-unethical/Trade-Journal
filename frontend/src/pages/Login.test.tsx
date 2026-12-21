import { describe, expect, it, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";
import Login from "./Login";
import { renderApp } from "../test/utils";

const loginMock = vi.fn();

vi.mock("../lib/auth", () => ({
  useAuth: () => ({ login: loginMock, user: null, loading: false, logout: vi.fn(), refresh: vi.fn() }),
}));

function axiosErrorWith(status: number, data: any) {
  const response = { status, statusText: "ERR", data, headers: {}, config: { headers: new AxiosHeaders() } } as unknown as AxiosResponse;
  return new AxiosError("Request failed", "ERR_BAD_REQUEST", {} as any, {}, response);
}

describe("Login page", () => {
  beforeEach(() => {
    loginMock.mockReset();
  });

  it("shows the server error message when login fails", async () => {
    loginMock.mockRejectedValue(axiosErrorWith(401, { detail: "Invalid credentials" }));
    const user = userEvent.setup();
    renderApp(<Login />, { route: "/login" });

    await user.type(document.querySelectorAll("input")[0], "alice");
    await user.type(document.querySelectorAll("input")[1], "wrong");
    await user.click(screen.getByRole("button", { name: /enter terminal/i }));

    expect(await screen.findByText(/invalid credentials/i)).toBeInTheDocument();
  });

  it("shows a network-specific message when the server is unreachable", async () => {
    loginMock.mockRejectedValue(new AxiosError("Network Error", "ERR_NETWORK"));
    const user = userEvent.setup();
    renderApp(<Login />, { route: "/login" });

    await user.type(document.querySelectorAll("input")[0], "alice");
    await user.type(document.querySelectorAll("input")[1], "pass1234");
    await user.click(screen.getByRole("button", { name: /enter terminal/i }));

    expect(await screen.findByText(/cannot reach the server/i)).toBeInTheDocument();
  });
});
