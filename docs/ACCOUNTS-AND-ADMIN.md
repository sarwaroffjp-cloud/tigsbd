# Customer accounts and store management

## Database upgrade

Run **all of `database/setup.sql`** in Supabase SQL Editor. It creates the schema, account tables, product image bucket and 12 demo products. It can be rerun without replacing existing products or creating duplicate demo rows. The original `database/schema.sql` remains the schema source; `database/storage.sql` defines the photo bucket. Regenerate the combined script with `npx tsx tools/prepare-database.ts` after schema edits.

## Customer accounts are optional

Shoppers can browse, save items on the device, use the bag and complete checkout as guests. No login screen blocks checkout. A free account adds:

- Profile and default delivery address, automatically filled at checkout.
- Wishlist synchronized across devices; local guest saved items are merged on successful sign-in.
- Latest 100 orders placed while signed in, with status, courier and tracking reference.
- Password changes requiring the current password, and sign-out.

Guest orders are deliberately not attached to an account by matching a phone number or email. Only a verified session's user ID can associate a new order with an account. If a signed-in session expires during checkout, the API asks the shopper to sign in again or refresh to continue as a guest.

Profiles and wishlists are private database tables with row-level security enabled. Browser roles have no direct table privileges. Server endpoints verify each session and always scope queries to its user ID. They do not accept a caller-supplied owner ID. Customer responses exclude internal order notes and other customers' addresses.

## Supabase authentication settings

1. Under Authentication settings, **allow new user sign-ups** and enable the Email provider.
2. Keep email confirmation enabled.
3. In Authentication → URL Configuration, set Site URL to `https://tigsbd.vercel.app` and allow the redirect `https://tigsbd.vercel.app/account?confirmed=1`.
4. Configure a working SMTP service before inviting public registrations. Supabase's default email service is restricted to project-team addresses and is not production email delivery. Custom SMTP works on Supabase Free; choose a provider's free allowance if it meets your needs. No SMTP provider or paid subscription has been provisioned by this project.
5. After confirming their email, customers sign in with their email and password. Confirmation-link fragments are cleared from the browser URL; login tokens are not stored in local storage.

Reference: https://supabase.com/docs/guides/auth/auth-smtp

Sessions use HTTP-only, Secure-in-production, SameSite=Strict cookies and expire after at most one hour. There is no background refresh-token storage. Customers can change a known password in Security settings; a public forgotten-password recovery flow is not included in this release. Until one is added, account recovery must be handled by the owner through Supabase with identity verification.

## Expanded owner dashboard

Open `/admin` and use the owner account identified by `ADMIN_USER_ID`.

- **Overview:** published inventory, low stock, pending orders, shipped count and delivered value for the latest 200 orders.
- **Products:** search and category/visibility/low-stock filters, quick stock updates, duplicate into an unpublished draft, bulk publish/archive/feature/unfeature (up to 100 selected rows).
- **Photo editor:** upload or drag multiple photos, up to eight per product; reorder, select a cover, remove from the product, or add an HTTPS image URL.
- **Orders:** latest 200 orders, reference/name/phone search, status filters, valid status transitions, courier/tracking details and private notes. CSV export follows the current filter and neutralizes spreadsheet formulas.
- **Customers:** latest 200 saved profiles, searchable by name, phone and delivery area. Guest checkout stays available.
- **Store settings:** announcement, support email/phone, Dhaka/other-area delivery fees and the free-delivery threshold. The storefront and transactional checkout use these settings.

The commerce switch remains the server environment variable `COMMERCE_ENABLED`, rather than a dashboard toggle, to avoid accidentally opening real orders. Keep it false until fulfilment, policies and hosting are ready.

## Image upload limits and cost control

The browser converts supported JPG, PNG or WebP images to WebP with a maximum edge of 1600 pixels. Original uploads are limited to 20 MB in the editor; prepared files and server uploads are limited to 3 MB each. The server checks the file signature and MIME type, requires owner authentication and same-origin requests, and writes random filenames into the `product-images` bucket. SVG and arbitrary file uploads are rejected. No paid image optimization or transformation API is used.

The bucket is public for product photographs, with no anonymous upload/delete policy. Do not upload private customer material. Removing a photo from a product does not delete the stored file, because it may be reused by another product. Remove unused storage files through the Supabase dashboard after confirming they are not referenced. Monitor your Free-plan storage and egress quotas.

## Verification

Run `npm run test`, `npm run build`, and `npm run test:e2e` for local validation. The optional `npx tsx tools/verify-hosted.ts` uses `.env.vercel` to verify real database isolation and image uploads through a local server with temporary accounts. It does not change the deployed owner or enable real checkout. It creates only explicitly named temporary records, then deletes those exact records, images and users. It never sends confirmation emails.
