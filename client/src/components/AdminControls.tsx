import { useState } from "react";
import { ShieldCheck, Zap, RotateCcw } from "lucide-react";
import { api, ApiError } from "../api/client.ts";

interface AdminControlsProps {
  matchId: string;
}

const EVENTS = ["DOT", "1", "FOUR", "SIX", "WICKET", "WIDE", "NO_BALL"] as const;

export function AdminControls({ matchId }: AdminControlsProps) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function trigger(body: { count?: number; event?: string; reset?: boolean }) {
    setBusy(true);
    setMsg(null);
    try {
      await api.simulate(matchId, body);
      setMsg(body.reset ? "Match cycle reset." : `Simulated ${body.event ?? "ball"}`);
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : "Failed to simulate.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Admin simulator controls"
      className="kb-card overflow-hidden rounded-md border-amber-400/60 p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-amber-600">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Admin Controls
        </span>
        {msg && <span className="kb-muted text-[11px]">{msg}</span>}
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => void trigger({ count: 1 })}
          className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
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
            className="kb-subtle rounded-lg px-2 py-1 text-[11px] font-semibold hover:border-amber-400 disabled:opacity-50"
          >
            {ev}
          </button>
        ))}
        <button
          type="button"
          disabled={busy}
          onClick={() => void trigger({ reset: true })}
          className="kb-subtle inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium hover:border-slate-500 disabled:opacity-50"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Reset
        </button>
      </div>
    </section>
  );
}
