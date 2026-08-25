#!/bin/bash
# Start the full DMS demo: fleet backend, Fleet Command dashboard, and edge pipeline.
# Usage: ./start_demo.sh [path/to/driver-video.mp4]
# Stop with: ./stop_demo.sh
cd "$(dirname "$0")"

VIDEO="${1:-dms-edge/videos/dataset.mp4}"
# absolutize — the edge loop cd's into dms-edge before opening the video
VIDEO="$(cd "$(dirname "$VIDEO")" && pwd)/$(basename "$VIDEO")"

# 0) dependency guards — point to README setup if missing
[ -d dms-backend/.venv ] || { echo "ERROR: dms-backend/.venv missing — see README 'Quick demo' one-time setup"; exit 1; }
[ -d dms-ui/node_modules ] || { echo "ERROR: dms-ui/node_modules missing — run: cd dms-ui && npm install"; exit 1; }
[ -d dms-edge/.venv ] || { echo "ERROR: dms-edge/.venv missing — see README 'Quick demo' one-time setup"; exit 1; }
[ -f "$VIDEO" ] || { echo "ERROR: video not found: $VIDEO"; echo "usage: ./start_demo.sh [path/to/driver-video.mp4]"; exit 1; }

# 1) fleet backend
if lsof -nP -iTCP:8000 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "[backend] already running on :8000"
else
  (cd dms-backend && mkdir -p logs && nohup .venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 > logs/backend.log 2>&1 < /dev/null &)
  echo "[backend] starting -> http://localhost:8000/docs"
fi

# 2) fleet command dashboard
if lsof -nP -iTCP:5173 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "[ui]      already running on :5173"
else
  (cd dms-ui && mkdir -p logs && nohup npm run dev > logs/ui.log 2>&1 < /dev/null &)
  echo "[ui]      starting -> http://localhost:5173"
fi

# 3) edge pipeline (OpenCV window + local feed, auto-restarts the video, pushes to backend)
if pgrep -f "run_demo_loop.sh" >/dev/null 2>&1 || pgrep -f "main.py --video" >/dev/null 2>&1; then
  echo "[edge]    already running (window + http://localhost:5050)"
else
  (cd dms-edge && nohup ./run_demo_loop.sh "$VIDEO" > logs/edge.log 2>&1 < /dev/null &)
  echo "[edge]    starting (video: $VIDEO) -> window + http://localhost:5050"
fi

sleep 5
echo ""
echo "Demo URLs:"
echo "  Fleet Command dashboard : http://localhost:5173"
echo "  Backend API docs        : http://localhost:8000/docs"
echo "  Edge local feed         : http://localhost:5050"
echo ""
echo "Stop with: ./stop_demo.sh"
