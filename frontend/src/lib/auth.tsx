import React, { createContext, useContext, useEffect, useState } from "react";
import api from "./api";

type User = { id: number; login_id: string; is_admin: boolean; is_active: boolean };

type AuthContext = {
  user: User | null;
  loading: boolean;
  login: (login_id: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthContext | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    try {
      const r = await api.get("/auth/me");
      setUser(r.data);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  // The axios layer dispatches this when a data call returns 401
  // (expired session) - drop the user so the router guard returns to login.
  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener("tj:unauthorized", onUnauthorized);
    return () => window.removeEventListener("tj:unauthorized", onUnauthorized);
  }, []);

  const login = async (login_id: string, password: string) => {
    const r = await api.post("/auth/login", { login_id, password });
    setUser(r.data.user);
  };

  const logout = async () => {
    await api.post("/auth/logout");
    setUser(null);
  };

  return <Ctx.Provider value={{ user, loading, login, logout, refresh }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("no auth");
  return v;
}