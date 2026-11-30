import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tg, tgDownloadFile } from "@/lib/telegram";

export const dynamic = "force-dynamic";

const FRESH_MS = 24 * 60 * 60 * 1000;

const image = (bytes: Uint8Array) =>
  new NextResponse(new Uint8Array(bytes), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=3600" },
  });

const notFound = () =>
  new NextResponse(null, { status: 404, headers: { "Cache-Control": "public, max-age=300" } });

/**
 * Channel profile picture. Loaded by <img>, so no auth header is possible; it only serves
 * pictures of approved channels, from a MySQL cache that refreshes from Telegram every 24 h.
 */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!Number.isInteger(id)) return notFound();

  const channel = await prisma.channel.findUnique({
    where: { id },
    select: { chatId: true, status: true, photo: true },
  });
  if (!channel || (channel.status !== "ACTIVE" && channel.status !== "PAUSED")) return notFound();

  const cached = channel.photo;
  if (cached && Date.now() - cached.fetchedAt.getTime() < FRESH_MS) return image(cached.image);

  try {
    const chat = await tg<{ title?: string; username?: string; photo?: { small_file_id: string } }>("getChat", {
      chat_id: channel.chatId,
    });

    // Keep the displayed name and username current while we're here.
    if (chat.title) {
      await prisma.channel.update({
        where: { id },
        data: { title: chat.title, username: chat.username ?? null },
      });
    }

    if (!chat.photo) {
      await prisma.channelPhoto.deleteMany({ where: { channelId: id } });
      return notFound();
    }

    const bytes = await tgDownloadFile(chat.photo.small_file_id);
    await prisma.channelPhoto.upsert({
      where: { channelId: id },
      update: { image: bytes, fetchedAt: new Date() },
      create: { channelId: id, image: bytes },
    });
    return image(bytes);
  } catch {
    // Telegram unavailable: a stale picture is better than none.
    return cached ? image(cached.image) : notFound();
  }
}
