import "dotenv/config";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

async function main(): Promise<void> {
  const adminEmail = (process.env.ADMIN_EMAIL?.trim() || "admin@krikbuzz.live").toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD?.trim() || "admin12345";
  const adminName = process.env.ADMIN_NAME?.trim() || "Match Admin";

  // 1. Seed always-live demo match (`id: "demo"`, 5 overs/innings so full arcs loop fast)
  const demoMatch = await prisma.match.upsert({
    where: { id: "demo" },
    update: {},
    create: {
      id: "demo",
      title: "India vs Australia · Turbo T5 Live",
      teamA: "India",
      teamB: "Australia",
      teamAShort: "IND",
      teamBShort: "AUS",
      format: "T5 Live",
      maxOvers: 5,
      venue: "Wankhede Stadium, Mumbai",
      status: "live",
      currentInnings: 1,
      cycle: 1,
      lastSeq: 0,
    },
  });

  // 2. Seed a secondary T20 match so the match switcher feels realistic
  const classicMatch = await prisma.match.upsert({
    where: { id: "ipl-classic" },
    update: {},
    create: {
      id: "ipl-classic",
      title: "Mumbai vs Chennai · Classic T20",
      teamA: "Mumbai Mavericks",
      teamB: "Chennai Kings",
      teamAShort: "MUM",
      teamBShort: "CHE",
      format: "T20",
      maxOvers: 20,
      venue: "M. A. Chidambaram Stadium, Chennai",
      status: "live",
      currentInnings: 1,
      cycle: 1,
      lastSeq: 0,
    },
  });

  // 3. Seed server-configured admin account (public signup always creates `fan`)
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      role: "admin",
      name: adminName,
      passwordHash: hashPassword(adminPassword),
    },
    create: {
      email: adminEmail,
      name: adminName,
      role: "admin",
      passwordHash: hashPassword(adminPassword),
    },
    select: { id: true, email: true, name: true, role: true },
  });

  console.log("[seed] Matches ready:", demoMatch.id, "|", classicMatch.id);
  console.log("[seed] Admin user ready:", admin.email, `(role=${admin.role})`);
}

main()
  .catch((err) => {
    console.error("[seed] Failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
