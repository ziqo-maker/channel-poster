import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Ctx = { params: { id: string } };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (!user) return NextResponse.json({ error: "Open this app from Telegram." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const data: { active?: boolean; message?: string | null } = {};
  if (typeof body.active === "boolean") data.active = body.active;
  if (typeof body.message === "string") data.message = body.message.trim().slice(0, 4096) || null;

  const result = await prisma.channel.updateMany({
    where: { id: Number(params.id), userId: user.id },
    data,
  });
  if (!result.count) return NextResponse.json({ error: "Channel not found." }, { status: 404 });

  const channel = await prisma.channel.findUnique({ where: { id: Number(params.id) } });
  return NextResponse.json({ channel });
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (!user) return NextResponse.json({ error: "Open this app from Telegram." }, { status: 401 });

  const result = await prisma.channel.deleteMany({ where: { id: Number(params.id), userId: user.id } });
  if (!result.count) return NextResponse.json({ error: "Channel not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
