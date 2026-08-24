#!/bin/bash
# Demo loop: restarts the edge pipeline every time the video ends, so the
# live feed and dashboard never go dark during a presentation.
# Stop with: pkill -f run_demo_loop.sh
cd "$(dirname "$0")"
while true; do
  echo "[demo-loop] starting edge run at $(date)"
  .venv/bin/python main.py \
    --video /Users/rv/Downloads/dataset.mp4 \
    --save \
    --vehicle-config fleet/example-vehicle-config.json
  echo "[demo-loop] video finished, restarting in 2s..."
  sleep 2
done
