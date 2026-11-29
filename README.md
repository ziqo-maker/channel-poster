# Daily Channel Poster (Telegram Mini App)

Next.js + TypeScript mini-app. Users connect their Telegram channels; a daily cron job posts to every active channel. Channels, users and post logs are stored in MySQL via Prisma.

## Setup

1. **Create the bot** with [@BotFather](https://t.me/BotFather) → copy the token.
2. **Create the database**: `CREATE DATABASE channel_poster;`
3. Copy `.env.example` to `.env` and fill in `DATABASE_URL`, `TELEGRAM_BOT_TOKEN`, `CRON_SECRET`.
4. Install and create tables:
   ```bash
   npm install
   npx prisma db push
   npm run dev
   ```
5. **Expose over HTTPS** (Telegram requires it): deploy to Vercel, or use `ngrok http 3000` locally.
6. In BotFather: `/newapp` (or *Bot Settings → Menu Button*) and set the Web App URL to your HTTPS URL.
7. Users must add the bot to their channel as an **admin with "Post messages"** before connecting it.

## Daily posting

`GET /api/cron/daily` requires `Authorization: Bearer $CRON_SECRET`.

- **Vercel**: `vercel.json` already schedules it at 09:00 UTC. Set `CRON_SECRET` in project env vars; Vercel sends the header automatically.
- **Anywhere else**: call it from system cron:
  `0 9 * * * curl -s -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron/daily`

The job skips channels already posted to today (UTC), so re-running it never double-posts. If the bot loses access (HTTP 403), the channel is paused automatically.

## How it works

| Part | File |
| --- | --- |
| Mini-app UI | `src/app/page.tsx` |
| Telegram login check (signed `initData`) | `src/lib/telegram.ts`, `src/lib/auth.ts` |
| Connect / list channels | `src/app/api/channels/route.ts` |
| Edit text, pause, remove | `src/app/api/channels/[id]/route.ts` |
| Daily sender | `src/app/api/cron/daily/route.ts` |
| Default post text | `src/lib/posts.ts` |
| DB models | `prisma/schema.prisma` |

When a channel is connected, the server verifies that the bot is a channel admin who can post and that the submitting user is an admin of that channel.
