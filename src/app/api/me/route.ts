import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdmin, requireUser } from "@/lib/auth";
import { REWARD_LABEL } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (!user) return NextResponse.json({ error: "Open this app from Telegram." }, { status: 401 });

  const ledger = await prisma.ledgerEntry.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return NextResponse.json({
    user: { firstName: user.firstName, balance: user.balance.toFixed(5), isAdmin: isAdmin(user.telegramId) },
    reward: REWARD_LABEL,
    botUsername: process.env.BOT_USERNAME ?? null,
    ledger: ledger.map((l) => ({
      id: l.id,
      type: l.type,
      amount: l.amount.toFixed(5),
      createdAt: l.createdAt,
    })),
  });
}
