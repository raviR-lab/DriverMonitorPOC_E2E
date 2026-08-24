#!/bin/bash
# Stop the full DMS demo: edge pipeline, fleet backend, and dashboard.
cd "$(dirname "$0")"

pkill -f run_demo_loop.sh 2>/dev/null
pkill -f "main.py --video" 2>/dev/null
pkill -f "uvicorn app.main" 2>/dev/null
pkill -f "vite" 2>/dev/null

sleep 1
for port in 5050 5060 8000 5173; do
  if lsof -nP -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1; then
    echo "port $port still in use"
  else
    echo "port $port free"
  fi
done
echo "demo stopped."
