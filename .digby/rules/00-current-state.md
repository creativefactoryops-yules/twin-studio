# Current state (always injected)

This file is injected into EVERY run's system prompt (all `.digby/rules/*.md`
files are — up to 6 files, 6,000 chars each). AGENTS.md is injected only up to
its first 8,000 characters, so anything the agent MUST see every run belongs
here, not deep in AGENTS.md.

Keep here (short, current, pruned — THIS FILE ONLY: replace superseded entries,
never append forever; results logs and trackers under results/ are the opposite —
append-only on main, archived under results/archive/, never truncated):
- The project's CURRENT phase/goals and active constraints.
- The CURRENT work queue, next step and of-record numbers for scheduled lanes —
  this file is the cross-run state channel (injected every run).
- Standing directives for scheduled/monitor lanes (reference this file from the
  schedule prompt instead of rewriting the prompt).
- "Do not touch" areas and pointers to deeper docs.

## Twin Studio — current phase

**Growth pack landed 2026-12-04 (session 89d4ddc4).** The app now self-markets:
share sheet with caption + `?ref=` invite link, corner mark on shared pics
(toggle), crew chips linking the six live bots, channel button (hidden until
`CHANNEL_URL` is set in `index.html` — the ONE open config). Phone-side pack
in `growth/` for the Copper Army: `copper-mkt-setup.sh` (patches PTB v20 bots
with `/crew /invite /team /ranks /share` + shared referral db `~/.copper/growth.db`),
`copper-mkt-post.sh` (timed channel posts from `~/twin-posts`, default every 6h — 1440 = nightly). Full guide:
`growth/README.md`.

**Phone-surfaced hotfix 2026-12-09 (same session):** first real phone run
exposed two container-blind bugs — `find_token` searched a str pattern over
bytes (killed `polish`; would have killed the poster's first real post) and
the selftest's channel-omission check trusted ambient config from
`~/.copper/mkt.json`. Both fixed; selftest now 42 checks incl. real token
files. Phone update: `git -C ~/twin-studio pull -q && bash
~/twin-studio/growth/copper-mkt-setup.sh` (no CHANNEL = leaves mkt.json
alone), then `copper crew` + `polish`.

## Owner's next steps (cannot be done from here)

1. Set the channel: `CHANNEL_URL` in `index.html` (app button) AND
   `~/.copper/mkt.json` on the phone (bots) — same channel.
2. Add ONE bot as channel admin, then `copper-mkt-post.sh start 360`.
3. Reissue moneybot + Versus tokens in @BotFather, then add them to `CREW` /
   `TOKEN_DIRS` in `growth/copper_mkt.py`.
4. Copy the three `growth/` files to the phone and run
   `CHANNEL=@channel bash copper-mkt-setup.sh` → `copper crew` → `polish`.

## Conventions

- Stack: single-file vanilla-JS `index.html` + Vercel function `api/cf-img2img.js`
  + stdlib-only Python in `growth/`. No CDNs, no npm deps.
- Verify chain: `node growth/check_app.mjs` (typecheck) + `python3
  growth/copper_mkt.py selftest` (test) — see AGENTS.md Commands.
- Vercel deploys on push to `main` (project `yules-twin-studio`).

## Do not touch

- `api/cf-img2img.js` token handling / Vercel env conventions.
- The bot patcher's auto-revert + backup behavior in `copper-mkt-setup.sh`
  (it is the safety net for her live bots).
