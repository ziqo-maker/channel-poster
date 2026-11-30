import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Ctx = { params: { id: string } };

/** Pause or resume daily posting. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (!user) return NextResponse.json({ error: "Open this app from Telegram." }, { status: 401 });

  const { action } = await req.json().catch(() => ({}));
  const where = { id: Number(params.id), userId: user.id };

  let result;
  if (action === "pause") {
    result = await prisma.channel.updateMany({ where: { ...where, status: "ACTIVE" }, data: { status: "PAUSED" } });
  } else if (action === "resume") {
    result = await prisma.channel.updateMany({ where: { ...where, status: "PAUSED" }, data: { status: "ACTIVE" } });
  } else {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }
  if (!result.count) return NextResponse.json({ error: "Channel can’t be changed right now." }, { status: 409 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (!user) return NextResponse.json({ error: "Open this app from Telegram." }, { status: 401 });

  const result = await prisma.channel.deleteMany({ where: { id: Number(params.id), userId: user.id } });
  if (!result.count) return NextResponse.json({ error: "Channel not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
