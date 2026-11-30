import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { tg, TgError } from "@/lib/telegram";
import { MAX_CHANNELS_PER_USER } from "@/lib/config";
import { AccessError, assertBotCanPost, assertUserIsAdmin } from "@/lib/channel-access";

export const dynamic = "force-dynamic";

function normalizeHandle(input: string): string | null {
  const v = (input ?? "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^t\.me\//i, "")
    .replace(/^@/, "");
  return /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(v) ? `@${v}` : null;
}

export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (!user) return NextResponse.json({ error: "Open this app from Telegram." }, { status: 401 });

  const channels = await prisma.channel.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ channels });
}

/**
 * Submit a channel for review.
 * The owner must have already added the bot as an admin (with permission to post),
 * so the check happens here, before the channel reaches the reviewers.
 */
export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (!user) return NextResponse.json({ error: "Open this app from Telegram." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const handle = normalizeHandle(body.channel);
  if (!handle) {
    return NextResponse.json(
      { error: "Enter a public channel like @mychannel or https://t.me/mychannel." },
      { status: 400 }
    );
  }

  try {
    const chat = await tg<{ id: number; type: string; title?: string; username?: string }>("getChat", {
      chat_id: handle,
    });
    if (chat.type !== "channel") {
      return NextResponse.json({ error: "Only channels are supported." }, { status: 400 });
    }

    await assertBotCanPost(chat.id);
    await assertUserIsAdmin(chat.id, user.telegramId);

    const existing = await prisma.channel.findUnique({ where: { chatId: String(chat.id) } });
    if (existing) {
      if (existing.userId !== user.id) {
        return NextResponse.json({ error: "This channel was already submitted by another user." }, { status: 409 });
      }
      if (existing.status !== "REJECTED") {
        return NextResponse.json({ error: "You already submitted this channel." }, { status: 409 });
      }
      const channel = await prisma.channel.update({
        where: { id: existing.id },
        data: { status: "PENDING", rejectReason: null, reviewedAt: null, reviewedBy: null },
      });
      return NextResponse.json({ channel }, { status: 200 });
    }

    const count = await prisma.channel.count({ where: { userId: user.id } });
    if (count >= MAX_CHANNELS_PER_USER) {
      return NextResponse.json(
        { error: `You can submit up to ${MAX_CHANNELS_PER_USER} channels. Remove one to add another.` },
        { status: 400 }
      );
    }

    const channel = await prisma.channel.create({
      data: {
        chatId: String(chat.id),
        title: chat.title ?? handle,
        username: chat.username ?? null,
        userId: user.id,
      },
    });
    return NextResponse.json({ channel }, { status: 201 });
  } catch (e) {
    if (e instanceof AccessError) return NextResponse.json({ error: e.message }, { status: e.status });
    if (e instanceof TgError) {
      return NextResponse.json({ error: "Channel not found. Check the username and try again." }, { status: 400 });
    }
    throw e;
  }
}
