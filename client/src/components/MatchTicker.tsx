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

/** Flat, compact Cricbuzz-style match strip right below the header. */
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
    <div className="kb-divider w-full max-w-full overflow-hidden border-b bg-[#2b3036] text-white">
      <div className="mx-auto flex w-full max-w-6xl items-center overflow-x-auto px-3 sm:px-4 slim-scroll">
        {matches.map((m) => {
          const active = m.id === selectedMatchId;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMatch(m.id)}
              className={`shrink-0 border-r border-white/10 px-3 py-2 text-left text-[11px] transition ${
                active
                  ? "bg-black/35 text-white"
                  : "text-white/80 hover:bg-black/20 hover:text-white"
              }`}
            >
              <span className="font-bold uppercase tracking-wide">
                {m.teamAShort} v {m.teamBShort}
              </span>
              <span className="ml-2 font-semibold tabular-nums text-emerald-300">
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
            className="shrink-0 max-w-[220px] truncate border-r border-white/10 px-3 py-2 text-left text-[11px] text-white/80 transition hover:bg-black/25 hover:text-white"
          >
            {rm.state === "live" && (
              <span className="mr-1.5 inline-block rounded bg-red-600 px-1 py-0.5 text-[9px] font-bold uppercase leading-none text-white">
                Live
              </span>
            )}
            <span className="font-semibold">{shortTeamsLabel(rm)}</span>
            {rm.score[0] && (
              <span className="ml-1.5 tabular-nums text-white/95">
                {rm.score[0].runs}/{rm.score[0].wickets}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
