import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { renderPromoImage } from "@/lib/promo-image";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_BYTES = 4 * 1024 * 1024;
const PREVIEW_CODE = "AB12CD34";
const forbidden = () => NextResponse.json({ error: "Forbidden" }, { status: 403 });

/** Current post image, rendered exactly as channels will receive it (with a sample code). */
export async function GET(req: NextRequest) {
  if (!(await requireAdmin(req))) return forbidden();

  const [row, jpg] = await Promise.all([
    prisma.promoTemplate.findUnique({ where: { id: 1 }, select: { id: true } }),
    renderPromoImage(PREVIEW_CODE),
  ]);
  return NextResponse.json({
    hasCustom: !!row,
    preview: `data:image/jpeg;base64,${jpg.toString("base64")}`,
  });
}

/** Upload a custom JPG background (multipart field "image"). */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return forbidden();

  const form = await req.formData().catch(() => null);
  const file = form?.get("image");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a JPG image." }, { status: 400 });
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "The image is larger than 4 MB." }, { status: 413 });
  }

  const input = Buffer.from(await file.arrayBuffer());
  if (!(input[0] === 0xff && input[1] === 0xd8 && input[2] === 0xff)) {
    return NextResponse.json({ error: "Upload a JPG image." }, { status: 400 });
  }

  let out: Buffer;
  try {
    const meta = await sharp(input).metadata();
    if ((meta.width ?? 0) < 640 || (meta.height ?? 0) < 360) {
      return NextResponse.json({ error: "The image must be at least 640×360 pixels." }, { status: 400 });
    }
    // Normalise to 1280×720 so the database stays small and every post looks the same size.
    out = await sharp(input).rotate().resize(1280, 720, { fit: "cover" }).jpeg({ quality: 85 }).toBuffer();
  } catch {
    return NextResponse.json({ error: "That file isn’t a valid JPG image." }, { status: 400 });
  }

  await prisma.promoTemplate.upsert({
    where: { id: 1 },
    update: { image: out, uploadedBy: admin.telegramId },
    create: { id: 1, image: out, uploadedBy: admin.telegramId },
  });
  return NextResponse.json({ ok: true });
}

/** Go back to the default background. */
export async function DELETE(req: NextRequest) {
  if (!(await requireAdmin(req))) return forbidden();
  await prisma.promoTemplate.deleteMany({});
  return NextResponse.json({ ok: true });
}
