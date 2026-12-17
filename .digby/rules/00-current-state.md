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

**Growth pack live since 2026-12-04 (session 89d4ddc4), hardened from real
phone runs.** App self-markets (share sheet + `?ref=` link, studio mark, crew
chips, channel button). **The channel is SET: `CHANNEL_URL` in `index.html`
line 158 = https://t.me/forcebuildyou** (`@forcebuildyou` — "Yules's build
log: bots, builds, and experiments from Creative Factory Studio. Shipped
things only.") — the one open config is DONE; share captions carry it too.
**Phone pack lives in the PUBLIC repo `creativefactoryops-yules/copper-crew`**
— main **`ac72dd1`** (2026-12-17): `copper_mkt.py`, `copper-mkt-setup.sh`,
`copper-mkt-post.sh` + README at repo root, path-independent. `growth/` here
keeps only `check_app.mjs` + README.

**Channel built in (copper-crew PR #3)**: `DEFAULT_CHANNEL = "@forcebuildyou"`
in `copper_mkt.py` — no `CHANNEL=` / mkt.json needed. A placeholder or empty
`channel` in `~/.copper/mkt.json` is IGNORED → the default applies; a real
handle overrides. Selftest **123 checks**.

**Portfolio ads (PR #1; PR #6 `ac72dd1`)**: `PORTFOLIO` = 52 sites — hub
https://force-folio.netlify.app (`PORTFOLIO_URL`), the hub's 51 live +
Frequency ./buildyou. `post` advertises the NEXT site per tick (walks all 52,
wraps into a new tour; state `~/.copper/growth.db` table `ads`; `--repeat`
restarts). `/sites` lists every build (chunked <= 4096); `/crew` card +
buttons, `/share` caption and `polish` description name the portfolio +
today's featured build (per bot per day).

**Twin Studio promo DROPPED (copper-crew PR #4, `4df51e8`)** — bots sell the
52-site portfolio + @forcebuildyou ONLY: no APP_URL / "make your twin" /
app_url override / photo poster (`cmd_pic`, `tg_send_photo`, `posts`, `pic`
CLI gone); `/share` carries the bot's `?start=` link. Selftest 123.

**Team loop (copper-crew `eeae7f1`)**: first `/start` sends one crew relay
card (sibling `?start=crew_<code>`, no referral); `/follow` = one-tap channel
follow (getChatMember-verified); `/goal` scoreboard (default 1000, `mkt.json
{"goal": N}`); one channel milestone per 10% (from `cmd_post`/follow checks).

Merged here: PR #3 find_token · #4 placeholder refused · #5 channel_chat_id() ·
#7 split · #8/#9 state · #10-#12 docs · #13 channel URL · #14-#15 public repo.
PR #6 (FLUX.2) OPEN — separate thread, untouched.

## Phone state (source of truth: 2026-12-14 01:41Z Termux paste)

- `~/twin-studio` EXISTS and pulled clean. Its `growth/` scripts are GONE
  (moved to copper-crew). Setup runs only from the copper-crew clone.
- **copper-crew NOT cloned on the phone yet** (12-14; 12-17 clone failed:
  asked for a token → repo now **PUBLIC**, plain https works).
- `~/.copper/mkt.json` holds the literal placeholder
  `{"channel": "@YOUR-REAL-CHANNEL"}` — with PR #3 it is ignored and the
  built-in `@forcebuildyou` applies (overwrite it to pin it).
- `polish` clean: **6 bots ALIVE** (Exec @Execyulesbot, Dopey @Callmedopey_bot,
  Stheno @Stheno_witchbot, Honey @Honey_dripbot, BiaBlush @Bia_blush_bot,
  Whisper @Whisper_dollbot); **moneybot + Versus DEAD** (Unauthorized).
- Pids are stale — read live ones from `copper crew`; poster pid in
  `~/.copper/post.pid` / `post.log` — check before restart.
- Never put angle-bracket placeholders in a paste block (12-14 paste ran
  `kill <pids from the warning>` literally → bash syntax error).

## Owner's next steps (cannot be done from here)

1. Clone/pull copper-crew (public — no credentials asked):
   `[ -d ~/copper-crew ] && git -C ~/copper-crew pull -q || git clone
   https://github.com/creativefactoryops-yules/copper-crew.git ~/copper-crew`
2. `bash ~/copper-crew/copper-mkt-setup.sh` — installs the module, prints
   old-code pids, runs selftest (123). Channel: built-in @forcebuildyou.
3. Make it live: `kill` the pids setup named, then `copper crew`,
   `python3 ~/copper/copper_mkt.py polish`. Test `/crew /sites /follow /goal`
   in a bot's Telegram chat.
4. Poster: `bash ~/copper-crew/copper-mkt-post.sh start 360` (1440 = nightly).
   Needs ONE live bot as channel admin; then `... once` proves an ad lands.
5. Reissue moneybot + Versus tokens in @BotFather → uncomment `CREW` in
   `copper_mkt.py`; `TOKEN_DIRS` already points right.

## Conventions

- Stack: single-file vanilla-JS `index.html` + Vercel function
  `api/cf-img2img.js` + app gate `growth/check_app.mjs`. No CDNs, no npm deps;
  phone-side stdlib-only Python lives in `copper-crew`.
- Verify chain: `node growth/check_app.mjs` only (typecheck; the crew selftest
  is `python3 copper_mkt.py selftest` inside copper-crew).
- Vercel deploys on push to `main` (project `yules-twin-studio`).
- `MKT_HOME=<dir>` env fixtures setup.sh for repo-side testing; the module's
  config path is always the real `~/.copper/mkt.json` (clean up after tests).
- `copper crew` is a phone-local Termux command, not in this repo.

## Do not touch

- `api/cf-img2img.js` token handling / Vercel env conventions.
- The bot patcher's auto-revert + backup behavior in copper-crew's
  `copper-mkt-setup.sh` (safety net for the live bots).
