import { useEffect, useRef, useState, type FormEvent } from "react";
import { Send, Shield, ShieldAlert, Timer } from "lucide-react";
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
      className="kb-card flex h-[450px] flex-col overflow-hidden rounded-xl"
    >
      <div
        className="kb-divider flex items-center justify-between gap-2 border-b px-4 py-2.5"
        style={{ backgroundColor: "var(--elevated)" }}
      >
        <h3 className="text-xs font-bold uppercase tracking-wider">Fan Chat</h3>
        <span className="font-num kb-muted shrink-0 text-[10px]">AI mod · 5/10s</span>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3.5 slim-scroll">
        {messages.length === 0 ? (
          <div className="kb-muted flex h-full items-center justify-center text-center text-xs">
            No messages yet. Start the match thread.
          </div>
        ) : (
          messages.map((m) => {
            const mine = user?.id === m.userId;
            return (
              <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                <div className="kb-muted mb-1 flex items-center gap-1.5 text-[10px]">
                  <span className="max-w-[140px] truncate font-semibold" style={{ color: "var(--text)" }}>
                    {m.userName}
                  </span>
                  {m.userRole === "admin" && (
                    <Shield
                      className="h-3 w-3 shrink-0"
                      style={{ color: "var(--accent-ink)" }}
                      aria-label="Admin"
                    />
                  )}
                  <span className="font-num shrink-0">
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <div
                  className={`max-w-[85%] break-words rounded-xl px-3 py-2 text-xs leading-relaxed ${
                    mine ? "rounded-tr-sm" : "kb-elevated rounded-tl-sm"
                  }`}
                  style={
                    mine
                      ? {
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--text)",
                          border: "1px solid var(--accent-secondary)",
                        }
                      : undefined
                  }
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
          className="mx-3 mb-2 flex items-center gap-2 rounded-lg px-3 py-2 text-xs"
          style={
            error.kind === "rate"
              ? { backgroundColor: "var(--extra-soft)", color: "var(--extra)" }
              : { backgroundColor: "var(--danger-soft)", color: "var(--danger)" }
          }
        >
          {error.kind === "rate" ? (
            <Timer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="min-w-0 break-words">{error.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="kb-divider border-t p-3">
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
              className="kb-input min-w-0 flex-1 rounded-lg px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send message"
              className="kb-btn-primary inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onRequireAuth}
            className="kb-accent-soft w-full rounded-lg py-2 text-xs font-semibold transition hover:opacity-90"
          >
            Log in to join fan chat
          </button>
        )}
      </form>
    </section>
  );
}
