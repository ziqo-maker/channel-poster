import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { tg, TgError } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/**
 * After approval: the owner adds the bot as admin, then calls this.
 * Checks the bot can post and that the caller really administers the channel.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await requireUser(req);
  if (!user) return NextResponse.json({ error: "Open this app from Telegram." }, { status: 401 });

  const channel = await prisma.channel.findFirst({ where: { id: Number(params.id), userId: user.id } });
  if (!channel) return NextResponse.json({ error: "Channel not found." }, { status: 404 });
  if (channel.status !== "APPROVED") {
    return NextResponse.json({ error: "Only approved channels need verification." }, { status: 400 });
  }

  const addBotMsg = "Add the bot to the channel as an admin with permission to post messages, then try again.";
  try {
    const me = await tg<{ id: number }>("getMe");
    const bot = await tg<{ status: string; can_post_messages?: boolean }>("getChatMember", {
      chat_id: channel.chatId,
      user_id: me.id,
    });
    if (bot.status !== "administrator" || !bot.can_post_messages) {
      return NextResponse.json({ error: addBotMsg }, { status: 400 });
    }

    const member = await tg<{ status: string }>("getChatMember", {
      chat_id: channel.chatId,
      user_id: Number(user.telegramId),
    });
    if (!["creator", "administrator"].includes(member.status)) {
      return NextResponse.json({ error: "You must be an admin of this channel." }, { status: 403 });
    }
  } catch (e) {
    if (e instanceof TgError) return NextResponse.json({ error: addBotMsg }, { status: 400 });
    throw e;
  }

  const updated = await prisma.channel.update({ where: { id: channel.id }, data: { status: "ACTIVE" } });
  return NextResponse.json({ channel: updated });
}
