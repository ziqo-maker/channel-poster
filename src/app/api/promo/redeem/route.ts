import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { tg, TgError } from "@/lib/telegram";
import {
  USER_REWARD_LABEL,
  USER_REWARD_USDT,
  OWNER_REWARD_USDT,
  MAX_REDEMPTIONS_PER_USER_PER_DAY,
  MAX_REWARDED_REDEMPTIONS_PER_CODE,
  startOfUtcDay,
} from "@/lib/config";

class CodeFull extends Error {}

export const dynamic = "force-dynamic";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (!user) return fail("Open this app from Telegram.", 401);

  const body = await req.json().catch(() => ({}));
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!/^[A-Z0-9]{6,16}$/.test(code)) return fail("Enter a valid promo code.", 400);

  const promo = await prisma.promoCode.findUnique({ where: { code }, include: { channel: true } });
  if (!promo) return fail("Code not found.", 404);
  if (promo.expiresAt.getTime() <= Date.now()) return fail("This code has expired.", 410);
  if (promo.redeemedCount >= MAX_REWARDED_REDEMPTIONS_PER_CODE) {
    return fail(`This code has reached its limit of ${MAX_REWARDED_REDEMPTIONS_PER_CODE} users.`, 410);
  }
  if (promo.channel.status !== "ACTIVE") return fail("This code is no longer active.", 400);
  if (promo.channel.userId === user.id) return fail("You can’t redeem a code from your own channel.", 403);

  const already = await prisma.redemption.findUnique({
    where: { promoCodeId_userId: { promoCodeId: promo.id, userId: user.id } },
  });
  if (already) return fail("You already redeemed this code.", 409);

  const todayCount = await prisma.redemption.count({
    where: { userId: user.id, createdAt: { gte: startOfUtcDay() } },
  });
  if (todayCount >= MAX_REDEMPTIONS_PER_USER_PER_DAY) {
    return fail(`Daily limit reached (${MAX_REDEMPTIONS_PER_USER_PER_DAY} codes). Come back tomorrow.`, 429);
  }

  // The redeemer must be subscribed to the channel the code was posted in.
  try {
    const member = await tg<{ status: string }>("getChatMember", {
      chat_id: promo.channel.chatId,
      user_id: Number(user.telegramId),
    });
    if (["left", "kicked"].includes(member.status)) {
      return fail(`Subscribe to ${promo.channel.title} first, then redeem the code.`, 403);
    }
  } catch (e) {
    if (e instanceof TgError) return fail("Couldn’t verify your subscription. Try again later.", 502);
    throw e;
  }

  try {
    await prisma.$transaction(async (tx) => {
      // Atomically take one of the reward slots; concurrent requests can't exceed the cap.
      const slot = await tx.promoCode.updateMany({
        where: { id: promo.id, redeemedCount: { lt: MAX_REWARDED_REDEMPTIONS_PER_CODE } },
        data: { redeemedCount: { increment: 1 } },
      });
      if (!slot.count) throw new CodeFull();

      const redemption = await tx.redemption.create({
        data: {
          promoCodeId: promo.id,
          userId: user.id,
          userAmount: USER_REWARD_USDT,
          ownerAmount: OWNER_REWARD_USDT,
        },
      });
      await tx.ledgerEntry.createMany({
        data: [
          { userId: user.id, type: "REDEEM_USER", amount: USER_REWARD_USDT, redemptionId: redemption.id },
          { userId: promo.channel.userId, type: "REDEEM_OWNER", amount: OWNER_REWARD_USDT, redemptionId: redemption.id },
        ],
      });
      await tx.user.update({ where: { id: user.id }, data: { balance: { increment: USER_REWARD_USDT } } });
      await tx.user.update({ where: { id: promo.channel.userId }, data: { balance: { increment: OWNER_REWARD_USDT } } });
    });
  } catch (e) {
    if (e instanceof CodeFull) {
      return fail(`This code has reached its limit of ${MAX_REWARDED_REDEMPTIONS_PER_CODE} users.`, 410);
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("You already redeemed this code.", 409);
    }
    throw e;
  }

  return NextResponse.json({ ok: true, reward: USER_REWARD_LABEL });
}
