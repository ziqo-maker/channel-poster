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

async function parse<T>(res: Response): Promise<T> {
  const json = await res.json();
  if (!json.ok) throw new TgError(json.error_code ?? 500, json.description ?? "Telegram error");
  return json.result as T;
}

/** Calls a Telegram Bot API method with a JSON body. */
export async function tg<T>(method: string, params: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    cache: "no-store",
  });
  return parse<T>(res);
}

/** Sends a JPEG (uploaded directly, no public URL needed) with an HTML caption. */
export async function tgSendPhoto(opts: {
  chatId: string | number;
  photo: Uint8Array;
  caption: string;
  replyMarkup?: unknown;
}) {
  const form = new FormData();
  form.append("chat_id", String(opts.chatId));
  form.append("caption", opts.caption);
  form.append("parse_mode", "HTML");
  form.append("photo", new Blob([new Uint8Array(opts.photo)], { type: "image/jpeg" }), "promo.jpg");
  if (opts.replyMarkup) form.append("reply_markup", JSON.stringify(opts.replyMarkup));

  const res = await fetch(`https://api.telegram.org/bot${token()}/sendPhoto`, {
    method: "POST",
    body: form,
    cache: "no-store",
  });
  return parse<{ message_id: number }>(res);
}

/** Best-effort DM to a user. Never throws (the user may not have started the bot). */
export async function notify(telegramId: string, text: string) {
  try {
    await tg("sendMessage", { chat_id: telegramId, text });
  } catch {
    /* ignore */
  }
}

/** Downloads a file by file_id on the server (the file URL contains the bot token, so never send it to clients). */
export async function tgDownloadFile(fileId: string): Promise<Buffer> {
  const file = await tg<{ file_path?: string }>("getFile", { file_id: fileId });
  if (!file.file_path) throw new TgError(404, "File not found");
  const res = await fetch(`https://api.telegram.org/file/bot${token()}/${file.file_path}`, { cache: "no-store" });
  if (!res.ok) throw new TgError(res.status, "Download failed");
  return Buffer.from(await res.arrayBuffer());
}
