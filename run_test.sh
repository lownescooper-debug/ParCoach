#!/bin/bash
cd /home/team/shared/backend
pkill -9 -f "tsx" 2>/dev/null
sleep 2
nohup npx tsx src/server.ts > /tmp/backend_f.log 2>&1 &
sleep 15
# Register a new user
curl -s -X POST http://localhost:3001/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"fresh@golf.com","password":"test123!","name":"Fresh","handicap":12}'
echo ""
# Try to login with that user
curl -s -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"fresh@golf.com","password":"test123!"}'
echo ""