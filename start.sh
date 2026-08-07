#!/bin/bash
set -e
echo "=== Starting Par Coach Backend ==="
cd /home/team/shared/backend
pkill -f "tsx src/server" 2>/dev/null || true
sleep 1
nohup npx tsx src/server.ts &
BPID=$!
echo "Backend PID: $BPID"
sleep 12
echo "=== Health Check ==="
curl -s http://localhost:3001/api/health
echo ""
echo "=== Login Test ==="
curl -s -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@golfer.com","password":"demo123!"}'
echo ""
echo "=== Done ==="