
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useTheme } from "../lib/theme";
import { CandlestickChart, LayoutDashboard, BookOpen, CalendarDays, Briefcase, Calculator as CalcIcon, Settings, LogOut, Sun, Moon, Monitor } from "lucide-react";
import { GlassPanel } from "./GlassPanel";
import ErrorBoundary from "./ErrorBoundary";

const nav = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/trades", label: "Journal", icon: BookOpen },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/accounts", label: "Accounts", icon: Briefcase },
  { to: "/calculator", label: "Calculator", icon: CalcIcon },
  { to: "/settings", label: "Settings", icon: Settings },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, resolved, setTheme } = useTheme();
  const navg = useNavigate();
  const initial = (user?.login_id ?? "?").slice(0, 1).toUpperCase();
  // In the Electron shell a 32px traffic-light strip floats above the content.
  const isDesktop = typeof window !== "undefined" && !!window.desktop;

  const doLogout = async () => { await logout(); navg("/login"); };

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
      isActive
        ? "bg-accent/15 text-[color:var(--label)]"
        : "text-[color:var(--label-2)] hover:bg-[color:var(--label)]/5 hover:text-[color:var(--label)]"
    }`;

  const cycleTheme = () => {
    if (theme === "system") setTheme("light");
    else if (theme === "light") setTheme("dark");
    else setTheme("system");
  };

  const ThemeIcon = theme === "system" ? Monitor : theme === "light" ? Sun : Moon;

  return (
    <div className={`${isDesktop ? "flex h-screen flex-col overflow-hidden pt-[var(--titlebar-height)] md:flex-row" : "min-h-screen md:flex"}`}>
      <aside className={`sticky ${isDesktop ? "top-[var(--titlebar-height)] h-[calc(100vh-var(--titlebar-height))]" : "top-0 h-screen"} hidden w-64 shrink-0 flex-col p-3 md:flex`}>
        <GlassPanel refract radius={20} className="flex h-full flex-col p-4">
          <div className="flex items-center gap-3 pb-6">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-white shadow-[0_4px_16px_color-mix(in_srgb,var(--color-accent)_40%,transparent)]">
              <CandlestickChart size={20} />
            </span>
            <div className="leading-tight">
              <div className="font-bold tracking-tight text-[color:var(--label)]">Trade Journal</div>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[color:var(--label-3)]">Private terminal</div>
            </div>
          </div>

          <div className="px-2 pb-2 text-[10px] font-bold uppercase tracking-[0.22em] text-[color:var(--label-3)]">Navigation</div>
          <nav className="flex-1 space-y-1">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === "/"} className={linkCls}>
                {({ isActive }) => (
                  <>
                    <span className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                      isActive ? "border-accent/40 bg-accent/15 text-accent" : "border-transparent bg-[color:var(--label)]/5 text-[color:var(--label-3)]"
                    }`}>
                      <n.icon size={16} />
                    </span>
                    {n.label}
                    {isActive && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent)_90%,transparent)]" />}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="mt-3 space-y-2">
            <button
              onClick={cycleTheme}
              title={`Theme: ${theme} (resolved: ${resolved})`}
              className="flex w-full items-center gap-3 rounded-xl border border-line bg-[color:var(--label)]/5 p-3 transition hover:border-linebright"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                <ThemeIcon size={16} />
              </span>
              <div className="min-w-0 flex-1 text-left leading-tight">
                <div className="truncate text-sm font-semibold text-[color:var(--label)]">
                  {theme === "system" ? "System" : theme === "light" ? "Light" : "Dark"}
                </div>
                <div className="text-[10px] text-[color:var(--label-3)]">
                  {theme === "system" ? `Following OS (${resolved})` : "Manual override"}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-3 rounded-xl border border-line bg-[color:var(--label)]/5 p-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-white">
                {initial}
              </span>
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-sm font-semibold text-[color:var(--label)]">{user?.login_id}</div>
                <div className="flex items-center gap-1.5 text-[10px] text-[color:var(--label-3)]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> Online
                </div>
              </div>
              <button
                onClick={doLogout}
                title="Logout"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[color:var(--label-3)] transition hover:bg-red-500/10 hover:text-loss"
              >
                <LogOut size={16} />
              </button>
            </div>
          </div>
        </GlassPanel>
      </aside>

      {/* Mobile top bar */}
      <header className={`sticky ${isDesktop ? "top-8" : "top-0"} z-20 border-b border-line/70 bg-[color:var(--card-bg)]/70 backdrop-blur-xl md:hidden`}>
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white">
              <CandlestickChart size={18} />
            </span>
            <div className="font-bold tracking-tight text-[color:var(--label)]">Trade Journal</div>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={cycleTheme} title="Toggle theme" className="flex h-9 w-9 items-center justify-center rounded-lg text-[color:var(--label-2)] hover:bg-[color:var(--label)]/5">
              <ThemeIcon size={18} />
            </button>
            <button onClick={doLogout} className="flex h-9 w-9 items-center justify-center rounded-lg text-[color:var(--label-2)] hover:bg-red-500/10 hover:text-loss">
              <LogOut size={18} />
            </button>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === "/"} className={({ isActive }) =>
              `flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wider transition ${
                isActive ? "bg-accent/15 text-accent" : "text-[color:var(--label-2)] hover:text-[color:var(--label)]"
              }`
            }>
              <n.icon size={14} /> {n.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="relative min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-10 lg:py-8 transform-gpu">
        <div className="mx-auto w-full max-w-[1400px]">
          {/* Page-level boundary: a broken page keeps the navigation usable. */}
          <ErrorBoundary scope="page">
            <Outlet />
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}
