# TIGSBD

A curated Bangladesh storefront with a protected single-owner product and order backend. Next.js App Router, React, TypeScript and Supabase Postgres/Auth. No paid UI kits, analytics, email services or payment gateways.

## Run locally

Requires Node.js 24.x, matching the pinned Vercel runtime.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. The demo works with **no environment variables**. On Windows PowerShell, use `npm.cmd` if script execution is disabled.

## Included

- Original TIGSBD logo; responsive ivory, charcoal and gold storefront.
- 12 illustrative demo products, categories, search, price sorting, product details and wishlist.
- Browser-persisted bag, Bangladesh taka pricing, delivery calculation and cash-on-delivery flow.
- Demo checkout does not submit personal information or create a real order.
- `/account`: optional customer accounts, saved products, profile/address, order history and password changes. Guest checkout remains available.
- `/admin`: product galleries with up to eight uploaded photos, bulk controls, stock, orders, tracking, customer profiles, CSV export and store settings.
- Server-verified Supabase sessions, owner UUID allowlist, HTTP-only cookies, origin checks, input validation and security headers.
- Transactional database checkout: authoritative prices, stock locks, retry-safe order creation, per-phone limits and stock restoration on cancellation.
- No public database privileges. All data access goes through server endpoints.

## Deployment and backend setup

Follow **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** and **[docs/ACCOUNTS-AND-ADMIN.md](docs/ACCOUNTS-AND-ADMIN.md)**. Copy `.env.example` to `.env.local` for local backend use. Never commit credentials. Run **[database/setup.sql](database/setup.sql)** for the complete schema, image bucket and demo catalog.

The preview is safe to deploy before backend setup; protected writes and real ordering remain closed. Configured database outages show an unavailable state rather than substituting demo inventory.

## Checks

```sh
npm run test
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

For online browser checks, set `TEST_BASE_URL=https://tigsbd.vercel.app` before `npm run test:e2e`. The demo test suite assumes the 12 sample products and disabled real checkout. These tests never submit real orders.

## Notes

This is a single-store marketplace-style MVP. Seller onboarding, online payments, courier integrations and transactional order email/SMS are not included. Public account confirmation requires configured email delivery in Supabase. Cash on delivery requires the owner to arrange fulfilment. Admin order history shows the latest 200 orders; customer history shows their latest 100. Older records remain in Supabase.

Product photographs are illustrative Unsplash images; descriptions deliberately avoid unverified brand or product claims. The original logo is supplied by the owner. Replace demo inventory, confirm image rights and publish real business/contact/return details before opening orders.

Vercel Hobby is for personal/non-commercial use. A commercial launch on Vercel may require Pro, even though the application itself has no paid dependencies. Nothing in this repository starts a subscription. Supabase Free has quotas and may pause inactive projects. See the linked official terms in the deployment guide.
