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

/** Upload a custom JPG or PNG (multipart field "image"). It is stored as a JPEG. */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return forbidden();

  const form = await req.formData().catch(() => null);
  const file = form?.get("image");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a JPG or PNG image." }, { status: 400 });
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "The image is larger than 4 MB." }, { status: 413 });
  }

  const input = Buffer.from(await file.arrayBuffer());
  const isJpg = input[0] === 0xff && input[1] === 0xd8 && input[2] === 0xff;
  const isPng = input[0] === 0x89 && input[1] === 0x50 && input[2] === 0x4e && input[3] === 0x47;
  if (!isJpg && !isPng) {
    return NextResponse.json({ error: "Upload a JPG or PNG image." }, { status: 400 });
  }

  let out: Buffer;
  try {
    const meta = await sharp(input).metadata();
    const w = meta.width ?? 0;
    const h = meta.height ?? 0;
    if (w < 400 || h < 300) {
      return NextResponse.json({ error: "The image must be at least 400×300 pixels." }, { status: 400 });
    }
    if (w / h < 0.5 || w / h > 2) {
      return NextResponse.json(
        { error: "Use an image that isn’t extremely wide or tall (between 1:2 and 2:1)." },
        { status: 400 }
      );
    }
    // Keep the original aspect ratio; cap the size so the database stays small.
    out = await sharp(input)
      .rotate()
      .flatten({ background: "#ffffff" })
      .resize(1280, 1280, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 88 })
      .toBuffer();
  } catch {
    return NextResponse.json({ error: "That file isn’t a valid JPG or PNG image." }, { status: 400 });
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
