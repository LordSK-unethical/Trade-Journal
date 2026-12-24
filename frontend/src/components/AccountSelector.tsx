import { Link } from "react-router-dom";
import { useAccounts } from "../lib/accounts";
import Dropdown from "./Dropdown";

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
    <Dropdown
      value={selectedId != null ? String(selectedId) : ""}
      options={accounts.map((a) => ({ value: String(a.id), label: a.name }))}
      onChange={(v) => setSelectedId(Number(v))}
      className={`w-auto min-w-[160px] ${className}`}
    />
  );
}
