import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Approved channels that are currently live. Visible to every signed-in user. */
export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (!user) return NextResponse.json({ error: "Open this app from Telegram." }, { status: 401 });

  const channels = await prisma.channel.findMany({
    where: { status: "ACTIVE" },
    orderBy: { reviewedAt: "desc" },
    take: 200,
    select: { id: true, title: true, username: true },
  });
  return NextResponse.json({ channels });
}
