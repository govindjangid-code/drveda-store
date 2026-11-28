# DrVeda storefront

A Next.js App Router storefront with a responsive DrVeda visual system, Supabase-backed catalogue and admin, product image management, cart, and direct UPI/QR payments.

## What is included

- Screenshot-inspired home, collection, product detail, about, contact, ingredients, journal, order-tracking, return-help, and policy-draft pages, plus cart and checkout UI.
- `/admin` for Supabase-authenticated admins: product CRUD, partial draft saving, one to four independently priced pack options, product copy and reviews, inventory, visibility, featured/bestseller flags, and image upload/replace/delete/reorder.
- Catalogue seed rows for the distinct products identifiable in the supplied screenshots. Unknown prices, formulas, claims, specifications, and photos are deliberately not invented; seeded products remain unpublished drafts.
- Supabase PostgreSQL migration with product/image/order tables, RLS, a public image bucket, price-validated order placement, and admin activity logging.
- Direct UPI checkout displays an order-specific QR code and UPI intents for PhonePe, Paytm, and other apps. These payments remain pending until verified.
- Order tracking requires both the order number and checkout phone. Contact messages open the customer's configured email app; returns/exchanges and legal policy pages clearly ask customers to contact support because approved policy text and request-processing rules were not supplied.

The homepage now uses the supplied brand's public Shopify campaign, product, review, creator, dermatologist, blog, and retailer image assets. Product names, live prices, inventory, and purchase eligibility still come from Supabase; the external image map is only a display fallback until product photography is uploaded to Supabase Storage. Product images are optional for publishing.

## Local setup

Requirements: Node.js 20.9+, npm, and a Supabase project.

1. Install packages:

   ```powershell
   npm install
   ```

2. Copy `.env.example` to `.env.local` and add your Supabase project URL, anon key, and service-role key. Keep the service-role key server-only; never prefix it with `NEXT_PUBLIC_`.

3. Apply all SQL files in `supabase/migrations/` in filename order (or use the Supabase CLI). They create the tables, RLS policies, public product-image bucket, safe order RPC, pack variants, and unpublished draft catalogue.

4. Create an administrator:
   - Create the user in Supabase Authentication.
   - In SQL Editor, replace the email below and run:

     ```sql
     insert into public.profiles (id, role)
     select id, 'admin' from auth.users where email = 'admin@example.com'
     on conflict (id) do update set role = excluded.role;
     ```

   - Open `/admin` and sign in with that Supabase account. Admin reads are protected by RLS; write APIs verify the Supabase access token and admin role on the server.

5. Start and validate:

   ```powershell
   npm run dev
   npm run lint
   npm run build
   ```

The storefront intentionally shows no seeded drafts to customers. In `/admin`, incomplete product details can be saved as drafts; publishing requires a product name, selling price, and at least one priced pack option. Descriptions, other product details, and images are optional. Switch off “Keep as draft” and enable storefront visibility to publish. The variants migration hides any previously published product until its pack pricing is configured. Variant prices and pack sizes are validated server-side at checkout. Inventory is not checked or decremented; manually manage stock and expect orders to exceed available inventory.

## Direct UPI payments

- Direct UPI uses `MERCHANT_UPI_ID` from `src/lib/payment.ts`. The QR code and app links include the server-calculated order amount and use the standard UPI intent for broad app compatibility.
- Direct UPI orders remain payment-pending until the transfer is verified. Opening a UPI app or pressing the payment confirmation button never marks an order paid; reconcile transfers with the merchant payment account before updating order status.
- `/api/checkout/order` obtains prices from Supabase; it never trusts browser-supplied prices.
- Apply all Supabase migrations, including the latest UPI checkout migration, before accepting orders. Checkout tokens prevent duplicate orders on request retries. Inventory is not decremented.

## Free-subdomain deployment

Netlify supports Next.js deployments and provides a `*.netlify.app` URL on its free tier. Free-plan limits and commercial-use terms can change; confirm they fit the store's expected traffic and business use before launch.

1. Push this source to a Git provider and import it into Netlify, or use the Netlify CLI.
2. Use the repository root as the base directory. Netlify detects the Next.js build; use `npm run build` if it asks for a build command.
3. Add the environment variables from `.env.example` in Netlify site settings. Store `SUPABASE_SERVICE_ROLE_KEY` and `RAZORPAY_KEY_SECRET` as encrypted server-side variables, never as public variables.
4. Set `NEXT_PUBLIC_SITE_URL` to the assigned `https://<site>.netlify.app` URL, deploy, and test direct UPI checkout.
5. Configure Supabase Auth redirect URLs for the deployed domain if auth redirects are enabled. Keep the image bucket public only for product display; writes/deletes remain admin-only through storage RLS.
6. Configure operational order notifications and a process for manually reconciling UPI transfers before taking live orders.

## Configuration and launch limits

- Real product photography and verified product copy are not included. Published products require a name, selling price, and at least one priced pack; images and descriptions can be added later.
- Supabase credentials, delivery eligibility rules, shipping fees, tax rules, email/WhatsApp notifications, and refund/return policies must be configured by the brand before production. Ensure direct UPI transfers can be reconciled by the merchant before launch.
- The project cannot verify a live payment or database connection until Supabase project credentials are supplied.
