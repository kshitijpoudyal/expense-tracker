# Kay Money

A personal finance app built with Expo (SDK 57) and Expo Router. It reads your bank transactions through Plaid and keeps them in Supabase. Without Supabase keys it runs on sample data from `src/data/mock.ts`, with no sign-in.

## Run

```bash
npm install
npx expo start
```

Press `w` for the web preview. Phones need a development build (`npx expo run:android` or `npx expo run:ios`), because Plaid Link isn't part of Expo Go.

## Check

```bash
npx expo lint
npx tsc --noEmit
npm test
```

## Connect real data

1. Copy `.env.example` to `.env.local` and fill it in. The same names go into Vercel, which hosts the `/api` functions.
2. In the Supabase SQL Editor, run `supabase/schema.sql`, then every file in `supabase/migrations/` in name order.
3. For "Forgot password?" to work, paste `supabase/email-templates/reset-password.html` into Supabase > Authentication > Email Templates > Reset Password. The app asks for the emailed code instead of opening a link. `supabase/email-templates/README.md` also covers sending email through Resend.
4. To open the admin panel, make yourself an admin with the statement at the top of `supabase/migrations/20261231000000_admin_logs.sql`. It shows sign-ins, bank syncs, webhooks, the daily sync and errors from the last 30 days.
5. Optional: set `PLAID_WEBHOOK_URL` so new transactions arrive without opening the app.

## Layout

- `src/app/(tabs)/`: Home, Recurring, Spending, Transactions, More
- `src/app/transaction/[id].tsx`: one transaction: rename, category, recurring, ignore, tags, note, rules, split, reviewed
- `src/app/category/[id].tsx`: month-by-month totals for a category, all spending or a tag, with CSV export
- `src/app/`: Budget, Net worth, Categories, Rules, Settings, Admin, Sign in, Reset password
- `src/constants/theme.ts`: the four color schemes, light and dark
- `src/lib/motion.ts`: the timing of every animation
- `src/components/`: screen shell, cards and rows, bottom sheets, SVG charts
- `src/components/desktop/`: the desktop web layout, a side rail with one file per screen. Windows at least 900 px wide get it (`src/lib/desktop.web.ts`); phone builds carry none of it, because Metro only picks the `.web` files for the web
- `src/lib/view-transition.web.ts` and `desktop.css`: how desktop screens move into each other
- `src/data/finance.tsx`: loads bank data, applies your edits and rules, and works out every total
- `src/data/types.ts`: shared types and categories
- `api/`: Vercel functions for Plaid: link, exchange, sync, webhook, remove
- `supabase/`: database schema, migrations and email templates
- `scripts/import-rocket-money.mjs`: imports a Rocket Money export
