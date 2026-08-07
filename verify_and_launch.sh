#!/bin/bash
set -e

echo "=== Launching Par Coach Backend Server ==="

# Kill any existing server on port 3001
sudo sh -c 'lsof -t -iTCP:3001 -sTCP:LISTEN | xargs -r kill' 2>/dev/null || true
sleep 1

# Start server in background
cd /home/team/shared/backend
sudo TMPDIR=/tmp nohup npx tsx src/server.ts > /tmp/srv.log 2>&1 &
SERVER_PID=$!
echo "Server PID: $SERVER_PID"

# Wait for startup
echo "Waiting for server to start..."
for i in $(seq 1 15); do
  sleep 1
  if curl -s http://localhost:3001/api/health > /dev/null 2>&1; then
    echo "Server is up! (after ${i}s)"
    break
  fi
  if [ $i -eq 15 ]; then
    echo "Server failed to start. Log:"
    cat /tmp/srv.log
    exit 1
  fi
done

echo ""
echo "=== Health Check ==="
curl -s http://localhost:3001/api/health | python3 -m json.tool

echo ""
echo "=== Register Test User ==="
TEST_EMAIL="verify-$(date +%s)@parcoach.test"
REGISTER=$(curl -s -X POST http://localhost:3001/api/auth/register \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$TEST_EMAIL\",\"password\":\"testpass123\",\"name\":\"Verify Tester\",\"handicap\":14.5}")
echo "$REGISTER" | python3 -m json.tool
TOKEN=$(echo "$REGISTER" | python3 -c "import sys,json; print(json.load(sys.stdin)['accessToken'])")
echo "Token: ${TOKEN:0:20}..."

echo ""
echo "=== Submit Assessment ==="
ASSESSMENT=$(curl -s -X POST http://localhost:3001/api/assessments \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"handicap":14.5,"driver_accuracy":6,"iron_contact":5,"chipping_prof":4,"putting_prof":5,"course_mgmt":3,"mental_game":4,"strengths":["driving distance"],"weaknesses":["short game","course management"],"goals":["break 85","improve putting"],"days_available":["mon","tue","wed","thu","fri","sat","sun"],"practice_minutes":60}')
echo "$ASSESSMENT" | python3 -m json.tool

echo ""
echo "=== Generate AI Plan ==="
PLAN_RESP=$(curl -s -X POST http://localhost:3001/api/plans/generate \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json")
PLAN_ID=$(echo "$PLAN_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin).get('id','N/A'))")
echo "Plan ID: $PLAN_ID"
echo "Days: $(echo "$PLAN_RESP" | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d.get('days',[])))" )"
echo "Coach notes: $(echo "$PLAN_RESP" | python3 -c "import sys,json; d=json.load(sys.stdin); print((d.get('coach_notes','') or '')[:100])")..."
echo ""
echo "=== Short Game Day (Day 3) ==="
echo "$PLAN_RESP" | python3 -c "
import sys,json
d=json.load(sys.stdin)
sg = [day for day in d.get('days',[]) if day.get('day_number')==3]
if sg:
    print(f\"Title: {sg[0]['title']}\")
    print(f\"Focus: {sg[0]['focus_area']}\")
    for dr in sg[0].get('drills',[]):
        print(f\"  Drill: {dr['name']} ({dr['duration_min']}min)\")
else:
    print('No short game day found')
"

echo ""
echo "=== AI Chat ==="
CHAT_RESP=$(curl -s -X POST http://localhost:3001/api/ai/chat \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"message":"I keep slicing my driver, what should I do?"}')
echo "$CHAT_RESP" | python3 -c "import sys,json; d=json.load(sys.stdin); print('Response:', (d.get('message',{}).get('content','') or '')[:200])"

echo ""
echo "=== Daily Tip ==="
TIP_RESP=$(curl -s http://localhost:3001/api/tips/daily \
  -H "Authorization: Bearer $TOKEN")
echo "$TIP_RESP" | python3 -c "import sys,json; d=json.load(sys.stdin); print(f\"Tip: {d.get('title','N/A')}\")"

echo ""
echo "=== Create Goal ==="
GOAL_RESP=$(curl -s -X POST http://localhost:3001/api/goals \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Break 85","category":"scoring","target_value":85,"start_value":95,"unit":"score"}')
echo "$GOAL_RESP" | python3 -c "import sys,json; d=json.load(sys.stdin); print(f\"Goal: {d.get('title','N/A')} -> {d.get('target_value','N/A')}\")"

echo ""
echo "=== Video Library Categories ==="
LIB_RESP=$(curl -s http://localhost:3001/api/library/categories \
  -H "Authorization: Bearer $TOKEN")
echo "$LIB_RESP" | python3 -c "
import sys,json; cats=json.load(sys.stdin)
print(f'Categories: {len(cats)}')
for c in cats[:5]:
    print(f\"  {c.get('icon','')} {c.get('label','')}: {c.get('count',0)}\")
"

echo ""
echo "=== Stats ==="
STATS_RESP=$(curl -s http://localhost:3001/api/stats/current \
  -H "Authorization: Bearer $TOKEN")
echo "$STATS_RESP" | python3 -c "import sys,json; d=json.load(sys.stdin); print(f\"Sessions: {d.get('sessions_completed',0)}\")"

echo ""
echo "=== Current Plan ==="
CURR_PLAN=$(curl -s http://localhost:3001/api/plans/current \
  -H "Authorization: Bearer $TOKEN")
echo "$CURR_PLAN" | python3 -c "import sys,json; d=json.load(sys.stdin); print(f\"Status: {d.get('status','N/A')}, Week: {d.get('week_start_date','N/A')}\")"

echo ""
echo "=== ALL VERIFICATIONS COMPLETE ==="
echo "Server running at http://localhost:3001"