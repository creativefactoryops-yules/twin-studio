# Twin Studio — Yules's AI twin

Your AI twin, for pics, try-ons, and fun. Non-explicit only.

Single-file static app (`index.html`, vanilla JS, no CDN deps) + one Vercel serverless function (`api/cf-img2img.js`).

## How it works

1. Add your reference photo in the app — it is downscaled to 1024px and kept in your browser's localStorage. It never leaves your browser except in the generate call.
2. Pick an engine: **Cloudflare** (default) or **Gemini** (backup).
3. Pick an outfit, scene, shot, hair, expression (defaults follow your keeper formula: neutral, mouth closed). The "how much changes" slider (Cloudflare only) controls how far the picture moves from your photo — 0.4 keeps your face, 0.85 changes more.
4. Generate. Download the ones you like — images are not saved anywhere.
5. **Share** the good ones — the share sheet carries your invite link, and shared pics get a small studio mark (toggle under the result). Your link + the crew bots live in the "grow the crew" section.

## Engines

- **Cloudflare (default):** the app calls `/api/cf-img2img` on this same Vercel project, which calls Cloudflare Workers AI with the token from Vercel env vars. The SDXL model was retired by Cloudflare on Nov 20, 2026 (its id 410s since), so the function now runs `@cf/black-forest-labs/flux-2-klein-9b` — Cloudflare's documented replacement, a reference-image edit model (prompt + photo in, image out; the photo is sent at ≤512px, the model's reference size). Klein is priced in Workers AI neurons (1,363.64 per first megapixel + 181.82 per input-image megapixel) and the free 10,000 neurons a day still apply — roughly 7 free images a day, then a paid plan is needed. If Cloudflare moves the model again, set `CF_IMG2IMG_MODEL` in Vercel env — no code change. `GET /api/cf-img2img` is a health read: it reports whether the function is configured and whether the model is in Cloudflare's catalogue (never runs a generation).
- **Gemini (backup):** calls `gemini-2.5-flash-image:generateContent` direct from the browser with the key you paste in. Free-tier image quota is 0 for the keys tested (two keys, both HTTP 429 limit 0) — so Gemini is the backup, not the main engine.

## Cloudflare setup (one time, by hand)

1. Free Cloudflare account at dash.cloudflare.com (no card).
2. API token: My Profile → API Tokens → Create Token → Workers AI template (or custom: Account / Workers AI / Edit). Copy the token.
3. Account ID: on the Cloudflare dashboard, right sidebar.
4. In Vercel (project yules-twin-studio → Settings → Environment Variables, Production): add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. Optional: `CF_IMG2IMG_MODEL` to override the image model id (defaults to `@cf/black-forest-labs/flux-2-klein-9b`). Redeploy (Deployments → ⋯ → Redeploy, or push).
5. In the app, pick the Cloudflare engine and generate. Until the token is set, the app says plainly "Cloudflare is not connected yet."

## Deploy

Vercel project `yules-twin-studio`, production domain https://yules-twin-studio.vercel.app. Deploys from `main` on push. The `api/` folder is picked up as serverless functions automatically.

## Growth pack — the bots market themselves

`growth/` holds the self-marketing layer for the Copper Army (the Telegram bots) plus the app-side growth loop already in `index.html`:

- **app side (live on merge):** share button with caption + invite link, corner mark on shared pics, `?ref=` codes, crew chips, a channel button that appears once `CHANNEL_URL` is set in `index.html`.
- **phone side (paste onto Termux):** `copper-mkt-setup.sh` patches every python-telegram-bot v20 bot with `/crew /invite /team /ranks /share` and a shared referral db (one team, every bot counts your invites); `python3 ~/copper/copper_mkt.py polish` markets the bots inside Telegram's directory; `copper-mkt-post.sh` posts pics to the channel on a timer (default every 6h, `1440` = nightly).

Full setup, one-time steps and honest limits: `growth/README.md`.
