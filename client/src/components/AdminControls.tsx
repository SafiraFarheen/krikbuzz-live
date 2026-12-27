import { useState } from "react";
import { ChevronDown, ChevronUp, RotateCcw, Shield, Zap } from "lucide-react";
import { api, ApiError } from "../api/client.ts";

interface AdminControlsProps {
  matchId: string;
}

const EVENTS = ["DOT", "1", "FOUR", "SIX", "WICKET", "WIDE", "NO_BALL"] as const;

/** Collapsible admin simulator drawer — rendered strictly when `user.role === "admin"`. */
export function AdminControls({ matchId }: AdminControlsProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function trigger(body: { count?: number; event?: string; reset?: boolean }) {
    setBusy(true);
    setMsg(null);
    try {
      await api.simulate(matchId, body);
      setMsg(body.reset ? "Match cycle reset." : `Simulated ${body.event ?? "delivery"}.`);
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : "Simulation failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Admin controls" className="kb-card overflow-hidden rounded-xl">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left transition hover:bg-[var(--elevated)]"
      >
        <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
          <Shield className="h-3.5 w-3.5" style={{ color: "var(--accent-ink)" }} aria-hidden="true" />
          Admin Simulator Controls
        </span>
        <span className="kb-muted inline-flex items-center gap-2 text-[11px]">
          {msg && <span style={{ color: "var(--accent-ink)" }}>{msg}</span>}
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {open && (
        <div className="kb-divider flex flex-wrap gap-1.5 border-t px-4 py-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void trigger({ count: 1 })}
            className="kb-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-bold"
          >
            <Zap className="h-3 w-3" aria-hidden="true" />
            Random
          </button>
          {EVENTS.map((ev) => (
            <button
              key={ev}
              type="button"
              disabled={busy}
              onClick={() => void trigger({ count: 1, event: ev })}
              className="kb-elevated font-num rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition hover:border-[var(--accent)] disabled:opacity-45"
              style={ev === "WICKET" ? { color: "var(--danger)" } : undefined}
            >
              {ev}
            </button>
          ))}
          <button
            type="button"
            disabled={busy}
            onClick={() => void trigger({ reset: true })}
            className="kb-elevated inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition hover:border-[var(--danger)] disabled:opacity-45"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset Cycle
          </button>
        </div>
      )}
    </section>
  );
}
