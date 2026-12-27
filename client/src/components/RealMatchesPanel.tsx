import { useEffect, useState } from "react";
import { AlertCircle, Calendar, Globe, MapPin, RefreshCw, X } from "lucide-react";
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
          <div key={i} className="kb-card h-24 animate-pulse rounded-xl" />
        ))}
      </div>
    );
  }

  if (error && !data) {
    return (
      <div role="alert" className="kb-card rounded-xl p-6 text-center text-xs">
        <AlertCircle
          className="mx-auto mb-2 h-5 w-5"
          style={{ color: "var(--danger)" }}
          aria-hidden="true"
        />
        <p style={{ color: "var(--danger)" }}>{error}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="kb-btn-primary mt-3 rounded-lg px-3.5 py-1.5 font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data || !data.enabled) {
    return (
      <div className="kb-card kb-muted rounded-xl p-6 text-center text-xs">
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
      <div className="kb-card flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 shrink-0" style={{ color: "var(--accent-ink)" }} aria-hidden="true" />
          <span className="font-bold">Real Matches</span>
          {liveCount > 0 && (
            <span
              className="font-num rounded px-1.5 py-0.5 text-[10px] font-bold uppercase"
              style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
            >
              {liveCount} Live
            </span>
          )}
        </div>
        <div className="kb-muted flex items-center gap-2 text-[11px]">
          {data.fetchedAt && (
            <span className="font-num">
              {new Date(data.fetchedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
              {data.cached ? " · cached" : ""}
            </span>
          )}
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="kb-elevated inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-semibold transition hover:border-[var(--accent)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {/* Selected match detail */}
      {focusedMatch && (
        <section
          aria-label="Selected real match details"
          className="kb-card overflow-hidden rounded-xl"
          style={{ borderColor: "var(--accent)" }}
        >
          <div
            className="kb-divider flex items-start justify-between gap-3 border-b px-4 py-3"
            style={{ backgroundColor: "var(--elevated)" }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px]">
                <span className="font-num font-bold uppercase" style={{ color: "var(--accent-ink)" }}>
                  {focusedMatch.matchType}
                </span>
                <span
                  className="font-num rounded px-1.5 py-0.5 font-bold uppercase"
                  style={
                    focusedMatch.state === "live"
                      ? { backgroundColor: "var(--danger-soft)", color: "var(--danger)" }
                      : focusedMatch.state === "upcoming"
                        ? { backgroundColor: "var(--accent-soft)", color: "var(--accent-ink)" }
                        : { backgroundColor: "var(--card)", color: "var(--text-muted)" }
                  }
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
              className="kb-muted shrink-0 rounded-lg p-1 hover:bg-[var(--card)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3 px-4 py-3.5 text-xs">
            {focusedMatch.teamInfo.length > 0 && (
              <div className="flex flex-wrap gap-4">
                {focusedMatch.teamInfo.map((t, idx) => (
                  <div key={`${t.name}-${idx}`} className="flex items-center gap-2">
                    {t.img ? (
                      <img
                        src={t.img}
                        alt={t.name}
                        className="h-6 w-6 rounded object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="kb-elevated font-num flex h-6 w-6 items-center justify-center rounded text-[9px] font-bold">
                        {t.shortname?.slice(0, 3) || t.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <span className="font-semibold">{t.name}</span>
                  </div>
                ))}
              </div>
            )}

            {focusedMatch.score.length > 0 ? (
              <div className="kb-elevated divide-y kb-divider overflow-hidden rounded-lg">
                {focusedMatch.score.map((s, idx) => (
                  <div
                    key={`${s.inning}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2"
                  >
                    <span className="kb-secondary min-w-0 truncate">{s.inning}</span>
                    <span className="font-num shrink-0 text-sm font-bold">
                      {s.runs}/{s.wickets}{" "}
                      <span className="kb-muted text-xs font-normal">({s.overs})</span>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="kb-muted">Scorecard not started yet.</p>
            )}

            <p className="font-semibold" style={{ color: "var(--accent-ink)" }}>
              {focusedMatch.status}
            </p>

            <div className="kb-muted flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                {focusedMatch.venue}
              </span>
              {focusedMatch.dateTimeGMT && (
                <span className="font-num inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {formatLocalTime(focusedMatch.dateTimeGMT)}
                </span>
              )}
            </div>

            <div className="kb-divider flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[11px]">
              <span className="kb-muted">
                CricketData.org free tier provides score updates (cached{" "}
                {Math.round(data.ttlSeconds / 60)} min).
              </span>
              {onOpenDemoMatch && (
                <button
                  type="button"
                  onClick={onOpenDemoMatch}
                  className="font-semibold hover:underline"
                  style={{ color: "var(--accent-ink)" }}
                >
                  Open live ball-by-ball demo →
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {data.error && (
        <div
          className="rounded-lg px-3.5 py-2 text-[11px]"
          style={{ backgroundColor: "var(--extra-soft)", color: "var(--extra)" }}
        >
          {data.error}
          {data.stale && " — showing last cached scores."}
        </div>
      )}

      {data.matches.length === 0 ? (
        <div className="kb-card kb-muted rounded-xl p-6 text-center text-xs">
          No matches returned right now.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {data.matches.map((m) => {
            const isSelected = m.id === activeId;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => selectMatch(isSelected ? null : m.id)}
                style={isSelected ? { borderColor: "var(--accent)" } : undefined}
                className="kb-card overflow-hidden rounded-xl p-3.5 text-left transition hover:border-[var(--accent)]"
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="kb-elevated font-num rounded px-1.5 py-0.5 font-semibold uppercase">
                    {m.matchType}
                  </span>
                  <span
                    className="font-num inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-bold uppercase"
                    style={
                      m.state === "live"
                        ? { backgroundColor: "var(--danger-soft)", color: "var(--danger)" }
                        : m.state === "upcoming"
                          ? { backgroundColor: "var(--accent-soft)", color: "var(--accent-ink)" }
                          : { backgroundColor: "var(--elevated)", color: "var(--text-muted)" }
                    }
                  >
                    {m.state === "live" && (
                      <span
                        className="h-1.5 w-1.5 rounded-full live-dot"
                        style={{ backgroundColor: "var(--danger)" }}
                        aria-hidden="true"
                      />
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
                        className="flex items-baseline justify-between gap-2 text-xs"
                      >
                        <span className="kb-secondary min-w-0 truncate">{s.inning}</span>
                        <span className="font-num shrink-0 font-bold">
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

                <p className="mt-2 break-words text-[11px] font-medium" style={{ color: "var(--accent-ink)" }}>
                  {m.status}
                </p>
                <div className="kb-muted mt-1.5 flex items-center justify-between gap-2 text-[10px]">
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{m.venue}</span>
                  </span>
                  <span className="shrink-0 font-semibold" style={{ color: "var(--accent-ink)" }}>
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
