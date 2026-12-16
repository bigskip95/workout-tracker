// Workout programs. Add or change exercises here.
// Keep each exercise `id` stable once people have logged it: history is stored by id.
//
// Exercise fields:
//   sets, lo, hi   target sets and rep range (or seconds when unit: 'sec')
//   rest           rest timer in seconds
//   bw             weight box means added weight on top of bodyweight
//   nw             bodyweight only, no weight box
//   db             dumbbell move: shows 10 lb / 15 lb quick-fill buttons
//   side           done per arm or per leg
//   home           progress tip suggests slowing the tempo instead of adding weight
//
// Gym programs come from five Jacked Factory articles (chest, back, legs, arms, forearms).
// Home programs and the run/walk plan are general beginner programming, not from those articles.

import { mmss } from './util.js';

export const QUICK_WEIGHTS = [10, 15]; // dumbbells you own at home

export const PLAN = {
  chest: { prog: 'gym', name: 'Chest', c: 'var(--chest)', note: 'Upper and lower chest get roughly equal work. Leave 2–3 reps in the tank on every set except the last one of each lift.', ex: [
    { id: 'bench', name: 'Barbell bench press', sets: 4, lo: 5, hi: 8, rest: 150, tip: 'Heavy and controlled. Save your max-effort set for the last set.' },
    { id: 'dbinc', name: 'Dumbbell incline press', sets: 4, lo: 8, hi: 12, rest: 90, tip: 'Upper chest is the slowest part to build, so give it full effort.' },
    { id: 'bbinc', name: 'Barbell incline bench press', sets: 4, lo: 6, hi: 10, rest: 90 },
    { id: 'cdip', name: 'Weighted dips (chest version)', sets: 4, lo: 8, hi: 12, rest: 120, bw: true, tip: 'Lean forward slightly. Weight box = added weight, 0 for bodyweight.' },
    { id: 'dbflat', name: 'Flat dumbbell press', sets: 4, lo: 10, hi: 12, rest: 60 }
  ] },
  back: { prog: 'gym', name: 'Back', c: 'var(--back)', note: 'Hits all four back areas: traps, rhomboids, lats and lower back. Grip work at the end carries over to your pulls.', ex: [
    { id: 'dl', name: 'Deadlift', sets: 4, lo: 3, hi: 6, rest: 120, tip: 'Stay tight and brace. Form first, weight second.' },
    { id: 'crow', name: 'Seated cable row (close grip)', sets: 3, lo: 6, hi: 10, rest: 90, tip: 'Squeeze the rhomboids as the handle reaches your abdomen.' },
    { id: 'lat', name: 'Wide-grip lat pulldown', sets: 4, lo: 8, hi: 12, rest: 90, tip: 'Hands wider than shoulder width to hit the mid lats.' },
    { id: 'bbrow', name: 'Barbell row', sets: 4, lo: 8, hi: 8, rest: 120 },
    { id: 'chin', name: 'Underhand pull-up', sets: 3, lo: 6, hi: 10, rest: 90, bw: true, tip: 'Weighted is optional. Weight box = added weight.' },
    { id: 'dbrow', name: 'One-arm dumbbell row (each arm)', sets: 3, lo: 8, hi: 12, rest: 90, side: true, tip: 'Log the same weight and reps for both arms, or the weaker side.' },
    { id: 'rhyper', name: 'Weighted reverse hyperextension', sets: 4, lo: 10, hi: 12, rest: 90, tip: 'Targets the lower back, which is most people\'s weak spot.' },
    { id: 'bhold', name: 'Barbell hold (grip)', sets: 4, lo: 20, hi: 20, rest: 45, unit: 'sec', tip: 'Fairly heavy bar off the rack, double overhand. Goal: about 20 seconds.' }
  ] },
  legs: { prog: 'gym', name: 'Legs', c: 'var(--legs)', note: 'Heavy compounds first. Don\'t skip the squat. Track every session so you can beat last week.', ex: [
    { id: 'squat', name: 'Barbell squat', sets: 5, lo: 5, hi: 5, rest: 120, tip: 'Working sets at 75–85% of your training max.' },
    { id: 'sldl', name: 'Stiff-legged deadlift', sets: 4, lo: 8, hi: 8, rest: 90 },
    { id: 'legext', name: 'Leg extension', sets: 3, lo: 12, hi: 12, rest: 90 },
    { id: 'slp', name: 'Single-leg press', sets: 3, lo: 8, hi: 8, rest: 90 },
    { id: 'hamcurl', name: 'Hamstring curl machine', sets: 3, lo: 10, hi: 10, rest: 90 },
    { id: 'dblunge', name: 'Dumbbell lunges', sets: 3, lo: 10, hi: 10, rest: 90 }
  ] },
  arms: { prog: 'gym', name: 'Arms', c: 'var(--arms)', note: 'Warm up the first two lifts with 2 light sets of 10–12 reps. Add 1–5 lb when you can, as long as form stays clean.', ex: [
    { id: 'cgbp', name: 'Close-grip bench press', sets: 3, lo: 4, hi: 6, rest: 120, tip: 'Hands inside shoulder width. Keep tension on the triceps.' },
    { id: 'bbcurl', name: 'Barbell curl', sets: 3, lo: 4, hi: 8, rest: 90, tip: 'Upper arms stay put. Pause at the top, lower slowly.' },
    { id: 'adip', name: 'Dips (triceps)', sets: 3, lo: 4, hi: 8, rest: 90, bw: true, tip: 'Weight box = added weight, 0 for bodyweight.' },
    { id: 'hammer', name: 'Dumbbell hammer curl', sets: 3, lo: 4, hi: 8, rest: 90 },
    { id: 'altcurl', name: 'Alternating dumbbell curl', sets: 2, lo: 6, hi: 8, rest: 90 },
    { id: 'revcurl', name: 'Reverse curl (EZ bar)', sets: 3, lo: 8, hi: 12, rest: 60, tip: 'Overhand grip, upper arms at your sides.' },
    { id: 'farmer', name: 'Farmer\'s walk (dumbbells)', sets: 3, lo: 20, hi: 30, rest: 60, unit: 'sec', tip: 'Heavy dumbbells, walk straight for 20–30 seconds. Weight is per hand.' }
  ] },
  hA: { prog: 'home', name: 'Home A', sub: 'Push + legs', c: 'var(--hA)', note: 'Light dumbbells: progress with reps first, then a slow 3-second lowering and a 1-second pause, then single-arm and single-leg versions.', ex: [
    { id: 'pushup', name: 'Push-ups', sets: 3, lo: 8, hi: 15, rest: 60, nw: true, home: true, tip: 'Body in a straight line. Too hard? Hands on a counter or couch. Too easy? Feet on a chair.' },
    { id: 'floorp', name: 'Dumbbell floor press', sets: 3, lo: 10, hi: 15, rest: 60, db: true, home: true, tip: 'Lie on the floor, elbows touch down each rep. Weight is per hand.' },
    { id: 'pike', name: 'Pike push-up', sets: 3, lo: 6, hi: 10, rest: 60, nw: true, home: true, tip: 'Hips high, head moves toward the floor between your hands. Shoulder builder.' },
    { id: 'ohtri', name: 'Dumbbell overhead triceps extension', sets: 3, lo: 12, hi: 15, rest: 60, db: true, home: true, tip: 'One dumbbell held in both hands. Elbows point up and stay still.' },
    { id: 'goblet', name: 'Goblet squat', sets: 3, lo: 12, hi: 15, rest: 60, db: true, home: true, tip: 'Hold one dumbbell at your chest. Pause 1 second at the bottom.' },
    { id: 'rlunge', name: 'Reverse lunge (each leg)', sets: 3, lo: 10, hi: 12, rest: 60, db: true, home: true, side: true, tip: 'Dumbbells at your sides, or none. Log the same reps for both legs.' },
    { id: 'bridge', name: 'Glute bridge', sets: 3, lo: 15, hi: 20, rest: 45, db: true, home: true, tip: 'Squeeze at the top. Rest a dumbbell on your hips when it gets easy.' },
    { id: 'calf', name: 'Calf raise (on a step)', sets: 3, lo: 15, hi: 20, rest: 45, nw: true, home: true, tip: 'Full stretch at the bottom, pause at the top.' }
  ] },
  hB: { prog: 'home', name: 'Home B', sub: 'Pull + core', c: 'var(--hB)', note: 'No pull-up bar needed. Slow the lowering of every rep to make light dumbbells count.', ex: [
    { id: 'dbrow2', name: 'Dumbbell bent-over row', sets: 3, lo: 12, hi: 15, rest: 60, db: true, home: true, tip: 'Hinge at the hips, flat back, pull elbows to your ribs. Both hands.' },
    { id: 'oarow', name: 'One-arm dumbbell row (each arm)', sets: 3, lo: 10, hi: 15, rest: 60, db: true, home: true, side: true, tip: 'Hand on a chair or couch. Log the same reps for both arms.' },
    { id: 'dbrdl', name: 'Dumbbell Romanian deadlift', sets: 3, lo: 12, hi: 15, rest: 60, db: true, home: true, tip: 'Soft knees, push hips back, dumbbells slide down your legs.' },
    { id: 'ytw', name: 'Prone Y raise', sets: 3, lo: 10, hi: 12, rest: 45, nw: true, home: true, tip: 'Face down on the floor, lift arms in a Y, thumbs up. Upper back and shoulders.' },
    { id: 'dcurl', name: 'Dumbbell biceps curl', sets: 3, lo: 12, hi: 15, rest: 45, db: true, home: true, tip: 'Upper arms stay put. Lower for 3 seconds.' },
    { id: 'hcurl', name: 'Dumbbell hammer curl', sets: 3, lo: 12, hi: 15, rest: 45, db: true, home: true },
    { id: 'plank', name: 'Plank', sets: 3, lo: 30, hi: 60, rest: 45, nw: true, unit: 'sec', home: true, tip: 'Ribs down, squeeze glutes. Stop when your hips sag.' },
    { id: 'deadbug', name: 'Dead bug (each side)', sets: 3, lo: 8, hi: 10, rest: 45, nw: true, home: true, side: true, tip: 'Low back stays pressed into the floor.' },
    { id: 'fhold', name: 'Farmer\'s hold (dumbbells)', sets: 3, lo: 30, hi: 45, rest: 45, db: true, unit: 'sec', home: true, tip: 'Stand tall and hold. Weight is per hand.' }
  ] }
};

export const PROGS = {
  gym: { name: 'Gym', hint: 'weights', days: ['chest', 'back', 'legs', 'arms'] },
  home: { name: 'Home', hint: 'bodyweight + dumbbells', days: ['hA', 'hB'] }
};
export const ALLDAYS = Object.keys(PLAN);
export const EX = {};
ALLDAYS.forEach(d => PLAN[d].ex.forEach(e => { e.day = d; EX[e.id] = e; }));

// Beginner run/walk progression. `n` = number of runs already logged.
export function runPlan(n) {
  const steps = [
    { upTo: 6, jog: 60, walk: 120, reps: 8 },
    { upTo: 12, jog: 120, walk: 120, reps: 6 },
    { upTo: 18, jog: 180, walk: 120, reps: 5 },
    { upTo: 24, jog: 300, walk: 60, reps: 4 }
  ];
  const st = steps.find(x => n < x.upTo);
  const ph = [{ l: 'Warm-up walk', s: 300, k: 'walk' }];
  let title, desc;
  if (st) {
    for (let i = 0; i < st.reps; i++) { ph.push({ l: 'Jog', s: st.jog, k: 'jog' }); ph.push({ l: 'Walk', s: st.walk, k: 'walk' }); }
    title = 'Jog ' + mmss(st.jog) + ' / walk ' + mmss(st.walk) + ' × ' + st.reps;
    desc = '5 min warm-up walk, then ' + st.reps + ' rounds, then 5 min cool-down walk. Jog slowly enough to talk in full sentences.';
  } else {
    ph.push({ l: 'Easy run', s: 1500, k: 'jog' });
    title = '25 min easy run';
    desc = '5 min warm-up walk, 25 min easy continuous run, 5 min cool-down walk. Walk breaks are fine.';
  }
  ph.push({ l: 'Cool-down walk', s: 300, k: 'walk' });
  return { title, desc, phases: ph, step: n + 1 };
}
