import type { BallEvent } from "../types.ts";

interface DeliveryBadgeProps {
  label: string;
  event: BallEvent;
  isWicket: boolean;
  isLegal: boolean;
  totalRuns: number;
  size?: "sm" | "md";
  title?: string;
}

/**
 * Circular color-coded delivery indicator matching the broadcast mockup:
 * 6 = bright emerald, W = coral red, 4 = electric blue, extras = amber, 0-3 = elevated slate.
 */
export function DeliveryBadge({
  label,
  event,
  isWicket,
  isLegal,
  totalRuns,
  size = "sm",
  title,
}: DeliveryBadgeProps) {
  let style: React.CSSProperties;

  if (isWicket) {
    style = {
      backgroundColor: "#EF4444",
      color: "#FFFFFF",
    };
  } else if (event === "SIX") {
    style = {
      backgroundColor: "#00C896",
      color: "#04231B",
    };
  } else if (event === "FOUR") {
    style = {
      backgroundColor: "#2563EB",
      color: "#FFFFFF",
    };
  } else if (!isLegal) {
    style = {
      backgroundColor: "rgba(245, 158, 11, 0.18)",
      color: "#FBBF24",
      border: "1px solid rgba(251, 191, 36, 0.45)",
    };
  } else if (totalRuns === 0) {
    style = {
      backgroundColor: "var(--elevated)",
      color: "var(--text-muted)",
      border: "1px solid var(--border)",
    };
  } else {
    style = {
      backgroundColor: "#263544",
      color: "#F1F5F9",
      border: "1px solid #354759",
    };
  }

  const sizeClass =
    size === "md"
      ? "h-7 min-w-7 rounded-full px-1.5 text-[11px]"
      : "h-6 min-w-6 rounded-full px-1.5 text-[10px]";

  return (
    <span
      title={title}
      style={style}
      className={`font-num inline-flex shrink-0 items-center justify-center font-bold transition-transform ${sizeClass}`}
    >
      {label}
    </span>
  );
}
