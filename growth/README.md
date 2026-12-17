# growth/ — the app gate

One file lives here: `check_app.mjs` — the app-side gate. It extracts every
inline `<script>` from `../index.html` and syntax-checks it, cross-checks
every `$("#id")` / `getElementById("id")` reference against the ids that
actually exist in the HTML, and asserts the growth wiring (share button,
ref link, crew chips) is present.

```bash
node growth/check_app.mjs
```

The phone-side Copper Crew tooling — `copper_mkt.py`, `copper-mkt-setup.sh`,
`copper-mkt-post.sh` and the setup guide — moved to its own public repo on
2026-12-09 (public since 2026-12-17 — clone needs no credentials): **https://github.com/creativefactoryops-yules/copper-crew**.
Clone that repo anywhere on the phone; nothing in it assumes a path. The
runtime homes are unchanged: `~/copper/copper_mkt.py` (installed module),
`~/.copper/` (config + shared db).
