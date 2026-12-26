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
    <section aria-label="Ask the match" className="kb-card overflow-hidden rounded-md">
      <div className="kb-subtle kb-divider flex items-center justify-between border-x-0 border-t-0 border-b px-3.5 py-2">
        <h3 className="text-xs font-bold uppercase tracking-wide">Ask the Match</h3>
        <span className="kb-muted text-[10px]">From stored stats only</span>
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
            placeholder="Ask about score, batters, wickets…"
            className="kb-input min-w-0 flex-1 rounded px-2.5 py-1.5 text-xs"
          />
          {voice.supported && (
            <button
              type="button"
              onClick={voice.toggle}
              aria-label={voice.listening ? "Stop voice input" : "Ask by voice"}
              title={voice.listening ? "Listening…" : "Voice question"}
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded ${
                voice.listening
                  ? "bg-red-600 text-white"
                  : "kb-subtle hover:border-[var(--brand)]"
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
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)] disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </form>

        <div className="mt-2 flex flex-wrap gap-1.5">
          {QUICK_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={asking}
              onClick={() => void submitQuestion(q)}
              className="kb-subtle rounded px-2 py-1 text-[10px] font-medium hover:border-[var(--brand)] disabled:opacity-40"
            >
              {q}
            </button>
          ))}
        </div>

        {(error || voice.error) && (
          <p role="alert" className="mt-2 break-words text-xs text-red-600">
            {error || voice.error}
          </p>
        )}

        {asking && <div className="kb-subtle mt-3 h-12 animate-pulse rounded" />}

        {history.length > 0 && (
          <div className="kb-divider mt-3 divide-y border-t">
            {history.map((item) => (
              <div key={item.id} className="py-2.5 text-xs">
                <div className="break-words font-semibold">{item.question}</div>
                <p className="kb-secondary mt-0.5 break-words leading-relaxed">{item.answer}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
