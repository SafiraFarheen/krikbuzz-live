import { useEffect, useState } from "react";
import { api } from "../api/client.ts";
import type { MatchListItem, RealCricketMatch } from "../types.ts";

interface MatchTickerProps {
  matches: MatchListItem[];
  selectedMatchId: string;
  onSelectMatch: (id: string) => void;
  onSelectRealMatch: (realMatchId: string) => void;
}

function shortTeamsLabel(rm: RealCricketMatch): string {
  if (rm.teamInfo.length >= 2 && rm.teamInfo[0].shortname && rm.teamInfo[1].shortname) {
    return `${rm.teamInfo[0].shortname} vs ${rm.teamInfo[1].shortname}`;
  }
  if (rm.teams.length >= 2) {
    return `${rm.teams[0].slice(0, 3).toUpperCase()} vs ${rm.teams[1].slice(0, 3).toUpperCase()}`;
  }
  return rm.name.slice(0, 16);
}

/** Pill-style match ticker matching the broadcast mockup. */
export function MatchTicker({
  matches,
  selectedMatchId,
  onSelectMatch,
  onSelectRealMatch,
}: MatchTickerProps) {
  const [realMatches, setRealMatches] = useState<RealCricketMatch[]>([]);

  useEffect(() => {
    api
      .getRealLiveScores()
      .then((res) => {
        if (res.enabled) setRealMatches(res.matches.slice(0, 6));
      })
      .catch(() => {});
  }, []);

  if (matches.length === 0 && realMatches.length === 0) return null;

  return (
    <div
      className="kb-divider w-full max-w-full overflow-hidden border-b"
      style={{ backgroundColor: "var(--bg)" }}
    >
      <div className="mx-auto flex w-full max-w-[1280px] items-center gap-2 overflow-x-auto px-3 py-2.5 sm:px-5 slim-scroll">
        {matches.map((m) => {
          const active = m.id === selectedMatchId;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMatch(m.id)}
              style={
                active
                  ? {
                      backgroundColor: "var(--accent-soft)",
                      borderColor: "var(--accent)",
                    }
                  : undefined
              }
              className="kb-card inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] transition hover:border-[var(--accent)]"
            >
              {m.id === "demo" && (
                <span
                  className="h-1.5 w-1.5 rounded-full live-dot"
                  style={{ backgroundColor: "var(--accent)" }}
                  aria-hidden="true"
                />
              )}
              <span className="font-bold uppercase tracking-wide">
                {m.teamAShort} vs {m.teamBShort}
              </span>
              <span
                className="font-num font-semibold"
                style={{ color: active ? "var(--accent-ink)" : "var(--text-muted)" }}
              >
                {m.summary.runs}/{m.summary.wickets} ({m.summary.overs})
              </span>
            </button>
          );
        })}

        {realMatches.map((rm) => (
          <button
            key={rm.id}
            type="button"
            onClick={() => onSelectRealMatch(rm.id)}
            title={rm.name}
            className="kb-card inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] transition hover:border-[var(--accent)]"
          >
            {rm.state === "live" && (
              <span
                className="h-1.5 w-1.5 rounded-full live-dot"
                style={{ backgroundColor: "var(--danger)" }}
                aria-hidden="true"
              />
            )}
            <span className="font-semibold" style={{ color: "var(--text-secondary)" }}>
              {shortTeamsLabel(rm)}
            </span>
            {rm.score[0] && (
              <span className="font-num kb-muted">
                {rm.score[0].runs}/{rm.score[0].wickets}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
