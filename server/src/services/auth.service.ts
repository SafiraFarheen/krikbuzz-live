import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import type { PublicUser, UserRole } from "@krikbuzz/shared";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";

const SCRYPT_KEY_LENGTH = 64;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEY_LENGTH).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;

  const expected = Buffer.from(hexHash, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

interface TokenClaims {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
}

export function signToken(user: PublicUser): string {
  const claims: TokenClaims = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
  return jwt.sign(claims, env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

export function verifyToken(token: string): PublicUser | null {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] }) as TokenClaims;
    if (!decoded?.sub || !decoded.email || (decoded.role !== "fan" && decoded.role !== "admin")) {
      return null;
    }
    return {
      id: decoded.sub,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role,
    };
  } catch {
    return null;
  }
}

export class AuthError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = "AuthError";
  }
}

/**
 * Registers a new fan account. Role is ALWAYS hardcoded to "fan" server-side
 * so callers can never escalate privileges by passing `role: "admin"`.
 */
export async function signupFan(input: {
  email: string;
  password: string;
  name: string;
}): Promise<{ token: string; user: PublicUser }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  if (existing) {
    throw new AuthError(409, "An account with this email already exists.");
  }

  const created = await prisma.user.create({
    data: {
      email: normalizedEmail,
      name: input.name.trim(),
      passwordHash: hashPassword(input.password),
      role: "fan",
    },
    select: { id: true, email: true, name: true, role: true, createdAt: true },
  });

  const user: PublicUser = {
    id: created.id,
    email: created.email,
    name: created.name,
    role: created.role,
    createdAt: created.createdAt.toISOString(),
  };

  return { token: signToken(user), user };
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ token: string; user: PublicUser }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const found = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      passwordHash: true,
      createdAt: true,
    },
  });

  if (!found || !verifyPassword(input.password, found.passwordHash)) {
    throw new AuthError(401, "Invalid email or password.");
  }

  const user: PublicUser = {
    id: found.id,
    email: found.email,
    name: found.name,
    role: found.role,
    createdAt: found.createdAt.toISOString(),
  };

  return { token: signToken(user), user };
}

export async function getUserById(id: string): Promise<PublicUser | null> {
  const found = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, name: true, role: true, createdAt: true },
  });
  if (!found) return null;
  return {
    id: found.id,
    email: found.email,
    name: found.name,
    role: found.role,
    createdAt: found.createdAt.toISOString(),
  };
}
