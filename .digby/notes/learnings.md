# Learned conventions (durable)

One short, imperative line per durable discovery — a fact you verified that a future
session would otherwise re-learn the hard way. Keep it deduped and specific. Promote
anything load-bearing into AGENTS.md.

<!-- e.g. - Tests need Postgres up first: `docker compose up -d db`. -->
- Phone/crew tooling (`copper_mkt.py`, `copper-mkt-setup.sh`, `copper-mkt-post.sh`) lives in the PRIVATE repo `creativefactoryops-yules/copper-crew` (main 36eade3), NOT in twin-studio — push changes there (clone at ~/work/copper-crew); its selftest is `python3 copper_mkt.py selftest` (76 checks). Portfolio ads walk the 47-site `PORTFOLIO` list one per poster tick; `pic <folder>` posts Twin Studio photos.
