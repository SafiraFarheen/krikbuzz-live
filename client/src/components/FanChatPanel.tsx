import { useEffect, useRef, useState, type FormEvent } from "react";
import { Send, Shield, ShieldAlert, Timer } from "lucide-react";
import { api, ApiError } from "../api/client.ts";
import type { ChatMessageDTO, PublicUser } from "../types.ts";

interface FanChatPanelProps {
  matchId: string;
  matchLabel?: string;
  messages: ChatMessageDTO[];
  user: PublicUser | null;
  onRequireAuth: () => void;
}

const AVATAR_COLORS = [
  { bg: "#00C896", fg: "#04231B" },
  { bg: "#3B82F6", fg: "#FFFFFF" },
  { bg: "#F59E0B", fg: "#1C1302" },
  { bg: "#A855F7", fg: "#FFFFFF" },
  { bg: "#EC4899", fg: "#FFFFFF" },
  { bg: "#06B6D4", fg: "#042228" },
  { bg: "#F97316", fg: "#FFFFFF" },
];

function getAvatarColor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function FanChatPanel({
  matchId,
  matchLabel,
  messages,
  user,
  onRequireAuth,
}: FanChatPanelProps) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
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
      const res = await api.sendChatMessage(matchId, clean);
      setRemaining(res.remaining);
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
      aria-label="Live fan chat room"
      className="kb-card flex h-[460px] flex-col overflow-hidden rounded-2xl"
    >
      {/* Room header */}
      <div
        className="kb-divider flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
        style={{ backgroundColor: "var(--elevated)" }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-sm font-bold tracking-tight">
              {matchLabel ? `${matchLabel} · Fan Chat` : "Fan Chat"}
            </h3>
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-ink)" }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full live-dot"
                style={{ backgroundColor: "var(--accent)" }}
                aria-hidden="true"
              />
              Live room
            </span>
          </div>
        </div>
        <span className="font-num kb-muted shrink-0 text-[10px]">
          {remaining !== null ? `${remaining} left/10s · ` : ""}AI moderated · 5/10s
        </span>
      </div>

      {/* WhatsApp-style message stream with colored initial avatars */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4 slim-scroll">
        {messages.length === 0 ? (
          <div className="kb-muted flex h-full flex-col items-center justify-center gap-1 text-center text-xs">
            <p className="font-semibold" style={{ color: "var(--text-secondary)" }}>
              No messages yet
            </p>
            <p>React to the match in real time with other fans.</p>
          </div>
        ) : (
          messages.map((m) => {
            const mine = user?.id === m.userId;
            const avatar = getAvatarColor(m.userName);
            const initial = m.userName.trim().charAt(0).toUpperCase() || "?";

            return (
              <div
                key={m.id}
                className={`flex items-start gap-2.5 ${mine ? "flex-row-reverse" : ""}`}
              >
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold"
                  style={{ backgroundColor: avatar.bg, color: avatar.fg }}
                >
                  {initial}
                </span>

                <div
                  className={`flex min-w-0 max-w-[82%] flex-col ${mine ? "items-end" : "items-start"}`}
                >
                  <div className="kb-muted mb-1 flex items-center gap-1.5 text-[10px]">
                    <span
                      className="max-w-[140px] truncate font-semibold"
                      style={{ color: "var(--text)" }}
                    >
                      {mine ? "You" : m.userName}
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
                    className={`break-words rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed ${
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
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Moderation (422) & rate-limit (429) alerts */}
      {error && (
        <div
          role="alert"
          className="mx-3 mb-2 flex items-center gap-2 rounded-xl px-3 py-2 text-xs"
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

      {/* Composer */}
      <form onSubmit={handleSubmit} className="kb-divider border-t p-3">
        {user ? (
          <div className="flex gap-2">
            <label htmlFor="chat-input" className="sr-only">
              Write a message
            </label>
            <input
              id="chat-input"
              type="text"
              value={text}
              maxLength={400}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write a message..."
              className="kb-input min-w-0 flex-1 rounded-full px-4 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send message"
              className="kb-btn-primary inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onRequireAuth}
            className="kb-accent-soft w-full rounded-full py-2.5 text-xs font-bold transition hover:opacity-90"
          >
            Log in to join {matchLabel ? `${matchLabel} ` : ""}fan chat
          </button>
        )}
      </form>
    </section>
  );
}
