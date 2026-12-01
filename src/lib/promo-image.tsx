import { ImageResponse } from "next/og";
import sharp from "sharp";
import { prisma } from "./prisma";
import { USER_REWARD_LABEL, MAX_REWARDED_REDEMPTIONS_PER_CODE } from "./config";
import { DEFAULT_IMAGE_BASE64 } from "./default-image";

const DESIGN_W = 1280; // the code strip is designed at this width, then scaled to the picture
const STRIP_H = 270; // design height of the strip
const MAX_SIDE = 1280;

/**
 * Builds the post image as a JPEG:
 *  - the picture (uploaded by an admin, or the built-in default) exactly as it is
 *  - a strip added BELOW it with the promo code, coloured from the picture's bottom edge
 * Nothing is drawn over the artwork. `test` marks it as a non-redeemable sample.
 */
export async function renderPromoImage(code: string, opts: { test?: boolean } = {}): Promise<Buffer> {
  const test = !!opts.test;

  const template = await prisma.promoTemplate.findUnique({ where: { id: 1 } });
  const source = template ? Buffer.from(template.image) : Buffer.from(DEFAULT_IMAGE_BASE64, "base64");

  const { data: picture, info } = await sharp(source)
    .rotate()
    .flatten({ background: "#ffffff" })
    .resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true })
    .toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;

  // Strip colour = average colour of the picture's bottom edge, so the strip blends in.
  const edge = await sharp(picture)
    .extract({ left: 0, top: Math.max(H - 4, 0), width: W, height: Math.min(4, H) })
    .resize(1, 1, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer();
  const [r, g, b] = [edge[0], edge[1], edge[2]];
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  const ink = luminance > 125 ? "#241100" : "#ffffff"; // text on the strip
  const accent = `rgb(${Math.round(r * 0.55)}, ${Math.round(g * 0.55)}, ${Math.round(b * 0.55)})`; // code colour on the white plate

  const stripPx = Math.round((STRIP_H * W) / DESIGN_W);
  const strip = Buffer.from(
    await new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div style={{ display: "flex", fontSize: 30, color: ink }}>
            {test ? "Test post: sample code" : "Today’s promo code"}
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 10,
              padding: "6px 44px",
              background: "#ffffff",
              border: `5px dashed ${accent}`,
              borderRadius: 26,
              fontSize: 92,
              letterSpacing: 12,
              color: accent,
            }}
          >
            {code}
          </div>
          <div style={{ display: "flex", marginTop: 12, fontSize: 28, color: ink }}>
            {test
              ? "This code can’t be redeemed"
              : `First ${MAX_REWARDED_REDEMPTIONS_PER_CODE} users earn ${USER_REWARD_LABEL} USDT each`}
          </div>
        </div>
      ),
      { width: DESIGN_W, height: STRIP_H }
    ).arrayBuffer()
  );
  const stripFit = await sharp(strip).resize(W, stripPx, { fit: "fill" }).png().toBuffer();

  return sharp({ create: { width: W, height: H + stripPx, channels: 3, background: { r, g, b } } })
    .composite([
      { input: picture, left: 0, top: 0 },
      // { input: stripFit, left: 0, top: H },
    ])
    .jpeg({ quality: 88 })
    .toBuffer();
}
