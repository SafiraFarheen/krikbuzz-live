export const PREDICTION_BUCKETS = ["0-5", "6-10", "11+"] as const;
export type PredictionBucket = (typeof PREDICTION_BUCKETS)[number];

export const PREDICTION_POINTS = {
  EXACT: 10,
  ADJACENT: 3,
  MISS: 0,
} as const;

export const CHAT_RATE_LIMIT = {
  MAX_MESSAGES: 5,
  WINDOW_MS: 10_000,
} as const;

export const USER_ROLES = ["fan", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const MATCH_STATUSES = ["live", "innings_break", "completed"] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];
