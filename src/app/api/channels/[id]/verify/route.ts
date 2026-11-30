import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { AccessError, assertBotCanPost, assertUserIsAdmin } from "@/lib/channel-access";

export const dynamic = "force-dynamic";

/** For channels whose bot access was lost (BOT_REMOVED): re-check and reactivate. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await requireUser(req);
  if (!user) return NextResponse.json({ error: "Open this app from Telegram." }, { status: 401 });

  const channel = await prisma.channel.findFirst({ where: { id: Number(params.id), userId: user.id } });
  if (!channel) return NextResponse.json({ error: "Channel not found." }, { status: 404 });
  if (channel.status !== "BOT_REMOVED") {
    return NextResponse.json({ error: "This channel doesn’t need verification." }, { status: 400 });
  }

  try {
    await assertBotCanPost(channel.chatId);
    await assertUserIsAdmin(channel.chatId, user.telegramId);
  } catch (e) {
    if (e instanceof AccessError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }

  const updated = await prisma.channel.update({ where: { id: channel.id }, data: { status: "ACTIVE" } });
  return NextResponse.json({ channel: updated });
}
