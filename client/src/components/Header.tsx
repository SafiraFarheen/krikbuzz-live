import { BarChart3, Globe, Moon, PlaySquare, Shield, Sparkles, Sun, Trophy } from "lucide-react";
import type { ConnectionState, PublicUser } from "../types.ts";
import type { AuthModalMode } from "./AuthModal.tsx";
import { PushToggle } from "./PushToggle.tsx";

export type TopNavSection = "live" | "matches" | "leaderboard" | "insights";

interface HeaderProps {
  activeNav: TopNavSection;
  onSelectNav: (section: TopNavSection) => void;
  selectedMatchId: string;
  connection: ConnectionState;
  instanceId: string;
  user: PublicUser | null;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onOpenAuth: (mode?: AuthModalMode) => void;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{ id: TopNavSection; label: string; icon: typeof PlaySquare }> = [
  { id: "live", label: "Live", icon: PlaySquare },
  { id: "matches", label: "Matches", icon: Globe },
  { id: "leaderboard", label: "Leaderboard", icon: Trophy },
  { id: "insights", label: "AI Insights", icon: Sparkles },
];

export function Header({
  activeNav,
  onSelectNav,
  selectedMatchId,
  connection,
  instanceId,
  user,
  theme,
  onToggleTheme,
  onOpenAuth,
  onLogout,
}: HeaderProps) {
  const initial = user?.name?.trim()?.charAt(0).toUpperCase() || "U";

  return (
    <header
      className="kb-divider sticky top-0 z-30 border-b backdrop-blur-md"
      style={{ backgroundColor: "color-mix(in srgb, var(--header) 92%, transparent)" }}
    >
      <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-3 px-3 sm:px-5">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectNav("live")}
          className="flex shrink-0 items-center gap-2 text-left focus:outline-none"
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg"
            style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-ink)" }}
          >
            <BarChart3 className="h-4 w-4 -rotate-12" aria-hidden="true" />
          </span>
          <span className="text-base font-extrabold tracking-tight sm:text-lg" style={{ color: "var(--text)" }}>
            Krikbuzz
            <span className="ml-1 font-bold" style={{ color: "var(--accent-ink)" }}>
              Live
            </span>
          </span>
        </button>

        {/* Center broadcast nav (desktop) */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                style={
                  active
                    ? {
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent-ink)",
                        borderColor: "var(--accent-secondary)",
                      }
                    : { borderColor: "transparent" }
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  active ? "" : "kb-muted hover:bg-[var(--elevated)] hover:text-[var(--text)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <span
            role="status"
            aria-live="polite"
            title={instanceId ? `Node: ${instanceId}` : "Connection status"}
            className="kb-elevated font-num inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-wider sm:px-2.5"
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
              {connection === "live" ? "Live" : connection === "offline" ? "Offline" : "Sync"}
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
              <div
                className="kb-elevated hidden items-center gap-2 rounded-full py-1 pl-1 pr-3 text-xs font-semibold sm:flex"
                title={user.role === "admin" ? "Admin account" : "Fan account"}
              >
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold"
                  style={{
                    backgroundColor: user.role === "admin" ? "var(--accent-soft)" : "#3B82F6",
                    color: user.role === "admin" ? "var(--accent-ink)" : "#FFFFFF",
                  }}
                >
                  {user.role === "admin" ? <Shield className="h-3.5 w-3.5" /> : initial}
                </span>
                <span className="max-w-[115px] truncate">{user.name}</span>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="kb-elevated rounded-full px-2.5 py-1.5 text-xs font-semibold transition hover:border-[var(--accent)]"
              >
                Out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenAuth("admin")}
                className="kb-elevated hidden rounded-full px-3 py-1.5 text-xs font-semibold transition hover:border-[var(--accent)] sm:inline-block"
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth("login")}
                className="kb-btn-primary rounded-full px-3.5 py-1.5 text-xs font-bold"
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
