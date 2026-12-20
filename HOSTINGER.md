# Putting ARENA by SF on Hostinger — step by step

This guide uses Hostinger's **managed Node.js Web App** (in hPanel, included with Web and Cloud hosting plans). You upload one zip, Hostinger installs and builds it, and runs `server.js`. A VPS route is at the end if you'd rather manage the server yourself.

**What you need before you start**

| Item | Where it comes from |
|---|---|
| `arena-hostinger.zip` | The file delivered with this guide (package.json sits at the top of the zip — do not re-zip it inside a folder) |
| A Hostinger Web or Cloud hosting plan | hPanel |
| A MongoDB database | Free MongoDB Atlas cluster (Hostinger web hosting does not include MongoDB) |
| SMTP login for emails | Hostinger email (hPanel → Emails) or any mail provider — optional for the first test |
| Your domain `arenabysf.com` | Already in hPanel, or added later |

Budget about 45–60 minutes for the first run.

---

## Step 1 — Create the MongoDB Atlas database (10 min)

1. Go to **cloud.mongodb.com** and sign up / log in.
2. **Create** a cluster → choose the **Free (M0)** tier → pick a region close to your customers (e.g. Mumbai or Frankfurt) → **Create Deployment**.
3. Atlas asks you to create a **database user**. Choose a username (e.g. `arena`) and click **Autogenerate Secure Password**. Copy the password somewhere safe.
4. Left menu → **Network Access** → **Add IP Address**.
   * Easiest: **Allow access from anywhere** (`0.0.0.0/0`). The database is still protected by the user/password.
   * Stricter: add only your Hostinger server's IP (hPanel shows it under the website's *Details/Server information*). If Hostinger moves your site to another server later, you'll need to update it.
5. Left menu → **Database** → **Connect** → **Drivers** → copy the connection string. It looks like:

   ```
   mongodb+srv://arena:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0
   ```

6. Edit it: put your password in place of `<password>`, and add the database name **`arenabysf`** after `.net/`:

   ```
   mongodb+srv://arena:YOURPASSWORD@cluster0.xxxxx.mongodb.net/arenabysf?retryWrites=true&w=majority&appName=Cluster0
   ```

   If the password has symbols like `@ : / ? #`, either regenerate one without them or URL-encode them (`@` → `%40`).

This full string is your **MONGODB_URI**.

> Hostinger also has a *Database Connect Wizard* for MongoDB Atlas inside the Web App settings. If you use it, it fills in `MONGODB_URI` for you — just make sure `/arenabysf` is in the string.

---

## Step 2 — Make your secret values (2 min)

You need one long random **SESSION_SECRET** (at least 32 characters; 64+ is better). Any of these works:

* On any computer with Node: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
* Or a password manager's generator set to 64 characters, letters and numbers only.

Also decide your first admin login (`ADMIN_EMAIL` / `ADMIN_PASSWORD`). If you skip these, the admin is `admin@arenabysf.com` / `Admin@1234` and the site forces you to change the password at first login.

---

## Step 3 — If the old PHP site is live on arenabysf.com (read before Step 4)

The domain can only point at one website. Recommended order:

1. **Test first on Hostinger's free temporary domain** (Step 4 lets you choose one). Leave the PHP site running.
2. When the MERN site works, **back up the PHP site** (hPanel → Files → Backups, plus a database export from phpMyAdmin).
3. Then move the domain to the new Web App (Step 9).

Your email (MX records) is not affected by changing the website.

---

## Step 4 — Create the Web App and upload the zip (5 min)

1. Log in to **hPanel** → **Websites** → **Add Website** (or **Create site**).
2. Choose **Web App** / **Node.js** ("Push your code, we host it").
3. Pick the source **Upload your files** and upload **`arena-hostinger.zip`**.
   * Do not unzip it first. Do not add `node_modules` — Hostinger installs packages itself.
4. Choose the domain: a **temporary domain** for testing (recommended), or `arenabysf.com` if nothing else uses it.

---

## Step 5 — Build settings

Hostinger usually detects these from `package.json`. Check every field:

| Setting | Value |
|---|---|
| Framework preset | **Express** (or *Other*) |
| Node.js version | **22.x** (20.x also works) |
| Package manager | **npm** |
| Root directory | leave as is (`./`) |
| Build command | **`npm run build`** |
| Output directory | leave **empty** (the server serves `client/dist` itself) |
| Entry file | **`server.js`** |

---

## Step 6 — Environment variables

In the same screen open **Environment variables**. You can paste these lines all at once (KEY=value per line). Replace every value in CAPITALS.

```env
NODE_ENV=production
MONGODB_URI=mongodb+srv://arena:YOURPASSWORD@cluster0.xxxxx.mongodb.net/arenabysf?retryWrites=true&w=majority
SITE_URL=https://YOUR-TEMP-DOMAIN.hostingersite.com
SESSION_SECRET=PASTE-YOUR-64-CHARACTER-RANDOM-STRING
TRUST_PROXY=1
UPLOADS_DIR=/home/uXXXXXXXXX/arena-data/uploads
LOGS_DIR=/home/uXXXXXXXXX/arena-data/logs
ADMIN_EMAIL=YOUR-ADMIN-EMAIL
ADMIN_PASSWORD=A-STRONG-FIRST-PASSWORD
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=contact@arenabysf.com
SMTP_PASS=YOUR-EMAIL-PASSWORD
MAIL_FROM="ARENA by SF <contact@arenabysf.com>"
```

Notes on each line:

* **SITE_URL** — the address people type, with `https://` and no slash at the end. Use the temporary domain while testing; change it to `https://www.arenabysf.com` in Step 9.
* **UPLOADS_DIR / LOGS_DIR** — very important. Hostinger replaces the app's files on every redeploy, so product photos, review photos, avatars and the Android `.apk` you upload in the admin would disappear if they were stored inside the app. Point these at a folder in your home directory, outside the website folders. Find your home path (`/home/u123456789`) in hPanel → **Files** → **File Manager** (shown at the top) or in the SSH details. The app creates the folders itself. **See Step 8 — check this works.**
* **Do not set `PORT`** — Hostinger gives the app its own port and the app reads it automatically.
* **SMTP** — the values above are for a Hostinger email account (create it in hPanel → Emails). **Needed before customers can sign up:** new accounts are confirmed with a 6-digit code sent by email (or by SMS once Twilio is set up), and without SMTP the email code cannot be sent. Order and password-reset emails also use it.
* Optional: `AUTO_SEED=false` (stop the first-start catalogue import), `CANONICAL_REDIRECT=false` (only if you get "too many redirects", see Troubleshooting), `APP_MAX_MB=150` (max APK size).

Never paste these values into chats, screenshots or support tickets.

---

## Step 7 — Deploy and first start

1. Click **Deploy**. Watch the **build log**: you should see `npm install` finish, then `vite build` with `✓ built in …`.
2. When it says the app is running, open the temporary domain.
3. On the very first start against an empty database the app imports everything automatically — 69 products, categories, settings, currencies, media and the first admin. This takes a few seconds; refresh if the shop looks empty at first.
4. Go to **`/admin`** (e.g. `https://your-temp-domain/admin`) and log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` (or `admin@arenabysf.com` / `Admin@1234`). You'll be asked to set a new password straight away.

If anything fails, open the Web App's **Runtime logs** — the app prints `[ARENA] …` lines that say what's wrong. See Troubleshooting below.

---

## Step 8 — Check that uploads survive a redeploy (5 min, do not skip)

Hostinger doesn't document whether a folder in your home directory is kept between deploys on every plan, so test it once:

1. Admin → **Products** → edit any product → upload a new photo → save. Check it shows on the shop.
2. In hPanel click **Redeploy** (or upload the same zip again).
3. Reload the product. **Photo still there → all good.** Photo gone → `UPLOADS_DIR` points inside the app folder or isn't kept; contact Hostinger support and ask for "a persistent folder for a Node.js Web App", or use the VPS route.

Also test the APK upload in Admin → Settings → **📱 Mobile app**. Hostinger doesn't publish an upload size limit for Web Apps; if a large APK fails, try a smaller build or host the APK on Google Play / a direct link and use the store-link fields instead.

---

## Step 9 — Connect arenabysf.com and SSL

1. (If the PHP site is on the domain) back it up as in Step 3, then remove the domain from the old website in hPanel.
2. In the Web App → **Domains** → connect `arenabysf.com` and `www.arenabysf.com`. If the domain is registered elsewhere, point its nameservers or A record to Hostinger as hPanel instructs.
3. Turn on **SSL** for both names (hPanel → Security → SSL; free certificate). It can take up to an hour to issue.
4. Change the environment variable **`SITE_URL=https://www.arenabysf.com`** and **redeploy/restart** the app.
5. Open `http://arenabysf.com` — it should end up on `https://www.arenabysf.com`.

---

## Step 10 — Fill in the admin settings

Admin → **Settings**:

* **Security** — your new password; add other admins if needed.
* **Store info / Social & brand links** — contact details and social links.
* **Analytics** — Meta Pixel (`1880679876636056` is already filled in from the seed data — check it).
* **Payments** — Stripe / Razorpay / PayPal keys. For Stripe also add a webhook in the Stripe dashboard to **`https://www.arenabysf.com/api/webhooks/stripe`** (event `checkout.session.completed`) and paste its signing secret in *Webhook signing secret*.
* **Sign-up verification (OTP)** — on by default (email code). For SMS codes add your Twilio Account SID, Auth Token and Verify Service SID.
* **Shipping** — AfterShip API key for live courier tracking.
* **Leads & Clay** — Clay webhook URL, popup on/off, coupon code (make sure that coupon exists in Admin → Coupons).
* **Currency** — rates, price formats, add/remove currencies.
* **Mobile app** — upload the `.apk`; **App store links** — Play Store / App Store links.
* Then place a test order to yourself to confirm emails arrive.

Then go through the launch checklist in `README.md` → *Before launch — check these yourself* (place a test order with each payment method, password reset email, contact form, tracking page, sitemap at `/sitemap.xml`).

---

## Updating the site later

1. Make your changes, create a new zip the same way (package.json at the top, no `node_modules`, no `client/dist`, no `.env`).
2. Web App → **Deployments** → upload the new zip / Redeploy.
3. Something broke? **Deployments** keeps the previous version — roll back with one click.

Your database (Atlas) and uploads folder are not touched by redeploys. Back them up yourself: Atlas → cluster → *Backup* (or `mongodump`), and download the `arena-data/uploads` folder from File Manager now and then.

---

## Troubleshooting

| What you see | What to do |
|---|---|
| Build fails at `npm install` | Make sure Node is 20 or 22 and that the zip has `package.json` at its top level (open the zip: you should see `package.json`, `server.js`, `client/`, `server/` immediately — not a single folder). |
| Build fails at `vite build` | Read the first red line in the build log. Usually a broken upload — re-upload the original zip. |
| Runtime log: `SESSION_SECRET must be set` | Add `SESSION_SECRET` (32+ characters) and redeploy. |
| Runtime log: `failed to start: … ECONNREFUSED 127.0.0.1` | `MONGODB_URI` is missing — the app fell back to a local database. Add it and redeploy. |
| Runtime log: `… bad auth` / `Authentication failed` | Wrong Atlas username/password in `MONGODB_URI`, or the password has unencoded symbols. |
| Runtime log: `… timed out` / `Server selection timed out` | Atlas Network Access is blocking Hostinger — allow `0.0.0.0/0` or the right server IP. |
| 502 / 503 page | The app crashed or is still starting. Check Runtime logs, then **Restart**. |
| "Too many redirects" | Make sure SSL is active and `SITE_URL` exactly matches the address you're visiting. If it persists, add `CANONICAL_REDIRECT=false` and redeploy. |
| Shop is empty | Refresh after a few seconds on first start. Still empty → Runtime log shows `[ARENA] auto-seed …` with the reason. |
| Product photos disappear after a redeploy | `UPLOADS_DIR` isn't set or isn't kept — see Step 8. The 69 seeded product images are inside the app and always come back. |
| Sign-up says "We could not send the email" | SMTP is missing or wrong — fix the SMTP variables and restart. Customers can also pick SMS if Twilio is set up. |
| Emails not arriving | Check the SMTP values; with no `SMTP_HOST` they go to `mail.log` in `LOGS_DIR`. Hostinger email uses port 465 with `SMTP_SECURE=true`. |
| Login keeps failing / "Invalid CSRF token" | Clear cookies for the site; make sure `SITE_URL` uses `https://` and you're on the same address. |

---

## Alternative: Hostinger VPS

Pick a VPS if the Web App can't keep your uploads, you need bigger uploads, or you want full control.

1. hPanel → **VPS** → choose the **Ubuntu 24.04 with Node.js** (or MEAN) template.
2. SSH in, install PM2 and Nginx if the template doesn't have them: `npm i -g pm2` and `apt install nginx`.
3. Upload and unzip the project to `/var/www/arena`, create `.env` from `.env.example`, then:

   ```bash
   cd /var/www/arena
   npm install
   npm run build
   pm2 start server.js --name arena && pm2 save && pm2 startup
   ```

4. Nginx config and HTTPS: see *Deploying (VPS example)* in `README.md`, then `certbot --nginx -d arenabysf.com -d www.arenabysf.com`.
5. Uploads stay in `server/uploads/` on the VPS disk (or set `UPLOADS_DIR`).

---

## Sources (Hostinger documentation)

* How to deploy a Node.js website — https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/
* Creating a Node.js app — https://docs.hostinger.com/node.js/creating-an-app
* Migrating a Node.js application — https://www.hostinger.com/support/how-to-migrate-a-node-js-application-to-hostinger/
* MEAN stack VPS template — https://www.hostinger.com/support/8805712-how-to-use-the-mean-stack-vps-template-at-hostinger/

Hostinger changes hPanel menus from time to time; if a button name differs, the same option is usually under the website's **Settings** or **Deployments**.
