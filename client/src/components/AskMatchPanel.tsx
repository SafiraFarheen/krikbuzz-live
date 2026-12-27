import { useState, type FormEvent } from "react";
import { Mic, MicOff, Send } from "lucide-react";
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
        ...prev.slice(0, 8),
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
    <section aria-label="Ask the match" className="kb-card overflow-hidden rounded-xl">
      <div
        className="kb-divider flex items-center justify-between border-b px-4 py-2.5"
        style={{ backgroundColor: "var(--elevated)" }}
      >
        <h3 className="text-xs font-bold uppercase tracking-wider">Ask the Match</h3>
        <span className="font-num kb-muted text-[10px]">DB-grounded</span>
      </div>

      <div className="p-3.5">
        <form onSubmit={handleSubmit} className="flex gap-1.5">
          <label htmlFor="ask-input" className="sr-only">
            Ask a question about the match
          </label>
          <input
            id="ask-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about scores, batters, wickets…"
            className="kb-input min-w-0 flex-1 rounded-lg px-3 py-2 text-xs"
          />
          {voice.supported && (
            <button
              type="button"
              onClick={voice.toggle}
              aria-label={voice.listening ? "Stop voice input" : "Ask by voice"}
              title={voice.listening ? "Listening…" : "Voice question"}
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition ${
                voice.listening ? "kb-danger-soft animate-pulse" : "kb-elevated hover:border-[var(--accent)]"
              }`}
            >
              {voice.listening ? (
                <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          <button
            type="submit"
            disabled={asking || !question.trim()}
            aria-label="Send question"
            className="kb-btn-primary inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </form>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {QUICK_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={asking}
              onClick={() => void submitQuestion(q)}
              className="kb-elevated rounded-full px-2.5 py-1 text-[10px] font-medium transition hover:border-[var(--accent)] disabled:opacity-40"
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
          <div className="kb-elevated mt-3 h-14 animate-pulse rounded-lg" aria-busy="true" />
        )}

        {history.length > 0 && (
          <div className="mt-3 space-y-2.5">
            {history.map((item) => (
              <div key={item.id} className="space-y-1.5 text-xs">
                <div className="flex justify-end">
                  <div
                    className="max-w-[85%] break-words rounded-xl rounded-tr-sm px-3 py-1.5 font-medium"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      border: "1px solid var(--accent-secondary)",
                    }}
                  >
                    {item.question}
                  </div>
                </div>
                <div className="flex justify-start">
                  <div className="kb-elevated max-w-[92%] break-words rounded-xl rounded-tl-sm px-3 py-2 leading-relaxed">
                    <p className="kb-secondary">{item.answer}</p>
                    <div className="font-num kb-muted mt-1.5 flex items-center gap-2 text-[10px]">
                      <span>{item.source === "gemini" ? "gemini" : "grounded"}</span>
                      {item.verified && (
                        <span style={{ color: "var(--accent-ink)" }}>verified</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
