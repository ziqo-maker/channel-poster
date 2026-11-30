import { NextRequest } from "next/server";
import { prisma } from "./prisma";
import { verifyInitData } from "./telegram";
import { ensureRefCode } from "./referral";

export function isAdmin(telegramId: string) {
  return (process.env.ADMIN_TELEGRAM_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .includes(telegramId);
}

/** Returns the signed-in user (created on first visit) or null. */
export async function requireUser(req: NextRequest) {
  const tgUser = verifyInitData(req.headers.get("x-telegram-init-data") ?? "");
  if (!tgUser) return null;

  const user = await prisma.user.upsert({
    where: { telegramId: String(tgUser.id) },
    update: { firstName: tgUser.first_name ?? null, username: tgUser.username ?? null },
    create: {
      telegramId: String(tgUser.id),
      firstName: tgUser.first_name ?? null,
      username: tgUser.username ?? null,
    },
  });
  return user.refCode ? user : ensureRefCode(user);
}

export async function requireAdmin(req: NextRequest) {
  const user = await requireUser(req);
  return user && isAdmin(user.telegramId) ? user : null;
}
