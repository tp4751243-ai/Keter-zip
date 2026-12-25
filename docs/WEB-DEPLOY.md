# Putting Tzurat HaDaf on the web

The product is a web site, not a desktop app. One small server does everything:

| Address | What it is |
|---|---|
| `/` | The landing page: information, prices, reviews, log in and sign up (`site/index.html`) |
| `/app/` | The typesetting app. Only for logged-in people. |
| `/admin` | The admin dashboard. Only for admins. |
| `/api/…` | Accounts, credits, payments, reviews, messages, problem reports |

**Free version:** everything works, but PDF and Word exports carry the Tzurat HaDaf watermark: a faint logo, a diagonal "צורת הדף · גרסה חינמית" and a small line at the foot of each page.
**Credits:** one credit unlocks one book for good. Every export of that book is then clean. Prices: 1 credit = $149, 5 credits = $499 (`server/billing.ts`).

## How updates reach the live site

```
this repository (test)  ──push──▶  Render "tzurat-hadaf-test"  (test site, has a "test site" ribbon)
        │
        │  Actions → "Promote to live" → Run workflow (type LIVE)
        ▼
site repository (live)  ──────────▶  Render "tzurat-hadaf"       (the real site)
```

Every push to `claude/confident-brown-d95gce` updates the **test** site only. The live site changes only when you run **Promote to live**. That action runs all the checks again, then copies that exact version to the site repository.

---

## One-time setup

Do these in order. Each step says where to click.

### 1. Supabase (accounts and data)

1. Create a project at supabase.com. Any region near your users is fine.
2. Open **SQL Editor → New query**, paste all of `server/supabase/schema.sql`, and click **Run**. This creates the tables and the credit functions, and locks every table so only the server can read it.
3. **Authentication → URL Configuration**:
   - **Site URL**: your live address, e.g. `https://tzurathadaf.com`
   - **Redirect URLs**: add `https://tzurathadaf.com/**` and your test address, e.g. `https://tzurat-hadaf-test.onrender.com/**`
4. **Project Settings → API Keys**: copy the **publishable** key (`sb_publishable_…`) and the **secret** key (`sb_secret_…`; click the eye or copy icon to reveal it). The **Project URL** is under **Project Settings → Data API** (it looks like `https://abcdefgh.supabase.co`). Treat the secret key like a password: it goes only into Render, never into the code, a chat or a screenshot.
   - Older projects show an **anon** key and a **service_role** key instead. They work the same way: anon goes where the publishable key goes, service_role where the secret key goes.
5. Recommended: **Authentication → Emails → SMTP Settings**. Connect your own email sender (Resend, Postmark, SendGrid…). Supabase's built-in sender sends only a few emails an hour, which is not enough for sign-up confirmations once real people arrive.

> You may want two Supabase projects, one for the test site and one for the live site, so test accounts and test payments never mix with real ones. That's recommended, but one project also works.

### 2. The site repository

1. On GitHub, create an empty **private** repository for the live site, e.g. `tzurat-hadaf-site`.
2. Create a token: GitHub → **Settings → Developer settings → Fine-grained tokens → Generate new token**.
   - Repository access: **only** the site repository.
   - Permissions: **Contents: Read and write**.
3. In **this** repository: **Settings → Secrets and variables → Actions**:
   - **Secrets → New repository secret**: name `SITE_REPO_TOKEN`, value the token.
   - **Variables → New repository variable**: name `SITE_REPO`, value e.g. `your-name/tzurat-hadaf-site`.
4. Run **Actions → Promote to live → Run workflow** once (type `LIVE`) so the site repository gets its first version.

### 3. Render

**Test site** (from this repository):
1. Render → **New → Blueprint** → pick this repository. Render reads `render.yaml` and creates `tzurat-hadaf-test`.
2. Fill in the values it asks for (see the table below). Use **test** keys here (Stripe `sk_test_…`, PayPal sandbox).

**Live site** (from the site repository):
1. Render → **New → Blueprint** → pick the site repository. Render creates `tzurat-hadaf`, with `SITE_ENV=live`.
2. Fill in the values, this time with the **live** keys.
3. **Settings → Custom Domains**: add your domain and follow Render's DNS steps.

| Setting | What to put |
|---|---|
| `SITE_URL` | The site's address, no slash at the end (`https://tzurathadaf.com`) |
| `ADMIN_EMAILS` | Your email (comma-separated for more). These accounts get `/admin`. |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | From Supabase step 4 |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | From Stripe, below |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENV` | From PayPal, below. `PAYPAL_ENV=live` only on the live site. |
| `GEMINI_API_KEY` | Optional: lets people use the AI assistant without their own key. It is billed to you, so it is limited to logged-in people. |

The site works without the payment keys. The pay buttons then say "payments are being set up", and you can add credits by hand from `/admin → Users`.

### 4. Stripe (card payments)

1. dashboard.stripe.com → **Developers → API keys**: copy the **Secret key** into `STRIPE_SECRET_KEY`.
2. **Developers → Webhooks → Add endpoint**:
   - URL: `https://<your site>/api/webhooks/stripe`
   - Events: `checkout.session.completed` and `charge.refunded`
   - Copy the **Signing secret** (`whsec_…`) into `STRIPE_WEBHOOK_SECRET`.
3. Do this once with test keys for the test site and once with live keys for the live site. Each site has its own webhook.

The webhook is what adds the credits. If it isn't set up, people pay but get no credits, and the admin Billing page shows a warning.

### 5. PayPal

1. developer.paypal.com → **Apps & Credentials** → create an app. Use **Sandbox** for the test site and **Live** for the live site.
2. Copy the **Client ID** and **Secret** into `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET`.
3. Set `PAYPAL_ENV=live` on the live site only.

No webhook is needed: credits are added when the buyer returns from PayPal and the payment is captured.

### 6. Check it

Open `https://<site>/admin` → **Settings & health**. Every line should have a green tick. Then try the whole path on the test site: sign up, create a book, export (it should have the watermark), buy one credit with a Stripe test card (`4242 4242 4242 4242`), export again (it should be clean).

---

## The admin dashboard (`/admin`)

- **Overview**: revenue, users, active users, exports (clean vs watermarked), reviews, messages and problems, with daily charts and the latest activity.
- **Users**: search; open a person to see their payments, unlocked books, exports, activity, messages and problems. You can add or remove credits (with a reason), record a payment made outside the site, write a note, make someone an admin, suspend an account or delete it.
- **Billing**: every payment with filters; mark a payment refunded (optionally taking the credits back). Shows whether Stripe, the Stripe webhook and PayPal are set up.
- **Usage**: every export, activity event and unlocked book, with a CSV download for each.
- **Reviews**: reviews from the landing page wait here until you approve them. You can approve, hide, pin to the top, react (👍 ❤️ 🙏 🎉 ⭐) and write a public reply. Reactions and replies show under the review on the site. You can also delete reviews.
- **Messages**: comments and problem reports from the landing page and from inside the app (**More → Send a comment or report a problem**). Reply by email, mark answered or closed, delete.
- **Problems**: errors from people's browsers and from the server, grouped by message, with how many people hit each one, the page, the browser and the version. You can mark problems resolved.
- **Settings & health**: database status, server memory and uptime, a checklist of every setting with how to fix it, plans and prices, and CSV downloads of every table.

## Running it on your own computer

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. Without Supabase settings, accounts are kept in `.data/local-db.json`, and password-reset links are printed in the terminal. Put your email in `ADMIN_EMAILS` in `.env` to see `/admin`.

The tests:

```bash
npx tsx scripts/web/web-site-test.ts
```

## Search engines (SEO)

Only the live site is indexed. The server decides from `SITE_ENV`:

| | Live site (`SITE_ENV=live`) | Test site |
|---|---|---|
| `robots.txt` | allows the site, hides `/app/`, `/admin`, `/api/`, `/reset/`, names the sitemap | blocks everything |
| `X-Robots-Tag` header | only on `/app/`, `/admin`, `/api/`, `/reset/` | `noindex` on every response |
| `sitemap.xml` | the English page `/` and the Hebrew page `/?lang=he`, with hreflang | same, but blocked |

The landing page is sent with its canonical address, hreflang alternates, link-preview tags
(`og-image.png`), and structured data (organisation, web site, the product with its three prices,
the FAQ, and the other spellings of the name). `/?lang=he` is sent already in Hebrew, so search
engines index the Hebrew text. The Hebrew text lives in `site/js/landing-i18n.js`.

Settings (Render → the live service → Environment):

- `SITE_URL` — `https://www.tzurathadaf.com` (set in `deploy/render.live.yaml`). The bare domain redirects to it.
- `GOOGLE_SITE_VERIFICATION` — optional: the code from Google Search Console's "HTML tag" method (only the `content` value).
- `BING_SITE_VERIFICATION` — optional: the code from Bing Webmaster Tools' "meta tag" method.
- `SEO_NOINDEX=1` — optional: hides even the live site from search engines.

## Things to know

- **The watermark is added in the browser.** Someone technical enough could get around it. Stopping that completely would mean making the PDF on the server, which is a bigger change. The server records every export (book, pages, words, watermarked or not), so unusual use shows up in **Usage**.
- **A book is recognised by its title.** One credit unlocks the title; vowel points, extra spaces and capital letters don't matter. The admin pages show the page and word count of each unlocked book, so a credit reused for very different books with the same name shows up.
- **The `.keter` project file is never watermarked.** It is the person's own working file.
- **This repository is public.** The server code is visible to anyone; no keys are in it. Keys live only in Render. If you prefer, make this repository private in GitHub → Settings.
