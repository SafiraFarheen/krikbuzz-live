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
 * Shared color-coded delivery indicator used across Scoreboard recent strip
 * and the ball-by-ball Commentary feed.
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
      backgroundColor: "var(--danger-soft)",
      color: "var(--danger)",
      border: "1px solid var(--danger)",
    };
  } else if (event === "SIX") {
    style = {
      backgroundColor: "var(--accent)",
      color: "#06211A",
      border: "1px solid var(--accent)",
    };
  } else if (event === "FOUR") {
    style = {
      backgroundColor: "var(--boundary-four-soft)",
      color: "var(--boundary-four)",
      border: "1px solid var(--boundary-four)",
    };
  } else if (!isLegal) {
    style = {
      backgroundColor: "var(--extra-soft)",
      color: "var(--extra)",
      border: "1px solid rgba(251, 191, 36, 0.35)",
    };
  } else if (totalRuns === 0) {
    style = {
      backgroundColor: "var(--elevated)",
      color: "var(--text-muted)",
      border: "1px solid var(--border)",
    };
  } else {
    style = {
      backgroundColor: "var(--elevated)",
      color: "var(--text)",
      border: "1px solid var(--border)",
    };
  }

  const sizeClass =
    size === "md"
      ? "h-7 min-w-7 rounded-md px-1.5 text-[11px]"
      : "h-6 min-w-6 rounded-md px-1.5 text-[10px]";

  return (
    <span
      title={title}
      style={style}
      className={`font-num inline-flex shrink-0 items-center justify-center font-semibold transition-colors ${sizeClass}`}
    >
      {label}
    </span>
  );
}
