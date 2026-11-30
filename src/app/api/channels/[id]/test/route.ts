import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { tgSendPhoto, TgError } from "@/lib/telegram";
import { renderPromoImage } from "@/lib/promo-image";
import { buildTestCaption, redeemMarkup } from "@/lib/posts";
import { TEST_CODE, TEST_POST_COOLDOWN_MS } from "@/lib/config";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Sends a sample post (image + caption, sample code) to an approved channel. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await requireUser(req);
  if (!user) return NextResponse.json({ error: "Open this app from Telegram." }, { status: 401 });

  const channel = await prisma.channel.findFirst({ where: { id: Number(params.id), userId: user.id } });
  if (!channel) return NextResponse.json({ error: "Channel not found." }, { status: 404 });
  if (channel.status !== "ACTIVE" && channel.status !== "PAUSED") {
    return NextResponse.json({ error: "Test posts are available once the channel is approved." }, { status: 400 });
  }

  // Atomic cooldown claim so double taps can't spam the channel.
  const cutoff = new Date(Date.now() - TEST_POST_COOLDOWN_MS);
  const claimed = await prisma.channel.updateMany({
    where: { id: channel.id, OR: [{ lastTestAt: null }, { lastTestAt: { lt: cutoff } }] },
    data: { lastTestAt: new Date() },
  });
  if (!claimed.count) {
    const wait = Math.ceil(
      (TEST_POST_COOLDOWN_MS - (Date.now() - (channel.lastTestAt?.getTime() ?? 0))) / 1000
    );
    return NextResponse.json({ error: `Wait ${Math.max(wait, 1)}s before sending another test post.` }, { status: 429 });
  }

  try {
    const photo = await renderPromoImage(TEST_CODE, { test: true });
    await tgSendPhoto({ chatId: channel.chatId, photo, caption: buildTestCaption(TEST_CODE), replyMarkup: redeemMarkup(undefined, user.refCode) });
  } catch (e) {
    if (e instanceof TgError) {
      if (e.code === 403) {
        await prisma.channel.update({ where: { id: channel.id }, data: { status: "BOT_REMOVED" } });
        return NextResponse.json(
          { error: "The bot can’t post in this channel anymore. Add it as an admin again, then verify." },
          { status: 400 }
        );
      }
      return NextResponse.json({ error: `Telegram refused the post: ${e.message}` }, { status: 400 });
    }
    throw e;
  }

  return NextResponse.json({ ok: true });
}
