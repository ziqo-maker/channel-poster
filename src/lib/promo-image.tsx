import { ImageResponse } from "next/og";
import sharp from "sharp";
import { prisma } from "./prisma";
import { REWARD_LABEL } from "./config";

const W = 1280;
const H = 720;

/**
 * Builds the post image as a JPEG:
 *  - background: the custom JPG uploaded by an admin (or a plain default)
 *  - on top: a dark plate with the promo code, so it stays readable on any picture
 * `test` marks it as a non-redeemable sample.
 */
export async function renderPromoImage(code: string, opts: { test?: boolean } = {}): Promise<Buffer> {
  const test = !!opts.test;

  const overlay = Buffer.from(
    await new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              padding: "44px 72px",
              borderRadius: 36,
              background: "rgba(10, 28, 34, 0.82)",
              color: "#f3efe4",
            }}
          >
            <div style={{ display: "flex", fontSize: 40, opacity: 0.9 }}>
              {test ? "Test post: sample code" : "Today’s promo code"}
            </div>
            <div
              style={{
                display: "flex",
                marginTop: 24,
                padding: "18px 52px",
                border: "6px dashed #e9c46a",
                borderRadius: 24,
                fontSize: 120,
                letterSpacing: 12,
                color: "#e9c46a",
              }}
            >
              {code}
            </div>
            <div style={{ display: "flex", marginTop: 28, fontSize: 34 }}>
              {test ? "This code can’t be redeemed" : `Redeem it and earn ${REWARD_LABEL} USDT`}
            </div>
          </div>
        </div>
      ),
      { width: W, height: H }
    ).arrayBuffer()
  );

  const template = await prisma.promoTemplate.findUnique({ where: { id: 1 } });
  const base = template
    ? sharp(template.image).resize(W, H, { fit: "cover" })
    : sharp({ create: { width: W, height: H, channels: 3, background: "#12303a" } });

  return base.composite([{ input: overlay }]).jpeg({ quality: 88 }).toBuffer();
}
