import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { api } from "../api/client.ts";

interface PushToggleProps {
  matchId: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Wicket push alert toggle with clear status feedback. */
export function PushToggle({ matchId }: PushToggleProps) {
  const [available, setAvailable] = useState(false);
  const [vapidKey, setVapidKey] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "subscribed" | "denied" | "error">("idle");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    api
      .getVapidKey()
      .then((res) => {
        if (res.enabled && res.publicKey) {
          setAvailable(true);
          setVapidKey(res.publicKey);
        }
      })
      .catch(() => {});
  }, []);

  if (!available || !vapidKey) return null;

  async function enablePush() {
    if (!vapidKey || status === "subscribed") return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus("denied");
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
      });
      await api.subscribePush(matchId, sub.toJSON());
      setStatus("subscribed");
    } catch {
      setStatus("error");
    } finally {
      setBusy(false);
    }
  }

  const label =
    status === "subscribed"
      ? "Wicket alerts on"
      : status === "denied"
        ? "Notifications blocked in browser settings"
        : status === "error"
          ? "Could not enable alerts"
          : "Enable wicket alerts";

  return (
    <button
      type="button"
      disabled={busy || status === "subscribed"}
      onClick={() => void enablePush()}
      title={label}
      aria-label={label}
      style={
        status === "subscribed"
          ? { backgroundColor: "var(--accent-soft)", color: "var(--accent-ink)" }
          : status === "denied" || status === "error"
            ? { backgroundColor: "var(--extra-soft)", color: "var(--extra)" }
            : undefined
      }
      className="kb-muted inline-flex h-8 w-8 items-center justify-center rounded-lg transition hover:bg-[var(--elevated)] hover:text-[var(--text)]"
    >
      {status === "subscribed" ? (
        <Bell className="h-4 w-4" aria-hidden="true" />
      ) : (
        <BellOff className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}
