# Growth pack — the crew markets itself

Two halves, one team: the **app** (Twin Studio, this repo, live on Vercel) and the
**bots** (the Copper Army on your phone). Each one sells the other.

```
app ──share/caption──▶ new users  ──crew chips──▶ the bots
bots ──/crew + profiles──▶ new users ──"make your twin"──▶ the app
channel ◀──nightly posts── bots ──admin──▶ grows while you sleep
```

## What landed (app side — live after merge)

- **share this pic** — native share sheet with the pic + a caption that carries
  your invite link. No share sheet (desktop)? It downloads the pic and copies
  the caption.
- **the studio mark** — shared pics get a small `❯ y_ twin studio` corner
  signature; downloads stay clean. Toggle lives under the result.
- **your invite link** — `…?ref=YOURCODE`, generated in the browser, kept in
  localStorage. Anyone who opens the app through it starts with your code.
- **crew chips** — the six live bots as chips in the app; each opens its chat.
- **channel button** — hidden until you set `CHANNEL_URL` (one line, below).

The channel line in `index.html` (search `CHANNEL_URL`):

```js
var CHANNEL_URL = "";   // → "https://t.me/yourchannel"
```

## Phone side — 3 pastes, once

Copy `growth/copper_mkt.py`, `growth/copper-mkt-setup.sh`,
`growth/copper-mkt-post.sh` to the phone (same folder), then:

**1. install + patch the bots** (adds `/crew /invite /team /ranks /share` +
the referral catcher to every python-telegram-bot v20 bot; v13-style bots are
reported, never touched; each patch is backed up and self-reverts on any
syntax failure):

```bash
CHANNEL=@yourchannel bash copper-mkt-setup.sh
```

No channel yet? Run it without `CHANNEL=` — everything else still works, and
the one-line fix later is:

```bash
echo '{"channel": "@yourchannel"}' > ~/.copper/mkt.json
```

**2. restart + market the bots inside Telegram itself** (profile text and
command lists — what people see in search and before they press Start;
existing commands are merged, never clobbered):

```bash
copper crew
python3 ~/copper/copper_mkt.py polish
```

**3. grow the channel on a timer** (posts one unseen pic from `~/twin-posts`
every 6h by default; add ONE bot as channel admin first —
channel → Manage Channel → Administrators → Add Bot):

```bash
mkdir -p ~/twin-posts   # drop your favourite twin downloads here
bash copper-mkt-post.sh start 360
```

`copper-mkt-post.sh once | stop | status | log` do what they say.
`bash copper-mkt-setup.sh --revert` undoes every bot patch.

## How the team-recruiting works

One shared sqlite db, `~/.copper/growth.db`, used by every patched bot:

- `/invite` → `https://t.me/<that-bot>?start=<code>`
- a friend landing on **any** crew bot through the link still credits you —
  that's the "as a team" part
- the recruiter gets a thank-you ping **from a bot they already started**,
  whichever crew bot the friend landed on
- `/team` shows your recruits, `/ranks` the leaderboard,
  `python3 ~/copper/copper_mkt.py stats` the totals

Anti-gaming: a code only counts for a **brand-new** user, and never for
yourself. The db is per-phone (no server), so counts are the phone's truth.

## Honest limits

- The phone half is **verified offline only**: `selftest` (31 checks — codes,
  db, referrals, cards, captions) runs green anywhere; the patcher was
  verified against fixture bots (patch, idempotent re-run, revert,
  auto-revert). Nothing here has talked to Telegram from the repo — that
  happens on your phone at `copper crew` / `polish` / `post`.
- moneybot and Versus have dead tokens — they stay out until @BotFather
  reissues (add them back in `CREW` / `TOKEN_DIRS` in `copper_mkt.py`).
- Web referral codes live in the visitor's browser only (no backend on this
  app by design — the photo never leaves the browser). The bot referral db
  is where the real counting happens.
- `polish` overwrites each bot's *description* text (that's the point) but
  merges command lists; if a bot had hand-written about text you love, re-set
  it in @BotFather afterwards.

## Verify (repo side)

```bash
node growth/check_app.mjs          # inline JS parses + every id exists
python3 growth/copper_mkt.py selftest
bash -n growth/copper-mkt-setup.sh growth/copper-mkt-post.sh
```
