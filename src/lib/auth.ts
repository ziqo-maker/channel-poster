import { NextRequest } from "next/server";
import { prisma } from "./prisma";
import { verifyInitData } from "./telegram";

/** Returns the signed-in user (created on first visit) or null. */
export async function requireUser(req: NextRequest) {
  const tgUser = verifyInitData(req.headers.get("x-telegram-init-data") ?? "");
  if (!tgUser) return null;

  return prisma.user.upsert({
    where: { telegramId: String(tgUser.id) },
    update: { firstName: tgUser.first_name ?? null, username: tgUser.username ?? null },
    create: {
      telegramId: String(tgUser.id),
      firstName: tgUser.first_name ?? null,
      username: tgUser.username ?? null,
    },
  });
}
