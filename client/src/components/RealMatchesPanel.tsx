import { useEffect, useState } from "react";
import { Calendar, Globe, MapPin, RefreshCw, AlertCircle, X } from "lucide-react";
import { api } from "../api/client.ts";
import type { RealCricketMatch, RealScoresResponse } from "../types.ts";

interface RealMatchesPanelProps {
  selectedRealMatchId?: string | null;
  onSelectRealMatch?: (id: string | null) => void;
  onOpenDemoMatch?: () => void;
}

function formatLocalTime(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso.endsWith("Z") ? iso : `${iso}Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function RealMatchesPanel({
  selectedRealMatchId = null,
  onSelectRealMatch,
  onOpenDemoMatch,
}: RealMatchesPanelProps) {
  const [data, setData] = useState<RealScoresResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [internalSelected, setInternalSelected] = useState<string | null>(selectedRealMatchId);

  const activeId = selectedRealMatchId ?? internalSelected;
  const selectMatch = (id: string | null) => {
    setInternalSelected(id);
    onSelectRealMatch?.(id);
  };

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getRealLiveScores();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load real cricket scores.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (selectedRealMatchId) setInternalSelected(selectedRealMatchId);
  }, [selectedRealMatchId]);

  if (loading && !data) {
    return (
      <div className="space-y-3" aria-busy="true">
        {[1, 2, 3].map((i) => (
          <div key={i} className="kb-card h-24 animate-pulse rounded-md" />
        ))}
      </div>
    );
  }

  if (error && !data) {
    return (
      <div role="alert" className="kb-card rounded-md p-5 text-center text-xs text-red-600">
        <AlertCircle className="mx-auto mb-2 h-5 w-5" aria-hidden="true" />
        <p>{error}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-3 rounded bg-[var(--brand)] px-3 py-1.5 font-semibold text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data || !data.enabled) {
    return (
      <div className="kb-card kb-muted rounded-md p-6 text-center text-xs">
        Real match feed isn&apos;t configured. Set <code>CRICKET_API_KEY</code> on the server to
        show live matches from CricketData.org.
      </div>
    );
  }

  const liveCount = data.matches.filter((m) => m.state === "live").length;
  const focusedMatch: RealCricketMatch | undefined = data.matches.find((m) => m.id === activeId);

  return (
    <div className="space-y-3" aria-label="Real world live cricket scores">
      {/* Header bar */}
      <div className="kb-card flex flex-wrap items-center justify-between gap-2 rounded-md px-3.5 py-2 text-xs">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 shrink-0 text-[var(--brand)]" aria-hidden="true" />
          <span className="font-bold">Real Matches</span>
          {liveCount > 0 && (
            <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {liveCount} Live
            </span>
          )}
        </div>
        <div className="kb-muted flex items-center gap-2 text-[11px]">
          {data.fetchedAt && (
            <span>
              Updated{" "}
              {new Date(data.fetchedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
              {data.cached ? " (cached)" : ""}
            </span>
          )}
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="kb-subtle inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-semibold hover:border-[var(--brand)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {/* Selected match detail view */}
      {focusedMatch && (
        <section
          aria-label="Selected real match details"
          className="kb-card overflow-hidden rounded-md border-[var(--brand)]"
        >
          <div className="kb-subtle kb-divider flex items-start justify-between gap-3 border-x-0 border-t-0 border-b px-4 py-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px]">
                <span className="font-bold uppercase text-[var(--brand-ink)]">
                  {focusedMatch.matchType}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 font-bold uppercase ${
                    focusedMatch.state === "live"
                      ? "bg-red-600 text-white"
                      : focusedMatch.state === "upcoming"
                        ? "kb-brand-soft"
                        : "bg-slate-500/20 kb-secondary"
                  }`}
                >
                  {focusedMatch.state}
                </span>
              </div>
              <h2 className="mt-1 break-words text-sm font-bold">{focusedMatch.name}</h2>
            </div>
            <button
              type="button"
              onClick={() => selectMatch(null)}
              aria-label="Close match details"
              className="kb-muted shrink-0 rounded p-1 hover:bg-slate-500/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3 px-4 py-3 text-xs">
            {/* Teams with optional flags/logos */}
            {focusedMatch.teamInfo.length > 0 && (
              <div className="flex flex-wrap gap-4">
                {focusedMatch.teamInfo.map((t, idx) => (
                  <div key={`${t.name}-${idx}`} className="flex items-center gap-2">
                    {t.img ? (
                      <img
                        src={t.img}
                        alt={t.name}
                        className="h-6 w-6 rounded-sm object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="kb-subtle flex h-6 w-6 items-center justify-center rounded-sm text-[9px] font-bold">
                        {t.shortname?.slice(0, 3) || t.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <span className="font-semibold">{t.name}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Full innings scores */}
            {focusedMatch.score.length > 0 ? (
              <div className="kb-subtle divide-y kb-divider rounded">
                {focusedMatch.score.map((s, idx) => (
                  <div
                    key={`${s.inning}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 tabular-nums"
                  >
                    <span className="kb-secondary min-w-0 truncate">{s.inning}</span>
                    <span className="shrink-0 text-sm font-bold">
                      {s.runs}/{s.wickets}{" "}
                      <span className="kb-muted text-xs font-normal">({s.overs} ov)</span>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="kb-muted">Scorecard not started yet.</p>
            )}

            <p className="font-semibold text-[#c2410c] dark:text-amber-400">
              {focusedMatch.status}
            </p>

            <div className="kb-muted flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                {focusedMatch.venue}
              </span>
              {focusedMatch.dateTimeGMT && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {formatLocalTime(focusedMatch.dateTimeGMT)}
                </span>
              )}
            </div>

            <div className="kb-divider flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[11px]">
              <span className="kb-muted">
                Free CricketData.org tier provides score-level updates (cached{" "}
                {Math.round(data.ttlSeconds / 60)} min).
              </span>
              {onOpenDemoMatch && (
                <button
                  type="button"
                  onClick={onOpenDemoMatch}
                  className="font-semibold text-[var(--brand-ink)] hover:underline"
                >
                  Open live ball-by-ball demo →
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {data.error && (
        <div className="rounded border border-amber-300 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700">
          {data.error}
          {data.stale && " — showing last cached scores."}
        </div>
      )}

      {/* Clickable real match cards */}
      {data.matches.length === 0 ? (
        <div className="kb-card kb-muted rounded-md p-6 text-center text-xs">
          No matches returned right now.
        </div>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {data.matches.map((m) => {
            const isSelected = m.id === activeId;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => selectMatch(isSelected ? null : m.id)}
                className={`kb-card overflow-hidden rounded-md p-3.5 text-left transition ${
                  isSelected
                    ? "border-[var(--brand)] ring-1 ring-[var(--brand)]"
                    : m.state === "live"
                      ? "border-[var(--brand)]/60 hover:border-[var(--brand)]"
                      : "hover:border-slate-400"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="kb-subtle rounded px-1.5 py-0.5 font-semibold uppercase">
                    {m.matchType}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-bold uppercase ${
                      m.state === "live"
                        ? "bg-red-600 text-white"
                        : m.state === "upcoming"
                          ? "kb-brand-soft"
                          : "kb-subtle kb-muted"
                    }`}
                  >
                    {m.state === "live" && (
                      <span className="h-1.5 w-1.5 rounded-full bg-white live-dot" aria-hidden="true" />
                    )}
                    {m.state}
                  </span>
                </div>

                <h3 className="mt-2 line-clamp-2 break-words text-xs font-bold">{m.name}</h3>

                {m.score.length > 0 ? (
                  <div className="mt-2 space-y-1">
                    {m.score.slice(0, 2).map((s, idx) => (
                      <div
                        key={`${s.inning}-${idx}`}
                        className="flex items-baseline justify-between gap-2 text-xs tabular-nums"
                      >
                        <span className="kb-secondary min-w-0 truncate">{s.inning}</span>
                        <span className="shrink-0 font-bold">
                          {s.runs}/{s.wickets}{" "}
                          <span className="kb-muted font-normal">({s.overs})</span>
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="kb-muted mt-2 truncate text-[11px]">
                    {m.teams.length === 2 ? `${m.teams[0]} vs ${m.teams[1]}` : "Awaiting toss"}
                  </p>
                )}

                <p className="mt-2 break-words text-[11px] font-medium text-[#c2410c] dark:text-amber-400">
                  {m.status}
                </p>
                <div className="kb-muted mt-1 flex items-center justify-between gap-2 text-[10px]">
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{m.venue}</span>
                  </span>
                  <span className="shrink-0 font-semibold text-[var(--brand-ink)]">
                    {isSelected ? "Hide" : "Details"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
