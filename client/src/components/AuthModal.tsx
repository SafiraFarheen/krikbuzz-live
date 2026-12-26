import { useEffect, useState, type FormEvent } from "react";
import { ShieldCheck, X } from "lucide-react";
import { ApiError } from "../api/client.ts";

export type AuthModalMode = "login" | "signup" | "admin";

interface AuthModalProps {
  open: boolean;
  initialMode?: AuthModalMode;
  onClose: () => void;
  onLogin: (email: string, password: string) => Promise<{ role: string }>;
  onSignup: (email: string, password: string, name: string) => Promise<unknown>;
}

export function AuthModal({
  open,
  initialMode = "login",
  onClose,
  onLogin,
  onSignup,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(null);
      if (initialMode === "admin") {
        setEmail("admin@krikbuzz.live");
      } else {
        setEmail("");
      }
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === "signup") {
        await onSignup(email, password, name);
      } else {
        const user = await onLogin(email, password);
        if (mode === "admin" && user.role !== "admin") {
          setError("Signed in, but this account has role 'fan' — not 'admin'.");
          return;
        }
      }
      setPassword("");
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="kb-card w-full max-w-sm rounded-2xl p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <h2 id="auth-modal-title" className="font-display text-lg font-bold">
            {mode === "login"
              ? "Fan Log in"
              : mode === "signup"
                ? "Create Fan Account"
                : "Admin Log in"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="kb-muted rounded-lg p-1 hover:bg-slate-500/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="kb-subtle mt-4 grid grid-cols-3 rounded-xl p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setEmail("");
              setError(null);
            }}
            className={`rounded-lg py-1.5 transition ${
              mode === "login" ? "bg-[var(--brand)] text-white" : "kb-muted"
            }`}
          >
            Fan Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setEmail("");
              setError(null);
            }}
            className={`rounded-lg py-1.5 transition ${
              mode === "signup" ? "bg-[var(--brand)] text-white" : "kb-muted"
            }`}
          >
            Sign up
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("admin");
              setEmail("admin@krikbuzz.live");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 transition ${
              mode === "admin" ? "bg-amber-400 text-slate-950" : "kb-muted"
            }`}
          >
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            Admin
          </button>
        </div>

        {mode === "admin" && (
          <div className="mt-3 rounded-xl border border-amber-400/50 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
            Use the <strong>ADMIN_EMAIL</strong> &amp; <strong>ADMIN_PASSWORD</strong> set in{" "}
            <code>server/.env</code>. Unlocks live simulator controls on the dashboard.
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {mode === "signup" && (
            <div>
              <label htmlFor="auth-name" className="mb-1 block text-xs font-medium">
                Display name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="kb-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="mb-1 block text-xs font-medium">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={mode === "admin" ? "admin@krikbuzz.live" : "you@example.com"}
              className="kb-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="mb-1 block text-xs font-medium">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="kb-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-300 bg-red-500/10 px-3 py-2 text-xs text-red-600"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`w-full rounded-xl py-2.5 text-sm font-bold transition disabled:opacity-50 ${
              mode === "admin"
                ? "bg-amber-400 text-slate-950 hover:bg-amber-300"
                : "bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)]"
            }`}
          >
            {submitting
              ? "Please wait…"
              : mode === "signup"
                ? "Create fan account"
                : mode === "admin"
                  ? "Sign in as Admin"
                  : "Log in"}
          </button>
        </form>
      </div>
    </div>
  );
}
