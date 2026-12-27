import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, Shield, X } from "lucide-react";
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
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(null);
      setEmail("");
      setShowPassword(false);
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
      setShowPassword(false);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="kb-card w-full max-w-sm rounded-2xl p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <h2 id="auth-modal-title" className="text-base font-bold tracking-tight">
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
            className="kb-muted rounded-lg p-1 transition hover:bg-[var(--elevated)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="kb-elevated mt-4 grid grid-cols-3 rounded-xl p-1 text-xs font-semibold">
          {(
            [
              { id: "login", label: "Fan Login" },
              { id: "signup", label: "Sign up" },
              { id: "admin", label: "Admin" },
            ] as const
          ).map((t) => {
            const active = mode === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setMode(t.id);
                  setEmail("");
                  setShowPassword(false);
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 transition ${
                  active ? "kb-btn-primary" : "kb-muted hover:text-[var(--text)]"
                }`}
              >
                {t.id === "admin" && <Shield className="h-3 w-3" aria-hidden="true" />}
                {t.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {mode === "signup" && (
            <div>
              <label htmlFor="auth-name" className="mb-1 block text-xs font-semibold">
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
            <label htmlFor="auth-email" className="mb-1 block text-xs font-semibold">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="kb-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="mb-1 block text-xs font-semibold">
              Password
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="kb-input w-full rounded-xl py-2 pl-3 pr-10 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                title={showPassword ? "Hide password" : "Show password"}
                className="kb-muted absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 transition hover:bg-[var(--card)] hover:text-[var(--text)]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" className="kb-danger-soft rounded-xl px-3 py-2 text-xs">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="kb-btn-primary w-full rounded-xl py-2.5 text-sm font-bold"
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
