#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mode="${1:-api}"
export FIREBASE_EMULATORS_PATH="${FIREBASE_EMULATORS_PATH:-$PWD/pilot/.emulator-data/jars}"
mkdir -p "$FIREBASE_EMULATORS_PATH"
npm run pilot:emulators > /tmp/meetvoice-emulators.log 2>&1 & em=$!
npm run pilot:api > /tmp/meetvoice-api.log 2>&1 & api=$!
vitepid=''
trap 'kill "$em" "$api" ${vitepid:-} 2>/dev/null || true' EXIT
for i in $(seq 1 90); do
 if grep -q 'All emulators ready' /tmp/meetvoice-emulators.log && curl -fsS http://127.0.0.1:8787/pilot-api/health > /dev/null; then break; fi
 sleep 1
done
if ! grep -q 'All emulators ready' /tmp/meetvoice-emulators.log; then cat /tmp/meetvoice-emulators.log; exit 1;fi
if [[ "$mode" == "browser" || "$mode" == "calls" ]]; then
 npm run dev -- --port 5173 --strictPort >/tmp/meetvoice-vite.log 2>&1 & vitepid=$!
 for i in $(seq 1 45); do curl -fsS http://127.0.0.1:5173/ >/dev/null 2>&1 && break; sleep 1; done
 if [[ "$mode" == "calls" ]]; then node pilot/tests/call-browser.mjs; else node pilot/tests/browser.mjs; fi
else npm run pilot:test; fi
