import { Moon, Radio, Shield, Sun } from "lucide-react";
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
      className="kb-divider sticky top-0 z-30 border-b backdrop-blur-md"
      style={{ backgroundColor: "color-mix(in srgb, var(--header) 92%, transparent)" }}
    >
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-3 sm:px-5">
        {/* Brand + match selector */}
        <div className="flex min-w-0 items-center gap-3">
          <a href="/" className="flex shrink-0 items-center gap-2 no-underline">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-ink)" }}
            >
              <Radio className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-[15px] font-extrabold tracking-tight" style={{ color: "var(--text)" }}>
              Krikbuzz
              <span className="ml-1 font-semibold" style={{ color: "var(--accent-ink)" }}>
                Live
              </span>
            </span>
          </a>

          {matches.length > 1 && (
            <>
              <span className="kb-divider hidden h-4 w-px border-l sm:block" aria-hidden="true" />
              <label className="sr-only" htmlFor="match-select">
                Select match
              </label>
              <select
                id="match-select"
                value={selectedMatchId}
                onChange={(e) => onSelectMatch(e.target.value)}
                className="kb-input hidden max-w-[230px] truncate rounded-lg px-2.5 py-1.5 text-xs font-medium sm:block"
              >
                {matches.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        {/* Status & controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <span
            role="status"
            aria-live="polite"
            title={instanceId ? `Node: ${instanceId}` : "Connection status"}
            className="kb-elevated font-num inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${connection === "live" ? "live-dot" : ""}`}
              style={{
                backgroundColor:
                  connection === "live"
                    ? "var(--accent)"
                    : connection === "offline"
                      ? "var(--danger)"
                      : "var(--extra)",
              }}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">
              {connection === "live"
                ? "Live"
                : connection === "offline"
                  ? "Offline"
                  : "Sync"}
            </span>
          </span>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
            className="kb-muted inline-flex h-8 w-8 items-center justify-center rounded-lg transition hover:bg-[var(--elevated)] hover:text-[var(--text)]"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <PushToggle matchId={selectedMatchId} />

          {user ? (
            <div className="flex items-center gap-1.5">
              <span
                className="kb-elevated hidden max-w-[130px] items-center gap-1.5 truncate rounded-lg px-2.5 py-1 text-xs font-semibold sm:inline-flex"
              >
                {user.role === "admin" && (
                  <Shield className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent-ink)" }} />
                )}
                <span className="truncate">{user.name}</span>
              </span>
              <button
                type="button"
                onClick={onLogout}
                className="kb-elevated rounded-lg px-2.5 py-1.5 text-xs font-semibold transition hover:border-[var(--accent)]"
              >
                Log out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenAuth("admin")}
                className="kb-elevated hidden rounded-lg px-2.5 py-1.5 text-xs font-semibold transition hover:border-[var(--accent)] sm:inline-block"
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth("login")}
                className="kb-btn-primary rounded-lg px-3 py-1.5 text-xs font-bold"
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
