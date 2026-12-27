import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { api } from "./api/client.ts";
import { AdminControls } from "./components/AdminControls.tsx";
import { AskMatchPanel } from "./components/AskMatchPanel.tsx";
import { AuthModal, type AuthModalMode } from "./components/AuthModal.tsx";
import { BallFeed } from "./components/BallFeed.tsx";
import { FanChatPanel } from "./components/FanChatPanel.tsx";
import { Header } from "./components/Header.tsx";
import { InningsSummaryCard } from "./components/InningsSummaryCard.tsx";
import { MatchTicker } from "./components/MatchTicker.tsx";
import { PredictionsPanel } from "./components/PredictionsPanel.tsx";
import { RealMatchesPanel } from "./components/RealMatchesPanel.tsx";
import { Scoreboard } from "./components/Scoreboard.tsx";
import { ScorecardTables } from "./components/ScorecardTables.tsx";
import { useAuth } from "./hooks/useAuth.ts";
import { useMatchRealtime } from "./hooks/useMatchRealtime.ts";
import type { MatchListItem } from "./types.ts";

type MainTab = "feed" | "scorecard" | "real" | "predict" | "chat" | "ask";
type RailTab = "predict" | "chat" | "ask";
type Theme = "dark" | "light";

export default function App() {
  const [matches, setMatches] = useState<MatchListItem[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("match") || "demo";
  });
  const [mainTab, setMainTab] = useState<MainTab>("feed");
  const [railTab, setRailTab] = useState<RailTab>("predict");
  const [selectedRealMatchId, setSelectedRealMatchId] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthModalMode>("login");
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return localStorage.getItem("krikbuzz.theme") === "dark" ? "dark" : "light";
    } catch {
      return "light";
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

  function openAuth(mode: AuthModalMode = "login") {
    setAuthMode(mode);
    setAuthOpen(true);
  }

  const tabs: Array<{ id: MainTab; label: string; mobileOnly?: boolean }> = [
    { id: "feed", label: "Commentary" },
    { id: "scorecard", label: "Scorecard" },
    { id: "real", label: "Real Matches" },
    { id: "predict", label: "Predict", mobileOnly: true },
    { id: "chat", label: "Chat", mobileOnly: true },
    { id: "ask", label: "Ask", mobileOnly: true },
  ];

  return (
    <div className="min-h-screen pb-20 lg:pb-8">
      <Header
        matches={matches}
        selectedMatchId={selectedMatchId}
        onSelectMatch={setSelectedMatchId}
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
          if (mainTab === "real") setMainTab("feed");
        }}
        onSelectRealMatch={(realId) => {
          setSelectedRealMatchId(realId);
          setMainTab("real");
        }}
      />

      <main className="mx-auto w-full max-w-6xl overflow-x-clip px-3 pt-3 sm:px-4 sm:pt-4">
        {rt.loading && !rt.snapshot ? (
          <div className="space-y-4" aria-busy="true" aria-label="Loading match centre">
            <div className="h-52 animate-pulse rounded-2xl bg-slate-800/60" />
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="space-y-2.5 lg:col-span-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-800/50" />
                ))}
              </div>
              <div className="hidden h-72 animate-pulse rounded-2xl bg-slate-800/50 lg:block" />
            </div>
          </div>
        ) : rt.error && !rt.snapshot ? (
          <div
            role="alert"
            className="mx-auto mt-10 max-w-md rounded-2xl border border-rose-500/30 bg-rose-950/20 p-6 text-center"
          >
            <AlertTriangle className="mx-auto h-8 w-8 text-rose-400" aria-hidden="true" />
            <h1 className="mt-3 text-base font-bold text-white">Couldn&apos;t load match</h1>
            <p className="mt-1 text-xs text-slate-300">{rt.error}</p>
            <button
              type="button"
              onClick={() => void rt.refreshSnapshot()}
              className="mt-4 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              Try again
            </button>
          </div>
        ) : (
          rt.snapshot && (
            <div className="grid w-full min-w-0 gap-4 lg:grid-cols-12">
              {/* Left primary column */}
              <div className="min-w-0 w-full space-y-3.5 lg:col-span-7 xl:col-span-8">
                <Scoreboard
                  snapshot={rt.snapshot}
                  latestBall={rt.balls[0] ?? null}
                  isFromCache={rt.isFromCache}
                  cachedAt={rt.cachedAt}
                  replayedCount={rt.replayedCount}
                />

                {auth.user?.role === "admin" && <AdminControls matchId={selectedMatchId} />}

                {/* G2 AI Innings Summaries */}
                <InningsSummaryCard summaries={rt.summaries} />

                {/* Editorial underline tab bar (like Cricbuzz) */}
                <div
                  role="tablist"
                  aria-label="Match views"
                  className="kb-divider flex w-full min-w-0 gap-0.5 overflow-x-auto border-b slim-scroll"
                >
                  {tabs.map((tab) => {
                    const active = mainTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        role="tab"
                        aria-selected={active}
                        type="button"
                        onClick={() => setMainTab(tab.id)}
                        className={`shrink-0 border-b-2 px-2.5 py-2.5 text-xs font-bold transition focus:outline-none sm:px-3.5 ${
                          tab.mobileOnly ? "lg:hidden" : ""
                        } ${
                          active
                            ? "border-[var(--brand)] text-[var(--brand-ink)]"
                            : "border-transparent kb-muted hover:text-[var(--fg)]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Active primary tab content */}
                <div role="tabpanel">
                  {mainTab === "feed" && <BallFeed balls={rt.balls} loading={rt.loading} />}
                  {mainTab === "scorecard" && <ScorecardTables inningsList={rt.snapshot.innings} />}
                  {mainTab === "real" && (
                    <RealMatchesPanel
                      selectedRealMatchId={selectedRealMatchId}
                      onSelectRealMatch={setSelectedRealMatchId}
                      onOpenDemoMatch={() => {
                        setSelectedMatchId("demo");
                        setMainTab("feed");
                      }}
                    />
                  )}
                  {mainTab === "predict" && (
                    <div className="lg:hidden">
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
                  {mainTab === "chat" && (
                    <div className="lg:hidden">
                      <FanChatPanel
                        matchId={selectedMatchId}
                        messages={rt.chatMessages}
                        user={auth.user}
                        onRequireAuth={() => openAuth("login")}
                      />
                    </div>
                  )}
                  {mainTab === "ask" && (
                    <div className="lg:hidden">
                      <AskMatchPanel matchId={selectedMatchId} />
                    </div>
                  )}
                </div>
              </div>

              {/* Sticky right rail on desktop */}
              <aside className="hidden min-w-0 space-y-3 lg:col-span-5 lg:block xl:col-span-4">
                <div className="sticky top-[70px] space-y-3">
                  <div
                    role="tablist"
                    aria-label="Interactive match panels"
                    className="kb-card grid grid-cols-3 rounded-md p-0.5"
                  >
                    {(
                      [
                        { id: "predict", label: "Predict" },
                        { id: "chat", label: "Chat" },
                        { id: "ask", label: "Ask" },
                      ] as const
                    ).map((t) => {
                      const active = railTab === t.id;
                      return (
                        <button
                          key={t.id}
                          role="tab"
                          aria-selected={active}
                          type="button"
                          onClick={() => setRailTab(t.id)}
                          className={`rounded-sm py-2 text-xs font-bold transition focus:outline-none ${
                            active
                              ? "bg-[var(--brand)] text-white"
                              : "kb-muted hover:text-[var(--fg)]"
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>

                  {railTab === "predict" && (
                    <PredictionsPanel
                      matchId={selectedMatchId}
                      snapshot={rt.snapshot}
                      leaderboard={rt.leaderboard}
                      lastScored={rt.lastScored}
                      user={auth.user}
                      onRequireAuth={() => openAuth("login")}
                    />
                  )}
                  {railTab === "chat" && (
                    <FanChatPanel
                      matchId={selectedMatchId}
                      messages={rt.chatMessages}
                      user={auth.user}
                      onRequireAuth={() => openAuth("login")}
                    />
                  )}
                  {railTab === "ask" && <AskMatchPanel matchId={selectedMatchId} />}
                </div>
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
