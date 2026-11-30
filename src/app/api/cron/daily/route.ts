import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { notify, tgSendPhoto, TgError } from "@/lib/telegram";
import { getOrCreatePromo } from "@/lib/promo";
import { renderPromoImage } from "@/lib/promo-image";
import { buildCaption, redeemMarkup } from "@/lib/posts";
import { startOfUtcDay } from "@/lib/config";
import { ensureRefCode } from "@/lib/referral";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const today = startOfUtcDay(now);

  // Only verified channels not yet posted to today, so re-running never double-posts.
  const channels = await prisma.channel.findMany({
    where: { status: "ACTIVE", OR: [{ lastPostedAt: null }, { lastPostedAt: { lt: today } }] },
    include: { user: true },
  });

  let sent = 0;
  let failed = 0;

  for (const channel of channels) {
    try {
      const promo = await getOrCreatePromo(channel.id, today);
      const ownerRef = channel.user.refCode ?? (await ensureRefCode(channel.user)).refCode;
      const photo = await renderPromoImage(promo.code);
      const msg = await tgSendPhoto({
        chatId: channel.chatId,
        photo,
        caption: buildCaption(promo.code, promo.expiresAt, now),
        replyMarkup: redeemMarkup(promo.code, ownerRef),
      });

      await prisma.$transaction([
        prisma.promoCode.update({ where: { id: promo.id }, data: { messageId: msg.message_id } }),
        prisma.channel.update({ where: { id: channel.id }, data: { lastPostedAt: new Date() } }),
        prisma.postLog.create({ data: { channelId: channel.id, success: true, messageId: msg.message_id } }),
      ]);
      sent++;
    } catch (e) {
      failed++;
      const err = e instanceof TgError ? e : new TgError(500, e instanceof Error ? e.message : "Unknown error");
      await prisma.postLog.create({ data: { channelId: channel.id, success: false, error: err.message } });

      // Bot was removed or lost permission: the owner must add it again and verify.
      if (err.code === 403) {
        await prisma.channel.update({ where: { id: channel.id }, data: { status: "BOT_REMOVED" } });
        await notify(
          channel.user.telegramId,
          `The bot can no longer post in “${channel.title}”. Add it back as an admin with permission to post, then open the mini-app and tap Verify.`
        );
      }
      if (err.code === 429) await sleep(2000);
    }
    await sleep(100); // stay well under Telegram's rate limits
  }

  return NextResponse.json({ total: channels.length, sent, failed });
}
