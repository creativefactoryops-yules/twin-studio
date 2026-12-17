# Learned conventions (durable)

One short, imperative line per durable discovery — a fact you verified that a future
session would otherwise re-learn the hard way. Keep it deduped and specific. Promote
anything load-bearing into AGENTS.md.

<!-- e.g. - Tests need Postgres up first: `docker compose up -d db`. -->
- Phone/crew tooling (`copper_mkt.py`, `copper-mkt-setup.sh`, `copper-mkt-post.sh`) lives in the PUBLIC repo `creativefactoryops-yules/copper-crew` (public since 2026-12-17 — plain https clone, no credentials; main b4cae12), NOT in twin-studio — push changes there (clone at ~/work/copper-crew); its selftest is `python3 copper_mkt.py selftest` (79 checks). Portfolio ads walk the 47-site `PORTFOLIO` list one per poster tick; the pack markets the portfolio + @forcebuildyou ONLY (copper-crew PR #4 dropped all Twin Studio promo: APP_URL, 'make your twin', share caption, polish copy, pic poster / cmd_pic / tg_send_photo / posts table / 'pic' CLI). The channel defaults to `@forcebuildyou` (`DEFAULT_CHANNEL` in `copper_mkt.py`) — a placeholder/empty `channel` in `~/.copper/mkt.json` is ignored, a real handle overrides it. The app's `CHANNEL_URL` in `index.html` is https://t.me/forcebuildyou.
