import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { errorMessage } from "../lib/api";
import { AlertCircle, CandlestickChart, Lock, User, Zap } from "lucide-react";
import { btnPrimaryCls, inputCls, labelCls } from "../lib/ui";
import { GlassPanel } from "../components/GlassPanel";

export default function Login() {
  const { login } = useAuth();
  const navg = useNavigate();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(loginId, password);
      navg("/");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      <div className="pointer-events-none absolute inset-0 grid-bg opacity-40" />
      <div className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-accent/25 blur-[120px] animate-float" />
      <div className="pointer-events-none absolute -right-40 bottom-0 h-[480px] w-[480px] rounded-full bg-violet/20 blur-[120px] animate-float" style={{ animationDelay: "2s" }} />

      <GlassPanel refract radius={24} className="relative w-full max-w-md p-9">
        <div className="mb-8 text-center">
          <span className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent text-white shadow-[0_8px_24px_rgba(10,132,255,0.45)]">
            <CandlestickChart size={30} />
          </span>
          <h1 className="text-3xl font-bold tracking-tight text-[color:var(--label)]">Trade Journal</h1>
          <p className="mt-2 text-sm text-[color:var(--label-2)]">Private trading terminal &middot; sign in to continue</p>
        </div>

        <form onSubmit={submit} className="space-y-5">
          <div>
            <label className={labelCls}>Login ID</label>
            <div className="relative">
              <User size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--label-3)]" />
              <input value={loginId} onChange={(e) => setLoginId(e.target.value)} className={`${inputCls} pl-10`} autoComplete="username" required />
            </div>
          </div>
          <div>
            <label className={labelCls}>Password</label>
            <div className="relative">
              <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--label-3)]" />
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className={`${inputCls} pl-10`} autoComplete="current-password" required />
            </div>
          </div>
          {error && (
            <div className="flex items-center gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-3 text-sm text-loss">
              <AlertCircle size={16} className="shrink-0" /> {error}
            </div>
          )}
          <button disabled={loading} className={`${btnPrimaryCls} w-full py-3 text-base`}>
            {loading ? "Signing in..." : (<><Zap size={16} /> Enter terminal</>)}
          </button>
        </form>

        <div className="mt-7 flex items-center justify-center gap-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[color:var(--label-3)]">
          <span className="h-px w-10 bg-line" />
          Secured &middot; local only
          <span className="h-px w-10 bg-line" />
        </div>
      </GlassPanel>
    </div>
  );
}
