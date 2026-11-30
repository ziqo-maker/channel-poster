# Daily Promo Channels (Telegram Mini App)

Next.js + TypeScript mini-app with Prisma + MySQL.

**Flow**
1. A user submits a public channel (`@username`) → status `PENDING`.
2. An admin (Telegram ID in `ADMIN_TELEGRAM_IDS`) approves or rejects it in the **Review** tab. The owner gets a DM.
3. On approval (`APPROVED`) the owner adds the bot as a channel admin with "Post messages", then taps **Verify bot access**. The server checks the bot's rights and that the owner administers the channel → `ACTIVE`.
4. Every day the cron job posts a default message + an image containing that day's unique promo code, with a **Redeem code** button that opens the mini-app with the code prefilled.
5. A user redeems the code in the mini-app → the user **and** the channel owner each get **0.00050 USDT**, recorded in `LedgerEntry` and added to `User.balance` in one DB transaction.

## Setup

1. Create the bot with [@BotFather](https://t.me/BotFather) and a Mini App with `/newapp` (note its short name).
2. `CREATE DATABASE channel_poster;`
3. Copy `.env.example` to `.env` and fill it in.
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

One code per channel per UTC day (`PromoCode`, unique on channel + date). Re-running the job never double-posts. Codes are valid through the end of the next UTC day. If the bot loses access (HTTP 403) the channel returns to `APPROVED` and the owner is told to verify again.

## Redemption rules (src/app/api/promo/redeem/route.ts)

- one redemption per user per code (DB unique constraint)
- you can't redeem a code from your own channel
- the redeemer must be subscribed to the channel (checked with `getChatMember`)
- max 10 redemptions per user per UTC day (`src/lib/config.ts`)
- expired codes and codes from non-active channels are rejected

## Not included

Withdrawals/payouts. Balances live in `User.balance` with a full `LedgerEntry` history; add a withdrawal request flow (with manual review) before paying anything out.

## Files

| Part | File |
| --- | --- |
| UI (channels, redeem, admin review) | `src/app/page.tsx` |
| Submit / list channels | `src/app/api/channels/route.ts` |
| Pause, resume, remove | `src/app/api/channels/[id]/route.ts` |
| Verify bot access | `src/app/api/channels/[id]/verify/route.ts` |
| Admin review | `src/app/api/admin/channels/**` |
| Redeem code + rewards | `src/app/api/promo/redeem/route.ts` |
| Balance + history | `src/app/api/me/route.ts` |
| Daily poster | `src/app/api/cron/daily/route.ts` |
| Promo image | `src/lib/promo-image.tsx` |
| Caption, button | `src/lib/posts.ts` |
| Code generation | `src/lib/promo.ts` |
| Reward amount, limits | `src/lib/config.ts` |
| DB models | `prisma/schema.prisma` |
