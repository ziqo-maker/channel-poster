import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { tg, TgError } from "@/lib/telegram";

export const dynamic = "force-dynamic";

function normalizeHandle(input: string): string | null {
  let v = (input ?? "").trim();
  v = v.replace(/^https?:\/\//i, "").replace(/^t\.me\//i, "").replace(/^@/, "");
  if (/^-100\d+$/.test(v)) return v; // numeric id of a private channel
  if (/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(v)) return `@${v}`;
  return null;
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

export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (!user) return NextResponse.json({ error: "Open this app from Telegram." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const handle = normalizeHandle(body.channel);
  if (!handle) {
    return NextResponse.json(
      { error: "Enter a channel like @mychannel or https://t.me/mychannel." },
      { status: 400 }
    );
  }
  const message =
    typeof body.message === "string" && body.message.trim() ? body.message.trim().slice(0, 4096) : null;

  try {
    const chat = await tg<{ id: number; type: string; title?: string; username?: string }>("getChat", {
      chat_id: handle,
    });
    if (chat.type !== "channel") {
      return NextResponse.json({ error: "Only channels are supported." }, { status: 400 });
    }

    const me = await tg<{ id: number }>("getMe");
    const bot = await tg<{ status: string; can_post_messages?: boolean }>("getChatMember", {
      chat_id: chat.id,
      user_id: me.id,
    });
    if (bot.status !== "administrator" || !bot.can_post_messages) {
      return NextResponse.json(
        { error: "Add the bot to the channel as an admin with permission to post messages, then try again." },
        { status: 400 }
      );
    }

    const member = await tg<{ status: string }>("getChatMember", {
      chat_id: chat.id,
      user_id: Number(user.telegramId),
    });
    if (!["creator", "administrator"].includes(member.status)) {
      return NextResponse.json({ error: "You must be an admin of this channel." }, { status: 403 });
    }

    const existing = await prisma.channel.findUnique({ where: { chatId: String(chat.id) } });
    if (existing && existing.userId !== user.id) {
      return NextResponse.json({ error: "This channel is already connected by another user." }, { status: 409 });
    }

    const channel = await prisma.channel.upsert({
      where: { chatId: String(chat.id) },
      update: { title: chat.title ?? handle, username: chat.username ?? null, active: true, ...(message && { message }) },
      create: {
        chatId: String(chat.id),
        title: chat.title ?? handle,
        username: chat.username ?? null,
        message,
        userId: user.id,
      },
    });
    return NextResponse.json({ channel }, { status: 201 });
  } catch (e) {
    if (e instanceof TgError) {
      const msg = e.code === 400 ? "Channel not found. Check the username and try again." : e.message;
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    throw e;
  }
}
