import type { MatchFacts } from "./cricket.js";

const ABUSIVE_PATTERNS: RegExp[] = [
  /\b(idiot|moron|stupid|dumbass|asshole|bastard|bitch|fuck|fucking|shithead|motherfucker|dickhead|loser|scumbag|retard|cunt|slut|whore)\b/i,
  /\b(kill yourself|kys|go die|i will kill|beat you up|death threat|hang yourself)\b/i,
  /\b(terrorist|nigger|faggot|chutiya|madarchod|bhenchod|harami|kamina|gandu|saala)\b/i,
];

/** Fast deterministic abuse check (catches obvious profanity/slurs/leetspeak with zero LLM latency). */
export function localModerationCheck(text: string): { allowed: boolean; reason?: string } {
  const normalized = text
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/[!1|]/g, "i")
    .replace(/0/g, "o")
    .replace(/[$5]/g, "s")
    .replace(/3/g, "e");

  for (const re of ABUSIVE_PATTERNS) {
    if (re.test(text) || re.test(normalized)) {
      return { allowed: false, reason: "Message contains abusive or offensive language." };
    }
  }

  return { allowed: true };
}

const UNANSWERABLE_PATTERNS =
  /\b(weather|rain|temperature|humidity|wind|forecast|pitch report|grass|dew|toss|umpire|referee|attendance|crowd size|ticket|prize|salary|net worth|age|birthday|wife|height|last season|last year|previous match|head to head|world cup|ipl \d{4}|who will win|predict who|betting|odds|injury|next match|tomorrow|yesterday)\b/i;

export function isUnanswerableQuestion(question: string): boolean {
  return UNANSWERABLE_PATTERNS.test(question.toLowerCase());
}

/**
 * Extracts every number present inside the DB-derived MatchFacts JSON.
 * Used to verify LLM answers never fabricate statistics.
 */
export function extractAllowedNumbers(facts: MatchFacts): Set<string> {
  const allowed = new Set<string>();
  const raw = JSON.stringify(facts);
  const matches = raw.match(/\d+(?:\.\d+)?/g) ?? [];

  for (const token of matches) {
    allowed.add(token);
    const num = Number(token);
    if (Number.isFinite(num)) {
      allowed.add(String(num));
      allowed.add(num.toFixed(0));
      allowed.add(num.toFixed(1));
      allowed.add(num.toFixed(2));
    }
  }

  // Structural cricket constants allowed in phrasing (e.g. "1st innings", "2nd innings", "6 balls")
  for (const base of ["0", "1", "2", "3", "4", "5", "6", "10"]) {
    allowed.add(base);
  }

  return allowed;
}

/**
 * Returns true if the candidate answer contains any numeric claim absent from `MatchFacts`.
 */
export function hasUnverifiedNumbers(answer: string, facts: MatchFacts): boolean {
  const allowed = extractAllowedNumbers(facts);
  const tokens = answer.match(/\b\d+(?:\.\d+)?\b/g) ?? [];

  for (const token of tokens) {
    if (!allowed.has(token) && !allowed.has(String(Number(token)))) {
      return true;
    }
  }

  return false;
}

/**
 * Strictly grounded deterministic Q&A resolver.
 * Serves both as the offline fallback (when GEMINI_API_KEY is unset) AND as the
 * safety net whenever an LLM answer fails numeric verification.
 */
export function deterministicAnswer(question: string, facts: MatchFacts): string {
  const q = question.toLowerCase().trim();
  const activeInn =
    facts.innings.find((i) => i.innings === facts.currentInnings) ?? facts.innings[0];

  if (isUnanswerableQuestion(q)) {
    return "I can only answer questions from the stored ball-by-ball data for this match. That information isn't recorded in the match data.";
  }

  if (facts.totalDeliveriesStored === 0) {
    return "No deliveries have been recorded yet in this match, so there are no stats to report yet.";
  }

  if (/\b(top scorer|highest scorer|most runs|leading run|best batter|best batsman|orange cap)\b/.test(q)) {
    if (!facts.topScorer) return "No batting stats are available yet.";
    const t = facts.topScorer;
    return `${t.name} (${t.team}) is the top scorer with ${t.runs} runs off ${t.balls} balls (${t.fours} fours, ${t.sixes} sixes, SR ${t.strikeRate}).`;
  }

  if (/\b(most wickets|top wicket|top bowler|best bowler|leading wicket|purple cap|wicket taker)\b/.test(q)) {
    if (!facts.topWicketTaker || facts.topWicketTaker.wickets === 0) {
      return "No wickets have fallen yet in the stored match data.";
    }
    const bw = facts.topWicketTaker;
    return `${bw.name} (${bw.team}) leads with ${bw.wickets} wicket${bw.wickets === 1 ? "" : "s"} for ${bw.runs} runs in ${bw.overs} overs (economy ${bw.economy}).`;
  }

  if (/\b(six|sixes)\b/.test(q)) {
    return `There have been ${facts.totalSixes} six${facts.totalSixes === 1 ? "" : "es"} hit so far in this match.`;
  }

  if (/\b(four|fours|boundary|boundaries)\b/.test(q)) {
    return `There have been ${facts.totalFours} four${facts.totalFours === 1 ? "" : "s"} and ${facts.totalSixes} six${facts.totalSixes === 1 ? "" : "es"} hit so far.`;
  }

  if (/\b(extra|extras|wide|no.?ball)\b/.test(q)) {
    return `A total of ${facts.totalExtras} extra run${facts.totalExtras === 1 ? "" : "s"} have been conceded so far.`;
  }

  if (/\b(venue|stadium|where)\b/.test(q)) {
    return `This match is being played at ${facts.venue}.`;
  }

  if (/\b(target|need|chase|chasing|required)\b/.test(q)) {
    if (facts.target === null) {
      return `The target hasn't been set yet — ${activeInn.battingTeam} are batting in innings 1 (${activeInn.score} in ${activeInn.overs} overs).`;
    }
    const inn2 = facts.innings.find((i) => i.innings === 2);
    const need = inn2 ? Math.max(0, facts.target - inn2.runs) : facts.target;
    return `The target is ${facts.target}. ${inn2 ? `${inn2.battingTeam} are ${inn2.score} (${inn2.overs} ov) and need ${need} more run${need === 1 ? "" : "s"}.` : ""}`.trim();
  }

  if (/\b(run rate|crr|rate)\b/.test(q)) {
    return `${activeInn.battingTeam}'s current run rate is ${activeInn.runRate} (${activeInn.score} in ${activeInn.overs} overs).`;
  }

  if (/\b(score|status|winning|result|who is batting|who's batting|overs)\b/.test(q)) {
    const summaryParts = facts.innings.map(
      (i) => `${i.battingTeam}: ${i.score} (${i.overs} ov, RR ${i.runRate})`
    );
    return facts.resultText
      ? `${facts.resultText}. ${summaryParts.join(" | ")}.`
      : `Live score — ${summaryParts.join(" | ")}.`;
  }

  if (/\b(last ball|latest ball|recent ball|what just happened)\b/.test(q)) {
    const last = facts.lastFiveBalls[facts.lastFiveBalls.length - 1];
    if (!last) return "No balls bowled yet.";
    return `Last ball (${last.label}): ${last.bowler} to ${last.batsman} — ${last.event} (${last.totalRuns} run${last.totalRuns === 1 ? "" : "s"}${last.isWicket ? ", WICKET" : ""}).`;
  }

  // Player-specific lookup
  for (const inn of facts.innings) {
    const batter = inn.batters.find((b) => q.includes(b.name.toLowerCase()));
    if (batter) {
      return `${batter.name} (${inn.battingTeam}) has scored ${batter.runs} runs off ${batter.balls} balls (${batter.fours} fours, ${batter.sixes} sixes, SR ${batter.strikeRate})${batter.out ? ` — ${batter.dismissal}` : " — not out"}.`;
    }
    const bowler = inn.bowlers.find((bw) => q.includes(bw.name.toLowerCase()));
    if (bowler) {
      return `${bowler.name} (${inn.bowlingTeam}) has bowled ${bowler.overs} overs, conceding ${bowler.runs} runs for ${bowler.wickets} wicket${bowler.wickets === 1 ? "" : "s"} (economy ${bowler.economy}).`;
    }
  }

  return "I can only answer questions supported by the stored match data (scores, batters, bowlers, wickets, boundaries, extras, overs, target, and recent balls). I don't have enough data to answer that specific question.";
}
