#!/usr/bin/env bash
# copper-mkt-setup — install the team marketing layer onto the Copper Army.
#
# usage:  bash copper-mkt-setup.sh                 (plain install)
#         CHANNEL=@yourchannel bash copper-mkt-setup.sh   (install + channel)
#         bash copper-mkt-setup.sh --revert        (undo every patch)
#
# what it does, in order:
#   1. copies copper_mkt.py to ~/copper/           (the import home)
#   2. writes ~/.copper/mkt.json if CHANNEL is set (one-line channel config)
#   3. patches every python-telegram-bot v20 bot: 3 lines before .run_polling()
#      -> import copper_mkt + attach(app). backup first, py_compile check,
#      auto-revert on any syntax failure. v13-style bots (no run_polling)
#      are reported, never touched.
#   4. runs the offline selftest.
#
# after it: restart the bots (copper crew), then run
#   python3 ~/copper/copper_mkt.py polish
# to market every bot inside Telegram itself.
#
# MKT_HOME is a test override (defaults to $HOME) — leave it alone on the
# phone; this repo's CI uses it to verify the patcher on a fake home.

set -u
H="${MKT_HOME:-$HOME}"
SRC="$(cd "$(dirname "$0")" && pwd)"
MOD_DIR="$H/copper"
MODE="${1:-install}"

# label|dir|script — the crew's own list
BOTS='Exec|assistant-bot|bot.py
Dopey|dopey-bot|bot.py
moneybot|moneybot|bot.py
Stheno|witch-bot|bot.py
Honey|honey|honey-bot.py
BiaBlush|blushbot|blush-battle.py
Versus|versus|versus-battle.py
Whisper|whisper-bot/whisper-bot|bot.py'

echo "=== copper-mkt setup — $MODE (home: $H) ==="

revert_all() {
  local found=0
  printf '%s\n' "$BOTS" | while IFS='|' read -r label rel scr; do
    [ -n "$label" ] || continue
    local f="$H/$rel/$scr"
    if [ -f "$f.mkt-bak" ]; then
      cp "$f.mkt-bak" "$f" && rm -f "$f.mkt-bak" "$f.mkt-bak-new"
      echo "reverted  $rel/$scr"
      found=1
    fi
  done
  # the module itself stays — harmless without the hooks
  echo "=== revert done — restart the bots with: copper crew ==="
  exit 0
}

if [ "$MODE" = "--revert" ] || [ "$MODE" = "revert" ]; then
  revert_all
fi
if [ "$MODE" != "install" ]; then
  echo "unknown mode '$MODE' — try: bash copper-mkt-setup.sh [--revert]"
  exit 1
fi

# ---------------------------------------------------------------- 1. module --
mkdir -p "$MOD_DIR"
if [ ! -f "$SRC/copper_mkt.py" ]; then
  echo "copper_mkt.py not found next to this script ($SRC) — cd into the"
  echo "growth/ folder (or wherever you saved both files) and rerun."
  exit 1
fi
cp "$SRC/copper_mkt.py" "$MOD_DIR/copper_mkt.py"
echo "installed module -> $MOD_DIR/copper_mkt.py"

# --------------------------------------------------------------- 2. channel --
if [ -n "${CHANNEL:-}" ]; then
  mkdir -p "$H/.copper"
  printf '{"channel": "%s"}\n' "$CHANNEL" > "$H/.copper/mkt.json"
  echo "channel set     -> $H/.copper/mkt.json ($CHANNEL)"
elif [ -f "$H/.copper/mkt.json" ]; then
  echo "channel config  -> $H/.copper/mkt.json (already there)"
else
  echo "channel config  -> not set. one line later, no rerun needed:"
  echo '  echo '\''{"channel": "@yourchannel"}'\'' > ~/.copper/mkt.json'
fi

# ------------------------------------------------------------ 3. patch bots --
python3 - "$H" <<'PYEOF'
import os, py_compile, re, sys, shutil
H = sys.argv[1]
BOTS = [
    ("Exec", "assistant-bot", "bot.py"),
    ("Dopey", "dopey-bot", "bot.py"),
    ("moneybot", "moneybot", "bot.py"),
    ("Stheno", "witch-bot", "bot.py"),
    ("Honey", "honey", "honey-bot.py"),
    ("BiaBlush", "blushbot", "blush-battle.py"),
    ("Versus", "versus", "versus-battle.py"),
    ("Whisper", "whisper-bot/whisper-bot", "bot.py"),
]
HOOK = (
    "import sys as _sys, os as _os\n"
    "_sys.path.insert(0, _os.path.expanduser('~/copper'))\n"
    "import copper_mkt as _mkt\n"
    "_mkt.attach({var})\n"
)
run_re = re.compile(r"^(\s*)([A-Za-z_]\w*)\.run_polling\s*\(")
patched = skipped = missing = reverted = 0
for label, rel, scr in BOTS:
    path = os.path.join(H, rel, scr)
    name = "%-9s" % label
    if not os.path.isfile(path):
        print("%s MISSING  (%s)" % (name, os.path.join(rel, scr)))
        missing += 1
        continue
    src = open(path, "r", encoding="utf-8", errors="replace").read()
    if "copper_mkt" in src:
        print("%s ALREADY  patched" % name)
        continue
    hit = None
    for i, line in enumerate(src.splitlines(True)):
        m = run_re.match(line)
        if m:
            hit = (i, m.group(1), m.group(2))
            break
    if not hit:
        print("%s SKIP     no run_polling (v13-style or not a polling bot)" % name)
        skipped += 1
        continue
    i, indent, var = hit
    backup = path + ".mkt-bak"
    if not os.path.isfile(backup):            # keep the FIRST backup pristine
        shutil.copy2(path, backup)
    lines = src.splitlines(True)
    hook = "".join(indent + ln + "\n"
                    for ln in HOOK.format(var=var).split("\n") if ln)
    lines.insert(i, hook)
    open(path, "w", encoding="utf-8").write("".join(lines))
    try:
        py_compile.compile(path, doraise=True)
        print("%s PATCHED  %s (backup: %s)" % (name, var + ".run_polling", scr + ".mkt-bak"))
        patched += 1
    except Exception as e:
        shutil.copy2(backup, path)            # auto-revert on syntax failure
        print("%s REVERTED py_compile failed: %s" % (name, e))
        skipped += 1
        reverted += 1
print("--- %d patched, %d skipped, %d missing ---" % (patched, skipped, missing))
sys.exit(2 if reverted else 0)
PYEOF
rc=$?
if [ $rc -ne 0 ]; then
  echo "patcher failed — nothing was left broken (each file reverts itself)."
  exit $rc
fi

# --------------------------------------------------------------- 4. selftest --
echo "--- offline selftest ---"
if python3 "$MOD_DIR/copper_mkt.py" selftest; then
  echo "=== setup done ==="
  echo "next:"
  echo "  1. copper crew                      # restart bots with the layer"
  echo "  2. python3 ~/copper/copper_mkt.py polish     # directory marketing"
  echo "  3. bash copper-mkt-post.sh start     # timed channel posts (every 6h; 1440 = nightly)"
  echo "     (after adding one bot as channel admin — see growth/README.md)"
else
  echo "selftest failed — do NOT restart the bots; paste the output above."
  exit 1
fi
