import { Monitor, Moon, Sun } from "lucide-react";
import { Card, PageHeader } from "../components/ui";
import { useTheme } from "../lib/theme";

// Account management (creating users, changing passwords) is backend-only:
//   cd backend
//   .\.venv\Scripts\python.exe -m app.cli create-user
//   .\.venv\Scripts\python.exe -m app.cli change-password
export default function Settings() {
  const { theme, resolved, setTheme } = useTheme();

  const options: Array<{ value: "system" | "light" | "dark"; label: string; icon: any; hint: string }> = [
    { value: "system", label: "System", icon: Monitor, hint: "Follows your OS appearance" },
    { value: "light", label: "Light", icon: Sun, hint: "macOS-style light glass" },
    { value: "dark", label: "Dark", icon: Moon, hint: "macOS-style dark glass" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Account" title="Settings" subtitle="Appearance and preferences" />

      <Card className="max-w-xl p-6">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-accent/40 bg-accent/15 text-accent">
            <Sun size={20} />
          </span>
          <div>
            <h2 className="text-base font-bold tracking-tight text-[color:var(--label)]">Appearance</h2>
            <p className="text-xs text-[color:var(--label-2)]">
              Choose how Trade Journal looks. Currently using <span className="font-semibold text-[color:var(--label)]">{resolved}</span> mode.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {options.map((o) => {
            const Icon = o.icon;
            const active = theme === o.value;
            return (
              <button
                key={o.value}
                onClick={() => setTheme(o.value)}
                className={`flex flex-col items-center gap-2 rounded-2xl border p-4 transition ${
                  active
                    ? "border-accent/50 bg-accent/10 text-accent"
                    : "border-line bg-raised/40 text-[color:var(--label-2)] hover:border-linebright hover:text-[color:var(--label)]"
                }`}
              >
                <Icon size={20} />
                <span className="text-sm font-semibold">{o.label}</span>
                <span className="text-[10px] text-[color:var(--label-3)]">{o.hint}</span>
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
