import { Moon, Sun, Shield } from "lucide-react";
import type { ConnectionState, MatchListItem, PublicUser } from "../types.ts";
import type { AuthModalMode } from "./AuthModal.tsx";
import { PushToggle } from "./PushToggle.tsx";

interface HeaderProps {
  matches: MatchListItem[];
  selectedMatchId: string;
  onSelectMatch: (id: string) => void;
  connection: ConnectionState;
  instanceId: string;
  user: PublicUser | null;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onOpenAuth: (mode?: AuthModalMode) => void;
  onLogout: () => void;
}

export function Header({
  matches,
  selectedMatchId,
  onSelectMatch,
  connection,
  instanceId,
  user,
  theme,
  onToggleTheme,
  onOpenAuth,
  onLogout,
}: HeaderProps) {
  return (
    <header
      className="sticky top-0 z-30 shadow-sm"
      style={{ backgroundColor: "var(--header)" }}
    >
      <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-3 px-3 sm:px-4">
        {/* Left: Brand + Match Switcher */}
        <div className="flex min-w-0 items-center gap-3">
          <a
            href="/"
            className="shrink-0 text-lg font-extrabold tracking-tight text-white no-underline"
          >
            krikbuzz
          </a>
          {matches.length > 1 && (
            <>
              <span className="hidden h-4 w-px bg-white/25 sm:block" aria-hidden="true" />
              <label className="sr-only" htmlFor="match-select">
                Select match
              </label>
              <select
                id="match-select"
                value={selectedMatchId}
                onChange={(e) => onSelectMatch(e.target.value)}
                className="hidden max-w-[230px] truncate rounded bg-white/10 px-2 py-1 text-xs font-medium text-white focus:outline-none focus:ring-1 focus:ring-white/60 sm:block"
              >
                {matches.map((m) => (
                  <option key={m.id} value={m.id} className="bg-slate-900 text-white">
                    {m.title}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        {/* Right: Status + Controls */}
        <div className="flex shrink-0 items-center gap-2">
          <span
            role="status"
            aria-live="polite"
            title={instanceId ? `Connected to ${instanceId}` : "Connection status"}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-white"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                connection === "live"
                  ? "bg-red-400 live-dot"
                  : connection === "offline"
                    ? "bg-slate-300"
                    : "bg-amber-300"
              }`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">
              {connection === "live"
                ? "Live"
                : connection === "offline"
                  ? "Offline"
                  : "Syncing"}
            </span>
          </span>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
            className="inline-flex h-7 w-7 items-center justify-center rounded text-white/90 hover:bg-white/15"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <PushToggle matchId={selectedMatchId} />

          {user ? (
            <div className="flex items-center gap-2">
              <span className="hidden max-w-[130px] items-center gap-1 truncate text-xs font-medium text-white sm:inline-flex">
                {user.role === "admin" && <Shield className="h-3.5 w-3.5 text-amber-300" />}
                <span className="truncate">{user.name}</span>
              </span>
              <button
                type="button"
                onClick={onLogout}
                className="rounded border border-white/30 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/15"
              >
                Log out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenAuth("admin")}
                className="hidden rounded border border-white/30 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/15 sm:inline-block"
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth("login")}
                className="rounded bg-white px-3 py-1 text-xs font-bold text-[#007a5e] hover:bg-slate-100"
              >
                Log in
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
