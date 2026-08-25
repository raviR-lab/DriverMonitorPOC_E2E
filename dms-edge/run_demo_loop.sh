#!/bin/bash
# Demo loop: restarts the edge pipeline every time the video ends, so the
# live feed and dashboard never go dark during a presentation.
# Usage: ./run_demo_loop.sh [path/to/driver-video.mp4]
# Stop with: pkill -f run_demo_loop.sh
cd "$(dirname "$0")"

VIDEO_PATH="${1:-$HOME/Downloads/dataset.mp4}"

while true; do
  echo "[demo-loop] starting edge run at $(date) (video: $VIDEO_PATH)"
  .venv/bin/python main.py \
    --video "$VIDEO_PATH" \
    --save \
    --vehicle-config fleet/example-vehicle-config.json
  echo "[demo-loop] video finished, restarting in 2s..."
  sleep 2
done
