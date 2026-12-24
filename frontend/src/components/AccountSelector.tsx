import { Link } from "react-router-dom";
import { useAccounts } from "../lib/accounts";
import { inputCls } from "../lib/ui";

export default function AccountSelector({ className = "" }: { className?: string }) {
  const { accounts, selectedId, setSelectedId } = useAccounts();
  if (!accounts.length) {
    return (
      <Link to="/accounts" className={`inline-flex items-center gap-2 rounded-xl border border-line bg-raised/70 px-3.5 py-2 text-sm font-medium text-[color:var(--label-2)] hover:text-[color:var(--label)] ${className}`}>
        Create account
      </Link>
    );
  }
  return (
    <select
      value={selectedId ?? ""}
      onChange={(e) => setSelectedId(Number(e.target.value))}
      className={`${inputCls} w-auto min-w-[160px] ${className}`}
    >
      {accounts.map((a) => (
        <option key={a.id} value={a.id}>{a.name}</option>
      ))}
    </select>
  );
}
