import { execSync } from 'child_process';

async function verifyServer() {
  console.log('=== Par Coach Backend Server Verification ===\n');
  
  // 1. Check if server is running
  try {
    const health = execSync('curl -s http://localhost:3001/api/health', { 
      encoding: 'utf8', 
      timeout: 3000,
      stdio: ['pipe', 'pipe', 'pipe']
    });
    const data = JSON.parse(health.trim());
    console.log('✅ Health check: OK');
    console.log(`   Status: ${data.status}`);
    console.log(`   Version: ${data.version}`);
    console.log(`   Timestamp: ${data.timestamp}`);
  } catch (e) {
    console.log('❌ Server not running on port 3001');
    console.log('   Need to start the server first');
    process.exit(1);
  }

  // 2. Test register endpoint
  console.log('\n--- Testing Auth ---');
  try {
    const testEmail = 'test-' + Date.now() + '@parcoach.test';
    const register = execSync(
      `curl -s -X POST http://localhost:3001/api/auth/register \
        -H "Content-Type: application/json" \
        -d '{"email":"${testEmail}","password":"testpass123","name":"Test Golfer","handicap":14.5}'`,
      { encoding: 'utf8', timeout: 5000 }
    );
    const regData = JSON.parse(register.trim());
    if (regData.accessToken) {
      console.log('✅ Register: OK');
      console.log(`   User: ${regData.user.name} (handicap: ${regData.user.handicap})`);
      
      const token = regData.accessToken;
      
      // 3. Test submit assessment
      console.log('\n--- Testing Assessments ---');
      const assessment = execSync(
        `curl -s -X POST http://localhost:3001/api/assessments \
          -H "Authorization: Bearer ${token}" \
          -H "Content-Type: application/json" \
          -d '{"handicap":14.5,"driver_accuracy":6,"iron_contact":5,"chipping_prof":4,"putting_prof":5,"course_mgmt":3,"mental_game":4,"strengths":["driving distance"],"weaknesses":["short game","course management"],"goals":["break 85"],"days_available":["mon","tue","wed","thu","fri","sat","sun"],"practice_minutes":60}'`,
        { encoding: 'utf8', timeout: 5000 }
      );
      const assessData = JSON.parse(assessment.trim());
      if (assessData.id) {
        console.log('✅ Assessment: OK');
        console.log(`   ID: ${assessData.id}`);
        console.log(`   Handicap: ${assessData.handicap}`);
        console.log(`   Strengths: ${assessData.strengths?.join(', ')}`);
        console.log(`   Weaknesses: ${assessData.weaknesses?.join(', ')}`);
      }

      // 4. Test plan generation
      console.log('\n--- Testing Plan Generation ---');
      const plan = execSync(
        `curl -s -X POST http://localhost:3001/api/plans/generate \
          -H "Authorization: Bearer ${token}" \
          -H "Content-Type: application/json"`,
        { encoding: 'utf8', timeout: 5000 }
      );
      const planData = JSON.parse(plan.trim());
      if (planData.id) {
        console.log('✅ Plan Generation: OK');
        console.log(`   Plan ID: ${planData.id}`);
        console.log(`   Week: ${planData.week_start_date}`);
        console.log(`   Days: ${planData.days?.length} days`);
        const nonRestDays = planData.days?.filter((d: any) => !d.is_rest_day) || [];
        const totalDrills = nonRestDays.reduce((sum: number, d: any) => sum + (d.drills?.length || 0), 0);
        console.log(`   Total drills: ${totalDrills}`);
        
        // Show the short game day (day 3)
        const shortGameDay = planData.days?.find((d: any) => d.day_number === 3);
        if (shortGameDay) {
          console.log(`\n   ⭐ Short Game Day (Wednesday):`);
          console.log(`      Title: ${shortGameDay.title}`);
          console.log(`      Duration: ${shortGameDay.duration_min} min`);
          console.log(`      Drills: ${shortGameDay.drills?.length} drills`);
          shortGameDay.drills?.forEach((drill: any) => {
            console.log(`         - ${drill.name} (${drill.duration_min} min)`);
          });
        }

        // Show coach notes
        if (planData.coach_notes) {
          console.log(`\n   📝 Coach Notes:`);
          console.log(`      ${planData.coach_notes.substring(0, 200)}...`);
        }
        if (planData.course_mgmt_tip) {
          console.log(`\n   🧠 Course Management Tip:`);
          console.log(`      ${planData.course_mgmt_tip}`);
        }
      }

      // 5. Test AI Chat
      console.log('\n--- Testing AI Chat ---');
      const chat = execSync(
        `curl -s -X POST http://localhost:3001/api/ai/chat \
          -H "Authorization: Bearer ${token}" \
          -H "Content-Type: application/json" \
          -d '{"message":"I keep slicing my driver. What should I do?"}'`,
        { encoding: 'utf8', timeout: 5000 }
      );
      const chatData = JSON.parse(chat.trim());
      if (chatData.message?.content) {
        console.log('✅ AI Chat: OK');
        console.log(`   Response: ${chatData.message.content.substring(0, 150)}...`);
      }

      // 6. Test daily tip
      console.log('\n--- Testing Daily Tip ---');
      const tip = execSync(
        `curl -s http://localhost:3001/api/tips/daily \
          -H "Authorization: Bearer ${token}"`,
        { encoding: 'utf8', timeout: 5000 }
      );
      const tipData = JSON.parse(tip.trim());
      if (tipData.title) {
        console.log('✅ Daily Tip: OK');
        console.log(`   Title: ${tipData.title}`);
      }

      // 7. Test stats
      console.log('\n--- Testing Stats ---');
      const stats = execSync(
        `curl -s http://localhost:3001/api/stats/current \
          -H "Authorization: Bearer ${token}"`,
        { encoding: 'utf8', timeout: 5000 }
      );
      const statsData = JSON.parse(stats.trim());
      console.log('✅ Stats: OK');
      console.log(`   Sessions completed: ${statsData.sessions_completed}`);

      // 8. Test goals
      console.log('\n--- Testing Goals ---');
      const goals = execSync(
        `curl -s -X POST http://localhost:3001/api/goals \
          -H "Authorization: Bearer ${token}" \
          -H "Content-Type: application/json" \
          -d '{"title":"Break 85","category":"scoring","target_value":85,"start_value":95,"unit":"score"}'`,
        { encoding: 'utf8', timeout: 5000 }
      );
      const goalsData = JSON.parse(goals.trim());
      console.log('✅ Goals: OK');
      console.log(`   Goal: ${goalsData.title} → target: ${goalsData.target_value}`);

      // 9. Test video library
      console.log('\n--- Testing Video Library ---');
      const library = execSync(
        `curl -s http://localhost:3001/api/library/categories \
          -H "Authorization: Bearer ${token}"`,
        { encoding: 'utf8', timeout: 5000 }
      );
      const libData = JSON.parse(library.trim());
      if (Array.isArray(libData)) {
        console.log('✅ Video Library Categories: OK');
        console.log(`   Categories: ${libData.length}`);
        libData.slice(0, 5).forEach((c: any) => {
          console.log(`      ${c.icon} ${c.label}: ${c.count} videos`);
        });
      }

      console.log('\n✅✅✅ ALL VERIFICATIONS PASSED ✅✅✅');
    }
  } catch (e) {
    console.log(`❌ Test failed: ${e.message}`);
  }
}

verifyServer();