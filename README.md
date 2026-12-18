# Kwara AI Summit 2026

Live Q&A and polls for Computer Lab 2. Questions appear immediately in the attendee feed. The speaker can pin, mark answered, or delete them. The projector shows the active poll or the five highest-ranked unanswered questions, with pinned questions first.

## Run the finished app

Use Node.js 22 or later. This is the `finished` branch. Switch to `main` for the workshop starter.

```sh
npm ci
cp .dev.vars.example .dev.vars
npm run db:local
npm run dev
```

Open the URL shown by Vite. Use `/` on a phone, `/host` for speaker controls, and `/screen` on the projector. The example PIN is for local development. The QR code uses the origin of the page serving it. For a local phone test, open the host or screen view using the same LAN address the phone will use.

To load one sample poll and two questions into the local database, run `SEED_DEMO_DATA=true npm run db:seed` after migrations. Open the sample poll from the host dashboard. The deployment starts empty by default.

## Verify

```sh
npm test
npm run build
npm run preview
```

In a second terminal, run `HOST_PIN=2026 npm run rehearse` against the local preview at port 4173. Use the actual local PIN if it differs. The rehearsal tests all three pages, polls state from 100 attendee IDs, casts 100 concurrent votes, checks the totals, and removes its test questions and poll. Run it with no active local poll.

## Deploy to Cloudflare Workers

1. Authenticate with `npx wrangler login`. Run `npx wrangler d1 create kwara-ai-summit` once, or use an existing database dedicated to the event. Put its ID in `wrangler.jsonc` in place of the all-zero value.
2. Apply the schema with `npx wrangler d1 migrations apply DB --remote`.
3. Run `npx wrangler secret put HOST_PIN` and enter a private, high-entropy access code. The host dashboard and host APIs use this secret.
4. From `finished`, run `npm run deploy`. Verify the deployed `/screen` QR from a phone on mobile data and from the lab network. From `/host`, open and close a temporary poll and remove the rehearsal questions and poll before the live session.

The app uses App Router route handlers through vinext, a Cloudflare D1 binding, and three-second state polling. Wrangler and the production Worker use the same SQL migrations.

An attendee tab pauses polling while hidden and refreshes on return. With 100 attendee tabs visible continuously, three-second polling uses about 120,000 Worker requests per hour before host or projector traffic. Workers Free allows 100,000 requests per day across the account. Verify the account's plan and available capacity for the session length. See [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/).
