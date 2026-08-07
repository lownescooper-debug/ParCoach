// Par Coach Backend — Fallback (Deterministic) Plan Generator
// Produces realistic weekly plans based on handicap and days available
// Designed to be replaced with LLM-based generation when API key is available

import { v4 as uuid } from 'uuid';
import type { AIPlanGenerator, WeeklyPlanTemplate, DrillTemplate, PlanDayTemplate } from './types.js';

// Drill libraries keyed by category and difficulty
const DRILL_LIBRARY: Record<string, DrillTemplate[]> = {
  driving: [
    { name: 'Alignment Stick Drill', description: 'Place alignment sticks on target line. Hit 10 drives focusing on starting ball on the stick line.', category: 'driving', duration_min: 10, reps: 10, metric_type: 'count', metric_target: 7 },
    { name: 'Tee Height Experiment', description: 'Hit 5 drives at 3 different tee heights. Note which produces the best launch.', category: 'driving', duration_min: 12, reps: 15, metric_type: 'count', metric_target: 10 },
    { name: 'Fairway Finder', description: 'Aim for a 40-yard wide fairway. Hit 10 drives. Count how many find the fairway.', category: 'driving', duration_min: 10, reps: 10, metric_type: 'percentage', metric_target: 70 },
    { name: 'Fade & Draw Drill', description: 'Alternate hitting a controlled fade and draw. 5 of each.', category: 'driving', duration_min: 12, reps: 10, metric_type: 'count', metric_target: 6 },
    { name: 'Tempo Drill with Metronome', description: 'Set a 3:1 tempo. Backswing on 3 beats, downswing on 1. Hit 10 drives.', category: 'driving', duration_min: 10, reps: 10, metric_type: 'count', metric_target: 8 },
  ],
  long_irons: [
    { name: '3-Iron Stinger Drill', description: 'Hit 10 low-trajectory stingers with long irons. Keep them under wind.', category: 'long_irons', duration_min: 10, reps: 10, metric_type: 'count', metric_target: 6 },
    { name: 'Long Iron Target Practice', description: 'Place targets at 180 and 200 yards. Hit 10 balls to each target.', category: 'long_irons', duration_min: 12, reps: 10, metric_type: 'percentage', metric_target: 50 },
    { name: 'Divot Pattern Check', description: 'Hit 10 long irons. Check divots — they should be after the ball, shallow, and pointing at target.', category: 'long_irons', duration_min: 8, reps: 10, metric_type: 'count', metric_target: 7 },
  ],
  short_irons: [
    { name: '9-Iron Accuracy Drill', description: 'Set 3 targets at 110, 120, 130 yards. Hit 5 balls to each and record proximity.', category: 'short_irons', duration_min: 12, reps: 15, metric_type: 'distance', metric_target: 20 },
    { name: '8-Iron Distance Control', description: 'Hit 10 balls with 8-iron. Attempt to land all within a 5-yard radius circle.', category: 'short_irons', duration_min: 10, reps: 10, metric_type: 'percentage', metric_target: 60 },
    { name: 'Punch Shot Practice', description: 'Hit 10 low punch shots with 7-iron. Keep flight under tree branch height.', category: 'short_irons', duration_min: 8, reps: 10, metric_type: 'count', metric_target: 7 },
  ],
  chipping: [
    { name: 'Ladder Drill', description: 'Chip to 3 progressively longer targets: 10ft, 20ft, 30ft. 5 chips to each.', category: 'chipping', duration_min: 12, reps: 15, metric_type: 'percentage', metric_target: 60 },
    { name: 'One-Handed Chip Drill', description: 'Chip 10 balls using only your trailing hand. Improves feel and soft hands.', category: 'chipping', duration_min: 8, reps: 10, metric_type: 'count', metric_target: 5 },
    { name: 'Different Lie Chipping', description: 'Chip from 5 different lies: tight, first cut, rough, fluffy, bare. 3 chips each.', category: 'chipping', duration_min: 12, reps: 15, metric_type: 'count', metric_target: 10 },
    { name: 'Landing Spot Drill', description: 'Place 3 landing spots at 5ft, 10ft, 15ft onto green. Chip to each landing spot. 5 reps.', category: 'chipping', duration_min: 10, reps: 15, metric_type: 'percentage', metric_target: 50 },
    { name: 'Up & Down Challenge', description: 'Place ball in 6 challenging spots around green. Try to get up and down from each.', category: 'chipping', duration_min: 15, reps: 6, metric_type: 'percentage', metric_target: 50 },
  ],
  pitching: [
    { name: 'Distance Ladder (Pitch)', description: 'Pitch to distances: 30, 40, 50, 60 yards. 4 balls to each using same club with different swing lengths.', category: 'pitching', duration_min: 12, reps: 16, metric_type: 'distance', metric_target: 15 },
    { name: 'Clock Face Drill', description: 'Using one club, hit pitches at 9:00, 10:00, 11:00 swing positions. 3 at each.', category: 'pitching', duration_min: 10, reps: 9, metric_type: 'count', metric_target: 6 },
    { name: 'Pitch Shot Trajectory Control', description: 'Hit 10 pitches — 5 high trajectory, 5 low runner shots. Note which is more consistent.', category: 'pitching', duration_min: 10, reps: 10, metric_type: 'count', metric_target: 7 },
  ],
  putting_lag: [
    { name: 'Lag Putting — 30-40ft', description: 'Place 5 balls at 30ft. Goal is to leave all within 3ft of the hole. No 3-putts.', category: 'putting_lag', duration_min: 10, reps: 5, metric_type: 'percentage', metric_target: 80 },
    { name: 'Distance Control Drill', description: 'Putts from 20, 30, 40, 50ft. 3 from each. Track longest and shortest leave distance.', category: 'putting_lag', duration_min: 12, reps: 12, metric_type: 'distance', metric_target: 36 },
    { name: 'The Gate Drill', description: 'Create a gate 2ft wide with tees at 20ft. Putt through the gate. 10 attempts.', category: 'putting_lag', duration_min: 8, reps: 10, metric_type: 'percentage', metric_target: 60 },
  ],
  putting_short: [
    { name: '3-ft Circle Drill', description: 'Place 6 balls in a circle 3ft from the hole. Make all 6 in a row before leaving.', category: 'putting_short', duration_min: 10, reps: 6, metric_type: 'percentage', metric_target: 100 },
    { name: '5-ft Pressure Drill', description: '10 putts from 5ft. Must make 8/10 before moving on. If you miss, start over.', category: 'putting_short', duration_min: 12, reps: 10, metric_type: 'percentage', metric_target: 80 },
    { name: 'Clock Putting Drill', description: 'Place 6 balls around the hole at 4ft: 12, 2, 4, 6, 8, 10 o\'clock. Make all 6.', category: 'putting_short', duration_min: 8, reps: 6, metric_type: 'percentage', metric_target: 83 },
    { name: 'One-Handed Putting', description: 'Putt 10 balls from 4ft using only your dominant hand. Improves feel and square strike.', category: 'putting_short', duration_min: 6, reps: 10, metric_type: 'percentage', metric_target: 70 },
  ],
  putting_drill: [
    { name: 'Zigzag Putting Drill', description: 'Place 5 tees at increasing distances. Putt to first, then next, etc. Start over if you miss.', category: 'putting_drill', duration_min: 12, reps: 1, metric_type: 'count', metric_target: 5 },
    { name: 'Green Reading Practice', description: 'Read 6 putts from different distances. Predict break, then putt. Score your read accuracy.', category: 'putting_drill', duration_min: 10, reps: 6, metric_type: 'percentage', metric_target: 50 },
    { name: 'Routine Repetition', description: 'Execute full pre-shot routine for 10 putts from 6ft. Focus on process, not result.', category: 'putting_drill', duration_min: 8, reps: 10, metric_type: 'count', metric_target: 10 },
  ],
  course_mgmt: [
    { name: 'Course Strategy Scenario', description: 'Study a hole on your home course. Write down: club off tee, aiming point, bailout, and approach strategy. Repeat for 3 holes.', category: 'course_mgmt', duration_min: 10, reps: 3, metric_type: null, metric_target: null },
    { name: 'Risk/Reward Analysis', description: 'On a par 5, map out: aggressive line, conservative line, and smart layup. Decide which suits your handicap.', category: 'course_mgmt', duration_min: 8, reps: 1, metric_type: null, metric_target: null },
    { name: 'Pre-Shot Routine Practice', description: 'Execute your full pre-shot routine for 10 imaginary shots. Same routine, every shot.', category: 'course_mgmt', duration_min: 8, reps: 10, metric_type: null, metric_target: null },
  ],
  bunker: [
    { name: 'Basic Bunker Drill', description: 'Hit 10 bunker shots focusing on entering the sand 2" behind the ball.', category: 'bunker', duration_min: 10, reps: 10, metric_type: 'count', metric_target: 6 },
    { name: 'Bunker Distance Control', description: 'From bunker, hit to 3 distances: short pin, middle, long. 3 attempts at each.', category: 'bunker', duration_min: 10, reps: 9, metric_type: 'distance', metric_target: 15 },
  ],
  warmup: [
    { name: 'Dynamic Warmup', description: 'Arm circles, torso twists, leg swings, glute bridges. 5 minutes.', category: 'warmup', duration_min: 5, reps: null, metric_type: null, metric_target: null },
    { name: 'Stretching Routine', description: 'Hamstring, hip flexor, shoulder, and back stretches. Hold each 30s.', category: 'flexibility', duration_min: 5, reps: null, metric_type: null, metric_target: null },
  ],
};

// Course management tips for embedding in plans
const COURSE_MGMT_TIPS = [
  'The 80% Rule: Never hit a shot you can only execute 80% of the time in practice. If your 3-wood works 6/10 times, club down to a club you can hit 8/10.',
  'Course Management: Always aim for the center of the green on par 3s unless you\'re 130 yards or closer. The center is never a bad miss.',
  'Pre-Shot Routine: Develop a 30-second routine. Same order. Every shot. This trains your brain to trust the process, not the outcome.',
  'The 3-Breath Reset: After a bad shot, take 3 deep breaths before your next swing. This resets your nervous system and prevents compounding errors.',
  'Know Your Stock Yardage: Every amateur should know their 8-iron yardage with 80% swing. Build everything else off that.',
  'Par 5 Strategy: Most 15-handicaps should play par 5s as 3-shot holes. Driver → layup to 100yds → wedge. Eliminate hero shots.',
  'Putting: Lag putts to a 3-foot circle, not the hole. Your goal from 30ft+ is to eliminate 3-putts, not to make it.',
  'The 6-Inch Game: Golf is played on the 6 inches between your ears. Visualize every shot before you hit it. See the shape, trajectory, and landing.',
  'Recovery Shots: When in trouble, take your medicine. Chip out sideways. Bogey is better than double or worse.',
  'Green Reading: Read putts from behind the ball AND behind the hole. The hole-side view often reveals break you miss from behind.',
  'Stay Present: Don\'t add up your score mid-round. The only shot that matters is the next one.',
  'Wind Management: Into wind, club up and swing easy. Downwind, club down and swing normal. Never try to crush one into the wind.',
];

const MENTAL_GAME_TIPS = [
  'The 3-Breath Rule: After every bad shot, take 3 deep belly breaths before touching your next club.',
  'Process Over Outcome: Judge your round by how well you executed your routine, not just your score.',
  'One Thought Only: Pick a single swing thought for the round and stick with it. No swing changes mid-round.',
  'Acceptance: You will hit bad shots. Tour pros hit 12+ bad shots a round. Accept and move on.',
  'Stay in the Moment: Don\'t think about the last hole or the next one. Be present on this shot.',
  'Self-Talk Audit: Notice negative self-talk. Replace "don\'t slice it" with "swing to left-center."',
  'The Box Breathing: Inhale 4s, hold 4s, exhale 4s, hold 4s. Do this between shots to regulate nerves.',
];

// Map handicap to difficulty level
function getDifficultyLevel(handicap: number): string {
  if (handicap >= 17) return 'beginner';
  if (handicap >= 12) return 'intermediate';
  return 'advanced';
}

// Select drills for a category based on handicap
function pickDrills(category: string, count: number, handicap: number): DrillTemplate[] {
  if (!DRILL_LIBRARY[category]) return [];
  const pool = [...DRILL_LIBRARY[category]];
  // Shuffle and pick
  const shuffled = pool.sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(count, shuffled.length));
}

export const fallbackPlanGenerator: AIPlanGenerator = {
  generatePlan(
    handicap: number,
    daysAvailable: string[],
    strengths: string[],
    weaknesses: string[],
    goals: string[],
    _previousStats?: Record<string, unknown>
  ): WeeklyPlanTemplate {
    const daysMap: Record<string, number> = {
      mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7,
    };
    const availableDayNums = daysAvailable.map(d => daysMap[d.toLowerCase()]).filter(Boolean);
    const hasWeekend = availableDayNums.includes(6) || availableDayNums.includes(7);

    // Build the 7-day schedule
    const days: PlanDayTemplate[] = [];

    // Day 1: Drives & Shot Shaping
    if (availableDayNums.includes(1)) {
      const isWeak = weaknesses.some(w => /drive|tee/i.test(w));
      const drills: DrillTemplate[] = [
        ...pickDrills('warmup', 1, handicap),
        ...pickDrills('driving', isWeak ? 4 : 3, handicap),
      ];
      if (handicap < 15) drills.push(...pickDrills('course_mgmt', 1, handicap));
      days.push({
        day_number: 1, focus_area: 'drives_and_shaping',
        title: `${handicap >= 17 ? 'Getting Comfortable' : handicap >= 12 ? 'Building Consistency' : 'Fine Tuning'} — Tee Game`,
        is_rest_day: false, duration_min: 50 + drills.length * 5, drills,
      });
    }

    // Day 2: Irons & Chipping
    if (availableDayNums.includes(2)) {
      const isIronWeak = weaknesses.some(w => /iron/i.test(w));
      const isChipWeak = weaknesses.some(w => /chip/i.test(w));
      const drills: DrillTemplate[] = [
        ...pickDrills('warmup', 1, handicap),
        ...pickDrills(isIronWeak ? 'short_irons' : 'long_irons', 2, handicap),
        ...pickDrills('chipping', isChipWeak ? 3 : 2, handicap),
      ];
      days.push({
        day_number: 2, focus_area: 'irons_and_chipping',
        title: 'Irons & Chipping Session',
        is_rest_day: false, duration_min: 55 + drills.length * 5, drills,
      });
    }

    // Day 3: SHORT GAME (Star of the show — always include if available)
    if (availableDayNums.includes(3)) {
      const isPuttingWeak = weaknesses.some(w => /putt/i.test(w));
      const drills: DrillTemplate[] = [
        ...pickDrills('chipping', 2, handicap),
        ...pickDrills('pitching', 1, handicap),
        ...pickDrills(isPuttingWeak ? 'putting_short' : 'putting_lag', 2, handicap),
        ...pickDrills('putting_drill', 1, handicap),
        ...pickDrills('bunker', handicap >= 12 ? 1 : 0, handicap),
      ];
      days.push({
        day_number: 3, focus_area: 'short_game',
        title: '⭐ Short Game Mastery Day — Where Strokes Are Saved',
        is_rest_day: false, duration_min: 50 + drills.length * 5, drills,
      });
    }

    // Day 4: Rest (always include)
    days.push({
      day_number: 4, focus_area: 'rest',
      title: 'Rest & Recovery — Stretch & Mental Rehearsal',
      is_rest_day: true, duration_min: 0, drills: [],
    });

    // Day 5: Drives & Shot Shaping (second dose)
    if (availableDayNums.includes(5)) {
      const drills: DrillTemplate[] = [
        ...pickDrills('driving', 2, handicap),
        ...pickDrills('fairway_woods', handicap < 17 ? 2 : 1, handicap),
      ];
      if (handicap < 15) drills.push(...pickDrills('course_mgmt', 1, handicap));
      days.push({
        day_number: 5, focus_area: 'drives_and_shaping',
        title: 'Fairway Woods & Shot Shaping',
        is_rest_day: false, duration_min: 40 + drills.length * 5, drills,
      });
    }

    // Day 6: Full Practice Round
    if (hasWeekend || availableDayNums.includes(6)) {
      const day6 = availableDayNums.includes(6) ? 6 : 7;
      const drills: DrillTemplate[] = [
        ...pickDrills('warmup', 1, handicap),
        ...pickDrills('course_mgmt', 2, handicap),
      ];
      days.push({
        day_number: day6, focus_area: 'full_round',
        title: 'On-Course Practice Round — Apply Course Management',
        is_rest_day: false, duration_min: 120, drills,
      });
    }

    // Day 7: Rest / Review
    days.push({
      day_number: 7, focus_area: 'review',
      title: 'Rest & Week Review — Analyze What Worked',
      is_rest_day: true, duration_min: 0, drills: [],
    });

    // Pick a course management tip
    const courseMgmtTip = COURSE_MGMT_TIPS[Math.floor(Math.random() * COURSE_MGMT_TIPS.length)];
    const mentalTip = MENTAL_GAME_TIPS[Math.floor(Math.random() * MENTAL_GAME_TIPS.length)];

    // Coach notes based on handicap
    let coachNotes = '';
    if (handicap >= 17) {
      coachNotes = `This week's focus is on building solid fundamentals. At your handicap (${handicap}), the fastest path to lower scores is through the short game. Pay special attention to Wednesday's short game session — this is where you'll save the most strokes. Remember: ${courseMgmtTip}`;
    } else if (handicap >= 12) {
      coachNotes = `You're in the sweet spot (${handicap}) where small adjustments make big differences. This week, we're balancing all parts of your game with a 30% emphasis on short game (Wednesday). ${mentalTip} Also keep in mind: ${courseMgmtTip}`;
    } else {
      coachNotes = `At ${handicap}, you have a solid foundation. This week we're fine-tuning. Short game remains our star focus (Wednesday is non-negotiable), but we're also sharpening your approach play. ${courseMgmtTip} ${mentalTip}`;
    }

    // Add goals to coach notes if any
    if (goals.length > 0) {
      coachNotes += ` Keep your goals in mind this week: ${goals.join(', ')}.`;
    }

    return {
      coach_notes: coachNotes,
      course_mgmt_tip: courseMgmtTip,
      mental_game_tip: mentalTip,
      days: days.sort((a, b) => a.day_number - b.day_number),
    };
  },
};