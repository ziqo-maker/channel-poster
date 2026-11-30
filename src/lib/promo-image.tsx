import { ImageResponse } from "next/og";
import sharp from "sharp";
import { prisma } from "./prisma";
import { USER_REWARD_LABEL, MAX_REWARDED_REDEMPTIONS_PER_CODE } from "./config";
import { DEFAULT_IMAGE_BASE64 } from "./default-image";

const DESIGN_W = 1280; // the code bar is designed at this width, then scaled to the picture
const MAX_SIDE = 1280;

/**
 * Builds the post image as a JPEG:
 *  - picture: the JPG an admin uploaded (or the built-in default), original aspect ratio kept
 *  - a dark bar along the bottom with the promo code, readable on any picture
 * `test` marks it as a non-redeemable sample.
 */
export async function renderPromoImage(code: string, opts: { test?: boolean } = {}): Promise<Buffer> {
  const test = !!opts.test;

  const template = await prisma.promoTemplate.findUnique({ where: { id: 1 } });
  const source = template ? Buffer.from(template.image) : Buffer.from(DEFAULT_IMAGE_BASE64, "base64");

  const { data: picture, info } = await sharp(source)
    .rotate()
    .resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true })
    .toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;

  const designH = Math.round((DESIGN_W * H) / W);
  const overlay = Buffer.from(
    await new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              width: "100%",
              padding: "28px 0 32px",
              background: "rgba(10, 28, 34, 0.86)",
              color: "#f3efe4",
            }}
          >
            <div style={{ display: "flex", fontSize: 34, opacity: 0.9 }}>
              {test ? "Test post: sample code" : "Today’s promo code"}
            </div>
            <div
              style={{
                display: "flex",
                marginTop: 12,
                padding: "8px 40px",
                border: "5px dashed #e9c46a",
                borderRadius: 22,
                fontSize: 88,
                letterSpacing: 12,
                color: "#e9c46a",
              }}
            >
              {code}
            </div>
            <div style={{ display: "flex", marginTop: 14, fontSize: 30 }}>
              {test
                ? "This code can’t be redeemed"
                : `First ${MAX_REWARDED_REDEMPTIONS_PER_CODE} users earn ${USER_REWARD_LABEL} USDT each`}
            </div>
          </div>
        </div>
      ),
      { width: DESIGN_W, height: designH }
    ).arrayBuffer()
  );

  const overlayFit = await sharp(overlay).resize(W, H, { fit: "fill" }).png().toBuffer();
  return sharp(picture).composite([{ input: overlayFit }]).jpeg({ quality: 88 }).toBuffer();
}
