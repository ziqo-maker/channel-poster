import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdmin, requireUser } from "@/lib/auth";
import { USER_REWARD_LABEL, OWNER_REWARD_LABEL, MAX_REWARDED_REDEMPTIONS_PER_CODE } from "@/lib/config";
import { appLink } from "@/lib/posts";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (!user) return NextResponse.json({ error: "Open this app from Telegram." }, { status: 401 });

  const referrals = await prisma.user.count({ where: { referredById: user.id } });
  const ledger = await prisma.ledgerEntry.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return NextResponse.json({
    user: { firstName: user.firstName, balance: user.balance.toFixed(5), isAdmin: isAdmin(user.telegramId) },
    userReward: USER_REWARD_LABEL,
    ownerReward: OWNER_REWARD_LABEL,
    maxPerCode: MAX_REWARDED_REDEMPTIONS_PER_CODE,
    botUsername: process.env.BOT_USERNAME ?? null,
    refLink: appLink(undefined, user.refCode),
    referrals,
    ledger: ledger.map((l) => ({
      id: l.id,
      type: l.type,
      amount: l.amount.toFixed(5),
      createdAt: l.createdAt,
    })),
  });
}
