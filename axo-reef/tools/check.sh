#!/usr/bin/env bash
# Axo Reef — one-command verification.
#   tools/check.sh
# Needs `rojo` and `luau`, `luau-compile`, `luau-analyze` on PATH
# (or set ROJO / LUAU_DIR). See README "For developers".
set -u
cd "$(dirname "$0")/.."

ROJO="${ROJO:-rojo}"
LUAU_DIR="${LUAU_DIR:-}"
LUAU="${LUAU_DIR:+$LUAU_DIR/}luau"
LUAU_COMPILE="${LUAU_DIR:+$LUAU_DIR/}luau-compile"
LUAU_ANALYZE="${LUAU_DIR:+$LUAU_DIR/}luau-analyze"
OUT="${OUT:-build/AxoReef.rbxlx}"
fail=0
step() { printf '\n### %s\n' "$1"; }

step "1. rojo build"
mkdir -p "$(dirname "$OUT")"
if "$ROJO" build default.project.json -o "$OUT"; then echo "PASS: built $OUT"; else echo "FAIL: rojo build"; fail=1; fi

step "2. Luau syntax (luau-compile every .lua / .luau file)"
n=0; bad=0
while IFS= read -r f; do
  n=$((n+1))
  if ! "$LUAU_COMPILE" --null "$f" >/dev/null 2>/tmp/axo_compile_err; then
    bad=$((bad+1)); echo "SYNTAX ERROR in $f"; cat /tmp/axo_compile_err
  fi
done < <(find src tests -name '*.lua' -o -name '*.luau' | sort)
if [ "$bad" -eq 0 ]; then echo "PASS: $n files compile"; else echo "FAIL: $bad of $n files"; fail=1; fi

step "3. Type-check pure modules (luau-analyze; Roblox-API files need Studio/luau-lsp)"
if "$LUAU_ANALYZE" src/shared/CONFIG.lua src/shared/Economy.lua src/shared/HudLayout.lua src/shared/Format.lua src/shared/RemoteNames.lua src/server/PromoCodes.lua tests/run_tests.luau; then
  echo "PASS: luau-analyze clean"; else echo "FAIL: luau-analyze"; fail=1; fi

step "3b. Roblox API type-check (luau-lsp + Roblox definitions), optional"
if [ -n "${LUAU_LSP:-}" ] && [ -n "${ROBLOX_DEFS:-}" ]; then
  "$ROJO" sourcemap default.project.json -o build/sourcemap.json >/dev/null
  if "$LUAU_LSP" analyze --definitions="$ROBLOX_DEFS" --sourcemap=build/sourcemap.json src; then
    echo "PASS: luau-lsp found 0 problems in src/"; else echo "FAIL: luau-lsp"; fail=1; fi
else
  echo "SKIPPED: set LUAU_LSP and ROBLOX_DEFS to enable (see README, For developers)"
fi

step "4. Tests (economy, merge, rebirth, minute-5 sim, HUD layout)"
if "$LUAU" tests/run_tests.luau; then echo "PASS: tests"; else echo "FAIL: tests"; fail=1; fi

step "5. Duplicate-script check (the double-merge guard)"
before=$fail
server_scripts=$(find src/server -name '*.server.lua' -o -name '*.server.luau' | sort)
client_scripts=$(find src/client -name '*.client.lua' -o -name '*.client.luau' | sort)
echo "server Scripts:  $(echo "$server_scripts" | tr '\n' ' ')"
echo "client LocalScripts: $(echo "$client_scripts" | tr '\n' ' ')"
[ "$(echo "$server_scripts" | grep -c .)" -eq 1 ] || { echo "FAIL: expected exactly 1 server Script"; fail=1; }
[ "$(echo "$client_scripts" | grep -c .)" -eq 1 ] || { echo "FAIL: expected exactly 1 client LocalScript"; fail=1; }
stray=$(find src -path src/server -prune -o \( -name '*.server.lua' -o -name '*.server.luau' \) -print)
[ -z "$stray" ] || { echo "FAIL: server Scripts outside src/server: $stray"; fail=1; }

count() { grep -rlE "$1" src | wc -l | tr -d ' '; }
mergeFiles=$(grep -rlE 'RemoteNames\.Merge' src --include='*.lua' | grep -v 'src/client' | sort)
echo "files that handle the Merge remote: $mergeFiles"
[ "$(echo "$mergeFiles" | grep -c .)" -eq 1 ] || { echo "FAIL: Merge remote handled in more than one server file"; fail=1; }
[ "$(count 'ProcessReceipt *=')" -eq 1 ] || { echo "FAIL: ProcessReceipt assigned in more than one place"; fail=1; }
[ "$(grep -rE 'require\(.*MergeService' src | wc -l | tr -d ' ')" -eq 0 ] || { echo "FAIL: MergeService required outside Main"; fail=1; }
dupMods=$(find src -name '*.lua' -exec basename {} \; | sort | uniq -d)
[ -z "$dupMods" ] || { echo "FAIL: duplicate module file names: $dupMods"; fail=1; }
if [ -f "$OUT" ]; then
  built=$(grep -c '<Item class="Script"' "$OUT")
  echo "Scripts in built place file: $built"
  [ "$built" -eq 1 ] || { echo "FAIL: built place has $built server Scripts"; fail=1; }
fi
[ "$fail" -eq "$before" ] && echo "PASS: 1 server Script, 1 client LocalScript, 1 Merge handler, 1 ProcessReceipt, no duplicate modules"

step "6. No invented monetization IDs"
nonzero=$(grep -nE 'Id = [1-9][0-9]*, -- TODO\(Creator Hub\)' src/shared/CONFIG.lua || true)
todos=$(grep -cE 'Id = [0-9]+, -- TODO\(Creator Hub\)' src/shared/CONFIG.lua)
echo "monetization ID slots in CONFIG.lua: $todos"
if [ -z "$nonzero" ]; then echo "PASS: every Id in CONFIG.lua is 0 (TODO) until you paste real ones"; else echo "NOTE: real IDs present:"; echo "$nonzero"; fi

echo
if [ "$fail" -eq 0 ]; then echo "ALL CHECKS PASSED"; else echo "SOME CHECKS FAILED"; fi
exit $fail
