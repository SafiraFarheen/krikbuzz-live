import type { ChatMessageDTO, PublicUser } from "@krikbuzz/shared";
import { prisma } from "../lib/prisma.js";

export async function saveChatMessage(
  matchId: string,
  user: PublicUser,
  text: string
): Promise<ChatMessageDTO> {
  const created = await prisma.chatMessage.create({
    data: {
      matchId,
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      text: text.trim(),
    },
  });

  return {
    id: created.id.toString(),
    matchId: created.matchId,
    userId: created.userId,
    userName: created.userName,
    userRole: created.userRole,
    text: created.text,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function getRecentChatMessages(
  matchId: string,
  limit = 50
): Promise<ChatMessageDTO[]> {
  const safeLimit = Math.min(200, Math.max(1, limit));
  const rows = await prisma.chatMessage.findMany({
    where: { matchId },
    orderBy: { id: "desc" },
    take: safeLimit,
  });

  return rows.reverse().map((r) => ({
    id: r.id.toString(),
    matchId: r.matchId,
    userId: r.userId,
    userName: r.userName,
    userRole: r.userRole,
    text: r.text,
    createdAt: r.createdAt.toISOString(),
  }));
}
