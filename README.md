# Kwara AI Summit 2026 workshop

This is the `main` workshop starter. It includes a public question form, a live feed, and a failing test for an upvote bug.

## Run locally

Use Node.js 22 or later.

```sh
npm ci
npm run db:local
npm run dev
```

Open the URL that Vite prints and post a question. To add two example questions, run `SEED_DEMO_DATA=true npm run db:seed` after applying migrations.

## Prompt, Test & Fix

1. Click the same upvote button twice. It should go from zero to one and back to zero.
2. Run `npm test` and read the failing assertion in `tests/upvotes.test.ts`.
3. Fix `toggleUpvote` in `lib/store.ts`. Preserve one vote per attendee and question, and make the toggle safe when requests arrive close together.
4. Run `npm test` again and repeat the two taps in your browser.

## Walk through the finished app

If you want to keep your exercise changes, commit them to a separate branch before switching. Then run:

```sh
git switch finished
cp .dev.vars.example .dev.vars
npm run db:local
npm run dev
```

Open `/host` for the dashboard and `/screen` for the projector. The sample local host PIN is `2026`. The finished branch has the full test and Cloudflare deployment instructions.
