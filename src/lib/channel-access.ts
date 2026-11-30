import { tg, TgError } from "./telegram";

export const ADD_BOT_MSG =
  "Add the bot to your channel as an admin with permission to post messages, then try again.";

export class AccessError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** Throws AccessError unless the bot is a channel admin allowed to post. */
export async function assertBotCanPost(chatId: string | number) {
  try {
    const me = await tg<{ id: number }>("getMe");
    const bot = await tg<{ status: string; can_post_messages?: boolean }>("getChatMember", {
      chat_id: chatId,
      user_id: me.id,
    });
    if (bot.status !== "administrator" || !bot.can_post_messages) throw new AccessError(ADD_BOT_MSG);
  } catch (e) {
    if (e instanceof AccessError) throw e;
    if (e instanceof TgError) throw new AccessError(ADD_BOT_MSG); // bot isn't in the channel
    throw e;
  }
}

/** Throws AccessError unless the Telegram user is the creator or an admin of the channel. */
export async function assertUserIsAdmin(chatId: string | number, telegramId: string) {
  try {
    const m = await tg<{ status: string }>("getChatMember", { chat_id: chatId, user_id: Number(telegramId) });
    if (!["creator", "administrator"].includes(m.status)) {
      throw new AccessError("You must be an admin of this channel.", 403);
    }
  } catch (e) {
    if (e instanceof AccessError) throw e;
    if (e instanceof TgError) throw new AccessError("Couldn’t check your role in this channel. Try again.", 400);
    throw e;
  }
}
