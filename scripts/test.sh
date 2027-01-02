#!/usr/bin/env bash
# Physics, geometry, pack and shift beatability, weather, and the browser suites.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
python3 scripts/plan_lint.py || exit 1
LOGS="$(mktemp -d)"; trap 'rm -rf "$LOGS"' EXIT
pids=(); host=(core feel spectacle packs stations shifts); web=(intro app learner days garage e2e effects sky layout phone sight gauge sound); fail=0
run() { node --test --test-reporter=spec "tests/$1.test.mjs" >"$LOGS/$1" 2>&1; }
report() { cat "$LOGS/$1"; echo "== $1: exit $2"; [ "$2" = 0 ] || fail=1; }
# Each job is a long drive, so the shifts run side by side.
shifts() { local bad=0 p=(); for j in taxi lorry commuter courier bus ambulance haul transporter learn-car learn-bus learn-lorry learn-ambulance ''; do JOB=$j ONLY_RULES=1 node --test --test-reporter=spec tests/shifts.test.mjs tests/lessons.test.mjs tests/weather.test.mjs tests/stories.test.mjs tests/school.test.mjs >"$LOGS/shifts-$j" 2>&1 & p+=($!); done; for k in "${p[@]}"; do wait "$k" || bad=1; done; cat "$LOGS"/shifts-* >"$LOGS/shifts"; return $bad; }
for n in "${host[@]}"; do if [ "$n" = shifts ]; then shifts & else run "$n" & fi; pids+=($!); done
for i in "${!host[@]}"; do wait "${pids[$i]}"; report "${host[$i]}" $?; done
# Browser suites draw in software and fill the machine, so they take turns.
for n in "${web[@]}"; do run "$n"; report "$n" $?; done
exit $fail
