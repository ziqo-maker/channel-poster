import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const NEW_USER_WINDOW_MS = 60 * 60 * 1000;

/**
 * Records who referred the current user (the channel owner whose link they opened).
 * First referrer wins; only brand-new users can be referred; self-referrals are ignored.
 * Always answers ok so the client can't probe which referral codes exist.
 */
export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (!user) return NextResponse.json({ error: "Open this app from Telegram." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const ref = typeof body.ref === "string" ? body.ref.trim().toUpperCase() : "";
  if (!/^[A-Z0-9]{6,16}$/.test(ref)) return NextResponse.json({ ok: true });

  if (user.referredById || Date.now() - user.createdAt.getTime() > NEW_USER_WINDOW_MS) {
    return NextResponse.json({ ok: true });
  }

  const referrer = await prisma.user.findUnique({ where: { refCode: ref }, select: { id: true } });
  if (referrer && referrer.id !== user.id) {
    await prisma.user.updateMany({ where: { id: user.id, referredById: null }, data: { referredById: referrer.id } });
  }
  return NextResponse.json({ ok: true });
}
