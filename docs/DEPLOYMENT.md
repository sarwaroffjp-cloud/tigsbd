# TIGSBD deployment guide

## 1. Preview on Vercel

Target repository: https://github.com/sarwaroffjp-cloud/tigsbd

Target preview: https://tigsbd.vercel.app

Owner account/team supplied: `sarwaroffjp-4825`.

In your Vercel account, import the GitHub repository or confirm that the existing TIGSBD project is linked to it. Use these settings:

| Setting | Value |
| --- | --- |
| Framework preset | Next.js |
| Root directory | Repository root (`./`) |
| Production branch | `main` |
| Node.js | 24.x (pinned in `package.json`) |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | `.next` (Next.js default) |

The checked-in `vercel.json` explicitly selects the Next.js framework and output directory. This fixes projects initially created with the **Other** preset when the GitHub repository was empty, which otherwise publish only the `public` folder and return 404 despite a successful build.

The demo needs no secrets. After every push to `main`, the linked Vercel project should build automatically. A GitHub repository alone does not create that integration: if no deployment appears, complete the import in the correct account. Do not attach `tigsbd.com` or `www.tigsbd.com` yet; the old website stays in place.

## 2. Cost constraints

No subscription, payment gateway, paid analytics, paid font or paid service has been provisioned by this project.

- Vercel's [Hobby terms](https://vercel.com/legal/terms) limit it to personal/non-commercial use. **Do not assume a real commercial marketplace can remain free on Vercel.** Review your existing plan before commercial launch. Do not upgrade automatically; if zero hosting cost is mandatory for commercial operation, choose a host whose free plan allows it before launch.
- [Supabase Free](https://supabase.com/pricing) currently includes a 500 MB database, 1 GB storage and limited egress, with up to two active free projects. Free projects can pause after one week of inactivity. Stay on Free, monitor quotas and export backups regularly.
- Product images use normal image delivery; Vercel image optimization billing and paid image integrations are not used. Unsplash demo image availability is external; upload your own product images for launch.

## 3. Create the free backend

1. Sign in at https://supabase.com/dashboard and create a **Free** project. Choose a nearby available region, such as Singapore. Set a strong database password directly in Supabase; do not paste it into chat.
2. Open **SQL Editor** and run all of [`database/setup.sql`](../database/setup.sql). It includes the schema, product-photo bucket and demo catalog, and can be rerun without replacing existing demo products.
3. Under **Authentication → Users**, create the owner's email/password user. Confirm the user if required. Use a unique strong password. You do not need to configure email delivery for a manually created owner account.
4. Enable public sign-ups and email confirmation for optional customer accounts. Configure email delivery and redirect URLs as described in [Accounts and admin](ACCOUNTS-AND-ADMIN.md). Supabase's default mail service only sends to project-team addresses; public confirmation delivery needs configured SMTP.
5. Copy that owner's **user UUID** into `ADMIN_USER_ID`. Do not use the email address here.
6. Get the Project URL, anon key and service-role key from the project's API settings. Use the legacy anon/service-role keys supported by Supabase JS, or compatible publishable/secret keys in the same environment fields.
7. Add the following in **Vercel → Project → Settings → Environment Variables**, selecting Production. Add them to Preview only if you want preview builds to use that database. Use a separate free project for testing when possible.

| Variable | Value | Exposure |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | `https://tigsbd.vercel.app` | Public canonical site URL |
| `SUPABASE_URL` | Your project's `https://…supabase.co` URL | Server only |
| `SUPABASE_ANON_KEY` | Project anon/publishable key | Server only in this app |
| `SUPABASE_SERVICE_ROLE_KEY` | Project service-role/secret key | **Secret; never expose in browser or Git** |
| `ADMIN_USER_ID` | Owner Authentication UUID | Server only |
| `COMMERCE_ENABLED` | `false` initially | Server only |

**Do not prefix Supabase credentials with `NEXT_PUBLIC_`.** Store them directly in Vercel, not in a repository file or chat. Nothing requires a `VERCEL_TOKEN` in application environment variables when Git integration deploys the project.

8. Redeploy. Environment changes apply to new deployments, not already built ones.
9. Visit `/admin` and sign in with the owner credentials. When the catalog is empty, click **Add 12 demo products**, or create your own products. Demo seeding is idempotent by UUID but replaces any edits to those same demo rows; avoid reseeding after customization.

## 4. Product control

- Add or edit name, category, price, original price, stock, image URL, description, badge, featured state and visibility.
- Prices are whole Bangladesh taka. Original price `0` means no crossed-out comparison price.
- Archive hides a product without deleting order history; edit and publish it again to restore visibility.
- Upload or drag in up to eight product photos directly in the owner editor. Photos are resized in the browser and uploaded to the `product-images` bucket through an owner-only endpoint. Reorder photos, choose the cover, remove a photo from a product, or add an existing HTTPS URL. Removed photos remain in storage to avoid breaking shared images.
- Bulk publish/archive/feature products, edit stock, export orders, save courier tracking and private notes, review customer profiles and configure contact/delivery settings. See [Accounts and admin](ACCOUNTS-AND-ADMIN.md).
- Storefront data is cached for 60 seconds; owner product changes revalidate the homepage. Checkout always rechecks current database price and stock.

## 5. Before accepting real orders

Keep `COMMERCE_ENABLED=false` while testing. In this mode customers can complete a demo checkout, but their details are not submitted.

Before setting it to `true`:

1. Replace all sample products with genuine inventory, accurate specifications, stock and photos you may use.
2. Publish your actual business contact, delivery timing, returns policy, data-retention policy and customer-support process in the storefront information panels.
3. Confirm your Vercel hosting plan permits commercial use and fits your cost requirement.
4. Verify owner sign-in and product changes with the connected Supabase project.
5. Test checkout on a private/staging deployment using sample customer details: creation, retry safety, stock decrement, order status changes and cancellation stock restoration.
6. Configure available free platform rate limits/CAPTCHA as needed for real traffic. Supabase handles password-login throttling; checkout has a three-orders-per-phone-per-hour database limit and a honeypot. There is no SMS phone verification, and this is not complete protection against distributed spam using different phone numbers.
7. Arrange cash collection and courier delivery yourself. No payment provider or courier integration is enabled.

Then set `COMMERCE_ENABLED=true` and redeploy. The API calculates prices and delivery fees from server records; browser totals are never trusted. There is no payment capture.

## 6. Security and operations

- Every product/order admin API call checks the Supabase session against `ADMIN_USER_ID`.
- Session cookies are HTTP-only, Secure in production, SameSite=Strict and expire in at most one hour. Re-login is intentional; refresh tokens are not stored in browser local storage.
- All modifying API calls require a same-origin request. JSON request bodies are capped at 32 KB and validated with Zod. Owner image uploads have a separate 3 MB file limit and validate supported image signatures.
- Database row-level security is enabled. `anon` and `authenticated` roles have no table access or checkout-function execution. Server-only service-role credentials are required.
- Orders are transactionally inserted with stock locks and server prices. Repeated request IDs return the original reference. Pending/confirmed orders may be cancelled once, restoring stock. Shipped orders can only become delivered. Returned shipments need an owner-reviewed process outside this MVP.
- Customer order history requires sign-in and is scoped to the verified user. Guest orders are not automatically claimed by phone or email. The admin dashboard shows the latest 200 orders; customers see their latest 100. All records remain in the database.
- Changing environment values requires redeployment. Rotate keys in Supabase if exposed, update Vercel and redeploy.
- Export Supabase backups regularly; Free does not include the same managed backup guarantees as paid plans.
- The Content Security Policy permits Next.js inline hydration scripts. This is a practical baseline, not a nonce-based strict CSP. Rendered product text is escaped by React; no HTML editor or raw HTML rendering is used.

## 7. Checks and troubleshooting

```sh
npm ci
npm run test
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

On Windows use `npm.cmd`/`npx.cmd` if PowerShell scripts are blocked.

To test the deployed demo in PowerShell:

```powershell
$env:TEST_BASE_URL='https://tigsbd.vercel.app'
npm.cmd run test:e2e
```

| Symptom | Check |
| --- | --- |
| No deployment after push | Git integration, correct Vercel account, `main` production branch |
| Vercel build error | Deployment → Build Logs; Node version, root directory, lockfile |
| `/admin` shows setup guide | One of the four backend variables is missing; redeploy after adding |
| Login denied | Supabase user confirmed, password correct, `ADMIN_USER_ID` exactly matches |
| Catalog unavailable | Schema ran successfully, project awake, service key valid |
| Empty catalog after connection | Add products using `/admin`; seeded demo data is not inserted automatically |
| Order rejected | Commerce flag, database stock, phone format and order limit |
| Product image missing | Use a reachable HTTPS URL; some hosts block hotlinking |

## 8. Custom domain, later

Only when you explicitly choose to migrate: add `tigsbd.com` and `www.tigsbd.com` to the Vercel project, use Vercel's displayed DNS records, wait for SSL verification, select the canonical hostname, update `NEXT_PUBLIC_SITE_URL`, and redeploy. Do not disable the previous website before the new domain mapping has been verified.
