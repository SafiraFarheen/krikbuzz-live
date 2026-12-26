import { useEffect, useRef, useState, type FormEvent } from "react";
import { Send, ShieldAlert, ShieldCheck, Timer } from "lucide-react";
import { api, ApiError } from "../api/client.ts";
import type { ChatMessageDTO, PublicUser } from "../types.ts";

interface FanChatPanelProps {
  matchId: string;
  messages: ChatMessageDTO[];
  user: PublicUser | null;
  onRequireAuth: () => void;
}

export function FanChatPanel({ matchId, messages, user, onRequireAuth }: FanChatPanelProps) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<{ kind: "mod" | "rate" | "err"; text: string } | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const clean = text.trim();
    if (!clean) return;

    setSending(true);
    setError(null);
    try {
      await api.sendChatMessage(matchId, clean);
      setText("");
    } catch (err) {
      if (err instanceof ApiError) {
        setError({
          kind: err.status === 422 ? "mod" : err.status === 429 ? "rate" : "err",
          text: err.message,
        });
      } else {
        setError({ kind: "err", text: "Failed to send message." });
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      aria-label="Live fan chat"
      className="kb-card flex h-[440px] flex-col overflow-hidden rounded-md"
    >
      <div className="kb-subtle kb-divider flex items-center justify-between gap-2 border-x-0 border-t-0 border-b px-4 py-2.5">
        <h3 className="text-sm font-bold">Fan Chat</h3>
        <span className="kb-muted shrink-0 text-[10px] font-medium">
          AI moderated · 5/10s
        </span>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3 slim-scroll">
        {messages.length === 0 ? (
          <div className="kb-muted flex h-full items-center justify-center text-center text-xs">
            No messages yet. Start the conversation!
          </div>
        ) : (
          messages.map((m) => {
            const mine = user?.id === m.userId;
            return (
              <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                <div className="kb-muted mb-0.5 flex items-center gap-1 text-[10px]">
                  <span className="max-w-[140px] truncate font-semibold text-[var(--fg)]">
                    {m.userName}
                  </span>
                  {m.userRole === "admin" && (
                    <ShieldCheck className="h-3 w-3 shrink-0 text-amber-500" aria-label="Admin" />
                  )}
                  <span className="shrink-0">
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <div
                  className={`max-w-[85%] break-words rounded-2xl px-3 py-1.5 text-xs leading-relaxed ${
                    mine
                      ? "kb-brand-soft rounded-tr-sm font-medium"
                      : "kb-subtle rounded-tl-sm"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div
          role="alert"
          className={`mx-3 mb-2 flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs ${
            error.kind === "rate"
              ? "border border-amber-300 bg-amber-500/10 text-amber-700"
              : "border border-red-300 bg-red-500/10 text-red-600"
          }`}
        >
          {error.kind === "rate" ? (
            <Timer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="min-w-0 break-words">{error.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="kb-divider border-t p-2.5">
        {user ? (
          <div className="flex gap-2">
            <label htmlFor="chat-input" className="sr-only">
              Chat message
            </label>
            <input
              id="chat-input"
              type="text"
              value={text}
              maxLength={400}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write a message…"
              className="kb-input min-w-0 flex-1 rounded-xl px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send message"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand)] text-white transition hover:bg-[var(--brand-hover)] disabled:opacity-40"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onRequireAuth}
            className="kb-brand-soft w-full rounded-xl py-2 text-xs font-semibold transition hover:opacity-90"
          >
            Sign in to join fan chat
          </button>
        )}
      </form>
    </section>
  );
}
