// Exercise library, workouts, programs and the run plan.
// Add exercises to LIB, workouts to WORKOUTS, programs to PROGRAMS.
// Keep each exercise `id` stable once people have logged it: history is stored by id.
//
// Exercise fields:
//   m              muscle groups, main one first (ids from GROUPS)
//   eq             equipment needed: 'gym' (barbell, machine, cable, bench, bar), 'db' (dumbbells only), 'bw' (nothing)
//   sets, lo, hi   target sets and rep range (or seconds when unit: 'sec')
//   rest           rest timer in seconds
//   bw             weight box means added weight on top of bodyweight
//   nw             bodyweight only, no weight box
//   opt            bodyweight move where holding dumbbells is optional
//   side           done per arm or per leg
//   dupOf          same movement as another entry; left out when the app picks exercises
//
// Library order matters: within a muscle group, earlier exercises are picked first.
// Gym workouts (chest/back/legs/arms) come from five Jacked Factory articles. Everything else is
// general beginner-friendly programming.

import { mmss } from './util.js';

export const GROUPS = [
  { id: 'chest', name: 'Chest', c: 'var(--chest)', n: 4, note: 'Presses first, then lighter work. Leave 2–3 reps in the tank on most sets.' },
  { id: 'back', name: 'Back', c: 'var(--back)', n: 5, note: 'Pull with your elbows and squeeze your shoulder blades together at the end of each rep.' },
  { id: 'shoulders', name: 'Shoulders', c: 'var(--sh)', n: 4, note: 'Light and controlled beats heavy and sloppy. Shoulders tweak easily.' },
  { id: 'arms', name: 'Arms', c: 'var(--arms)', n: 5, note: 'Alternate biceps and triceps. Keep your upper arms still.' },
  { id: 'legs', name: 'Legs', c: 'var(--legs)', n: 5, note: 'Big lifts first while you are fresh. Full range of motion over more weight.' },
  { id: 'core', name: 'Core', c: 'var(--core)', n: 3, note: 'Slow and braced. Stop a set when your form slips, not when it hurts.' },
  { id: 'full', name: 'Full body', c: 'var(--full)', n: 5, note: 'One move for each major area. A good default when you only have time for one workout.' }
];
export const GROUP = Object.fromEntries(GROUPS.map(g => [g.id, g]));

export const EQUIP = {
  gym: { name: 'Full gym', allows: ['gym', 'db', 'bw'] },
  home: { name: 'Dumbbells at home', allows: ['db', 'bw'] },
  bw: { name: 'Bodyweight only', allows: ['bw'] }
};

export const LIB = [
  // Chest
  { id: 'bench', name: 'Barbell bench press', m: ['chest', 'arms'], eq: 'gym', sets: 4, lo: 5, hi: 8, rest: 150, tip: 'Heavy and controlled. Save your max-effort set for the last set.' },
  { id: 'dbinc', name: 'Dumbbell incline press', m: ['chest', 'shoulders'], eq: 'gym', sets: 4, lo: 8, hi: 12, rest: 90, tip: 'Upper chest is the slowest part to build, so give it full effort.' },
  { id: 'bbinc', name: 'Barbell incline bench press', m: ['chest'], eq: 'gym', sets: 4, lo: 6, hi: 10, rest: 90 },
  { id: 'cdip', name: 'Weighted dips (chest version)', m: ['chest', 'arms'], eq: 'gym', sets: 4, lo: 8, hi: 12, rest: 120, bw: true, tip: 'Lean forward slightly. Weight box = added weight, 0 for bodyweight.' },
  { id: 'dbflat', name: 'Flat dumbbell press', m: ['chest'], eq: 'gym', sets: 4, lo: 10, hi: 12, rest: 60 },
  { id: 'floorp', name: 'Dumbbell floor press', m: ['chest', 'arms'], eq: 'db', sets: 3, lo: 10, hi: 15, rest: 60, tip: 'Lie on the floor, elbows touch down each rep. Weight is per hand.' },
  { id: 'pushup', name: 'Push-ups', m: ['chest', 'arms', 'shoulders'], eq: 'bw', sets: 3, lo: 8, hi: 15, rest: 60, nw: true, tip: 'Body in a straight line. Too hard? Hands on a counter or couch. Too easy? Feet on a chair.' },
  { id: 'dbfly', name: 'Dumbbell floor fly', m: ['chest'], eq: 'db', sets: 3, lo: 12, hi: 15, rest: 45, tip: 'Slight bend in the elbows. Lower slowly until your upper arms touch the floor.' },
  { id: 'incpush', name: 'Incline push-up', m: ['chest', 'arms'], eq: 'bw', sets: 3, lo: 10, hi: 15, rest: 45, nw: true, tip: 'Hands on a counter, table or sturdy chair. The higher your hands, the easier it is.' },
  // Back
  { id: 'dl', name: 'Deadlift', m: ['back', 'legs'], eq: 'gym', sets: 4, lo: 3, hi: 6, rest: 120, tip: 'Stay tight and brace. Form first, weight second.' },
  { id: 'lat', name: 'Wide-grip lat pulldown', m: ['back', 'arms'], eq: 'gym', sets: 4, lo: 8, hi: 12, rest: 90, tip: 'Hands wider than shoulder width to hit the mid lats.' },
  { id: 'crow', name: 'Seated cable row (close grip)', m: ['back'], eq: 'gym', sets: 3, lo: 6, hi: 10, rest: 90, tip: 'Squeeze the rhomboids as the handle reaches your abdomen.' },
  { id: 'bbrow', name: 'Barbell row', m: ['back'], eq: 'gym', sets: 4, lo: 8, hi: 8, rest: 120 },
  { id: 'chin', name: 'Underhand pull-up', m: ['back', 'arms'], eq: 'gym', sets: 3, lo: 6, hi: 10, rest: 90, bw: true, tip: 'Weighted is optional. Weight box = added weight. Use the assisted machine if needed.' },
  { id: 'dbrow', name: 'One-arm dumbbell row (each arm)', m: ['back'], eq: 'gym', sets: 3, lo: 8, hi: 12, rest: 90, side: true, tip: 'Knee and hand on a bench. Log the same weight and reps for both arms.' },
  { id: 'rhyper', name: 'Weighted reverse hyperextension', m: ['back', 'legs'], eq: 'gym', sets: 4, lo: 10, hi: 12, rest: 90, tip: 'Targets the lower back, which is most people\'s weak spot.' },
  { id: 'dbrow2', name: 'Dumbbell bent-over row', m: ['back'], eq: 'db', sets: 3, lo: 12, hi: 15, rest: 60, tip: 'Hinge at the hips, flat back, pull elbows to your ribs. Both hands.' },
  { id: 'oarow', name: 'One-arm row on a chair (each arm)', m: ['back'], eq: 'db', sets: 3, lo: 10, hi: 15, rest: 60, side: true, tip: 'Hand on a chair or couch. Log the same reps for both arms.' },
  { id: 'ytw', name: 'Prone Y raise', m: ['back', 'shoulders'], eq: 'bw', sets: 3, lo: 10, hi: 12, rest: 45, nw: true, tip: 'Face down on the floor, lift arms in a Y, thumbs up. Upper back and shoulders.' },
  { id: 'revsnow', name: 'Reverse snow angel', m: ['back', 'shoulders'], eq: 'bw', sets: 3, lo: 8, hi: 12, rest: 45, nw: true, tip: 'Face down, arms sweep from your hips to overhead and back, hovering off the floor.' },
  { id: 'superman', name: 'Superman hold', m: ['back', 'core'], eq: 'bw', sets: 3, lo: 20, hi: 40, rest: 45, nw: true, unit: 'sec', tip: 'Face down, lift arms and legs a few inches and hold. Squeeze your glutes.' },
  // Shoulders
  { id: 'ohp', name: 'Barbell overhead press', m: ['shoulders', 'arms'], eq: 'gym', sets: 4, lo: 5, hi: 8, rest: 120, tip: 'Squeeze your glutes so your lower back doesn\'t arch. Bar travels close to your face.' },
  { id: 'dbshp', name: 'Dumbbell shoulder press', m: ['shoulders', 'arms'], eq: 'db', sets: 3, lo: 10, hi: 15, rest: 60, tip: 'Seated or standing. Press up and slightly in. Weight is per hand.' },
  { id: 'facepull', name: 'Cable face pull', m: ['shoulders', 'back'], eq: 'gym', sets: 3, lo: 12, hi: 15, rest: 60, tip: 'Rope at face height. Pull toward your eyes, elbows high. Great for posture.' },
  { id: 'latraise', name: 'Dumbbell lateral raise', m: ['shoulders'], eq: 'db', sets: 3, lo: 12, hi: 15, rest: 45, tip: 'Lift to shoulder height with a slight bend in the elbows. Light weight works.' },
  { id: 'rdelt', name: 'Bent-over reverse fly', m: ['shoulders', 'back'], eq: 'db', sets: 3, lo: 12, hi: 15, rest: 45, tip: 'Hinge forward, arms out to the sides like wings. Back of the shoulders.' },
  { id: 'pike', name: 'Pike push-up', m: ['shoulders', 'arms'], eq: 'bw', sets: 3, lo: 6, hi: 10, rest: 60, nw: true, tip: 'Hips high, head moves toward the floor between your hands. Shoulder builder.' },
  // Arms
  { id: 'cgbp', name: 'Close-grip bench press', m: ['arms', 'chest'], eq: 'gym', sets: 3, lo: 4, hi: 6, rest: 120, tip: 'Hands inside shoulder width. Keep tension on the triceps.' },
  { id: 'bbcurl', name: 'Barbell curl', m: ['arms'], eq: 'gym', sets: 3, lo: 4, hi: 8, rest: 90, tip: 'Upper arms stay put. Pause at the top, lower slowly.' },
  { id: 'adip', name: 'Dips (triceps)', m: ['arms', 'chest'], eq: 'gym', sets: 3, lo: 4, hi: 8, rest: 90, bw: true, tip: 'Weight box = added weight, 0 for bodyweight.' },
  { id: 'hammer', name: 'Dumbbell hammer curl', m: ['arms'], eq: 'db', sets: 3, lo: 8, hi: 12, rest: 60, tip: 'Palms face each other. Upper arms stay still.' },
  { id: 'ohtri', name: 'Dumbbell overhead triceps extension', m: ['arms'], eq: 'db', sets: 3, lo: 12, hi: 15, rest: 60, tip: 'One dumbbell held in both hands. Elbows point up and stay still.' },
  { id: 'altcurl', name: 'Alternating dumbbell curl', m: ['arms'], eq: 'db', sets: 2, lo: 6, hi: 8, rest: 90 },
  { id: 'dcurl', name: 'Dumbbell biceps curl', m: ['arms'], eq: 'db', sets: 3, lo: 12, hi: 15, rest: 45, tip: 'Upper arms stay put. Lower for 3 seconds.' },
  { id: 'chairdip', name: 'Chair dip', m: ['arms'], eq: 'bw', sets: 3, lo: 8, hi: 15, rest: 60, nw: true, tip: 'Hands on the edge of a sturdy chair, feet out front. Bend your knees to make it easier.' },
  { id: 'diamond', name: 'Diamond push-up', m: ['arms', 'chest'], eq: 'bw', sets: 3, lo: 5, hi: 12, rest: 60, nw: true, tip: 'Hands close together under your chest. Do them from your knees if needed.' },
  { id: 'revcurl', name: 'Reverse curl (EZ bar)', m: ['arms'], eq: 'gym', sets: 3, lo: 8, hi: 12, rest: 60, tip: 'Overhand grip, upper arms at your sides. Forearm builder.' },
  { id: 'farmer', name: 'Farmer\'s walk (dumbbells)', m: ['arms', 'core'], eq: 'db', sets: 3, lo: 20, hi: 30, rest: 60, unit: 'sec', tip: 'Heavy dumbbells, walk straight for 20–30 seconds. Weight is per hand.' },
  { id: 'bhold', name: 'Barbell hold (grip)', m: ['arms'], eq: 'gym', sets: 4, lo: 20, hi: 20, rest: 45, unit: 'sec', tip: 'Fairly heavy bar off the rack, double overhand. Goal: about 20 seconds.' },
  { id: 'hcurl', name: 'Dumbbell hammer curl', m: ['arms'], eq: 'db', sets: 3, lo: 12, hi: 15, rest: 45, dupOf: 'hammer' },
  // Legs
  { id: 'squat', name: 'Barbell squat', m: ['legs'], eq: 'gym', sets: 5, lo: 5, hi: 5, rest: 120, tip: 'Working sets at 75–85% of your training max.' },
  { id: 'sldl', name: 'Stiff-legged deadlift', m: ['legs', 'back'], eq: 'gym', sets: 4, lo: 8, hi: 8, rest: 90 },
  { id: 'slp', name: 'Single-leg press', m: ['legs'], eq: 'gym', sets: 3, lo: 8, hi: 8, rest: 90 },
  { id: 'hamcurl', name: 'Hamstring curl machine', m: ['legs'], eq: 'gym', sets: 3, lo: 10, hi: 10, rest: 90 },
  { id: 'legext', name: 'Leg extension', m: ['legs'], eq: 'gym', sets: 3, lo: 12, hi: 12, rest: 90 },
  { id: 'goblet', name: 'Goblet squat', m: ['legs'], eq: 'db', sets: 3, lo: 12, hi: 15, rest: 60, tip: 'Hold one dumbbell at your chest. Pause 1 second at the bottom.' },
  { id: 'dbrdl', name: 'Dumbbell Romanian deadlift', m: ['legs', 'back'], eq: 'db', sets: 3, lo: 12, hi: 15, rest: 60, tip: 'Soft knees, push hips back, dumbbells slide down your legs.' },
  { id: 'rlunge', name: 'Reverse lunge (each leg)', m: ['legs'], eq: 'bw', opt: true, sets: 3, lo: 10, hi: 12, rest: 60, side: true, tip: 'Dumbbells at your sides, or none. Log the same reps for both legs.' },
  { id: 'dblunge', name: 'Dumbbell lunges', m: ['legs'], eq: 'db', sets: 3, lo: 10, hi: 10, rest: 90 },
  { id: 'stepup', name: 'Step-up (each leg)', m: ['legs'], eq: 'bw', opt: true, sets: 3, lo: 8, hi: 12, rest: 60, side: true, tip: 'Sturdy step or low chair. Push through the front heel. Dumbbells optional.' },
  { id: 'bridge', name: 'Glute bridge', m: ['legs', 'core'], eq: 'bw', opt: true, sets: 3, lo: 15, hi: 20, rest: 45, tip: 'Squeeze at the top. Rest a dumbbell on your hips when it gets easy.' },
  { id: 'bwsquat', name: 'Bodyweight squat', m: ['legs'], eq: 'bw', sets: 3, lo: 12, hi: 20, rest: 60, nw: true, tip: 'Sit back like there\'s a chair behind you. Chest up, heels down.' },
  { id: 'wallsit', name: 'Wall sit', m: ['legs'], eq: 'bw', sets: 3, lo: 30, hi: 60, rest: 60, nw: true, unit: 'sec', tip: 'Back flat on the wall, thighs as close to parallel as you can.' },
  { id: 'calf', name: 'Calf raise (on a step)', m: ['legs'], eq: 'bw', sets: 3, lo: 15, hi: 20, rest: 45, nw: true, tip: 'Full stretch at the bottom, pause at the top.' },
  // Core
  { id: 'plank', name: 'Plank', m: ['core'], eq: 'bw', sets: 3, lo: 30, hi: 60, rest: 45, nw: true, unit: 'sec', tip: 'Ribs down, squeeze glutes. Stop when your hips sag.' },
  { id: 'hangknee', name: 'Hanging knee raise', m: ['core'], eq: 'gym', sets: 3, lo: 8, hi: 12, rest: 60, nw: true, tip: 'Hang from a bar, bring your knees up without swinging.' },
  { id: 'deadbug', name: 'Dead bug (each side)', m: ['core'], eq: 'bw', sets: 3, lo: 8, hi: 10, rest: 45, nw: true, side: true, tip: 'Low back stays pressed into the floor.' },
  { id: 'sideplank', name: 'Side plank (each side)', m: ['core'], eq: 'bw', sets: 3, lo: 20, hi: 40, rest: 45, nw: true, side: true, unit: 'sec', tip: 'Straight line from head to feet. Knees down makes it easier.' },
  { id: 'bicycle', name: 'Bicycle crunch (each side)', m: ['core'], eq: 'bw', sets: 3, lo: 10, hi: 15, rest: 45, nw: true, side: true, tip: 'Slow, elbow toward the opposite knee. Don\'t pull on your neck.' },
  { id: 'fhold', name: 'Farmer\'s hold (dumbbells)', m: ['core', 'arms'], eq: 'db', sets: 3, lo: 30, hi: 45, rest: 45, unit: 'sec', tip: 'Stand tall and hold. Weight is per hand.' }
];
export const EX = Object.fromEntries(LIB.map(e => [e.id, e]));

// Fixed workouts. `list` is the default; if someone's equipment can't do an exercise, it's swapped for one that works.
// Full-body workouts use `recipe`: [muscle group, nth pick] per slot.
export const WORKOUTS = {
  chest: { name: 'Chest', c: 'var(--chest)', note: 'Upper and lower chest get roughly equal work. Leave 2–3 reps in the tank on every set except the last one of each lift.', list: ['bench', 'dbinc', 'bbinc', 'cdip', 'dbflat'] },
  back: { name: 'Back', c: 'var(--back)', note: 'Hits all four back areas: traps, rhomboids, lats and lower back. Grip work at the end carries over to your pulls.', list: ['dl', 'crow', 'lat', 'bbrow', 'chin', 'dbrow', 'rhyper', 'bhold'] },
  legs: { name: 'Legs', c: 'var(--legs)', note: 'Heavy compounds first. Don\'t skip the squat. Track every session so you can beat last week.', list: ['squat', 'sldl', 'legext', 'slp', 'hamcurl', 'dblunge'] },
  arms: { name: 'Arms', c: 'var(--arms)', note: 'Warm up the first two lifts with 2 light sets of 10–12 reps. Add 1–5 lb when you can, as long as form stays clean.', list: ['cgbp', 'bbcurl', 'adip', 'hammer', 'altcurl', 'revcurl', 'farmer'] },
  hA: { name: 'Home A', sub: 'Push + legs', c: 'var(--hA)', note: 'Light dumbbells: progress with reps first, then a slow 3-second lowering and a 1-second pause, then single-arm and single-leg versions.', list: ['pushup', 'floorp', 'pike', 'ohtri', 'goblet', 'rlunge', 'bridge', 'calf'] },
  hB: { name: 'Home B', sub: 'Pull + core', c: 'var(--hB)', note: 'Slow the lowering of every rep to make light weights count.', list: ['dbrow2', 'oarow', 'dbrdl', 'ytw', 'dcurl', 'hcurl', 'plank', 'deadbug', 'fhold'] },
  fA: { name: 'Full body A', sub: 'Whole body', c: 'var(--full)', note: 'One move for each major area. Finish feeling like you could have done a bit more.', recipe: [['legs', 0], ['chest', 0], ['back', 0], ['shoulders', 0], ['core', 0]] },
  fB: { name: 'Full body B', sub: 'Whole body', c: 'var(--full)', note: 'Different moves from A so the week stays balanced.', recipe: [['legs', 1], ['back', 1], ['chest', 1], ['arms', 0], ['core', 1]] }
};

// Programs a person can follow. `equip` lists the equipment settings each one fits.
export const PROGRAMS = {
  full2: { name: 'Full body', desc: 'Two alternating whole-body workouts. Best for beginners and 2–3 days a week.', days: ['fA', 'fB'], equip: ['gym', 'home', 'bw'] },
  gym4: { name: 'Gym split', desc: 'Chest, back, legs, arms. Four longer workouts for 4+ gym days a week.', days: ['chest', 'back', 'legs', 'arms'], equip: ['gym'] },
  home2: { name: 'Home A / B', desc: 'Push + legs, then pull + core. Built for light dumbbells.', days: ['hA', 'hB'], equip: ['home', 'bw'] },
  free: { name: 'Pick as I go', desc: 'No set order. Choose a muscle group each time you train.', days: [], equip: ['gym', 'home', 'bw'] }
};

export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function defaultProfile() {
  return { set: false, equip: 'gym', dbs: [], prog: 'full2', days: [0, 2, 4], lists: {} };
}

/* ---------- Building workouts ---------- */
const allowed = (ex, p) => EQUIP[p.equip || 'gym'].allows.includes(ex.eq);

// Exercises a person can do for a muscle group, best first. Main-muscle matches come before secondary ones.
export function pool(group, p) {
  const ok = LIB.filter(e => !e.dupOf && allowed(e, p) && e.m.includes(group));
  return ok.filter(e => e.m[0] === group).concat(ok.filter(e => e.m[0] !== group));
}

export function isDayId(id) {
  return !!WORKOUTS[id] || (typeof id === 'string' && id.startsWith('m_') && !!GROUP[id.slice(2)]);
}

// Make sure every exercise in a list fits this person's equipment. Swap any that don't for one that does.
// keep(id) returning true keeps an exercise as is (used for ones already logged in a workout).
export function fit(list, p, fallbackGroup, keep) {
  const out = [];
  list.forEach(id => {
    const e = EX[id]; if (!e) return;
    if (allowed(e, p) || (keep && keep(id))) { if (!out.includes(id)) out.push(id); return; }
    const alt = pool(e.m[0] || fallbackGroup, p).find(x => !out.includes(x.id) && !list.includes(x.id));
    if (alt) out.push(alt.id);
  });
  return out;
}

function fromRecipe(recipe, p) {
  const out = [];
  recipe.forEach(([g, n]) => {
    const c = pool(g, p).filter(e => !out.includes(e.id));
    const pick = c[Math.min(n, c.length - 1)];
    if (pick) out.push(pick.id);
  });
  return out;
}

// { id, name, sub, c, note, group, list } for a workout id: a fixed workout or 'm_<group>'.
export function buildWorkout(id, p) {
  let meta, list, group = null;
  if (WORKOUTS[id]) {
    const w = WORKOUTS[id];
    meta = { name: w.name, sub: w.sub || '', c: w.c, note: w.note };
    list = w.recipe ? fromRecipe(w.recipe, p) : w.list.slice();
  } else {
    const g = GROUP[id.slice(2)];
    group = g.id;
    meta = { name: g.name, sub: 'Your pick', c: g.c, note: g.note };
    list = g.id === 'full' ? fromRecipe(WORKOUTS.fA.recipe, p) : pool(g.id, p).slice(0, g.n).map(e => e.id);
  }
  const saved = p.lists && p.lists[id];
  if (saved && saved.length) list = saved.slice();
  return { id, group, ...meta, list: fit(list, p, group) };
}

// Next alternative for one exercise in a workout: same main muscle, fits the equipment, not already in the list.
export function nextSwap(exId, list, p, group) {
  const e = EX[exId]; if (!e) return null;
  const g = (group && group !== 'full') ? group : e.m[0];
  const c = pool(g, p);
  if (!c.length) return null;
  const start = c.findIndex(x => x.id === exId);
  for (let i = 1; i <= c.length; i++) {
    const x = c[(start + i + c.length) % c.length];
    if (x.id !== exId && !list.includes(x.id)) return x.id;
  }
  return null;
}

export function workoutName(id) {
  if (WORKOUTS[id]) return WORKOUTS[id].name;
  if (isDayId(id)) return GROUP[id.slice(2)].name;
  return '';
}

/* ---------- Run plan ---------- */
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
