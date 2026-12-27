import { prisma } from "./lib/prisma.js";
import { realtimeHub, type InningsSummaryDTO } from "./realtime/hub.js";
import { rawWsGateway } from "./realtime/rawWs.js";
import { socketIOGateway } from "./realtime/socketio.js";
import {
  generateBallCommentary,
  generateInningsSummary,
} from "./services/ai.service.js";
import { scoreOverPredictions } from "./services/prediction.service.js";
import { sendWicketPushAlerts } from "./services/push.service.js";
import { matchSimulator } from "./services/simulator.service.js";

/**
 * Registers non-blocking post-commit hooks on the ball simulator so that:
 * - Live ball broadcasts NEVER wait on Gemini API latency.
 * - Completed overs automatically score predictions and push leaderboard updates.
 * - Completed innings generate G2 3-highlight AI summaries.
 * - Wickets trigger optional Web Push notifications.
 */
export function registerSimulatorHooks(): void {
  matchSimulator.setHooks({
    onBallCommitted: async (ball, snapshot) => {
      // 1. Optional wicket push notification (Bonus)
      if (ball.isWicket) {
        void sendWicketPushAlerts(ball, snapshot.summary).catch((err) =>
          console.warn("[push] Wicket alert failed:", err instanceof Error ? err.message : err)
        );
      }

      // 2. Async one-line AI commentary (M6a) — only call Gemini when fans are actually watching
      //    so free-tier daily quota is preserved for live viewers, Q&A, and moderation.
      const hasViewers =
        rawWsGateway.getConnectionCount(ball.matchId) + socketIOGateway.getConnectionCount() > 0;
      const { commentary, source } = await generateBallCommentary(ball, { allowLlm: hasViewers });
      await prisma.ball.update({
        where: { matchId_seq: { matchId: ball.matchId, seq: ball.seq } },
        data: { commentary, commentarySource: source },
      });

      realtimeHub.publish(ball.matchId, {
        type: "commentary",
        matchId: ball.matchId,
        seq: ball.seq,
        commentary,
        source,
      });
    },

    onOverCompleted: async (match, innings, over, overRuns) => {
      const scored = await scoreOverPredictions(match.id, match.cycle, innings, over, overRuns);
      realtimeHub.publish(match.id, {
        type: "prediction_scored",
        matchId: match.id,
        innings,
        over,
        actualRuns: overRuns,
        winningBucket: scored.winningBucket,
        leaderboard: scored.leaderboard,
      });
    },

    onInningsCompleted: async (match, inningsScore) => {
      const summaryData = await generateInningsSummary(match.id, match.cycle, inningsScore);
      const saved = await prisma.inningsSummary.upsert({
        where: {
          matchId_cycle_innings: {
            matchId: match.id,
            cycle: match.cycle,
            innings: inningsScore.innings,
          },
        },
        update: {
          headline: summaryData.headline,
          highlights: summaryData.highlights,
          scoreSummary: summaryData.scoreSummary,
          source: summaryData.source,
        },
        create: {
          matchId: summaryData.matchId,
          cycle: summaryData.cycle,
          innings: summaryData.innings,
          battingTeam: summaryData.battingTeam,
          scoreSummary: summaryData.scoreSummary,
          headline: summaryData.headline,
          highlights: summaryData.highlights,
          source: summaryData.source,
        },
      });

      const dto: InningsSummaryDTO = {
        id: saved.id.toString(),
        matchId: saved.matchId,
        cycle: saved.cycle,
        innings: saved.innings,
        battingTeam: saved.battingTeam,
        scoreSummary: saved.scoreSummary,
        headline: saved.headline,
        highlights: saved.highlights as string[],
        source: saved.source,
        createdAt: saved.createdAt.toISOString(),
      };

      realtimeHub.publish(match.id, {
        type: "innings_summary",
        matchId: match.id,
        summary: dto,
      });
    },
  });
}
