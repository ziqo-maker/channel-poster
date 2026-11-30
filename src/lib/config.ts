import { Prisma } from "@prisma/client";

/** Reward paid to EACH side (redeeming user and channel owner) per redemption. */
export const REWARD_LABEL = "0.00050";
export const REWARD_USDT = new Prisma.Decimal(REWARD_LABEL);

export const MAX_CHANNELS_PER_USER = 10;
export const MAX_REDEMPTIONS_PER_USER_PER_DAY = 10;

export const startOfUtcDay = (d = new Date()) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

export const TEST_POST_COOLDOWN_MS = 60_000;
/** Shown on test posts. Never stored, so it can't be redeemed. */
export const TEST_CODE = "SAMPLE";
