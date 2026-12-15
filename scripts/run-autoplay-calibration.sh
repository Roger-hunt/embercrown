#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-data/autoplay-calibration-20261121}"
node tests/tools/autoplay-batch.js --runs 5 --concurrency 2 --until 50 --clock virtual --out "$OUT/baseline"
python3 scripts/calibrate_autoplay.py "$OUT/baseline" --out "$OUT/model"
# An intervention probe, not an automatic production tuning decision.
node tests/tools/autoplay-batch.js --runs 1 --concurrency 2 --until 50 --clock virtual --damage 0.95 --label sensitivity-damage095 --out "$OUT/validation"
python3 scripts/validate_autoplay_model.py "$OUT/baseline" "$OUT/validation" > "$OUT/validation-report.txt"
# Separate wall-clock browser validation: never pool with accelerated training data.
node tests/tools/autoplay-batch.js --runs 1 --concurrency 2 --until 50 --clock real --damage 0.95 --label realtime-damage095 --out "$OUT/realtime-validation"
