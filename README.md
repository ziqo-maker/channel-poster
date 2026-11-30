# Daily Promo Channels (Telegram Mini App)

Next.js + TypeScript mini-app with Prisma + MySQL.

## Flow

1. **Add the bot as admin, directly from the bot.** In the mini-app the owner taps *Add bot to channel*. This opens Telegram's own "add bot as administrator" screen (`https://t.me/<bot>?startchannel&admin=post_messages`) where they pick the channel and confirm.
2. **Submit the channel** (`@username`). The server checks that the bot is an admin with "Post messages" and that the submitter is an admin of the channel. Status: `PENDING`.
3. **Review.** Admins (Telegram IDs in `ADMIN_TELEGRAM_IDS`) approve or reject in the **Review** tab. On approval the server re-checks the bot's access, status becomes `ACTIVE`, and the owner gets a DM.
4. **Test post.** For approved channels (`ACTIVE` or `PAUSED`) the owner can tap **Send test post**. It posts the same image and caption with a sample code (`SAMPLE`) that can't be redeemed. One test per channel per 60 seconds.
5. **Daily post.** The cron job posts a default message + a **JPG image** with that day's unique code on it, and an **Open mini-app** button. The button is the **channel owner's referral link** and opens the mini-app with the code prefilled.

   **Custom image:** in the **Admin** tab an admin uploads a JPG or PNG (at least 400×300, up to 4 MB, aspect ratio between 1:2 and 2:1). It keeps its proportions (capped at 1280 px) and is stored in MySQL (`PromoTemplate`) as a JPEG. Every post and test post sends that picture untouched, with a strip added **below** it holding that day's promo code, in colours taken from the picture's bottom edge so it blends in. Until something is uploaded, the built-in default image (`src/lib/default-image.ts`) is used; *Use default image* goes back to it.

6. **Redeem.** For the **first 75 users** to redeem each code, the user gets **0.00125 USDT** and the channel owner gets **0.00075 USDT** (so a channel owner earns up to 75 × 0.00075 = 0.05625 USDT per day). The 75-slot cap is taken atomically inside the same DB transaction that writes `Redemption`, `LedgerEntry` and `User.balance`, so concurrent requests can't exceed it. After 75, the code is closed.

Statuses: `PENDING` → `ACTIVE` ⇄ `PAUSED`; `REJECTED` (can resubmit); `BOT_REMOVED` (bot lost admin access; owner re-adds it and taps Verify).

## Referral link

Every user gets a personal referral code (`User.refCode`). The **Open mini-app** button under each post links to `https://t.me/<bot>/<app>?startapp=<PROMO>_<OWNER_REF>`: it opens the mini-app with the promo code prefilled and tells the app which channel owner's link was used. When a **new** user (account created in the last hour) opens the app that way, `POST /api/referral` stores `User.referredById`; existing users and self-referrals are ignored, and the first referrer sticks. Owners see their own link and their referred-user count in **My channels**. `MINI_APP_SHORT_NAME` must be set for the deep link to open the mini-app directly.

Referrals are only recorded and counted. Rewards remain the ones below (first 75 redeemers 0.00125 USDT each, owner 0.00075 USDT per redemption).

## Approved channels section

The **Approved** tab lists every live (`ACTIVE`) channel with its picture and name, plus an *Open* button, so users can find channels to subscribe to before redeeming a code (redeeming requires being subscribed).

Channel pictures come from Telegram (`getChat` → `getFile`) and are served through `GET /api/channel-photo/[id]`, which downloads the picture on the server, caches it in MySQL (`ChannelPhoto`, refreshed after 24 h) and returns it with browser-cache headers. The bot token never reaches the browser. Channels without a picture show their first letter instead. Only approved channels' pictures are served.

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
- only the first 75 redemptions of each code are rewarded (`MAX_REWARDED_REDEMPTIONS_PER_CODE`); later attempts are told the code reached its limit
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
| Referral attribution | `src/app/api/referral/route.ts`, `src/lib/referral.ts` |
| Approved channels list | `src/app/api/channels/approved/route.ts` |
| Channel picture proxy + cache | `src/app/api/channel-photo/[id]/route.ts` |
| Bot / admin checks | `src/lib/channel-access.ts` |
| Redeem code + rewards | `src/app/api/promo/redeem/route.ts` |
| Balance + history | `src/app/api/me/route.ts` |
| Daily poster | `src/app/api/cron/daily/route.ts` |
| Promo image (JPG: uploaded picture + code bar) | `src/lib/promo-image.tsx` |
| Upload / preview / reset the custom image | `src/app/api/admin/template/route.ts` |
| Caption, button | `src/lib/posts.ts` |
| Code generation | `src/lib/promo.ts` |
| Reward amounts (user / owner), 75-user cap, limits | `src/lib/config.ts` |
| DB models | `prisma/schema.prisma` |
