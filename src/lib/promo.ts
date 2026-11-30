import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

// No 0/O/1/I/L so codes are easy to read from an image.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateCode(length = 8): string {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return out;
}

/** One code per channel per UTC day. Safe to call repeatedly (e.g. cron retries). */
export async function getOrCreatePromo(channelId: number, forDate: Date) {
  const where = { channelId_forDate: { channelId, forDate } };
  const existing = await prisma.promoCode.findUnique({ where });
  if (existing) return existing;

  for (let i = 0; i < 5; i++) {
    try {
      return await prisma.promoCode.create({
        data: {
          channelId,
          forDate,
          code: generateCode(),
          // valid through the end of the following UTC day
          expiresAt: new Date(forDate.getTime() + 2 * 86_400_000),
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        const again = await prisma.promoCode.findUnique({ where });
        if (again) return again;
        continue; // code collision, try another
      }
      throw e;
    }
  }
  throw new Error("Could not generate a unique promo code");
}
