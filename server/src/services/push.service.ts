import * as webpushNs from "web-push";
import type { BallRecord } from "@krikbuzz/shared";
import { env } from "../config/env.js";
import type { ScoreboardSummary } from "../domain/cricket.js";
import { prisma } from "../lib/prisma.js";

// Handle CommonJS/ESM interop across both tsx (dev) and compiled Node 22 (prod)
const webpush: typeof webpushNs =
  typeof webpushNs.setVapidDetails === "function"
    ? webpushNs
    : (webpushNs as unknown as { default: typeof webpushNs }).default;

const pushConfigured = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);

if (pushConfigured) {
  webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
}

export function isPushEnabled(): boolean {
  return pushConfigured;
}

export function getVapidPublicKey(): string | null {
  return pushConfigured ? env.VAPID_PUBLIC_KEY : null;
}

export async function savePushSubscription(params: {
  endpoint: string;
  p256dh: string;
  auth: string;
  userId?: string;
  matchId?: string;
}): Promise<void> {
  await prisma.pushSubscription.upsert({
    where: { endpoint: params.endpoint },
    update: {
      p256dh: params.p256dh,
      auth: params.auth,
      userId: params.userId ?? null,
      matchId: params.matchId ?? null,
    },
    create: {
      endpoint: params.endpoint,
      p256dh: params.p256dh,
      auth: params.auth,
      userId: params.userId ?? null,
      matchId: params.matchId ?? null,
    },
  });
}

export async function sendWicketPushAlerts(
  ball: BallRecord,
  summary: ScoreboardSummary
): Promise<void> {
  if (!pushConfigured || !ball.isWicket) return;

  const subs = await prisma.pushSubscription.findMany({
    where: {
      OR: [{ matchId: null }, { matchId: ball.matchId }],
    },
    select: { id: true, endpoint: true, p256dh: true, auth: true },
  });

  if (subs.length === 0) return;

  const payload = JSON.stringify({
    title: `WICKET! ${ball.battingTeam} ${summary.runs}/${summary.wickets}`,
    body: `${ball.dismissedPlayer || ball.batsman} (${ball.wicketType || "out"}) b ${ball.bowler} — ${summary.overs} ov`,
    url: `/?match=${encodeURIComponent(ball.matchId)}`,
    tag: `wicket-${ball.matchId}-${ball.seq}`,
  });

  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload
        );
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
        }
      }
    })
  );
}
