import type { Channel } from "@prisma/client";

const DEFAULT_POSTS = [
  "Good morning! Here's your daily dose of motivation: small steps every day add up.",
  "Daily reminder: done is better than perfect.",
  "Fresh day, fresh start. What will you build today?",
  "Tip of the day: take a short break, drink some water, then get back to it.",
  "Consistency beats intensity. Show up today.",
  "Learn one new thing today and share it with someone.",
  "Weekend energy: rest well and come back stronger.",
];

/** The channel's own message if set, otherwise a default that rotates daily. */
export function buildDailyPost(channel: Pick<Channel, "message">, now = new Date()): string {
  if (channel.message?.trim()) return channel.message.trim();
  const dayOfYear = Math.floor(
    (Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) -
      Date.UTC(now.getUTCFullYear(), 0, 0)) /
      86_400_000
  );
  return DEFAULT_POSTS[dayOfYear % DEFAULT_POSTS.length];
}
