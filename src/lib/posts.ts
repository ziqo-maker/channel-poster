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
  return (
    `🧪 Test post from the mini-app. This is what your daily post looks like.\n\n` +
    `🎁 Promo code: <code>${code}</code>\n` +
    `This is a sample code and can’t be redeemed.`
  );
}

/**
 * Mini-app deep link. `startapp` carries "<PROMO>_<REF>": the promo code to prefill and the
 * referral code of the channel owner, so people who open the app from a post count as that owner's referrals.
 */
export function appLink(code?: string, ref?: string | null): string | null {
  const bot = process.env.BOT_USERNAME;
  if (!bot) return null;
  const app = process.env.MINI_APP_SHORT_NAME;
  if (!app) return `https://t.me/${bot}`;
  const param = code && ref ? `${code}_${ref}` : ref ? `_${ref}` : (code ?? "");
  return `https://t.me/${bot}/${app}${param ? `?startapp=${param}` : ""}`;
}

/** Inline "Open mini-app" button using the channel owner's referral link. */
export function redeemMarkup(code?: string, ownerRef?: string | null) {
  const url = appLink(code, ownerRef);
  return url ? { inline_keyboard: [[{ text: "Open mini-app", url }]] } : undefined;
}
