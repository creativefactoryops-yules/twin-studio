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

**Growth pack live since 2026-12-04 (session 89d4ddc4), hardened twice from
real phone runs.** App self-markets (share sheet + `?ref=` link, studio mark,
crew chips, channel button hidden until `CHANNEL_URL` in `index.html` — the
ONE open config). **Phone pack SPLIT OUT (2026-12-09) to the private repo
`creativefactoryops-yules/copper-crew`** — `copper_mkt.py`,
`copper-mkt-setup.sh`, `copper-mkt-post.sh` + guide at the repo ROOT,
path-independent (clone anywhere; selftest 57/57 + `bash -n` verified
there). `growth/` here keeps only `check_app.mjs`, the app gate.

**Hotfix 1 (2026-12-09, PR #3):** binary-safe `find_token` (killed `polish`),
selftest config bleed. **Hotfix 2 (2026-12-09, PR #4): guards for the two
traps the second phone paste exposed:** (a) the literal `@yourchannel`
placeholder is refused everywhere — setup exits 1, flags a placeholder
already inside `mkt.json`, `post`/`polish` treat it as unset and say so
(her mkt.json actually held it); (b) setup warns when patched bot dirs have
RUNNING processes (`copper crew` starts only down bots — her pids never
changed across patches, so the layer was on disk but never live) and prints
the exact `kill <pids> && copper crew`. **Hotfix 3 (2026-12-09, PR #5,
review findings):** (D1) the poster sent `channel_name()` — a bare username
is NOT a valid Bot API chat_id, so every timed post would have failed
"chat not found" even with everything set right; `channel_chat_id()` now
sends `@name` (or the numeric `-100…` id for private channels, CHANNEL can
be pasted as one) and refuses invite links with the fix; (D3) the last
in-app placeholder example (`index.html` comment) de-taught; (D4) setup's
existing-config check is module-normalized now — a real `@myyourchannel`
no longer false-positives as placeholder. Selftest 57 checks; probe 40/40
(tmp, not committed).

## Phone state (from the 2026-12-09 paste — the source of truth)

- selftest was 42 on her last paste (46 after PR #4; 57 after the next
  `git pull`, PR #5); `polish` clean: 6 bots ALIVE,
  moneybot + Versus DEAD (no @BotFather token).
- bots PATCHED but still running pre-patch code (pids unchanged) — `/crew`
  will NOT answer until they are killed + restarted.
- `~/.copper/mkt.json` contains the placeholder `@yourchannel`.
- poster running (pid 32110, every 360 min) from the OLD path
  `~/twin-studio/growth/` — pre-split paste; the migration below stops it
  and restarts it from `~/copper-crew` BEFORE the twin-studio pull.

## Owner's next steps (cannot be done from here)

1. Migrate the phone to the new repo (order matters — the poster must be
   re-pointed BEFORE the twin-studio pull that deletes `growth/`):
   `git clone https://github.com/creativefactoryops-yules/copper-crew.git
   ~/copper-crew` (private — GitHub username + PAT), `bash
   ~/twin-studio/growth/copper-mkt-post.sh stop`, `bash
   ~/copper-crew/copper-mkt-post.sh start 360`, THEN `git -C ~/twin-studio
   pull`. `bash ~/copper-crew/copper-mkt-setup.sh` re-run is idempotent
   (module unchanged) — it will flag the placeholder + running-old-code pids.
2. Fix the channel (ONE line, real handle): `echo '{"channel": "@REAL"}' >
   ~/.copper/mkt.json` — and the SAME channel in `CHANNEL_URL` in `index.html`.
3. `kill <pids from the warning> && copper crew` — makes `/crew` live; then
   `python3 ~/copper/copper_mkt.py polish`.
4. Add ONE live bot as channel admin; drop pics in `~/twin-posts`. After
   step 1 the poster runs from `~/copper-crew` (new pid — confirm with
   `bash ~/copper-crew/copper-mkt-post.sh status`).
5. Reissue moneybot + Versus tokens in @BotFather → `CREW`/`TOKEN_DIRS` in
   `~/copper/copper_mkt.py`.

## Conventions

- Stack: single-file vanilla-JS `index.html` + Vercel function `api/cf-img2img.js`
  + app gate `growth/check_app.mjs`. No CDNs, no npm deps; the phone-side
  stdlib-only Python lives in `copper-crew`.
- Verify chain: `node growth/check_app.mjs` (typecheck only — the crew
  selftest moved to copper-crew) — see AGENTS.md Commands.
- Vercel deploys on push to `main` (project `yules-twin-studio`).
- `MKT_HOME=<dir>` env fixtures setup.sh for repo-side testing; module config
  path is always the real `~/.copper/mkt.json` (clean it up after tests).

## Do not touch

- `api/cf-img2img.js` token handling / Vercel env conventions.
- The bot patcher's auto-revert + backup behavior in copper-crew's
  `copper-mkt-setup.sh` (it is the safety net for her live bots).
