import { ImageResponse } from "next/og";
import { REWARD_LABEL } from "./config";

/** Renders the daily promo image as PNG bytes. */
export async function renderPromoImage(code: string): Promise<ArrayBuffer> {
  const image = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#12303a",
          color: "#f3efe4",
        }}
      >
        <div style={{ display: "flex", fontSize: 44, opacity: 0.85 }}>Today’s promo code</div>
        <div
          style={{
            display: "flex",
            marginTop: 32,
            padding: "26px 64px",
            border: "6px dashed #e9c46a",
            borderRadius: 28,
            fontSize: 132,
            letterSpacing: 14,
            color: "#e9c46a",
          }}
        >
          {code}
        </div>
        <div style={{ display: "flex", marginTop: 40, fontSize: 38 }}>
          {`Redeem it and earn ${REWARD_LABEL} USDT`}
        </div>
      </div>
    ),
    { width: 1280, height: 720 }
  );
  return image.arrayBuffer();
}
