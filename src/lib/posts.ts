import { USER_REWARD_LABEL, OWNER_REWARD_LABEL, MAX_REWARDED_REDEMPTIONS_PER_CODE } from "./config";

// Plain text only: captions are sent with parse_mode=HTML, so avoid < > and &.
const DEFAULT_MESSAGES = [
  "Good morning! A new day, a new promo code.",
  "Daily reminder: small steps add up. Here’s today’s promo code.",
  "Fresh day, fresh code. Grab it before it expires.",
  "Today’s promo code is here. Share it with a friend.",
  "Consistency pays off. Today’s code is below.",
  "New day, new chance to earn. Today’s code is below.",
  "Weekend bonus: today’s promo code is live.",
];

export function buildCaption(code: string, expiresAt: Date, now = new Date()): string {
  const dayOfYear = Math.floor(
    (Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) -
      Date.UTC(now.getUTCFullYear(), 0, 0)) /
      86_400_000
  );
  const base = DEFAULT_MESSAGES[dayOfYear % DEFAULT_MESSAGES.length];
  const lastDay = new Date(expiresAt.getTime() - 1).toISOString().slice(0, 10);

  return (
    `${base}\n\n` +
    `🎁 Promo code: <code>${code}</code>\n` +
    `Open the mini-app and redeem it. The first ${MAX_REWARDED_REDEMPTIONS_PER_CODE} users to do so earn ${USER_REWARD_LABEL} USDT each, ` +
    `and this channel’s owner earns ${OWNER_REWARD_LABEL} USDT for each of them.\n` +
    `Valid until ${lastDay} (UTC).`
  );
}

export function buildTestCaption(code: string): string {
  const expiresAt = new Date()
 const now = new Date()
    const dayOfYear = Math.floor(
    (Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) -
      Date.UTC(now.getUTCFullYear(), 0, 0)) /
      86_400_000
  );
  const base = DEFAULT_MESSAGES[dayOfYear % DEFAULT_MESSAGES.length];
  const lastDay = new Date(expiresAt.getTime() - 1).toISOString().slice(0, 10);
  
  return (
    `${base}\n\n` +
    `🎁 Promo code: <code>${code}</code>\n` +
    `Open the mini-app and redeem it. The first ${MAX_REWARDED_REDEMPTIONS_PER_CODE} users to do so earn ${USER_REWARD_LABEL} USDT each, ` +
    `and this channel’s owner earns ${OWNER_REWARD_LABEL} USDT for each of them.\n` +
    `Valid until ${lastDay} (UTC).`
  );
}

/** Inline "Open mini-app" button. With a code, the mini-app opens with it prefilled. */
export function redeemMarkup(code?: string) {
  const bot = process.env.BOT_USERNAME;
  if (!bot) return undefined;
  const app = process.env.MINI_APP_SHORT_NAME;
  const url = app ? `https://t.me/${bot}/${app}${code ? `?startapp=${code}` : ""}` : `https://t.me/${bot}`;
  return { inline_keyboard: [[{ text: "Open mini-app", url }]] };
}
