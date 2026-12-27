import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Globe,
  MessageSquare,
  MessageSquareText,
  Sparkles,
  Trophy,
} from "lucide-react";
import { api } from "./api/client.ts";
import { AdminControls } from "./components/AdminControls.tsx";
import { AskMatchPanel } from "./components/AskMatchPanel.tsx";
import { AuthModal, type AuthModalMode } from "./components/AuthModal.tsx";
import { BallFeed } from "./components/BallFeed.tsx";
import { FanChatPanel } from "./components/FanChatPanel.tsx";
import { Header, type TopNavSection } from "./components/Header.tsx";
import { InningsSummaryCard } from "./components/InningsSummaryCard.tsx";
import { MatchTicker } from "./components/MatchTicker.tsx";
import {
  LeaderboardCard,
  PredictCard,
  PredictionsPanel,
} from "./components/PredictionsPanel.tsx";
import { RealMatchesPanel } from "./components/RealMatchesPanel.tsx";
import { Scoreboard } from "./components/Scoreboard.tsx";
import { ScorecardTables } from "./components/ScorecardTables.tsx";
import { useAuth } from "./hooks/useAuth.ts";
import { useMatchRealtime } from "./hooks/useMatchRealtime.ts";
import type { MatchListItem } from "./types.ts";

type MainTab = "feed" | "scorecard" | "insights" | "chat" | "real" | "predict" | "ask";
type Theme = "dark" | "light";

export default function App() {
  const [matches, setMatches] = useState<MatchListItem[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("match") || "demo";
  });
  const [activeNav, setActiveNav] = useState<TopNavSection>("live");
  const [mainTab, setMainTab] = useState<MainTab>("feed");
  const [showAiBadges, setShowAiBadges] = useState(true);
  const [selectedRealMatchId, setSelectedRealMatchId] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthModalMode>("login");
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return localStorage.getItem("krikbuzz.theme") === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });

  const auth = useAuth();
  const rt = useMatchRealtime(selectedMatchId);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem("krikbuzz.theme", theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    api
      .listMatches()
      .then((res) => setMatches(res.matches))
      .catch(() => {});
  }, [selectedMatchId, rt.snapshot?.summary.runs]);

  const currentOverBalls = useMemo(() => {
    if (!rt.snapshot || rt.balls.length === 0) return [];
    const activeInn = rt.snapshot.match.currentInnings;
    const innBalls = rt.balls.filter((b) => b.innings === activeInn);
    if (innBalls.length === 0) return [];
    const latestOver = innBalls[0].over;
    return innBalls
      .filter((b) => b.over === latestOver)
      .slice()
      .sort((a, b) => a.seq - b.seq);
  }, [rt.balls, rt.snapshot]);

  function openAuth(mode: AuthModalMode = "login") {
    setAuthMode(mode);
    setAuthOpen(true);
  }

  function handleTopNav(section: TopNavSection) {
    setActiveNav(section);
    if (section === "live") {
      setMainTab("feed");
    } else if (section === "matches") {
      setMainTab("real");
    } else if (section === "leaderboard") {
      setMainTab("predict");
    } else if (section === "insights") {
      setMainTab("insights");
    }
  }

  const tabs: Array<{
    id: MainTab;
    label: string;
    icon: typeof MessageSquareText;
    count?: number;
    mobileOnly?: boolean;
  }> = [
    { id: "feed", label: "Commentary", icon: MessageSquareText },
    { id: "scorecard", label: "Scorecard", icon: BarChart3 },
    { id: "insights", label: "Insights", icon: Sparkles },
    { id: "chat", label: "Chat", icon: MessageSquare, count: rt.chatMessages.length },
    { id: "real", label: "Matches", icon: Globe, mobileOnly: true },
    { id: "predict", label: "Predict", icon: Trophy, mobileOnly: true },
    { id: "ask", label: "Ask", icon: Sparkles, mobileOnly: true },
  ];

  return (
    <div className="min-h-screen pb-16 lg:pb-10">
      <Header
        activeNav={activeNav}
        onSelectNav={handleTopNav}
        selectedMatchId={selectedMatchId}
        connection={rt.connection}
        instanceId={rt.instanceId}
        user={auth.user}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
        onOpenAuth={openAuth}
        onLogout={auth.logout}
      />

      <MatchTicker
        matches={matches}
        selectedMatchId={selectedMatchId}
        onSelectMatch={(id) => {
          setSelectedMatchId(id);
          setSelectedRealMatchId(null);
          setActiveNav("live");
          if (mainTab === "real") setMainTab("feed");
        }}
        onSelectRealMatch={(realId) => {
          setSelectedRealMatchId(realId);
          setActiveNav("matches");
          setMainTab("real");
        }}
      />

      <main className="mx-auto w-full max-w-[1280px] overflow-x-clip px-3 pt-4 sm:px-5">
        {rt.loading && !rt.snapshot ? (
          <div className="space-y-4" aria-busy="true" aria-label="Loading match centre">
            <div className="kb-card h-64 animate-pulse rounded-2xl" />
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="space-y-2.5 lg:col-span-8">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="kb-card h-16 animate-pulse rounded-2xl" />
                ))}
              </div>
              <div className="kb-card hidden h-80 animate-pulse rounded-2xl lg:col-span-4 lg:block" />
            </div>
          </div>
        ) : rt.error && !rt.snapshot ? (
          <div
            role="alert"
            className="kb-card mx-auto mt-10 max-w-md rounded-2xl p-6 text-center"
            style={{ borderColor: "var(--danger)" }}
          >
            <AlertTriangle
              className="mx-auto h-7 w-7"
              style={{ color: "var(--danger)" }}
              aria-hidden="true"
            />
            <h1 className="mt-3 text-base font-bold">Couldn&apos;t load match</h1>
            <p className="kb-muted mt-1 text-xs">{rt.error}</p>
            <button
              type="button"
              onClick={() => void rt.refreshSnapshot()}
              className="kb-btn-primary mt-4 rounded-xl px-4 py-2 text-xs font-bold"
            >
              Try again
            </button>
          </div>
        ) : (
          rt.snapshot && (
            <div className="grid w-full min-w-0 gap-4 lg:grid-cols-12">
              {/* Left main column */}
              <div className="min-w-0 w-full space-y-4 lg:col-span-8">
                <Scoreboard
                  snapshot={rt.snapshot}
                  latestBall={rt.balls[0] ?? null}
                  isFromCache={rt.isFromCache}
                  cachedAt={rt.cachedAt}
                  replayedCount={rt.replayedCount}
                  currentOverBalls={currentOverBalls}
                  theme={theme}
                />

                {auth.user?.role === "admin" && <AdminControls matchId={selectedMatchId} />}

                {/* Unified Tabbed Panel (Commentary · Scorecard · Insights · Chat) */}
                <div className="kb-card w-full min-w-0 overflow-hidden rounded-2xl">
                  <div
                    className="kb-divider flex w-full min-w-0 flex-wrap items-center justify-between gap-2 border-b px-2 sm:px-3"
                    style={{ backgroundColor: "color-mix(in srgb, var(--elevated) 55%, var(--card))" }}
                  >
                    <div
                      role="tablist"
                      aria-label="Match views"
                      className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto slim-scroll"
                    >
                      {tabs.map((tab) => {
                        const Icon = tab.icon;
                        const active = mainTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            role="tab"
                            aria-selected={active}
                            type="button"
                            onClick={() => {
                              setMainTab(tab.id);
                              if (tab.id === "real") setActiveNav("matches");
                              else if (tab.id === "insights") setActiveNav("insights");
                              else if (tab.id === "predict") setActiveNav("leaderboard");
                              else setActiveNav("live");
                            }}
                            style={
                              active
                                ? {
                                    borderColor: "var(--accent)",
                                    color: "var(--accent-ink)",
                                    backgroundColor: "var(--accent-soft)",
                                  }
                                : undefined
                            }
                            className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-3 text-xs font-semibold transition ${
                              tab.mobileOnly ? "lg:hidden" : ""
                            } ${
                              active ? "" : "border-transparent kb-muted hover:text-[var(--text)]"
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                            {tab.label}
                            {typeof tab.count === "number" && (
                              <span
                                className="font-num rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none"
                                style={{
                                  backgroundColor: "var(--accent-soft)",
                                  color: "var(--accent-ink)",
                                }}
                              >
                                {tab.count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Working AI Commentary badge toggle */}
                    {mainTab === "feed" && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={showAiBadges}
                        onClick={() => setShowAiBadges((prev) => !prev)}
                        className="kb-elevated hidden shrink-0 items-center gap-2 rounded-full px-2.5 py-1 text-[11px] font-semibold transition hover:border-[var(--accent)] sm:inline-flex"
                      >
                        <Sparkles
                          className="h-3 w-3"
                          style={{ color: showAiBadges ? "var(--accent-ink)" : "var(--text-muted)" }}
                          aria-hidden="true"
                        />
                        <span>AI Commentary</span>
                        <span
                          className="relative inline-flex h-4 w-7 items-center rounded-full transition-colors"
                          style={{
                            backgroundColor: showAiBadges ? "var(--accent)" : "var(--border)",
                          }}
                        >
                          <span
                            className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                              showAiBadges ? "translate-x-3.5" : "translate-x-0.5"
                            }`}
                          />
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Active tab panel body */}
                  <div role="tabpanel">
                    {mainTab === "feed" && (
                      <BallFeed
                        balls={rt.balls}
                        loading={rt.loading}
                        showAiBadges={showAiBadges}
                      />
                    )}
                    {mainTab === "scorecard" && (
                      <div className="p-3 sm:p-4">
                        <ScorecardTables inningsList={rt.snapshot.innings} />
                      </div>
                    )}
                    {mainTab === "insights" && (
                      <div className="space-y-3 p-3 sm:p-4">
                        {rt.summaries.length > 0 ? (
                          <InningsSummaryCard summaries={rt.summaries} />
                        ) : (
                          <div className="kb-elevated kb-muted rounded-xl p-6 text-center text-xs">
                            AI innings summaries appear automatically at the end of each innings.
                          </div>
                        )}
                      </div>
                    )}
                    {mainTab === "chat" && (
                      <div className="p-3 sm:p-4">
                        <FanChatPanel
                          matchId={selectedMatchId}
                          matchLabel={`${rt.snapshot.match.teamAShort} vs ${rt.snapshot.match.teamBShort}`}
                          messages={rt.chatMessages}
                          user={auth.user}
                          onRequireAuth={() => openAuth("login")}
                        />
                      </div>
                    )}
                    {mainTab === "real" && (
                      <div className="p-3 sm:p-4">
                        <RealMatchesPanel
                          selectedRealMatchId={selectedRealMatchId}
                          onSelectRealMatch={setSelectedRealMatchId}
                          onOpenDemoMatch={() => {
                            setSelectedMatchId("demo");
                            setActiveNav("live");
                            setMainTab("feed");
                          }}
                        />
                      </div>
                    )}
                    {mainTab === "predict" && (
                      <div className="p-3 sm:p-4">
                        <PredictionsPanel
                          matchId={selectedMatchId}
                          snapshot={rt.snapshot}
                          leaderboard={rt.leaderboard}
                          lastScored={rt.lastScored}
                          user={auth.user}
                          onRequireAuth={() => openAuth("login")}
                        />
                      </div>
                    )}
                    {mainTab === "ask" && (
                      <div className="p-3 sm:p-4">
                        <AskMatchPanel matchId={selectedMatchId} />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Stacked broadcast right sidebar on desktop */}
              <aside className="hidden min-w-0 space-y-4 lg:col-span-4 lg:block">
                <AskMatchPanel matchId={selectedMatchId} />
                <PredictCard
                  matchId={selectedMatchId}
                  snapshot={rt.snapshot}
                  lastScored={rt.lastScored}
                  user={auth.user}
                  onRequireAuth={() => openAuth("login")}
                />
                <LeaderboardCard
                  leaderboard={rt.leaderboard}
                  user={auth.user}
                  maxRows={5}
                  onViewAll={() => {
                    setActiveNav("leaderboard");
                    setMainTab("predict");
                  }}
                />
              </aside>
            </div>
          )
        )}
      </main>

      <AuthModal
        open={authOpen}
        initialMode={authMode}
        onClose={() => setAuthOpen(false)}
        onLogin={auth.login}
        onSignup={auth.signup}
      />
    </div>
  );
}
