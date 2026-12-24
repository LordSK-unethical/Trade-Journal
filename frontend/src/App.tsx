import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "./lib/auth";
import { AccountsProvider } from "./lib/accounts";
import Layout from "./components/Layout";
import TitleBar from "./components/TitleBar";
import Login from "./pages/Login";
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Trades = lazy(() => import("./pages/Trades"));
const TradeForm = lazy(() => import("./pages/TradeForm"));
const TradeDetail = lazy(() => import("./pages/TradeDetail"));
const CalendarPage = lazy(() => import("./pages/Calendar"));
const Settings = lazy(() => import("./pages/Settings"));
const Accounts = lazy(() => import("./pages/Accounts"));
const CalculatorPage = lazy(() => import("./pages/Calculator"));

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
            <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-[color:var(--label-2)]"><span className="animate-pulse">Loading...</span></div>}>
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
              <Route path="/calculator" element={<CalculatorPage />} />
                <Route path="/settings" element={<Settings />} />
              </Route>
            </Routes>
            </Suspense>
          </AccountsProvider>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
