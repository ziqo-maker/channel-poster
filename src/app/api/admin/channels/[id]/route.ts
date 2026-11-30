import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { notify } from "@/lib/telegram";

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

  const rejectReason = action === "reject" && typeof reason === "string" ? reason.trim().slice(0, 500) || null : null;

  const updated = await prisma.channel.update({
    where: { id: channel.id },
    data: {
      status: action === "approve" ? "APPROVED" : "REJECTED",
      rejectReason,
      reviewedAt: new Date(),
      reviewedBy: admin.telegramId,
    },
  });

  await notify(
    channel.user.telegramId,
    action === "approve"
      ? `Your channel “${channel.title}” was approved. Add this bot to the channel as an admin with permission to post, then open the mini-app and tap Verify.`
      : `Your channel “${channel.title}” was rejected.${rejectReason ? ` Reason: ${rejectReason}` : ""}`
  );

  return NextResponse.json({ channel: updated });
}
