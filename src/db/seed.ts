// Par Coach Backend — Seed Data
// Populates the video library, course management tips, and coaching content

import { v4 as uuid } from 'uuid';
import { query, queryAll, tableExists } from '../lib/teamDb.js';

const COURSE_TIPS = [
  {
    title: 'The 80% Rule',
    content: 'Never hit a shot you can only execute 80% of the time in practice. If your 3-wood works 6/10 times, club down to a club you can hit 8/10. The smart play is the one that keeps you in play.',
    summary: "Don't attempt shots you miss 20%+ of the time. Choose higher-percentage plays.",
    category: 'course_strategy', difficulty: 'all',
  },
  {
    title: 'Center of the Green is Your Friend',
    content: "On par 3s, always aim for the center of the green unless you're 130 yards or closer. The center is never a bad miss. Tour pros hit the center of the green 80% of the time — amateurs should aim there more often.",
    summary: 'Aim for center green on par 3s over 130 yards.',
    category: 'course_strategy', difficulty: 'beginner',
  },
  {
    title: 'Pre-Shot Routine: The 5-Step Process',
    content: "Step 1: Stand behind the ball, pick a target. Step 2: Visualize the shot shape and trajectory. Step 3: Walk in from behind, align clubface first. Step 4: Set your stance and take one practice grip. Step 5: Waggle, look at target, look at ball, swing. Same order. Every shot. This builds trust and blocks pressure.",
    summary: 'Develop a 5-step pre-shot routine you use before every shot.',
    category: 'pre_shot_routine', difficulty: 'all',
  },
  {
    title: 'The 3-Breath Reset',
    content: 'After a bad shot, take 3 deep belly breaths before touching your next club. Inhale for 4 seconds, hold for 2, exhale for 4. This resets your nervous system, lowers cortisol, and prevents the "bad shot spiral" where one bad hole becomes three.',
    summary: '3 deep breaths after a bad shot prevents compounding errors.',
    category: 'emotional_regulation', difficulty: 'all',
  },
  {
    title: 'Know Your Stock Yardage',
    content: 'Every amateur should know their 8-iron yardage at 80% swing. This is your "stock" shot. From there, you can build your game: 9-iron is 10 yards shorter, 7-iron is 10 yards longer. When in doubt, club up and swing easy.',
    summary: 'Find your stock 8-iron yardage and build your game around it.',
    category: 'club_selection', difficulty: 'beginner',
  },
  {
    title: 'Par 5 Strategy for Mid-Handicaps',
    content: "Most 12-20 handicaps should play par 5s as 3-shot holes: Driver → layup to 100 yards → wedge. Eliminate the hero 3-wood from 250 yards. A par 5 play bogey, you're happy. A double bogey trying to reach in two, you're not.",
    summary: 'Play par 5s as 3-shot holes. Lay up to a comfortable distance.',
    category: 'risk_reward', difficulty: 'intermediate',
  },
  {
    title: 'Putting: Eliminate 3-Putts First',
    content: 'From 30+ feet, your goal is NOT to make it. Your goal is to leave it inside a 3-foot circle around the hole. Speed control is 3x more important than line at these distances. Practice lag putting until you can consistently two-putt from anywhere.',
    summary: 'From 30ft+, focus on leaving it inside 3ft. Eliminate 3-putts.',
    category: 'course_strategy', difficulty: 'all',
  },
  {
    title: 'The 6-Inch Game',
    content: 'Golf is played on the 6 inches between your ears. Visualize every shot before you hit it: see the trajectory, the shape, the landing spot, and the roll-out. Players who visualize have 30% better proximity to the hole on approach shots.',
    summary: 'Visualize every shot before hitting it. See the full flight.',
    category: 'pre_shot_routine', difficulty: 'all',
  },
  {
    title: 'When in Trouble, Take Your Medicine',
    content: 'When your ball is in trouble (trees, deep rough, fescue), the smart play is to chip out sideways. Take your medicine. Bogey is better than double or worse. The tour player takes an unplayable lie penalty rather than trying a hero shot.',
    summary: 'In trouble, chip back to the fairway. Bogey beats double.',
    category: 'risk_reward', difficulty: 'all',
  },
  {
    title: 'Wind Management: Club Up, Swing Easy',
    content: 'Into the wind: club up 1-2 clubs and swing at 80%. The wind kills backspin, so the ball will fly lower and roll more. Downwind: club down 1 club. Into a crosswind: aim at the edge of the green and let the wind bring it back.',
    summary: 'Into wind, club up and swing easy. Downwind, club down.',
    category: 'club_selection', difficulty: 'intermediate',
  },
  {
    title: "Stay Present — Don't Add Up Your Score",
    content: "Never add up your score mid-round. The only shot that matters is the next one. Write down your number, forget it, move on. Anxiety about a score causes tension in the swing. Trust your practice and let the score be the result.",
    summary: "Don't add up your score until after the round. Focus on the next shot.",
    category: 'emotional_regulation', difficulty: 'all',
  },
  {
    title: 'The "Process Goal" Mindset',
    content: 'Instead of setting outcome goals ("break 80"), set process goals ("hit 12 greens" or "commit to my pre-shot routine every time"). Process goals are within your control. Outcome goals depend on conditions, luck, and competition. Focus on what you can control.',
    summary: 'Set process goals (things you control) not outcome goals.',
    category: 'practice_strategy', difficulty: 'all',
  },
  {
    title: 'Greenside Bunker: Open Face, Open Stance, Swing Along Feet',
    content: 'From greenside bunker: open the clubface, open your stance (aim feet left of target), and swing along your foot line. Hit 2" behind the ball. The sand explodes the ball out. Do NOT try to lift or scoop — trust the clubface loft.',
    summary: 'Open stance and face, swing along feet line, hit 2" behind ball.',
    category: 'course_strategy', difficulty: 'beginner',
  },
  {
    title: 'Reading Greens: Look from Both Sides',
    content: "Read putts from behind the ball AND from behind the hole. The hole-side view often reveals break you can't see from behind the ball. Walk around the hole and look at the putt from the low side — this gives you the best read on slope.",
    summary: 'Read putts from both behind the ball and behind the hole.',
    category: 'pre_shot_routine', difficulty: 'intermediate',
  },
  {
    title: 'Warm Up With Wedges, Not Driver',
    content: "Start your warmup with wedges at 50% effort. Work up through mid-irons to fairway woods, and finish with driver at 80%. Hit 5-10 putts before you play. A good warmup isn't about fixing your swing — it's about establishing tempo and feel.",
    summary: 'Start warmup with wedges at 50%, finish with driver at 80%.',
    category: 'practice_strategy', difficulty: 'all',
  },
];

export async function seedData(): Promise<void> {
  console.log('Seeding course management tips...');

  // Ensure the tips table exists (migrations should have created it, but be safe)
  query(`CREATE TABLE IF NOT EXISTS course_management_tips (
    id              TEXT PRIMARY KEY,
    title           TEXT NOT NULL,
    content         TEXT NOT NULL,
    summary         TEXT,
    category        TEXT NOT NULL CHECK(category IN (
      'course_strategy', 'club_selection', 'risk_reward',
      'pre_shot_routine', 'emotional_regulation',
      'course_etiquette', 'practice_strategy'
    )),
    difficulty      TEXT CHECK(difficulty IN ('beginner', 'intermediate', 'advanced', 'all')),
    tags            TEXT,
    sort_order      INTEGER DEFAULT 0,
    created_at      TEXT NOT NULL DEFAULT (datetime('now'))
  );`);

  // Check if tips already seeded
  try {
    const existingTips = queryAll<{ id: string }>(
      'SELECT id FROM course_management_tips LIMIT 1'
    );
    if (existingTips.length > 0) {
      console.log('  Tips already seeded. Skipping.');
      console.log('Seeding complete.');
      return;
    }
  } catch (err) {
    // If query fails (table truly missing despite CREATE above), log and continue
    console.log('  Could not check existing tips — will attempt seeding.');
  }

  let seeded = 0;
  for (const tip of COURSE_TIPS) {
    try {
      const id = uuid();
      query(
        `INSERT INTO course_management_tips (id, title, content, summary, category, difficulty, tags, sort_order)
         VALUES ('${id}', '${tip.title.replace(/'/g, "''")}', '${tip.content.replace(/'/g, "''")}',
           '${tip.summary.replace(/'/g, "''")}', '${tip.category}', '${tip.difficulty}', NULL, ${COURSE_TIPS.indexOf(tip)})`
      );
      seeded++;
    } catch (err) {
      console.error(`  Failed to seed tip "${tip.title}":`, err);
    }
  }

  if (seeded > 0) {
    console.log(`  Seeded ${seeded} course management tips.`);
  } else if (seeded === 0) {
    console.log('  No new tips seeded (all may already exist).');
  }

  console.log('Seeding complete.');
}
