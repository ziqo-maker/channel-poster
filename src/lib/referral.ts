import { Prisma, User } from "@prisma/client";
import { prisma } from "./prisma";
import { generateCode } from "./promo";

/** Gives a user a unique referral code if they don't have one yet. */
export async function ensureRefCode(user: Pick<User, "id">): Promise<User> {
  for (let i = 0; i < 5; i++) {
    try {
      return await prisma.user.update({ where: { id: user.id }, data: { refCode: generateCode(8) } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue; // collision
      throw e;
    }
  }
  throw new Error("Could not create a referral code");
}
