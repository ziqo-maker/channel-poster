import crypto from "crypto";

export type TgUser = { id: number; first_name?: string; username?: string };

export class TgError extends Error {
  constructor(public code: number, message: string) {
    super(message);
  }
}

const token = () => {
  const t = process.env.TELEGRAM_BOT_TOKEN;
  if (!t) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  return t;
};

/** Validates the initData string sent by the Telegram Mini App (HMAC check). */
export function verifyInitData(initData: string, maxAgeSec = 86400): TgUser | null {
  if (!initData) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");

  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");

  const secret = crypto.createHmac("sha256", "WebAppData").update(token()).digest();
  const calculated = crypto.createHmac("sha256", secret).update(dataCheckString).digest("hex");

  const a = Buffer.from(calculated);
  const b = Buffer.from(hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  const authDate = Number(params.get("auth_date"));
  if (!authDate || Date.now() / 1000 - authDate > maxAgeSec) return null;

  try {
    return JSON.parse(params.get("user") ?? "") as TgUser;
  } catch {
    return null;
  }
}

/** Calls a Telegram Bot API method. */
export async function tg<T>(method: string, params: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    cache: "no-store",
  });
  const json = await res.json();
  if (!json.ok) throw new TgError(json.error_code ?? 500, json.description ?? "Telegram error");
  return json.result as T;
}
