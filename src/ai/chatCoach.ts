// Par Coach Backend — Rule-based AI Chat Coach
// Provides helpful golf advice based on keyword matching
// Designed to be swapped for real LLM when API key is available

import type { AIChatCoach } from './types.js';

const COACHING_RESPONSES: Record<string, string[]> = {
  slice: [
    'A slice is usually caused by an open clubface at impact and an outside-to-in swing path. Try this: feel like you\'re swinging to right field (for righties). Also check your grip — make sure your lead hand shows 2-3 knuckles at address.',
    'For the slice: place a head cover or towel just outside the ball. If you hit it, you\'re coming over the top. Drill: swing under the towel. Also, strengthen your grip slightly — turn your lead hand right so you see 2-3 knuckles.',
    'The slice fix: Try the "pump drill." Take your backswing, then pause at the top, and feel like you "pump" your arms down before rotating through. This promotes an inside path.',
  ],
  hook: [
    'A hook means your clubface is too closed relative to your path. Weaken your grip (fewer knuckles visible). Also check your lead wrist — it should be flat or slightly cupped at the top, not bowed.',
    'For the hook: move the ball slightly back in your stance. This encourages contact before the face fully closes. Also try feeling like you hold the face open through impact.',
  ],
  driver: [
    'Driver consistency starts with setup. Tee the ball so half the ball is above the clubhead crown. Your spine should tilt away from the target. Swing 80% effort — the longest hitters swing at 80-85%.',
    'For more driver distance: focus on a full shoulder turn (chin away from chest), maintain your spine angle, and feel like you\'re swinging "up" at the ball. The driver should be hitting the ball on the upswing.',
    'Driver accuracy drill: Narrow your stance slightly and feel like you\'re hitting a big cut. Then aim down the left side and let the fade bring it back. A controlled fade is more reliable than a draw for most amateurs.',
  ],
  iron: [
    'Iron contact: The most common iron miss is fat or thin. Place a towel 2" behind the ball. If you hit the towel, you\'re hitting behind the ball. Drill: hit irons off a hard fairway mat — the feedback is instant.',
    'For crisper irons: Practice the "pump" drill. Hit 10 short irons with a 3/4 swing. Focus on striking the ball first, then taking a divot (after the ball, not before).',
    'Iron distance control: Know your 8-iron stock yardage (80% swing). Then build up and down from there. Most amateurs swing too hard with long irons — swing them like 7-iron tempo.',
  ],
  chipping: [
    'Chipping is simple: narrow stance, weight forward (60% on lead foot), ball back, hands ahead. Pick a landing spot, not the hole. Let the ball roll to the hole. Use one club and vary trajectory/trajectory.',
    'For chipping: the "rule of 12" — for every 1 part carry, the ball rolls X parts. A 7-iron rolls ~4 parts, 9-iron ~3 parts, SW ~1 part. Choose your club based on how much roll you need.',
    'Chipping drill: Place a club on the ground parallel to target line. Keep your feet together. Chip 10 balls — the narrower stance forces better body rotation, not swaying.',
  ],
  putting: [
    'Putting is 43% of your strokes. The #1 amateur mistake: poor distance control. From 30ft+, focus on leaving the ball in a 3ft circle around the hole. Speed is more important than line.',
    'For putting: The "gate drill." Place two tees just wider than your putter head, 6" in front of the ball. Putt through the gate. This forces a square strike. Do 10 in a row before stopping.',
    'Under pressure, shorten your putting stroke. A shorter stroke = less variability. From 5ft and in, think "dead center" not "just tap it." Accelerate through the ball.',
    'Green reading tip: Read putts from behind the ball AND from behind the hole. The hole-side view often reveals break you couldn\'t see from behind the ball. Trust your read.',
  ],
  bunker: [
    'Bunker basics: Open the clubface, open your stance, swing along your foot line (which aims left of target). Hit 2" behind the ball. The sand explodes the ball out — don\'t try to lift it.',
    'Bunker drill: Draw a line in the sand 2" behind where the ball sits. Practice hitting that line every time. Once you can hit the same spot consistently, distance control follows.',
  ],
  'course management': [
    'Course management is the fastest way to lower scores without changing your swing. Rule: never aim at a flag that\'s tucked near trouble. Aim for the center of the green. Your handicap is not the tour — pars are good.',
    'Smart course management: On par 5s, play them as 3-shot holes. Driver → layup to 100yds → wedge. Bogey avoidance is how you break 90. On par 4s over 380 yards, accept that a 5 is a good score.',
    'Before the round, pick 3 "bailout" spots. Know where you\'ll aim if you\'re between clubs. A miss in the right spot is better than a hero shot that finds trouble.',
  ],
  'mental game': [
    'The mental game separates good scores from great ones. Practice the "3-breath reset": after every bad shot, take 3 deep breaths before touching your next club. This stops the spiral.',
    'Stay present. Don\'t add up your score mid-round. The only shot that matters is the next one. Write down your score, forget it, move on.',
    'Pre-shot routine: Develop a 15-20 second routine you do before EVERY shot. Same order. Every time. This builds trust and blocks out pressure.',
  ],
  'pre shot': [
    'Your pre-shot routine should be: (1) Stand behind the ball, pick your target, visualize the shot. (2) Walk in from behind. (3) Take one practice swing feeling the rhythm. (4) Set up. (5) Look at target, look at ball, swing. Same order, every time.',
  ],
  warmup: [
    'Warmup tip: Start with wedges at 50% swing. Work up to longer clubs. Finish with driver at 80%. Hit 5-10 putts before you play. A good warmup isn\'t about fixing your swing — it\'s about setting tempo.',
  ],
  practice: [
    'Practice with purpose: Don\'t just hit balls. Every shot should have a target, a pre-shot routine, and a post-shot debrief. Score yourself: Was this a good swing, a playable miss, or a bad miss? Track it.',
    'Short game practice: Spend 70% of your practice time on shots inside 100 yards. That\'s where 65% of your shots come from. Long drives are fun. Short game lowers scores.',
  ],
  default: [
    'Great question! Let me share what I know. The key to improvement is structured practice with specific goals. Focus on your short game — that\'s where 8-20 handicaps save the most strokes. What area of your game would you like to work on first?',
    'That\'s a great thing to ask about. Remember: golf is a game of misses. The best players aren\'t the ones who hit perfect shots — they\'re the ones who miss in the right places. What specifically about your game would you like to dig into?',
    'I love that you\'re thinking about this. As your coach, I\'d say the most important thing is to practice with intention. Every shot should have a target, a routine, and a purpose. Ready to dive deeper into a specific area?',
  ],
};

function findBestResponse(message: string): string {
  const msg = message.toLowerCase();

  // Check each keyword group
  const keywordGroups = [
    'slice', 'hook', 'driver', 'iron', 'chipping', 'chip', 'pitch', 'pitching',
    'putting', 'putt', 'bunker', 'sand', 'course management', 'strategy',
    'mental game', 'mental', 'focus', 'pre shot', 'warmup', 'warm-up', 'practice',
  ];

  for (const keyword of keywordGroups) {
    if (msg.includes(keyword)) {
      const responses = COACHING_RESPONSES[keyword] || COACHING_RESPONSES.default;
      return responses[Math.floor(Math.random() * responses.length)];
    }
  }

  // Default response
  const defaults = COACHING_RESPONSES.default;
  return defaults[Math.floor(Math.random() * defaults.length)];
}

export const chatCoach: AIChatCoach = {
  async getResponse(message: string, context: {
    name: string;
    handicap: number;
    strengths: string[];
    weaknesses: string[];
    goals: string[];
    recentStats?: string;
    currentPlan?: string;
  }): Promise<string> {
    const baseResponse = findBestResponse(message);

    // Personalize with context
    let greeting = `Hey ${context.name}! `;
    let personalized = baseResponse;

    // If they mentioned their handicap or a goal
    if (context.goals.length > 0 && message.toLowerCase().includes('goal')) {
      personalized += `\n\nRemember, you're working toward: ${context.goals.join(', ')}. Every practice session gets you closer.`;
    }

    // If they have specific weaknesses, reference them
    if (context.weaknesses.length > 0) {
      const weakKeywords = ['slice', 'hook', 'chipping', 'putting', 'iron', 'driver'];
      const mentionedWeakness = weakKeywords.find(w => message.toLowerCase().includes(w));
      if (mentionedWeakness && context.weaknesses.some(w => w.toLowerCase().includes(mentionedWeakness))) {
        personalized += `\n\nSince you mentioned this is an area you're working on (I see it in your assessment too), let's make this a priority in our next practice plan.`;
      }
    }

    return greeting + personalized;
  },
};