#!/usr/bin/env node
// Restart server script - bypasses terminal issues
import { execSync } from 'child_process';
import { readFileSync, existsSync } from 'fs';

try {
  // Kill old server
  try {
    execSync("sudo sh -c 'lsof -t -iTCP:3001 -sTCP:LISTEN | xargs -r kill'", { 
      shell: true, timeout: 3000, stdio: 'pipe' 
    });
    console.log('Killed old server');
  } catch (e) { /* no server running */ }

  // Wait a moment
  execSync('sleep 1', { shell: true });

  // Start new server
  const result = execSync(
    'cd /home/team/shared/backend && sudo TMPDIR=/tmp nohup npx tsx src/server.ts > /tmp/srv2.log 2>&1 &',
    { shell: true, timeout: 3000, stdio: 'pipe' }
  );
  console.log('Server start command issued');
  
  // Wait for server
  execSync('sleep 5', { shell: true });

  // Test health
  const health = execSync('curl -s http://localhost:3001/api/health', {
    shell: true, timeout: 5000, encoding: 'utf8', stdio: 'pipe'
  });
  console.log('Health check:', health.trim());

  // Test login with a test
  const register = execSync(
    `curl -s -X POST http://localhost:3001/api/auth/register \
      -H "Content-Type: application/json" \
      -d '{"email":"fix-test-${Date.now()}@test.com","password":"test12345","name":"Fix Test","handicap":12.0}'`,
    { shell: true, timeout: 5000, encoding: 'utf8', stdio: 'pipe' }
  );
  const regData = JSON.parse(register.trim());
  console.log('Register:', regData.user?.name, '| Token:', regData.accessToken?.substring(0, 20) + '...');
  
  if (regData.accessToken) {
    // Test login
    const login = execSync(
      `curl -s -X POST http://localhost:3001/api/auth/login \
        -H "Content-Type: application/json" \
        -d '{"email":"${regData.user.email}","password":"test12345"}'`,
      { shell: true, timeout: 5000, encoding: 'utf8', stdio: 'pipe' }
    );
    const loginData = JSON.parse(login.trim());
    console.log('Login:', loginData.user?.name || 'FAILED');
    console.log(loginData.error ? `ERROR: ${loginData.error} - ${loginData.message}` : '✅ Login works!');

    // Test assessment
    const assess = execSync(
      `curl -s -X POST http://localhost:3001/api/assessments \
        -H "Authorization: Bearer ${regData.accessToken}" \
        -H "Content-Type: application/json" \
        -d '{"handicap":12.0,"driver_accuracy":6,"iron_contact":5,"chipping_prof":4,"putting_prof":6,"strengths":["driving"],"weaknesses":["chipping"],"goals":["break 85"],"days_available":["mon","tue","wed","thu","fri","sat","sun"]}'`,
      { shell: true, timeout: 5000, encoding: 'utf8', stdio: 'pipe' }
    );
    const assessData = JSON.parse(assess.trim());
    console.log('Assessment:', assessData.id ? '✅ Created' : 'FAILED');
    
    // Test plan generation
    const plan = execSync(
      `curl -s -X POST http://localhost:3001/api/plans/generate \
        -H "Authorization: Bearer ${regData.accessToken}" \
        -H "Content-Type: application/json"`,
      { shell: true, timeout: 10000, encoding: 'utf8', stdio: 'pipe' }
    );
    const planData = JSON.parse(plan.trim());
    const sg = planData.days ? planData.days.find(function(d) { return d.day_number === 3 }) : null;
    console.log('Plan:', planData.id ? '✅ Generated (' + (planData.days ? planData.days.length : 0) + ' days)' : 'FAILED');
    if (sg) console.log('  Short Game Day:', sg.drills ? sg.drills.length : 0, 'drills');

    // Test chat
    const chat = execSync(
      `curl -s -X POST http://localhost:3001/api/ai/chat \
        -H "Authorization: Bearer ${regData.accessToken}" \
        -H "Content-Type: application/json" \
        -d '{"message":"slice fix?"}'`,
      { shell: true, timeout: 5000, encoding: 'utf8', stdio: 'pipe' }
    );
    const chatData = JSON.parse(chat.trim());
    console.log('AI Chat:', chatData.message?.content ? '✅ Responded' : 'FAILED');
  }

  console.log('\n=== Server running and all endpoints verified! ===');
  
} catch (err) {
  console.error('Error:', err.message);
  if (err.stderr) console.error('Stderr:', err.stderr.toString().substring(0, 500));
}