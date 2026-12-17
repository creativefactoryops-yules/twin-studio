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
**Phone pack lives in the PRIVATE repo `creativefactoryops-yules/copper-crew`**
— main **`4df51e8`** (2026-12-17): `copper_mkt.py`, `copper-mkt-setup.sh`,
`copper-mkt-post.sh` + README at repo root, path-independent. `growth/` here
keeps only `check_app.mjs` + README.

**Channel built in (copper-crew PR #3, merged 2026-12-17)**: `DEFAULT_CHANNEL
= "@forcebuildyou"` in `copper_mkt.py` — no `CHANNEL=` and no mkt.json needed.
A placeholder or empty `channel` in `~/.copper/mkt.json` is IGNORED → the
default applies; a real handle still overrides it. Selftest **79 checks**.

**Portfolio ads (copper-crew PR #1)**: `PORTFOLIO` = 47 sites (from
https://yules-force-folio.netlify.app, `PORTFOLIO_URL`). The channel poster
`post` advertises the NEXT site per tick (walks all 47, wraps into a new tour;
state in `~/.copper/growth.db` table `ads`; `--repeat` restarts). `/sites`
lists every build (chunked <= 4096); `/crew` card + buttons, `/share` caption
and `polish` description name the portfolio + today's featured build (per bot
per day).

**Twin Studio promo DROPPED (copper-crew PR #4, `4df51e8`, 2026-12-17)** — the
bots sell the 47-site portfolio + @forcebuildyou ONLY: no APP_URL, no "make
your twin" line/button, no app_url override, no photo poster (`cmd_pic`,
`tg_send_photo`, `posts`, `pic` CLI, `post <folder>` gone); `/share` carries
the bot's `?start=` link. Selftest 79.

Merged on main here: PR #3 binary-safe `find_token` · #4 refuse the
`@yourchannel` placeholder · #5 `channel_chat_id()` · #7 split to copper-crew ·
#8/#9 state · #10-#12 portfolio docs · #13 channel URL live. PR #6 (FLUX.2
swap of retired SDXL) is OPEN — separate thread, untouched.

## Phone state (source of truth: 2026-12-14 01:41Z Termux paste)

- `~/twin-studio` EXISTS and pulled clean. Its `growth/` scripts are GONE
  (moved to copper-crew). Setup runs only from the copper-crew clone.
- **copper-crew was NOT cloned on the phone yet** (as of 12-14; private repo —
  git asks for GitHub username + PAT with repo access).
- `~/.copper/mkt.json` holds the literal placeholder
  `{"channel": "@YOUR-REAL-CHANNEL"}` — with PR #3 it is ignored and the
  built-in `@forcebuildyou` applies (overwrite it to pin it).
- `polish` clean: **6 bots ALIVE** (Exec @Execyulesbot, Dopey @Callmedopey_bot,
  Stheno @Stheno_witchbot, Honey @Honey_dripbot, BiaBlush @Bia_blush_bot,
  Whisper @Whisper_dollbot); **moneybot + Versus DEAD** (Unauthorized).
- Last `copper crew` output (2026-12-09): Exec 3292, Dopey 3543, Stheno 4432,
  Honey 4724, BiaBlush 5096, Whisper 5735, Kleo bridge 6009. Poster pid file
  `~/.copper/post.pid` / `post.log` — check before restart.
- Never put angle-bracket placeholders in a paste block (12-14 paste ran
  `kill <pids from the warning>` literally → bash syntax error).

## Owner's next steps (cannot be done from here)

1. Clone/pull copper-crew (private — GitHub username + PAT):
   `[ -d ~/copper-crew ] && git -C ~/copper-crew pull -q || git clone
   https://github.com/creativefactoryops-yules/copper-crew.git ~/copper-crew`
2. `bash ~/copper-crew/copper-mkt-setup.sh` — installs module (`~/copper/`),
   prints old-code pids, runs selftest (79). Channel: built-in @forcebuildyou.
3. Make the patch live: `kill` the pids setup named, then `copper crew`,
   `python3 ~/copper/copper_mkt.py polish`. Test `/crew` + `/sites` in a bot's
   Telegram chat.
4. Poster: `bash ~/copper-crew/copper-mkt-post.sh start 360` (1440 = nightly).
   Needs ONE live bot as channel admin (@forcebuildyou → Manage Channel →
   Administrators → Add Bot); then `... once` proves a site ad lands.
5. Reissue moneybot + Versus tokens in @BotFather → uncomment `CREW` lines
   177-178 in `copper_mkt.py`; `TOKEN_DIRS` lines 186/190 already point right.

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
