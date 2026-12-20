# ARENA by SF — MERN version

The ARENA by SF shop rebuilt on **MongoDB, Express, React (Vite) and Node.js**, with the same storefront, admin panel, payments, custom orders, reviews, coupons, currencies, Meta Pixel and SEO work as the PHP site.

```
arena-mern/
├── client/            React 18 + Vite storefront and admin (built to client/dist)
│   ├── public/assets/ CSS, fonts, vendor scripts (three.js, GSAP, Chart.js), all product and site images
│   └── src/           pages/, admin/, components/, lib/ (home3d.js, analytics.js, format.js)
└── server/            Express API + MongoDB (Mongoose) + SEO pre-rendering
    ├── src/           routes/, models/, lib/, seo/, seed/
    ├── uploads/       customer and admin uploads (avatars, reviews, custom_refs, products, media)
    └── .env.example
```

## What you need

* Node.js 20 or newer
* MongoDB 6 or newer — a local server or a free MongoDB Atlas cluster
* An SMTP account for emails (optional while testing; without it emails are written to `server/logs/mail.log`)

## Set up

```bash
npm install            # one install for the whole app (server + React build tools)
cp .env.example .env   # then edit .env (it sits next to package.json)
npm run build          # builds the React app into client/dist
npm start              # http://localhost:5000 — on an empty database it adds the catalogue and first admin
```

`npm run seed` does the same seeding by hand (categories, 69 products, settings, currencies, media, coupon, first admin); set `AUTO_SEED=false` to stop the automatic run.

In `.env` set at least `MONGODB_URI`, `SITE_URL` and `SESSION_SECRET` (48+ random characters — the server refuses to start in production without one).

**First login:** `admin@arenabysf.com` / `Admin@1234` (or the `ADMIN_EMAIL` / `ADMIN_PASSWORD` you set before seeding). The admin is locked to *Settings → Security* until that password is changed.

### Development

Run the API and the React dev server in two terminals:

```bash
npm run dev:server   # Express on :5000 (restarts on changes)
npm run dev:client   # Vite on :5173, proxies /api, /uploads and /payment to :5000
```

Open http://localhost:5173. `npm run seed:reset` empties the database and seeds it again (refused in production unless you add `--yes-i-am-sure`).

## How it works

* **SEO pre-rendering.** Express answers every page request with `client/dist/index.html` after filling in the title, description, canonical link, robots tag, Open Graph / Twitter tags and JSON-LD (Organization, Product + BreadcrumbList, FAQPage), plus a small HTML snapshot for crawlers. Unknown URLs, products and collections return a real 404. Filtered shop pages are `noindex`. `/sitemap.xml` and `/robots.txt` are generated from the database.
* **Old PHP links** (`/pages/product.php?slug=…`, `/pages/shop.php?cat=…`, etc.) redirect with 301 to the new clean URLs, so existing Google results and shared links keep working.
* **Prices** are stored in INR. The visitor's currency only changes what is displayed; checkout charges the order in the selected currency (Razorpay always in INR, PayPal falls back to a supported currency).
* **Sessions** live in MongoDB (`connect-mongo`). The cart, wishlist for guests, currency and CSRF token are kept in the session. Every write request needs the `X-CSRF-Token` header and a same-site Origin.
* **Uploads** are checked by their file bytes and re-encoded with `sharp`. Custom-order reference images are private (served only to admins through the API).
* **Analytics.** GA4 and the Meta Pixel (ID set in *Admin → Settings → Analytics*; the seed sets `1880679876636056`) load only after the visitor clicks *Accept all* in the cookie bar. Page views are sent on every in-app navigation, plus ViewContent, AddToCart, InitiateCheckout and Purchase (once per order).

## Payments

Add keys in *Admin → Settings → Payments* (super admin only). A method appears at checkout only when its keys are set; bank transfer is always available. Saved secret keys are never sent back to the browser.

* **Stripe:** webhook URL `https://www.arenabysf.com/api/webhooks/stripe` (event `checkout.session.completed`), then paste the signing secret. Test card 4242 4242 4242 4242.
* **PayPal:** client ID + secret, sandbox or live mode. Return URL is handled at `/payment/paypal/return`.
* **Razorpay (UPI, INR):** key ID + key secret.

## Currency formats

*Admin → Settings → Currency* lists every currency with its rate, whether it is in the switcher and its position in the list. Under **Price format** each currency has its own symbol, symbol before/after, space, decimals (0–3), thousands separator (`1,000` `1.000` `1 000` `1'000` `1000`), decimal mark (`.` or `,`), grouping (`1,234,567` or Indian `12,34,567`) and an option to add the code (`$228.79 USD`), with a live preview. The same format is used on the site, in emails and at checkout; decimals also decide how the charged amount is rounded. You can add a currency (ISO code, symbol, name, rate) or remove one — INR (the base) and the default display currency cannot be removed.

## Mobile app download (footer)

*Admin → Settings → Mobile app* (super admin): upload your signed release `.apk` (max 150 MB, `APP_MAX_MB` in `.env`) and a version label. The file is checked to be a real Android package (ZIP with `AndroidManifest.xml` and `classes.dex`) and its SHA-256 is shown. A “Get the ARENA app” block then appears in the footer of every page with an *Android (APK)* button (`/download/app`, download count shown in admin), plus Google Play / App Store buttons when you add those links under *App store links*. The project does not build an app — upload the APK you already have.

## Sign-up verification code (OTP)

New customers get a 6-digit code before their account is created. On the sign-up form they choose where it goes:

* **Email** — sent through your SMTP settings. Codes expire after 10 minutes; only a keyed hash of the code is kept in the session. **In production, sign-ups by email need working SMTP** (without it the customer sees "We could not send the email"). In development the code is printed in the server console.
* **Text message** — via **Twilio Verify**. Add the Account SID, Auth Token and Verify Service SID in *Admin → Settings → Sign-up verification*; the SMS choice appears on the form only when all three are set. Twilio charges per verification.

Limits: a new code once a minute, 5 codes per sign-up, 5 wrong tries per code, plus per-connection limits. The customer can switch between email and SMS on the code screen. Turn the whole step off with the checkbox in the same card. Accounts store `email_verified` / `phone_verified`.

## Live courier tracking (AfterShip)

Couriers in the order screen: DHL, FedEx, UPS, USPS, Royal Mail, Aramex, India Post / EMS, Blue Dart, Delhivery, DTDC, Shiprocket, Other. Each has a tracking link in the shipping email, on Track Order and in My Account.

For live updates, add an AfterShip API key in *Admin → Settings → Shipping* (super admin). When you save a tracking number on an order, the parcel is registered with AfterShip (`https://api.aftership.com/tracking/2026-07`, header `as-api-key`; set `AFTERSHIP_API_VERSION` in `.env` to use another version). Customers then see the status, expected delivery date and every courier scan on Track Order and in My Account; the admin order page has a *Refresh now* button. Updates are cached on the order for 30 minutes.

## Leads and Clay

*Admin → Leads* lists everyone who gave their details on the site — offer popup, newsletter, sign-up, log in, checkout, custom order or contact form — with name, email, phone, country, where they came from and the products they viewed. It has filters, a detail panel (with their orders and a WhatsApp button), CSV export and delete (for data-removal requests).

* **Offer popup:** *Settings → Leads & Clay*. Uses the coupon you choose (default `WELCOME10`, which must be active in Coupons). Not shown on checkout/account, to signed-in customers, or more than once every 14 days. Marketing consent is an unticked checkbox.
* **Products viewed** are linked to a person only after they accepted *Accept all* in the cookie banner. The site does not identify visitors who have not given their details — no tool can do that lawfully for UK/EU shoppers.
* **Clay:** in Clay create a table → *Add source → Webhook*, copy the URL into *Settings → Leads & Clay* (super admin). Each new or updated lead is posted as one row: `email, name, phone, country, sources, marketing_consent, products_viewed, product_urls, last_product_viewed, product_views_total, first_seen, last_seen, admin_url`. *Leads → Send unsent to Clay* back-fills older leads.
* The Privacy Policy page already describes the popup, product-view notes, Clay and AfterShip.

## Deploying on Hostinger (managed Node.js Web App)

Step-by-step instructions are in **HOSTINGER.md**. In short: upload the project zip (package.json at the top of the zip), build command `npm run build`, entry file `server.js`, Node 22, and the environment variables from `.env.example`, with a MongoDB Atlas database.

## Deploying (VPS example)

1. Install Node 20, MongoDB (or use Atlas) and Nginx.
2. Copy the project, then `npm install`, `npm run build`, fill in `.env`.
3. Keep it running with PM2: `pm2 start "npm start" --name arena && pm2 save`.
4. Nginx in front with HTTPS (Let's Encrypt), forwarding to port 5000:

```nginx
server {
  server_name www.arenabysf.com arenabysf.com;
  client_max_body_size 200m;   # the Android app upload can be up to 150 MB
  location / {
    proxy_pass http://127.0.0.1:5000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

With `NODE_ENV=production` the app redirects HTTP → HTTPS and `arenabysf.com` → `www.arenabysf.com` (keep `TRUST_PROXY=1` behind Nginx). Back up the MongoDB database and the uploads folder (`server/uploads/`, or `UPLOADS_DIR` if you set one).

## Before launch — check these yourself

* Change the default admin password (the admin panel forces this).
* Verify the exchange rates in *Settings → Currency*.
* Send a real test order with each payment method in sandbox, then switch to live keys.
* Set up SMTP and send a password-reset email to yourself.
* Have the Privacy Policy and Terms reviewed for the countries you sell to.

## Testing status

The client builds without errors, every server file passes a syntax/import check, and all storefront and admin pages were rendered in a headless browser against a mocked API (seed data) with no JavaScript errors. **The API was not run against a real MongoDB database in the build environment** (MongoDB could not be installed there), so run the full flow — seed, register, add to cart, checkout, admin order handling — on your own machine or server before going live.
