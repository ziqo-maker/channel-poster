import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tg, TgError } from "@/lib/telegram";
import { buildDailyPost } from "@/lib/posts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const startOfTodayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  // Only channels not yet posted to today, so re-running the job never double-posts.
  const channels = await prisma.channel.findMany({
    where: { active: true, OR: [{ lastPostedAt: null }, { lastPostedAt: { lt: startOfTodayUtc } }] },
  });

  let sent = 0;
  let failed = 0;

  for (const channel of channels) {
    try {
      const msg = await tg<{ message_id: number }>("sendMessage", {
        chat_id: channel.chatId,
        text: buildDailyPost(channel, now),
      });
      await prisma.$transaction([
        prisma.channel.update({ where: { id: channel.id }, data: { lastPostedAt: new Date() } }),
        prisma.postLog.create({ data: { channelId: channel.id, success: true, messageId: msg.message_id } }),
      ]);
      sent++;
    } catch (e) {
      failed++;
      const err = e instanceof TgError ? e : new TgError(500, e instanceof Error ? e.message : "Unknown error");
      await prisma.postLog.create({ data: { channelId: channel.id, success: false, error: err.message } });
      // Bot was removed or lost permission: stop trying until the owner reconnects.
      if (err.code === 403) {
        await prisma.channel.update({ where: { id: channel.id }, data: { active: false } });
      }
      if (err.code === 429) await sleep(2000);
    }
    await sleep(100); // stay well under Telegram's rate limits
  }

  return NextResponse.json({ total: channels.length, sent, failed });
}
