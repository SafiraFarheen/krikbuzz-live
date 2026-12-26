import { Router } from "express";
import { z } from "zod";
import { optionalAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import {
  getVapidPublicKey,
  isPushEnabled,
  savePushSubscription,
} from "../services/push.service.js";

export const pushRouter = Router();

const subscribeSchema = z.object({
  matchId: z.string().trim().min(1).optional(),
  subscription: z.object({
    endpoint: z.string().url(),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }),
  }),
});

pushRouter.get("/vapid-key", (_req, res) => {
  res.json({
    enabled: isPushEnabled(),
    publicKey: getVapidPublicKey(),
  });
});

pushRouter.post("/subscribe", optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = subscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid push subscription payload",
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    await savePushSubscription({
      endpoint: parsed.data.subscription.endpoint,
      p256dh: parsed.data.subscription.keys.p256dh,
      auth: parsed.data.subscription.keys.auth,
      userId: req.user?.id,
      matchId: parsed.data.matchId,
    });

    res.status(201).json({ subscribed: true, enabled: isPushEnabled() });
  } catch (err) {
    next(err);
  }
});
