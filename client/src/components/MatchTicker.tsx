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
    return `${rm.teamInfo[0].shortname} v ${rm.teamInfo[1].shortname}`;
  }
  if (rm.teams.length >= 2) {
    return `${rm.teams[0].slice(0, 9)} v ${rm.teams[1].slice(0, 9)}`;
  }
  return rm.name.slice(0, 20);
}

/** Compact horizontal match strip for quick switching between live demo & real scores. */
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
        if (res.enabled) setRealMatches(res.matches.slice(0, 5));
      })
      .catch(() => {});
  }, []);

  if (matches.length === 0 && realMatches.length === 0) return null;

  return (
    <div
      className="kb-divider w-full max-w-full overflow-hidden border-b"
      style={{ backgroundColor: "var(--card)" }}
    >
      <div className="mx-auto flex w-full max-w-6xl items-center overflow-x-auto px-3 sm:px-5 slim-scroll">
        {matches.map((m) => {
          const active = m.id === selectedMatchId;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMatch(m.id)}
              className="kb-divider shrink-0 border-r px-3.5 py-2 text-left text-[11px] transition hover:bg-[var(--elevated)]"
              style={
                active
                  ? {
                      backgroundColor: "var(--elevated)",
                      boxShadow: "inset 0 -2px 0 var(--accent)",
                    }
                  : undefined
              }
            >
              <span className="font-bold uppercase tracking-wide" style={{ color: "var(--text)" }}>
                {m.teamAShort} v {m.teamBShort}
              </span>
              <span
                className="font-num ml-2 font-semibold"
                style={{ color: active ? "var(--accent-ink)" : "var(--text-secondary)" }}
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
            className="kb-divider shrink-0 max-w-[220px] truncate border-r px-3.5 py-2 text-left text-[11px] transition hover:bg-[var(--elevated)]"
          >
            {rm.state === "live" && (
              <span
                className="mr-1.5 inline-block rounded px-1 py-0.5 text-[9px] font-bold uppercase leading-none"
                style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
              >
                Live
              </span>
            )}
            <span className="font-semibold" style={{ color: "var(--text-secondary)" }}>
              {shortTeamsLabel(rm)}
            </span>
            {rm.score[0] && (
              <span className="font-num kb-muted ml-1.5">
                {rm.score[0].runs}/{rm.score[0].wickets}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
