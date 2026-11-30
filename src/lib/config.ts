import { Prisma } from "@prisma/client";

/** Paid to each of the first N users who redeem a code. */
export const USER_REWARD_LABEL = "0.00125";
export const USER_REWARD_USDT = new Prisma.Decimal(USER_REWARD_LABEL);

/** Paid to the channel owner for each rewarded redemption of their channel's code. */
export const OWNER_REWARD_LABEL = "0.00075";
export const OWNER_REWARD_USDT = new Prisma.Decimal(OWNER_REWARD_LABEL);

export const MAX_CHANNELS_PER_USER = 10;
export const MAX_REDEMPTIONS_PER_USER_PER_DAY = 10;

export const startOfUtcDay = (d = new Date()) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

export const TEST_POST_COOLDOWN_MS = 60_000;
/** Shown on test posts. Never stored, so it can't be redeemed. */
export const TEST_CODE = "SAMPLE";

/** Only the first N redemptions of each daily code are rewarded (each pays the user AND the channel owner). */
export const MAX_REWARDED_REDEMPTIONS_PER_CODE = 75;
