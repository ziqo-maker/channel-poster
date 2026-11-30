import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { notify } from "@/lib/telegram";
import { AccessError, assertBotCanPost } from "@/lib/channel-access";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { action, reason } = await req.json().catch(() => ({}));
  if (action !== "approve" && action !== "reject") {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }

  const channel = await prisma.channel.findUnique({ where: { id: Number(params.id) }, include: { user: true } });
  if (!channel || channel.status !== "PENDING") {
    return NextResponse.json({ error: "This channel is no longer waiting for review." }, { status: 409 });
  }

  // The bot was an admin at submission; make sure it still is before going live.
  if (action === "approve") {
    try {
      await assertBotCanPost(channel.chatId);
    } catch (e) {
      if (e instanceof AccessError) {
        return NextResponse.json(
          { error: "The bot is no longer an admin of this channel with permission to post. Ask the owner to add it again." },
          { status: 409 }
        );
      }
      throw e;
    }
  }

  const rejectReason = action === "reject" && typeof reason === "string" ? reason.trim().slice(0, 500) || null : null;

  const updated = await prisma.channel.update({
    where: { id: channel.id },
    data: {
      status: action === "approve" ? "ACTIVE" : "REJECTED",
      rejectReason,
      reviewedAt: new Date(),
      reviewedBy: admin.telegramId,
    },
  });

  await notify(
    channel.user.telegramId,
    action === "approve"
      ? `Your channel “${channel.title}” was approved. The bot will post a promo code there every day. Open the mini-app and tap Send test post to preview it.`
      : `Your channel “${channel.title}” was rejected.${rejectReason ? ` Reason: ${rejectReason}` : ""}`
  );

  return NextResponse.json({ channel: updated });
}
