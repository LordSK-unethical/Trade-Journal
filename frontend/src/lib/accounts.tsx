import React, { createContext, useContext, useEffect, useState } from "react";
import api from "./api";
import { useAuth } from "./auth";

export type Account = {
  id: number;
  user_id: number;
  name: string;
  mode: "manual" | "automatic";
  account_id: string | null;
  broker: string | null;
  mt5_id: string | null;
  currency: string;
  win_rate: number | null;
  total_pnl: number | null;
  max_drawdown: number | null;
  trade_count: number;
  created_at: string;
  updated_at: string;
};

type AccountsContext = {
  accounts: Account[];
  loading: boolean;
  selectedId: number | null;
  setSelectedId: (id: number | null) => void;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AccountsContext | null>(null);

const STORAGE_KEY = "tj_selected_account";

export function AccountsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedIdState] = useState<number | null>(() => {
    const v = localStorage.getItem(STORAGE_KEY);
    return v ? Number(v) : null;
  });

  const refresh = async () => {
    if (!user) {
      setAccounts([]);
      setLoading(false);
      return;
    }
    try {
      const r = await api.get("/accounts");
      const list = (r.data || []) as Account[];
      setAccounts(list);
      if (list.length) {
        if (selectedId == null || !list.some((a) => a.id === selectedId)) {
          const first = list[0].id;
          setSelectedIdState(first);
          localStorage.setItem(STORAGE_KEY, String(first));
        }
      } else {
        setSelectedIdState(null);
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      setAccounts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const setSelectedId = (id: number | null) => {
    setSelectedIdState(id);
    if (id == null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, String(id));
  };

  return (
    <Ctx.Provider value={{ accounts, loading, selectedId, setSelectedId, refresh }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAccounts() {
  const v = useContext(Ctx);
  if (!v) throw new Error("no accounts context");
  return v;
}
