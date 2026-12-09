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
ONE open config). Phone pack in `growth/`: `copper-mkt-setup.sh` (patches PTB
v20 bots with `/crew /invite /team /ranks /share` + shared db
`~/.copper/growth.db`), `copper-mkt-post.sh` (timed posts from `~/twin-posts`,
default 6h), guide `growth/README.md`.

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
no longer false-positives as placeholder. Selftest 58 checks; probe 40/40
(tmp, not committed).

## Phone state (from the 2026-12-09 paste — the source of truth)

- selftest was 42 on her last paste (46 after PR #4; 58 after the next
  `git pull`, PR #5); `polish` clean: 6 bots ALIVE,
  moneybot + Versus DEAD (no @BotFather token).
- bots PATCHED but still running pre-patch code (pids unchanged) — `/crew`
  will NOT answer until they are killed + restarted.
- `~/.copper/mkt.json` contains the placeholder `@yourchannel`.
- poster running (pid 32110, every 360 min) — no restart needed, it
  re-execs `post` per tick and will pick up the new module + refusal message.

## Owner's next steps (cannot be done from here)

1. `git -C ~/twin-studio pull -q && bash ~/twin-studio/growth/copper-mkt-setup.sh`
   — it will flag the placeholder + the running-old-code pids.
2. Fix the channel (ONE line, real handle): `echo '{"channel": "@REAL"}' >
   ~/.copper/mkt.json` — and the SAME channel in `CHANNEL_URL` in `index.html`.
3. `kill <pids from the warning> && copper crew` — makes `/crew` live; then
   `python3 ~/copper/copper_mkt.py polish`.
4. Add ONE live bot as channel admin; drop pics in `~/twin-posts`; poster is
   already running (pid 32110).
5. Reissue moneybot + Versus tokens in @BotFather → `CREW`/`TOKEN_DIRS` in
   `~/copper/copper_mkt.py`.

## Conventions

- Stack: single-file vanilla-JS `index.html` + Vercel function `api/cf-img2img.js`
  + stdlib-only Python in `growth/`. No CDNs, no npm deps.
- Verify chain: `node growth/check_app.mjs` (typecheck) + `python3
  growth/copper_mkt.py selftest` (test) — see AGENTS.md Commands.
- Vercel deploys on push to `main` (project `yules-twin-studio`).
- `MKT_HOME=<dir>` env fixtures setup.sh for repo-side testing; module config
  path is always the real `~/.copper/mkt.json` (clean it up after tests).

## Do not touch

- `api/cf-img2img.js` token handling / Vercel env conventions.
- The bot patcher's auto-revert + backup behavior in `copper-mkt-setup.sh`
  (it is the safety net for her live bots).
