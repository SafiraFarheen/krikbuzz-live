import type { Request, Response, NextFunction } from "express";
import type { PublicUser } from "@krikbuzz/shared";
import { verifyToken } from "../services/auth.service.js";

export interface AuthenticatedRequest extends Request {
  user?: PublicUser;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const parts = header.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer" || !parts[1]) {
    return null;
  }
  return parts[1];
}

/** Rejects requests missing a valid Bearer JWT with HTTP 401. */
export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Authentication required. Send Authorization: Bearer <token>." });
    return;
  }

  const user = verifyToken(token);
  if (!user) {
    res.status(401).json({ error: "Invalid or expired token." });
    return;
  }

  req.user = user;
  next();
}

/** Attaches `req.user` if a valid Bearer JWT is present; otherwise continues anonymously. */
export function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  if (token) {
    const user = verifyToken(token);
    if (user) req.user = user;
  }
  next();
}

/** Server-side RBAC check: must run after `requireAuth`. Rejects non-admins with HTTP 403. */
export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  if (req.user.role !== "admin") {
    res.status(403).json({ error: "Forbidden: admin role required." });
    return;
  }
  next();
}
