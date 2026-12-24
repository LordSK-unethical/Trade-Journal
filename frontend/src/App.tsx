import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "./lib/auth";
import { AccountsProvider } from "./lib/accounts";
import Layout from "./components/Layout";
import TitleBar from "./components/TitleBar";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Trades from "./pages/Trades";
import TradeForm from "./pages/TradeForm";
import TradeDetail from "./pages/TradeDetail";
import CalendarPage from "./pages/Calendar";
import Settings from "./pages/Settings";
import Accounts from "./pages/Accounts";

const qc = new QueryClient();

function Guard({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex min-h-screen items-center justify-center text-sm text-[color:var(--label-2)]"><span className="animate-pulse">Loading...</span></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <TitleBar />
        <BrowserRouter>
          <AccountsProvider>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route element={<Guard><Layout /></Guard>}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/trades" element={<Trades />} />
                <Route path="/trades/new" element={<TradeForm />} />
                <Route path="/trades/:id" element={<TradeDetail />} />
                <Route path="/trades/:id/edit" element={<TradeForm />} />
                <Route path="/calendar" element={<CalendarPage />} />
                <Route path="/accounts" element={<Accounts />} />
                <Route path="/settings" element={<Settings />} />
              </Route>
            </Routes>
          </AccountsProvider>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}