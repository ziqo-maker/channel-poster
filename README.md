# Daily Promo Channels (Telegram Mini App)

Next.js + TypeScript mini-app with Prisma + MySQL.

## Flow

1. **Add the bot as admin, directly from the bot.** In the mini-app the owner taps *Add bot to channel*. This opens Telegram's own "add bot as administrator" screen (`https://t.me/<bot>?startchannel&admin=post_messages`) where they pick the channel and confirm.
2. **Submit the channel** (`@username`). The server checks that the bot is an admin with "Post messages" and that the submitter is an admin of the channel. Status: `PENDING`.
3. **Review.** Admins (Telegram IDs in `ADMIN_TELEGRAM_IDS`) approve or reject in the **Review** tab. On approval the server re-checks the bot's access, status becomes `ACTIVE`, and the owner gets a DM.
4. **Test post.** For approved channels (`ACTIVE` or `PAUSED`) the owner can tap **Send test post**. It posts the same image and caption with a sample code (`SAMPLE`) that can't be redeemed. One test per channel per 60 seconds.
5. **Daily post.** The cron job posts a default message + a **JPG image** with that day's unique code on it, and a **Redeem code** button that opens the mini-app with the code prefilled.

   **Custom image:** in the **Admin** tab an admin uploads a JPG (at least 640×360, up to 4 MB). It is resized to 1280×720, stored in MySQL (`PromoTemplate`) and used as the background of every post and test post; the promo code is drawn on top of a dark plate so it stays readable. *Use default image* removes it.
6. **Redeem.** The user **and** the channel owner each get **0.00050 USDT**, written in one DB transaction to `Redemption`, `LedgerEntry` and `User.balance`.

Statuses: `PENDING` → `ACTIVE` ⇄ `PAUSED`; `REJECTED` (can resubmit); `BOT_REMOVED` (bot lost admin access; owner re-adds it and taps Verify).

## Setup

1. Create the bot with [@BotFather](https://t.me/BotFather) and a Mini App with `/newapp` (note its short name).
2. `CREATE DATABASE channel_poster;`
3. Copy `.env.example` to `.env` and fill it in (`BOT_USERNAME` without the @ is required for the "Add bot to channel" button).
4. ```bash
   npm install
   npx prisma db push
   npm run dev
   ```
5. Serve over HTTPS (Vercel, or `ngrok http 3000`) and set that URL as the Mini App URL in BotFather.

## Daily posting

`GET /api/cron/daily` requires `Authorization: Bearer $CRON_SECRET`.

- **Vercel**: `vercel.json` schedules it at 09:00 UTC; set `CRON_SECRET` in env vars.
- **Elsewhere**: `0 9 * * * curl -s -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron/daily`

One code per channel per UTC day (`PromoCode`, unique on channel + date; the code itself is unique app-wide). Re-running the job never double-posts. Codes are valid through the end of the next UTC day. If the bot loses access (HTTP 403) the channel becomes `BOT_REMOVED` and the owner is told.

## Redemption rules (src/app/api/promo/redeem/route.ts)

- one redemption per user per code (DB unique constraint)
- you can't redeem a code from your own channel
- the redeemer must be subscribed to the channel (`getChatMember`)
- max 10 redemptions per user per UTC day (`src/lib/config.ts`)
- expired codes and codes from non-active channels are rejected

## Not included

Withdrawals/payouts. Balances live in `User.balance` with a full `LedgerEntry` history; add a withdrawal flow (with manual review) before paying anything out.

## Files

| Part | File |
| --- | --- |
| UI (channels, redeem, admin review) | `src/app/page.tsx` |
| Submit / list channels | `src/app/api/channels/route.ts` |
| Pause, resume, remove | `src/app/api/channels/[id]/route.ts` |
| Test post | `src/app/api/channels/[id]/test/route.ts` |
| Re-verify after bot removed | `src/app/api/channels/[id]/verify/route.ts` |
| Admin review | `src/app/api/admin/channels/**` |
| Bot / admin checks | `src/lib/channel-access.ts` |
| Redeem code + rewards | `src/app/api/promo/redeem/route.ts` |
| Balance + history | `src/app/api/me/route.ts` |
| Daily poster | `src/app/api/cron/daily/route.ts` |
| Promo image (JPG: custom background + code) | `src/lib/promo-image.tsx` |
| Upload / preview / reset the custom image | `src/app/api/admin/template/route.ts` |
| Caption, button | `src/lib/posts.ts` |
| Code generation | `src/lib/promo.ts` |
| Reward amount, limits | `src/lib/config.ts` |
| DB models | `prisma/schema.prisma` |
