import { useState, type FormEvent } from "react";
import { Mic, MicOff, Send, Sparkles } from "lucide-react";
import { api, ApiError } from "../api/client.ts";
import { useVoiceInput } from "../hooks/useVoiceInput.ts";

interface AskMatchPanelProps {
  matchId: string;
}

interface QaItem {
  id: number;
  question: string;
  answer: string;
  source: "gemini" | "grounded-engine";
  verified: boolean;
}

const QUICK_QUESTIONS = [
  "Who is the top scorer?",
  "Most wickets?",
  "Current run rate?",
  "How many sixes?",
];

export function AskMatchPanel({ matchId }: AskMatchPanelProps) {
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<QaItem[]>([]);

  async function submitQuestion(qText: string) {
    const clean = qText.trim();
    if (!clean || asking) return;
    setAsking(true);
    setError(null);
    try {
      const res = await api.askMatch(matchId, clean);
      setHistory((prev) => [
        {
          id: Date.now(),
          question: clean,
          answer: res.answer,
          source: res.source,
          verified: res.verified,
        },
        ...prev.slice(0, 6),
      ]);
      setQuestion("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not answer right now.");
    } finally {
      setAsking(false);
    }
  }

  const voice = useVoiceInput((transcript) => {
    setQuestion(transcript);
    void submitQuestion(transcript);
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void submitQuestion(question);
  }

  return (
    <section aria-label="Ask the match" className="kb-card overflow-hidden rounded-2xl p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Sparkles className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <h3 className="truncate text-sm font-bold tracking-tight">Ask the Match</h3>
        </div>
        <span className="kb-elevated kb-muted shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold">
          DB-grounded
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
        <div className="relative flex min-w-0 flex-1 items-center">
          <label htmlFor="ask-input" className="sr-only">
            Ask about scores, players, or match
          </label>
          <input
            id="ask-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about scores, players, or match…"
            className="kb-input w-full rounded-xl py-2 pl-3 pr-9 text-xs"
          />
          {voice.supported && (
            <button
              type="button"
              onClick={voice.toggle}
              aria-label={voice.listening ? "Stop voice input" : "Ask by voice"}
              title={voice.listening ? "Listening…" : "Voice question"}
              className="kb-muted absolute right-1.5 rounded-lg p-1.5 transition hover:text-[var(--text)]"
              style={voice.listening ? { color: "var(--danger)" } : undefined}
            >
              {voice.listening ? (
                <MicOff className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
              ) : (
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={asking || !question.trim()}
          aria-label="Send question"
          className="kb-btn-primary inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </form>

      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={asking}
            onClick={() => void submitQuestion(q)}
            className="kb-elevated truncate rounded-full px-2.5 py-1.5 text-[10px] font-medium transition hover:border-[var(--accent)] disabled:opacity-40"
          >
            {q}
          </button>
        ))}
      </div>

      {(error || voice.error) && (
        <p role="alert" className="mt-2.5 break-words text-xs" style={{ color: "var(--danger)" }}>
          {error || voice.error}
        </p>
      )}

      {asking && (
        <div className="kb-elevated mt-3 h-12 animate-pulse rounded-xl" aria-busy="true" />
      )}

      {history.length > 0 && (
        <div className="mt-3 max-h-[210px] space-y-2 overflow-y-auto slim-scroll">
          {history.map((item) => (
            <div key={item.id} className="space-y-1 text-xs">
              <div className="flex justify-end">
                <span
                  className="max-w-[85%] break-words rounded-xl rounded-tr-sm px-2.5 py-1 font-medium"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    border: "1px solid var(--accent-secondary)",
                  }}
                >
                  {item.question}
                </span>
              </div>
              <div className="kb-elevated rounded-xl rounded-tl-sm px-3 py-2 leading-relaxed">
                <p className="kb-secondary break-words">{item.answer}</p>
                <div className="font-num kb-muted mt-1 flex items-center gap-2 text-[9px] uppercase">
                  <span>{item.source === "gemini" ? "gemini" : "grounded"}</span>
                  {item.verified && (
                    <span style={{ color: "var(--accent-ink)" }}>verified</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
