import { APP_NAME, FIREBASE_CONFIG, OWNER_EMAIL } from './config.js';
import { GROUPS, GROUP, EQUIP, LIB, EX, PROGRAMS, DAY_NAMES, defaultProfile, buildWorkout, nextSwap, fit, isDayId, workoutName, runPlan } from './plan.js';
import { today, isDate, wkKey, esc, fmtD, fmtDL, mmss, num, fmtN, clone } from './util.js';
import { localStore } from './store-local.js';

const $ = id => document.getElementById(id);
const view = $('view');

/* ---------- State ---------- */
// S: this person's settings and logs that aren't per-workout (body weight, runs, plan).
// SESS: one entry per workout, keyed 'YYYY-MM-DD_<workout id>'.
let S, SESS, tab, mode, curDay, curDate, progEx, runDraft, planDraft, sheetView;
let store = null, dirty = new Set(), flushT = null;
let be = null;     // backend module (Firebase) or null in local mode
let me = null;     // { uid, email, name, role: 'owner'|'member'|'local' }

function resetState() {
  S = { bw: [], runs: [], flags: {}, profile: defaultProfile() }; SESS = {};
  tab = 'train'; mode = 'plan'; curDay = null; curDate = today(); progEx = null; runDraft = {}; planDraft = null; sheetView = 'main';
  dirty = new Set(); clearTimeout(flushT);
}
resetState();
const P = () => S.profile;
const goal = () => Math.max(1, (P().days || []).length);
const progDays = () => (PROGRAMS[P().prog] || PROGRAMS.full2).days;

/* ---------- Save status ---------- */
let lastStoreStatus = { pending: 0, err: null };
function setStatus(t, warn) { const el = $('status'); el.textContent = t; el.classList.toggle('warn', !!warn); }
function showStoreStatus() {
  const st = lastStoreStatus;
  if (!store) return;
  if (st.err) {
    const denied = st.err.code === 'permission-denied';
    setStatus(denied ? 'Save blocked. Check family access.' : 'Save failed: ' + (st.err.code || st.err.message || 'error'), true);
  } else if (store.local) setStatus('Saved on this device');
  else if (st.pending) setStatus(navigator.onLine ? 'Syncing…' : 'Offline. Saved on this phone, will sync.');
  else setStatus('Saved');
}
window.addEventListener('online', showStoreStatus);
window.addEventListener('offline', showStoreStatus);

/* ---------- Persistence ---------- */
function markDirty(key) { dirty.add(key); clearTimeout(flushT); flushT = setTimeout(flush, 700); setStatus('Saving…'); }
function flush() {
  if (!store) return;
  while (dirty.size) {
    const key = dirty.values().next().value; dirty.delete(key);
    const body = key === 'meta' ? clone({ v: 4, bw: S.bw, runs: S.runs, flags: S.flags, profile: S.profile }) : clone(SESS[key]);
    if (body) store.put(key, body);
  }
}
// Write anything queued before the page is hidden (app switch, lock screen).
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && dirty.size) { clearTimeout(flushT); flush(); } });

function cleanProfile(p, flags) {
  const d = defaultProfile();
  if (!p) {
    // Logs from before plans existed: start from what they were using.
    if (flags && flags.prog === 'home') { d.equip = 'home'; d.prog = 'home2'; }
    else if (flags && flags.prog === 'gym') { d.prog = 'gym4'; }
    return d;
  }
  const out = { ...d, ...p };
  if (!EQUIP[out.equip]) out.equip = 'gym';
  if (!PROGRAMS[out.prog] || !PROGRAMS[out.prog].equip.includes(out.equip)) out.prog = 'full2';
  out.days = (Array.isArray(out.days) ? out.days : d.days).filter(x => Number.isInteger(x) && x >= 0 && x < 7);
  if (!out.days.length) out.days = d.days.slice();
  out.dbs = (Array.isArray(out.dbs) ? out.dbs : []).filter(x => num(x) > 0).slice(0, 6);
  out.lists = (out.lists && typeof out.lists === 'object') ? { ...out.lists } : {};
  return out;
}
function applyLoaded(data) {
  const meta = data && data.meta;
  S = { bw: [], runs: [], flags: {}, profile: defaultProfile() };
  if (meta) {
    S.bw = (meta.bw || []).map(x => ({ ...x }));
    S.runs = (meta.runs || []).map(x => ({ ...x }));
    S.flags = { ...(meta.flags || {}) };
  }
  S.profile = cleanProfile(meta && meta.profile ? clone(meta.profile) : null, S.flags);
  SESS = {};
  const ss = (data && data.sessions) || {};
  for (const k in ss) SESS[k] = clone(ss[k]);
}

/* ---------- Helpers ---------- */
function allSessions() { return Object.values(SESS).filter(s => s && s.d).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0); }
function filled(sets) { return (sets || []).filter(s => num(s.r) !== null && num(s.r) > 0); }
function hasWork(s) { return filled(Object.values(s.ex || {}).flat()).length > 0; }
function nextDay() {
  const days = progDays();
  if (!days.length) return null;
  const l = allSessions().filter(s => days.includes(s.day) && hasWork(s)).pop();
  if (!l) return days[0];
  return days[(days.indexOf(l.day) + 1) % days.length];
}
// Reopening mid-workout should land on today's workout, not the next one in rotation.
function defaultDay() {
  const t = allSessions().filter(s => s.d === today() && isDayId(s.day) && hasWork(s)).pop();
  return t ? t.day : nextDay();
}
function syncMode() { mode = (curDay && curDay.startsWith('m_')) || !progDays().length ? 'muscle' : 'plan'; }
// The workout as it should be shown: a saved session keeps the exercises it was done with.
function workout(dayId) {
  const w = buildWorkout(dayId, P());
  const s = SESS[curDate + '_' + dayId];
  if (s && Array.isArray(s.list) && s.list.length) {
    // Exercises already logged stay; untouched ones follow the person's current equipment.
    const touched = id => ((s.ex && s.ex[id]) || []).some(x => x.w !== '' || x.r !== '' || x.x);
    w.list = fit(s.list.filter(id => EX[id]), P(), w.group, touched);
  }
  return w;
}
function lastFor(exId) {
  const list = allSessions().filter(s => !(s.d === curDate && s.day === curDay) && s.d <= curDate && filled(s.ex && s.ex[exId]).length);
  return list.length ? { d: list[list.length - 1].d, sets: filled(list[list.length - 1].ex[exId]) } : null;
}
function e1rm(w, r) { return (w > 0 && r >= 1 && r <= 12) ? w * (1 + r / 30) : null; }
function curSession(create) {
  const k = curDate + '_' + curDay;
  if (!SESS[k] && create) SESS[k] = { k, d: curDate, day: curDay, ex: {}, list: workout(curDay).list };
  return SESS[k];
}
function exSets(exId, create) {
  const s = curSession(create); if (!s) return null;
  if (!s.ex[exId] && create) s.ex[exId] = [];
  return s.ex[exId];
}
function pad(arr, n) { while (arr.length < n) arr.push({ w: '', r: '', x: 0 }); }
function activeDates() {
  const set = new Set();
  allSessions().filter(hasWork).forEach(s => set.add(s.d));
  (S.runs || []).forEach(r => set.add(r.d));
  return set;
}
function weekStatus() {
  const m = {};
  allSessions().filter(hasWork).forEach(x => { const k = wkKey(x.d); m[k] = (m[k] || 0) + 1; });
  (S.runs || []).forEach(r => { const k = wkKey(r.d); m[k] = (m[k] || 0) + 1; });
  const G = goal(), cur = wkKey(today()), now = m[cur] || 0;
  let streak = 0;
  const t = new Date(cur + 'T00:00:00'); t.setDate(t.getDate() - 7);
  const key = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  while ((m[key(t)] || 0) >= G) { streak++; t.setDate(t.getDate() - 7); }
  if (now >= G) streak++;
  return { now, streak, goal: G };
}
const lightWeights = ex => ex.eq !== 'gym' && P().equip !== 'gym';
const quickWeights = ex => ((ex.eq === 'db' || ex.opt) && !ex.nw) ? (P().dbs || []).slice(0, 5) : [];

/* ---------- Today card (weekly schedule) ---------- */
function todayCard() {
  const p = P(), ws = weekStatus();
  const dow = (new Date().getDay() + 6) % 7;                 // 0 = Monday
  const monday = new Date(wkKey(today()) + 'T00:00:00');
  const act = activeDates();
  const dates = DAY_NAMES.map((_, i) => { const d = new Date(monday); d.setDate(d.getDate() + i); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
  const doneToday = act.has(today());
  const doneBefore = dates.slice(0, dow).filter(d => act.has(d)).length;
  // Only count planned days since the plan was set up, so nobody starts out "behind".
  const plannedBefore = p.set ? p.days.filter(d => d < dow && dates[d] >= (p.since || '')).length : 0;
  const behind = Math.max(0, plannedBefore - doneBefore);
  const planned = p.days.includes(dow);
  const nd = nextDay();
  let title, text, start = false;
  if (doneToday) { title = 'Done for today'; text = ws.now >= ws.goal ? 'Weekly goal hit. Nice work.' : 'Nice work. Recovery is part of the plan.'; }
  else if (planned) { title = 'Today: ' + (nd ? workoutName(nd) : 'pick a muscle group'); text = 'Planned training day. A run counts too.'; start = true; }
  else if (behind > 0 && ws.now < ws.goal) { title = 'Catch-up day'; text = `You're ${behind} behind this week. Any workout or run counts.`; start = true; }
  else { title = 'Rest day'; text = ws.now >= ws.goal ? 'Weekly goal hit. Enjoy the rest.' : 'A walk or easy run still counts toward your week.'; }
  const strip = DAY_NAMES.map((n, i) => `<div class="wd${p.days.includes(i) ? ' plan' : ''}${act.has(dates[i]) ? ' done' : ''}${i === dow ? ' now' : ''}"><span>${n.charAt(0)}</span><i></i></div>`).join('');
  return `<div class="card today"><div class="row sp" style="align-items:flex-start"><div style="flex:1;min-width:0"><h2>${esc(title)}</h2><p class="fine" style="margin:2px 0 0">${esc(text)}</p></div>${start ? '<button class="btn pri" data-act="starttoday">Start</button>' : ''}</div>
    <div class="week7" aria-label="This week">${strip}</div>
    <p class="fine" style="margin:8px 0 0"><b>${ws.now} of ${ws.goal}</b> this week${ws.streak ? ' · ' + ws.streak + ' week' + (ws.streak > 1 ? 's' : '') + ' in a row' : ''}</p></div>`;
}

/* ---------- Train tab ---------- */
function renderTrain() {
  const p = P(), days = progDays();
  if (curDay && !isDayId(curDay)) curDay = null;
  if (mode === 'plan' && !days.length) mode = 'muscle';
  let h = '';
  if (!p.set) h += `<div class="card setup"><h2>Set up your plan</h2><p class="fine" style="margin:4px 0 10px">Tell us where you train and which days, and we'll build your workouts. Takes 30 seconds.</p><button class="btn pri" data-act="openplan">Set up my plan</button></div>`;
  else if (!S.flags.hideBanner && allSessions().length < 6) {
    h += `<div class="banner"><b>New to this or coming back?</b> For the first 2–3 weeks, pick weights you could lift 3–4 more reps with than the target and stop 2–3 reps short of failure. Start running with run/walk intervals.<br><button data-act="hidebanner">Got it</button></div>`;
  }
  h += todayCard();
  const ws = weekStatus();
  if (ws.streak >= (S.flags.deloadAt || 0) + 4) {
    h += `<div class="banner"><b>Time for an easy week.</b> You've hit your goal ${ws.streak} weeks running. This week, do one fewer set on each exercise and keep runs short and easy. It protects your joints and lets the gains stick.<br><button data-act="hidedeload" data-n="${ws.streak}">Got it</button></div>`;
  }
  if (days.length) h += `<div class="seg" role="group" aria-label="How to pick a workout"><button data-mode="plan" aria-pressed="${mode === 'plan'}">My plan</button><button data-mode="muscle" aria-pressed="${mode === 'muscle'}">Pick a muscle</button></div>`;
  if (mode === 'plan') {
    const nd = nextDay();
    h += `<div class="days" style="grid-template-columns:repeat(${Math.min(days.length, 4)},1fr)" role="group" aria-label="Workout">` + days.map(d => { const w = buildWorkout(d, p); return `<button class="day" style="--c:${w.c}" data-day="${d}" aria-pressed="${d === curDay}"><span class="disc"></span>${esc(w.name)}<small>${d === nd ? 'up next' : esc(w.sub || '')}</small></button>`; }).join('') + `</div>`;
  } else {
    h += `<div class="groups" role="group" aria-label="Muscle group">` + GROUPS.map(g => `<button class="grp" style="--c:${g.c}" data-day="m_${g.id}" aria-pressed="${curDay === 'm_' + g.id}"><span class="disc"></span>${g.name}</button>`).join('') + `</div>`;
  }
  if (!curDay || (mode === 'plan' && curDay.startsWith('m_')) || (mode === 'muscle' && !curDay.startsWith('m_'))) {
    h += `<p class="empty center" style="margin:18px 0">${mode === 'muscle' ? 'Pick a muscle group to get a workout.' : 'Pick a workout above.'}</p>`;
    view.innerHTML = h; return;
  }
  const W = workout(curDay);
  const cs = curSession(false) || {};
  h += `<div class="card"><div class="row sp"><div style="min-width:0"><h2 style="color:${W.c}">${esc(W.name)}</h2></div><label class="f">Date<input type="date" id="dateIn" value="${curDate}" max="${today()}"></label></div>
    <div class="sum" id="sum" style="margin-top:8px"></div><p class="fine" style="margin:10px 0 0">${esc(W.note)}</p>
    <div class="fine" style="margin-top:10px">How do you feel today?</div><div class="chips" role="group" aria-label="How you feel" style="margin-top:6px">${['Good', 'OK', 'Beat up'].map(f => `<button class="chip" data-act="feel" data-f="${f}" aria-pressed="${cs.feel === f}">${f}</button>`).join('')}</div></div>`;
  W.list.forEach(id => {
    const ex = EX[id];
    const logged = (cs.ex && cs.ex[id]) || [];
    const count = Math.max(ex.sets, logged.length);
    const last = lastFor(id);
    const unit = ex.unit === 'sec' ? 'sec' : 'reps';
    const rng = ex.lo === ex.hi ? ex.lo : ex.lo + '–' + ex.hi;
    const touched = logged.some(s => s.w !== '' || s.r !== '' || s.x);
    h += `<section class="card ex" style="--c:${W.c}" data-exid="${id}"><div class="exhead"><h3>${esc(ex.name)}</h3>${touched ? '' : `<button class="btn sm ghost" data-act="swap" aria-label="Swap ${esc(ex.name)} for a different exercise">Swap</button>`}</div>`;
    h += `<div class="tgt">${ex.sets} × ${rng}${unit === 'sec' ? ' sec' : ''} · rest ${mmss(ex.rest)}</div>`;
    if (last) {
      const txt = last.sets.map(s => `${ex.nw ? '' : (s.w !== '' && s.w != null ? esc(s.w) : '0') + '×'}${esc(s.r)}`).join(', ');
      let sug;
      if (unit === 'reps') {
        const full = last.sets.length >= ex.sets && last.sets.every(s => num(s.r) >= ex.hi);
        if (full) sug = lightWeights(ex) ? ' · <b>All sets hit the top of the range. Slow the lowering to 3 seconds, or go heavier.</b>' : ' · <b>All sets hit the top of the range. Try +5 lb.</b>';
        else sug = ' · Beat the reps.';
      } else sug = ' · Try to beat that time.';
      h += `<div class="last">Last (${fmtD(last.d)}): ${txt}${sug}</div>`;
    }
    if (ex.tip) h += `<details><summary>Form cue</summary>${esc(ex.tip)}</details>`;
    h += `<div class="sethead"><span></span><span>${ex.nw ? '' : (ex.bw ? '+lb' : 'lb') + (ex.eq === 'db' ? ' per hand' : '')}</span><span></span><span>${unit}${ex.side ? ' / side' : ''}</span><span></span></div>`;
    for (let i = 0; i < count; i++) {
      const s = logged[i] || { w: '', r: '', x: 0 };
      const ph = last ? (last.sets[i] || last.sets[last.sets.length - 1]) : null;
      h += `<div class="set${s.x ? ' done' : ''}" data-i="${i}"><span class="n">${i + 1}</span>
        ${ex.nw ? '<span class="bwl">bodyweight</span>' : `<input class="w" inputmode="decimal" aria-label="Set ${i + 1} weight" placeholder="${ph ? esc(ph.w) : (ex.opt ? '0' : '')}" value="${esc(s.w)}">`}
        <span class="times">×</span>
        <input class="r" inputmode="numeric" aria-label="Set ${i + 1} ${unit}" placeholder="${ph ? esc(ph.r) : ''}" value="${esc(s.r)}">
        <button class="chk" data-act="chk" aria-label="Mark set ${i + 1} done" aria-pressed="${s.x ? 'true' : 'false'}">✓</button></div>`;
    }
    h += `<div class="mini">${quickWeights(ex).map(w => `<button class="btn sm" data-act="fillw" data-w="${esc(w)}">${esc(w)} lb</button>`).join('')}<button class="btn sm" data-act="addset">+ Set</button>${count > 1 ? '<button class="btn sm" data-act="rmset">− Set</button>' : ''}${last ? '<button class="btn sm" data-act="copylast">Fill from last time</button>' : ''}</div><div class="msg" data-msg></div></section>`;
  });
  if (p.lists && p.lists[curDay]) h += `<p class="center"><button class="link" data-act="resetworkout">Reset ${esc(W.name)} to the default exercises</button></p>`;
  h += `<div class="card"><h3>How did it go?</h3><label class="f" style="margin-top:8px">Effort<select id="sEff"><option value="">Pick one</option>${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<option value="${n}"${String(cs.eff) === String(n) ? ' selected' : ''}>${n}${n === 3 ? ' (easy)' : n === 6 ? ' (solid)' : n === 8 ? ' (hard)' : n === 10 ? ' (all out)' : ''}</option>`).join('')}</select></label><label class="f" style="margin-top:10px">Notes<input type="text" class="wide" id="sNote" maxlength="500" placeholder="Left knee tight, slept badly, felt strong" value="${esc(cs.note || '')}"></label><p class="fine" style="margin:8px 0 0">Aim for 6 or 7 most days. If every session is a 9 or 10, go lighter.</p></div>`;
  view.innerHTML = h;
  updateSummary();
}
function updateSummary() {
  const el = $('sum'); if (!el || !curDay) return;
  const sess = curSession(false); let done = 0, total = 0, vol = 0;
  workout(curDay).list.forEach(id => {
    const ex = EX[id];
    const l = (sess && sess.ex[id]) || []; total += Math.max(ex.sets, l.length);
    l.forEach(s => { if (s.x) done++; const w = num(s.w) || 0, r = num(s.r) || 0; if (ex.unit !== 'sec' && r > 0) vol += w * r; });
  });
  el.innerHTML = `<div><b>${done}/${total}</b> sets done</div>` + (P().equip === 'gym' || vol > 0 ? `<div><b>${fmtN(vol)}</b> lb volume</div>` : '');
}
function flashMsg(card, t) { const m = card && card.querySelector('[data-msg]'); if (m) { m.textContent = t; setTimeout(() => { if (m.textContent === t) m.textContent = ''; }, 3000); } }

/* ---------- Sound, vibration, screen wake ---------- */
// iOS only plays Web Audio from a context created during a tap, so one context is made on the first tap and reused.
// iPhone web apps cannot vibrate, and the ring/silent switch mutes these beeps.
let actx = null, wake = null;
function audioInit() {
  try {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    if (!actx) actx = new A();
    if (actx.state === 'suspended') actx.resume();
  } catch (e) { /* no audio */ }
}
function cue() {
  try { navigator.vibrate && navigator.vibrate([250, 120, 250]); } catch (e) { /* unsupported */ }
  try {
    if (!actx) return;
    const t = actx.currentTime;
    [0, 0.3].forEach(off => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t + off);
      g.gain.exponentialRampToValueAtTime(0.35, t + off + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.2);
      o.connect(g); g.connect(actx.destination); o.start(t + off); o.stop(t + off + 0.22);
    });
  } catch (e) { /* no audio */ }
}
async function wakeOn() {
  try { if ('wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { /* denied */ }
}
function wakeOff() { try { wake && wake.release(); } catch (e) { /* ignore */ } wake = null; }

/* ---------- Rest timer ---------- */
let tEnd = 0, tInt = null, tHide = null;
function startRest(sec) {
  clearTimeout(tHide); tEnd = Date.now() + sec * 1000;
  const el = $('timer'); el.classList.add('on'); el.classList.remove('go');
  $('tlabel').textContent = 'Rest';
  if (!tInt) tInt = setInterval(tick, 250);
  tick();
}
function tick() {
  const left = Math.ceil((tEnd - Date.now()) / 1000);
  if (left > 0) { $('tclock').textContent = mmss(left); return; }
  $('tclock').textContent = '0:00'; $('tlabel').textContent = 'Rest over. Next set.';
  $('timer').classList.add('go'); clearInterval(tInt); tInt = null;
  cue();
  tHide = setTimeout(stopRest, 8000);
}
function stopRest() { clearInterval(tInt); tInt = null; clearTimeout(tHide); $('timer').classList.remove('on', 'go'); }

/* ---------- Charts ---------- */
function lineChart(pts, opts) {
  opts = opts || {}; const W = 340, H = 170, L = 38, R = 10, T = 12, B = 26;
  if (!pts.length) return '';
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (x0 === x1) { x0 -= 86400000; x1 += 86400000; }
  const padY = Math.max((y1 - y0) * 0.15, opts.minPad || 1); y0 -= padY; y1 += padY;
  const X = x => L + (x - x0) / (x1 - x0) * (W - L - R), Y = y => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || 'Chart')}">`;
  for (let i = 0; i <= 3; i++) { const v = y0 + (y1 - y0) * i / 3, yy = Y(v); s += `<line class="gr" x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/><text x="${L - 6}" y="${yy + 4}" text-anchor="end">${Math.round(v * 10) / 10}</text>`; }
  const dstr = x => new Date(x).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  s += `<text x="${L}" y="${H - 6}">${dstr(Math.min(...xs))}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${dstr(Math.max(...xs))}</text>`;
  if (pts.length > 1) s += `<path class="ln" d="${pts.map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join(' ')}"/>`;
  if (pts.length <= 45) pts.forEach(p => { s += `<circle class="dot" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="3.5"/>`; });
  return s + '</svg>';
}

/* ---------- Run tab ---------- */
let RT = null, rtInt = null;
function rtStart() {
  audioInit(); wakeOn();
  const pl = runPlan((S.runs || []).length);
  RT = { ph: pl.phases, i: 0, end: Date.now() + pl.phases[0].s * 1000, paused: false, left: 0, total: pl.phases.reduce((a, p) => a + p.s, 0), done: false };
  cue();
  if (!rtInt) rtInt = setInterval(rtTick, 250);
  renderRun();
}
function rtTick() {
  if (!RT || RT.paused || RT.done) return;
  // Phase ends are chained, so time spent with the screen off is still counted correctly.
  let changed = false;
  while (Date.now() >= RT.end) {
    RT.i++; changed = true;
    if (RT.i >= RT.ph.length) {
      RT.done = true; clearInterval(rtInt); rtInt = null; wakeOff();
      runDraft.min = String(Math.round(RT.total / 60)); runDraft.sec = '0';
      cue(); if (tab === 'run') renderRun(); return;
    }
    RT.end += RT.ph[RT.i].s * 1000;
  }
  if (changed) { cue(); if (tab === 'run') renderRun(); return; }
  const c = $('rtClock'); if (c) c.textContent = mmss(Math.ceil((RT.end - Date.now()) / 1000));
}
function rtPause() {
  if (!RT || RT.done) return;
  if (!RT.paused) { RT.left = Math.ceil((RT.end - Date.now()) / 1000); RT.paused = true; wakeOff(); }
  else { RT.end = Date.now() + RT.left * 1000; RT.paused = false; wakeOn(); }
  renderRun();
}
function rtStop() { clearInterval(rtInt); rtInt = null; RT = null; wakeOff(); renderRun(); }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && RT && !RT.done && !RT.paused) { wakeOn(); rtTick(); }
});

function renderRun() {
  const runs = (S.runs || []).slice().sort((a, b) => a.d < b.d ? -1 : 1), n = runs.length, pl = runPlan(n);
  const now = new Date(today() + 'T00:00:00').getTime();
  const wkMi = runs.filter(r => now - new Date(r.d + 'T00:00:00').getTime() < 7 * 86400000).reduce((a, r) => a + r.mi, 0);
  const longest = runs.reduce((a, r) => Math.max(a, r.mi), 0);
  let h = `<div class="stats"><div class="stat"><b>${fmtN(wkMi)}</b><span>mi, last 7 days</span></div><div class="stat"><b>${n}</b><span>sessions logged</span></div><div class="stat"><b>${n ? fmtN(longest) : '–'}</b><span>longest (mi)</span></div></div>`;
  if (!RT) {
    h += `<div class="card rt left"><div class="fine">Session ${pl.step}</div><h2>${esc(pl.title)}</h2><p class="desc">${esc(pl.desc)}</p><button class="btn pri big" data-act="rtstart" style="width:100%">Start interval timer</button><p class="fine" style="margin:8px 0 0">Beeps at each switch and keeps the screen on. Turn off silent mode to hear the beeps.</p></div>`;
  } else if (RT.done) {
    h += `<div class="card rt"><h2>Session done</h2><p style="margin:6px 0">Total time ${mmss(RT.total)}. Add your distance below and save it.</p><button class="btn big" data-act="rtstop" style="width:100%">Close timer</button></div>`;
  } else {
    const p = RT.ph[RT.i], left = RT.paused ? RT.left : Math.ceil((RT.end - Date.now()) / 1000);
    const jogsLeft = RT.ph.filter((x, i) => i > RT.i && x.k === 'jog').length;
    h += `<div class="card rt ${p.k}"><div class="ph">${esc(p.l)}</div><div class="clk" id="rtClock">${mmss(left)}</div><div class="fine">Step ${RT.i + 1} of ${RT.ph.length}${jogsLeft ? ' · ' + jogsLeft + ' more jog' + (jogsLeft > 1 ? 's' : '') : ''}</div><div class="btns"><button class="btn big" data-act="rtpause">${RT.paused ? 'Resume' : 'Pause'}</button><button class="btn big" data-act="rtstop">Stop</button></div></div>`;
  }
  const d = runDraft;
  h += `<div class="card"><h2>Log a run or walk</h2><div class="row" style="margin-top:8px;align-items:flex-end">
    <label class="f">Date<input type="date" id="runD" value="${esc(d.d || today())}" max="${today()}"></label>
    <label class="f">Distance (mi)<input type="number" id="runMi" inputmode="decimal" step="0.01" min="0" placeholder="1.5" value="${esc(d.mi || '')}" style="width:110px"></label></div>
    <div class="row" style="margin-top:8px;align-items:flex-end">
    <label class="f">Minutes<input type="number" id="runMin" inputmode="numeric" min="0" placeholder="24" value="${esc(d.min || '')}" style="width:90px"></label>
    <label class="f">Seconds<input type="number" id="runSec" inputmode="numeric" min="0" max="59" placeholder="0" value="${esc(d.sec || '')}" style="width:90px"></label>
    <label class="f">Effort<select id="runEff">${['Easy', 'Moderate', 'Hard'].map(e => `<option${(d.eff || 'Easy') === e ? ' selected' : ''}>${e}</option>`).join('')}</select></label></div>
    <div class="row" style="margin-top:10px"><button class="btn pri" data-act="saverun">Save</button></div><div class="msg" id="runMsg"></div>
    <p class="fine" style="margin:0">Use distance from a watch, your phone's health app, or a map. Pace is figured for you.</p></div>`;
  if (runs.length) {
    h += `<div class="card"><h2>Distance per session</h2>${lineChart(runs.map(r => ({ x: new Date(r.d + 'T00:00:00').getTime(), y: r.mi })), { label: 'Distance per session in miles', minPad: 0.25 })}</div>`;
    h += `<div class="card"><h2>History</h2><ul class="list" style="margin-top:6px">` + runs.slice().reverse().map(r => `<li><span><b>${fmtD(r.d)}</b> · ${fmtN(r.mi)} mi in ${mmss(r.sec)}<br><span class="fine">${r.mi > 0 ? mmss(r.sec / r.mi) + ' /mi · ' : ''}${esc(r.eff || '')}</span></span><button class="x" data-act="delrun" data-id="${esc(r.id)}" aria-label="Delete run on ${fmtD(r.d)}">×</button></li>`).join('') + `</ul></div>`;
  }
  view.innerHTML = h;
}

/* ---------- Weight tab ---------- */
function renderWeight() {
  const bw = S.bw.slice().sort((a, b) => a.d < b.d ? -1 : 1);
  const last = bw[bw.length - 1], first = bw[0];
  let avg = null;
  if (last) { const cut = new Date(last.d + 'T00:00:00').getTime() - 6 * 86400000; const w = bw.filter(e => new Date(e.d + 'T00:00:00').getTime() >= cut); avg = w.reduce((a, e) => a + e.w, 0) / w.length; }
  let h = `<div class="stats">
    <div class="stat"><b>${last ? fmtN(last.w) : '–'}</b><span>current lb</span></div>
    <div class="stat"><b>${last && bw.length > 1 ? (last.w - first.w > 0 ? '+' : '') + fmtN(last.w - first.w) : '–'}</b><span>since ${first ? fmtD(first.d) : 'start'}</span></div>
    <div class="stat"><b>${avg !== null ? fmtN(avg) : '–'}</b><span>7-day avg</span></div></div>`;
  h += `<div class="card"><h2>Log a weigh-in</h2><div class="row" style="margin-top:8px;align-items:flex-end">
    <label class="f">Date<input type="date" id="bwDate" value="${today()}" max="${today()}"></label>
    <label class="f">Weight (lb)<input type="number" id="bwVal" inputmode="decimal" step="0.1" min="50" max="700" placeholder="lb" value="${last ? last.w : ''}" style="width:120px"></label>
    <label class="f">Waist (in), optional<input type="number" id="bwWaist" inputmode="decimal" step="0.1" min="15" max="80" placeholder="at belly button" style="width:150px"></label>
    <button class="btn pri" data-act="savebw">Save</button></div><div class="msg" id="bwMsg"></div>
    <p class="fine" style="margin:0">Same time of day (morning, before eating) keeps the trend readable. One entry per date; saving again replaces it.</p></div>`;
  let waist = '';
  const wl = bw.filter(e => e.wa);
  if (wl.length) { const a = wl[0], b = wl[wl.length - 1]; waist = `<p class="fine" style="margin:8px 0 0">Waist: <b>${fmtN(b.wa)} in</b>${wl.length > 1 ? ' (' + (b.wa - a.wa > 0 ? '+' : '') + fmtN(b.wa - a.wa) + ' since ' + fmtD(a.d) + ')' : ''}</p>`; }
  h += `<div class="card"><h2>Trend</h2>${bw.length ? lineChart(bw.map(e => ({ x: new Date(e.d + 'T00:00:00').getTime(), y: e.w })), { label: 'Body weight over time', minPad: 1 }) : '<p class="empty">No entries yet. Log your first weigh-in above.</p>'}${waist}</div>`;
  if (bw.length) {
    h += `<div class="card"><h2>Entries</h2><ul class="list" style="margin-top:6px">` + bw.slice().reverse().map(e => `<li><span>${fmtDL(e.d)}</span><span><b>${fmtN(e.w)} lb</b>${e.wa ? ' · ' + fmtN(e.wa) + ' in waist' : ''} <button class="x" data-act="delbw" data-d="${e.d}" aria-label="Delete entry for ${fmtD(e.d)}">×</button></span></li>`).join('') + `</ul></div>`;
  }
  view.innerHTML = h;
}


/* ---------- Progress tab ---------- */
function exHistory(exId) { return allSessions().map(s => ({ d: s.d, sets: filled(s.ex && s.ex[exId]) })).filter(x => x.sets.length); }
function renderProgress() {
  const sess = allSessions().filter(hasWork);
  const now = new Date(today() + 'T00:00:00').getTime();
  const wk = sess.filter(s => now - new Date(s.d + 'T00:00:00').getTime() < 7 * 86400000).length;
  let h = `<div class="stats"><div class="stat"><b>${sess.length}</b><span>workouts logged</span></div><div class="stat"><b>${wk}</b><span>in last 7 days</span></div><div class="stat"><b>${(S.runs || []).length}</b><span>runs logged</span></div></div>`;
  if (!progEx || !EX[progEx]) {
    const lastS = sess[sess.length - 1];
    progEx = lastS ? (Object.keys(lastS.ex).find(k => filled(lastS.ex[k]).length && EX[k]) || null) : null;
    if (!progEx) progEx = buildWorkout(nextDay() || 'm_full', P()).list[0] || 'pushup';
  }
  const ex = EX[progEx], hist = exHistory(progEx), isSec = ex.unit === 'sec';
  const shown = e => !e.dupOf || exHistory(e.id).length || e.id === progEx;
  h += `<div class="card"><h2>Exercise history</h2><label class="f" style="margin-top:8px">Exercise<select id="exSel">` + GROUPS.filter(g => g.id !== 'full').map(g => `<optgroup label="${g.name}">` + LIB.filter(e => e.m[0] === g.id && shown(e)).map(e => `<option value="${e.id}"${e.id === progEx ? ' selected' : ''}>${esc(e.name)}${exHistory(e.id).length ? ' •' : ''}</option>`).join('') + `</optgroup>`).join('') + `</select></label><p class="fine" style="margin:4px 0 0">• = you've logged it</p>`;
  if (!hist.length) h += `<p class="empty" style="margin-top:10px">Nothing logged for this exercise yet.</p>`;
  else {
    const useReps = isSec || ex.nw || hist.every(x => x.sets.every(s => !(num(s.w) > 0)));
    const pts = hist.map(x => ({ x: new Date(x.d + 'T00:00:00').getTime(), y: useReps ? Math.max(...x.sets.map(s => num(s.r) || 0)) : Math.max(...x.sets.map(s => num(s.w) || 0)) }));
    let bestW = null, best1 = null;
    hist.forEach(x => x.sets.forEach(s => {
      const w = num(s.w) || 0, r = num(s.r) || 0;
      if (!isSec && w > 0 && (!bestW || w > bestW.w || (w === bestW.w && r > bestW.r))) bestW = { w, r, d: x.d };
      const e = isSec ? null : e1rm(w, r); if (e && (!best1 || e > best1.e)) best1 = { e, d: x.d };
    }));
    h += `<p class="fine" style="margin:10px 0 0">${useReps ? (isSec ? 'Best hold (sec)' : 'Best reps') : 'Top set weight (lb)'} per workout</p>`;
    h += lineChart(pts, { label: 'Progress for ' + ex.name, minPad: useReps ? 1 : 2.5 });
    if (bestW || best1) h += `<div class="pr">${bestW ? `<div class="stat"><b>${fmtN(bestW.w)} × ${bestW.r}</b><span>heaviest set, ${fmtD(bestW.d)}</span></div>` : ''}${best1 && ex.eq === 'gym' ? `<div class="stat"><b>${Math.round(best1.e)} lb</b><span>best est. 1-rep max, ${fmtD(best1.d)}</span></div>` : ''}</div>`;
    h += `<ul class="list">` + hist.slice().reverse().slice(0, 12).map(x => `<li class="hist"><span><b>${fmtD(x.d)}</b></span><span style="text-align:right">${x.sets.map(s => `${ex.nw ? '' : esc(s.w === '' ? 0 : s.w) + '×'}${esc(s.r)}`).join(', ')}</span></li>`).join('') + `</ul>`;
  }
  h += `</div>`;
  const rs = allSessions().filter(x => x.eff || x.note || x.feel).slice(-8).reverse();
  if (rs.length) h += `<div class="card"><h2>Recent sessions</h2><ul class="list" style="margin-top:6px">` + rs.map(x => `<li class="hist"><span><b>${fmtD(x.d)}</b> ${esc(workoutName(x.day))}${x.feel ? ' · felt ' + esc(x.feel.toLowerCase()) : ''}${x.eff ? ' · effort ' + esc(x.eff) : ''}${x.note ? '<br>' + esc(x.note) : ''}</span></li>`).join('') + `</ul></div>`;
  h += `<p class="fine center">Back up or import your data from the account menu (top right).</p>`;
  view.innerHTML = h;
}

/* ---------- Navigation ---------- */
function render() {
  stopRest();
  document.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
  if (tab === 'train') renderTrain(); else if (tab === 'run') renderRun(); else if (tab === 'weight') renderWeight(); else renderProgress();
}

/* ---------- Export / import ---------- */
async function doExport() {
  flush();
  const data = JSON.stringify({ app: APP_NAME, exported: today(), bodyWeight: S.bw, runs: S.runs, workouts: allSessions() }, null, 2);
  const name = 'workout-tracker-' + today() + '.json';
  const file = new File([data], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return 'Shared. Save it to Files to keep a backup.'; }
    catch (e) { if (e && e.name === 'AbortError') return 'Export cancelled.'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return 'Downloaded ' + name + '.';
}
// Accepts exports from this app and from the earlier Claude version. Merges; never deletes.
function doImport(text) {
  let o;
  try { o = JSON.parse(text); } catch (e) { throw new Error('That file is not valid JSON.'); }
  if (!o || typeof o !== 'object' || (!Array.isArray(o.workouts) && !Array.isArray(o.bodyWeight) && !Array.isArray(o.runs))) throw new Error('That file is not a workout tracker backup.');
  let nb = 0, nr = 0, nw = 0;
  (o.bodyWeight || []).forEach(e => {
    if (!e || !isDate(e.d) || !(num(e.w) > 0)) return;
    S.bw = S.bw.filter(x => x.d !== e.d);
    const it = { d: e.d, w: num(e.w) }; if (num(e.wa) > 0) it.wa = num(e.wa);
    S.bw.push(it); nb++;
  });
  (o.runs || []).forEach(r => {
    if (!r || !isDate(r.d) || !(num(r.mi) > 0) || !(num(r.sec) > 0)) return;
    const id = String(r.id || (r.d + '-' + Math.random().toString(36).slice(2, 7))).slice(0, 40);
    S.runs = S.runs.filter(x => x.id !== id);
    S.runs.push({ id, d: r.d, mi: num(r.mi), sec: num(r.sec), eff: String(r.eff || 'Easy').slice(0, 20) }); nr++;
  });
  (o.workouts || []).forEach(w => {
    if (!w || !isDate(w.d) || !isDayId(w.day) || !w.ex || typeof w.ex !== 'object') return;
    const k = w.d + '_' + w.day, ex = {};
    for (const id in w.ex) {
      if (!EX[id] || !Array.isArray(w.ex[id])) continue;
      ex[id] = w.ex[id].slice(0, 20).map(s => ({ w: String(s && s.w != null ? s.w : '').slice(0, 8), r: String(s && s.r != null ? s.r : '').slice(0, 8), x: s && s.x ? 1 : 0 }));
    }
    const sess = { k, d: w.d, day: w.day, ex };
    if (Array.isArray(w.list)) { const l = w.list.filter(id => EX[id]).slice(0, 15); if (l.length) sess.list = l; }
    if (w.feel) sess.feel = String(w.feel).slice(0, 20);
    if (w.eff) sess.eff = String(w.eff).slice(0, 3);
    if (w.note) sess.note = String(w.note).slice(0, 500);
    SESS[k] = sess; dirty.add(k); nw++;
  });
  markDirty('meta');
  return `Imported ${nw} workout${nw === 1 ? '' : 's'}, ${nr} run${nr === 1 ? '' : 's'} and ${nb} weigh-in${nb === 1 ? '' : 's'}.`;
}

/* ---------- Account sheet ---------- */
let familyCache = null;
function openSheet(v) { sheetView = v === 'plan' ? 'plan' : 'main'; if (sheetView === 'plan') startPlanDraft(); $('sheet').hidden = false; renderSheet(); $('sheetClose').focus(); }
function closeSheet() { $('sheet').hidden = true; sheetView = 'main'; planDraft = null; $('acctBtn').focus(); }
function renderSheet() { if (sheetView === 'plan') renderPlanForm(); else renderAccount(); $('sheet').querySelector('.panel').scrollTop = 0; }
function planSummary() {
  const p = P(), pr = PROGRAMS[p.prog];
  return `${esc(pr.name)} · ${esc(EQUIP[p.equip].name)}<br>${p.days.map(d => DAY_NAMES[d]).join(', ')} (goal ${goal()} a week)`;
}
function renderAccount() {
  let h = `<h2>${me.role === 'local' ? 'This device' : esc(me.name || 'Your account')}</h2>`;
  if (me.role === 'local') h += `<p class="fine">Local mode: no sign-in, data stays in this browser. Add your Firebase settings to config.js to turn on accounts.</p>`;
  else h += `<p class="fine">${esc(me.email)}${me.role === 'owner' ? ' · family admin' : ''}</p>
    <form class="row" data-form="name" style="margin-top:8px;align-items:flex-end"><label class="f" style="flex:1">Display name<input type="text" name="name" maxlength="40" autocomplete="name" value="${esc(me.name || '')}"></label><button class="btn">Save</button></form>`;
  h += `<h3 style="margin-top:18px">My plan</h3><p class="fine">${P().set ? planSummary() : 'Not set up yet.'}</p><button class="btn" data-act="editplan">${P().set ? 'Edit my plan' : 'Set up my plan'}</button>`;
  h += `<h3 style="margin-top:18px">Your data</h3><p class="fine">Export a backup file, or import one, including an export from the earlier Claude version. Importing adds to your log and replaces entries with the same date.</p>
    <div class="row"><button class="btn" data-act="export">Export backup</button><label class="btn" for="importFile">Import backup</label><input type="file" id="importFile" accept="application/json,.json" hidden></div><div class="msg ok" id="dataMsg"></div>`;
  if (me.role === 'owner') {
    h += `<h3 style="margin-top:18px">Family</h3><p class="fine">People on this list can create an account with that email, verify it, and keep their own private log and plan. Nobody can see anyone else's data.</p><div id="famList"><p class="fine">Loading…</p></div>
      <form class="row" data-form="addfam" style="margin-top:8px;align-items:flex-end"><label class="f" style="flex:1">Add an email<input type="email" name="email" autocomplete="off" autocapitalize="none" placeholder="name@example.com"></label><button class="btn">Add</button></form><div class="msg" id="famMsg"></div>`;
  }
  if (me.role !== 'local') h += `<button class="btn" data-act="signout" style="margin-top:18px">Sign out</button>`;
  $('sheetBody').innerHTML = h;
  if (me.role === 'owner') loadFamily();
}

// "My plan" form. Edits a draft; nothing changes until Save.
function startPlanDraft() {
  const p = P();
  planDraft = { equip: p.equip, prog: p.prog, days: p.days.slice(), dbsText: (p.dbs || []).join(', ') };
}
function renderPlanForm() {
  const d = planDraft;
  const chip = (act, v, label, on) => `<button class="chip" data-act="${act}" data-v="${v}" aria-pressed="${on}">${label}</button>`;
  let h = `<h2>My plan</h2><p class="fine">Change this any time. Your history stays.</p>`;
  h += `<h3 class="q">Where do you work out?</h3><div class="chips">` + Object.keys(EQUIP).map(k => chip('pe', k, EQUIP[k].name, d.equip === k)).join('') + `</div>`;
  if (d.equip !== 'bw') h += `<label class="f" style="margin-top:12px">Dumbbells you have at home, in lb (optional)<input type="text" id="dbsIn" inputmode="decimal" placeholder="e.g. 10, 15, 25" value="${esc(d.dbsText)}"></label><p class="fine" style="margin:4px 0 0">Adds quick-fill buttons to dumbbell exercises.</p>`;
  h += `<h3 class="q">How do you want to train?</h3><div class="opts">` + Object.keys(PROGRAMS).filter(k => PROGRAMS[k].equip.includes(d.equip)).map(k => `<button class="opt" data-act="pp" data-v="${k}" aria-pressed="${d.prog === k}"><b>${esc(PROGRAMS[k].name)}</b><span>${esc(PROGRAMS[k].desc)}</span></button>`).join('') + `</div>`;
  h += `<p class="fine" style="margin:6px 0 0">You can always tap "Pick a muscle" for a one-off workout.</p>`;
  h += `<h3 class="q">Which days?</h3><div class="daypick">` + DAY_NAMES.map((n, i) => chip('pd', i, n.slice(0, 2), d.days.includes(i))).join('') + `</div>`;
  h += `<p class="fine" style="margin:6px 0 0">Your weekly goal is <b>${d.days.length || '–'}</b> session${d.days.length === 1 ? '' : 's'}. Runs and one-off workouts count.${d.days.length > 5 ? ' Build in at least one rest day.' : ''}</p>`;
  h += `<div class="msg" id="planMsg"></div><div class="row" style="margin-top:8px"><button class="btn pri" data-act="saveplan">Save plan</button><button class="btn" data-act="cancelplan">Cancel</button></div>`;
  if (Object.keys(P().lists || {}).length) h += `<p style="margin-top:16px"><button class="link" data-act="resetswaps">Undo all my exercise swaps</button></p>`;
  $('sheetBody').innerHTML = h;
}
function savePlan() {
  const d = planDraft, m = $('planMsg');
  if (!d.days.length) { m.textContent = 'Pick at least one day.'; return; }
  const dbs = [...new Set(String(d.dbsText || '').split(/[\s,;]+/).map(num).filter(x => x > 0 && x <= 300).map(x => Math.round(x * 2) / 2))].sort((a, b) => a - b).slice(0, 6);
  if (!PROGRAMS[d.prog].equip.includes(d.equip)) d.prog = 'full2';
  const p = P();
  S.profile = { ...p, set: true, since: p.since || today(), equip: d.equip, prog: d.prog, days: d.days.slice().sort(), dbs: d.equip === 'bw' ? [] : dbs };
  markDirty('meta');
  curDay = defaultDay(); syncMode();
  closeSheet(); tab = 'train'; render(); window.scrollTo(0, 0);
}
async function loadFamily() {
  const el = $('famList'); if (!el) return;
  try { familyCache = await be.getFamily(); paintFamily(); }
  catch (e) { el.innerHTML = `<p class="msg">Could not load the family list${e.code === 'timeout' ? ' (offline?)' : ''}.</p>`; }
}
function paintFamily() {
  const el = $('famList'); if (!el) return;
  el.innerHTML = familyCache.length ? `<ul class="list">` + familyCache.map(e => `<li><span>${esc(e)}</span><button class="x" data-act="rmfam" data-email="${esc(e)}" aria-label="Remove ${esc(e)}">×</button></li>`).join('') + `</ul>` : `<p class="empty">Just you so far.</p>`;
}
async function saveFamily(next, msg) {
  const m = $('famMsg');
  try { await be.setFamily(next); familyCache = next; paintFamily(); if (m) { m.className = 'msg ok'; m.textContent = msg; } }
  catch (e) { if (m) { m.className = 'msg'; m.textContent = e.code === 'permission-denied' ? 'Not allowed. Check OWNER_EMAIL in firestore.rules matches your email.' : 'Could not save. Check your connection.'; } }
}

/* ---------- Sign-in gate ---------- */
const AUTH_ERR = {
  'auth/invalid-credential': 'Email or password is wrong.',
  'auth/wrong-password': 'Email or password is wrong.',
  'auth/user-not-found': 'Email or password is wrong.',
  'auth/invalid-email': 'That email address looks wrong.',
  'auth/email-already-in-use': 'An account with that email already exists. Sign in instead.',
  'auth/weak-password': 'Use at least 8 characters.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
  'auth/network-request-failed': 'No connection. Check your signal and try again.',
  'auth/missing-password': 'Enter your password.'
};
const authMsg = e => AUTH_ERR[e && e.code] || ('Something went wrong' + (e && e.code ? ' (' + e.code + ')' : '') + '.');
let gateUser = null;

function showGate(kind, opts) {
  opts = opts || {};
  document.body.classList.toggle('gated', !!kind);
  if (!kind) { $('gate').innerHTML = ''; return; }
  stopRest();
  const email = opts.email || '';
  let h = `<div class="gatebox"><h1>${esc(APP_NAME)}</h1>`;
  if (kind === 'loading') h += `<p class="fine">Loading…</p>`;
  if (kind === 'signin') h += `<h2>Sign in</h2>
    <form data-form="signin"><label class="f">Email<input type="email" name="email" autocomplete="username" autocapitalize="none" required value="${esc(email)}"></label>
    <label class="f">Password<input type="password" name="pw" autocomplete="current-password" required></label>
    <button class="btn pri big">Sign in</button></form><div class="msg" id="gateMsg"></div>
    <div class="links"><button class="link" data-gate="signup">Create an account</button><button class="link" data-gate="reset">Forgot password?</button></div>`;
  if (kind === 'signup') h += `<h2>Create an account</h2><p class="fine">Your email needs to be on the family list first. Ask the family admin to add it.</p>
    <form data-form="signup"><label class="f">First name<input type="text" name="name" autocomplete="given-name" maxlength="40" required></label>
    <label class="f">Email<input type="email" name="email" autocomplete="username" autocapitalize="none" required value="${esc(email)}"></label>
    <label class="f">Password (8+ characters)<input type="password" name="pw" autocomplete="new-password" minlength="8" required></label>
    <button class="btn pri big">Create account</button></form><div class="msg" id="gateMsg"></div>
    <div class="links"><button class="link" data-gate="signin">I already have an account</button></div>`;
  if (kind === 'reset') h += `<h2>Reset your password</h2>
    <form data-form="reset"><label class="f">Email<input type="email" name="email" autocomplete="username" autocapitalize="none" required value="${esc(email)}"></label>
    <button class="btn pri big">Send reset link</button></form><div class="msg" id="gateMsg"></div>
    <div class="links"><button class="link" data-gate="signin">Back to sign in</button></div>`;
  if (kind === 'verify') h += `<h2>Check your email</h2><p>We sent a link to <b>${esc(email)}</b>. Tap it to verify your email, then come back here. Check spam if you don't see it.</p>
    <button class="btn pri big" data-act="verified">I've verified</button><div class="msg" id="gateMsg"></div>
    <div class="links"><button class="link" data-act="resend">Send the email again</button><button class="link" data-act="signout">Sign out</button></div>`;
  if (kind === 'notmember') h += `<h2>Almost there</h2><p>You're signed in as <b>${esc(email)}</b>, but that email isn't on the family list yet. Ask the family admin to add it, then tap Check again.</p>
    <button class="btn pri big" data-act="recheck">Check again</button><div class="msg" id="gateMsg"></div>
    <div class="links"><button class="link" data-act="signout">Sign out</button></div>`;
  if (kind === 'loaderr') h += `<h2>Can't load your log</h2><p>Connect to the internet once so this phone can download your data. After that it works offline.</p>
    <button class="btn pri big" data-act="recheck">Try again</button>
    <div class="links"><button class="link" data-act="signout">Sign out</button></div>`;
  h += `</div>`;
  $('gate').innerHTML = h;
  const first = $('gate').querySelector('input:not([value]),input[value=""],button.pri');
  if (first && kind !== 'loading') first.focus();
}
function gateMsg(t, ok) { const m = $('gateMsg'); if (m) { m.textContent = t; m.className = 'msg' + (ok ? ' ok' : ''); } }

// Decide what a signed-in person sees: verify screen, family check, or their log.
async function enter(user) {
  gateUser = user;
  if (!user) { teardown(); showGate('signin'); return; }
  if (!user.emailVerified) { showGate('verify', { email: user.email }); return; }
  showGate('loading');
  const flag = 'comeback-member:' + user.uid;
  let role;
  try {
    role = await be.membership(user, OWNER_EMAIL);
    try { if (role === 'none') localStorage.removeItem(flag); else localStorage.setItem(flag, role); } catch (e) { /* ignore */ }
  } catch (e) {
    try { role = localStorage.getItem(flag); } catch (x) { role = null; }  // offline: trust the last good check
    if (!role) { showGate('loaderr'); return; }
  }
  if (role === 'none') { showGate('notmember', { email: user.email }); return; }
  me = { uid: user.uid, email: user.email, name: user.displayName || '', role };
  store = be.userStore(user.uid);
  await startApp();
}
function teardown() {
  clearTimeout(flushT); if (store && dirty.size) flush();
  rtStop(); stopRest(); $('sheet').hidden = true;
  store = null; me = null; familyCache = null; resetState(); view.innerHTML = '';
}

async function startApp() {
  try { applyLoaded(await store.loadAll()); }
  catch (e) { showGate('loaderr'); return; }
  store.onStatus(st => { lastStoreStatus = st; showStoreStatus(); });
  curDay = defaultDay(); syncMode(); tab = 'train';
  $('acctBtn').textContent = (me.name || me.email || '·').trim().charAt(0).toUpperCase() || '·';
  showGate(null); render(); showStoreStatus();
}

/* ---------- Events ---------- */
document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('.tab'); if (!b) return; tab = b.dataset.tab; render(); window.scrollTo(0, 0);
});
$('timer').addEventListener('click', e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  if (a.dataset.act === 't30') { tEnd = Math.max(tEnd, Date.now()) + 30000; clearTimeout(tHide); $('timer').classList.remove('go'); $('tlabel').textContent = 'Rest'; if (!tInt) tInt = setInterval(tick, 250); tick(); }
  if (a.dataset.act === 'tskip') stopRest();
});
$('acctBtn').addEventListener('click', () => openSheet('main'));
$('sheetClose').addEventListener('click', closeSheet);
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });

view.addEventListener('input', e => {
  const t = e.target;
  if (t.matches('.set input')) {
    const row = t.closest('.set'), exId = t.closest('[data-exid]').dataset.exid, i = +row.dataset.i;
    const arr = exSets(exId, true); pad(arr, i + 1);
    arr[i][t.classList.contains('w') ? 'w' : 'r'] = t.value.trim().slice(0, 8);
    markDirty(curSession(true).k); updateSummary();
    const sw = t.closest('[data-exid]').querySelector('[data-act=swap]'); if (sw) sw.remove();   // can't swap once logging has started
  }
  if (t.id === 'sNote') { const ss = curSession(true); ss.note = t.value.slice(0, 500); markDirty(ss.k); }
  const m = { runD: 'd', runMi: 'mi', runMin: 'min', runSec: 'sec', runEff: 'eff' }[t.id]; if (m) runDraft[m] = t.value;
});
view.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'dateIn' && t.value) { curDate = t.value; render(); }
  if (t.id === 'exSel') { progEx = t.value; renderProgress(); }
  if (t.id === 'runEff') runDraft.eff = t.value;
  if (t.id === 'sEff') { const ss = curSession(true); ss.eff = t.value; markDirty(ss.k); }
});
view.addEventListener('click', e => {
  const modeB = e.target.closest('[data-mode]');
  if (modeB) {
    mode = modeB.dataset.mode;
    if (mode === 'plan' && (!curDay || curDay.startsWith('m_'))) curDay = defaultDay() && !defaultDay().startsWith('m_') ? defaultDay() : nextDay();
    if (mode === 'muscle' && curDay && !curDay.startsWith('m_')) curDay = null;
    renderTrain(); return;
  }
  const dayB = e.target.closest('[data-day]'); if (dayB) { curDay = dayB.dataset.day; renderTrain(); return; }
  const a = e.target.closest('[data-act]'); if (!a) return;
  const act = a.dataset.act, card = a.closest('[data-exid]');
  if (act === 'openplan') openSheet('plan');
  else if (act === 'starttoday') {
    const nd = nextDay();
    if (nd) { curDay = nd; mode = 'plan'; } else { mode = 'muscle'; if (!curDay || !curDay.startsWith('m_')) curDay = null; }
    curDate = today(); renderTrain();
    const target = view.querySelector('.ex') || view.querySelector('.groups'); if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  else if (act === 'hidebanner') { S.flags.hideBanner = true; markDirty('meta'); renderTrain(); }
  else if (act === 'hidedeload') { S.flags.deloadAt = +a.dataset.n; markDirty('meta'); renderTrain(); }
  else if (act === 'feel') { const ss = curSession(true); ss.feel = ss.feel === a.dataset.f ? '' : a.dataset.f; markDirty(ss.k); renderTrain(); }
  else if (act === 'swap') {
    const id = card.dataset.exid, W = workout(curDay);
    const alt = nextSwap(id, W.list, P(), W.group);
    if (!alt) { flashMsg(card, 'No other options for your equipment.'); return; }
    const list = W.list.map(x => x === id ? alt : x);
    const ss = curSession(true); ss.list = list; if (ss.ex[id] && !filled(ss.ex[id]).length) delete ss.ex[id];
    S.profile.lists = { ...(S.profile.lists || {}), [curDay]: list };   // remember the swap for next time
    markDirty(ss.k); markDirty('meta'); renderTrain();
    const nc = view.querySelector(`[data-exid="${alt}"]`); if (nc) nc.scrollIntoView({ block: 'nearest' });
  }
  else if (act === 'resetworkout') {
    const lists = { ...(S.profile.lists || {}) }; delete lists[curDay]; S.profile.lists = lists;
    const ss = curSession(false); if (ss && !hasWork(ss)) { delete ss.list; ss.list = buildWorkout(curDay, P()).list; markDirty(ss.k); }
    markDirty('meta'); renderTrain();
  }
  else if (act === 'chk') {
    audioInit();
    const row = a.closest('.set'), exId = card.dataset.exid, i = +row.dataset.i, ex = EX[exId];
    const arr = exSets(exId, true); pad(arr, i + 1);
    const last = lastFor(exId), ph = last ? (last.sets[i] || last.sets[last.sets.length - 1]) : null;
    if (!arr[i].x) {
      const wi = row.querySelector('.w'), ri = row.querySelector('.r');
      if (ph) {
        if (wi && arr[i].w === '') { arr[i].w = String(ph.w); wi.value = ph.w; }
        if (arr[i].r === '') { arr[i].r = String(ph.r); ri.value = ph.r; }
      }
      if (arr[i].r === '') { ri.focus(); return; }
      arr[i].x = 1; startRest(ex.rest);
    } else arr[i].x = 0;
    row.classList.toggle('done', !!arr[i].x); a.setAttribute('aria-pressed', !!arr[i].x);
    const sw = card.querySelector('[data-act=swap]'); if (sw) sw.remove();
    markDirty(curSession(true).k); updateSummary();
  }
  else if (act === 'fillw') {
    const id = card.dataset.exid, arr = exSets(id, true), n = Math.max(EX[id].sets, arr.length); pad(arr, n);
    for (let i = 0; i < n; i++) if (arr[i].w === '') arr[i].w = a.dataset.w;
    markDirty(curSession(true).k); renderTrain();
  }
  else if (act === 'addset') { const id = card.dataset.exid, arr = exSets(id, true); pad(arr, Math.max(EX[id].sets, arr.length) + 1); markDirty(curSession(true).k); renderTrain(); }
  else if (act === 'rmset') { const id = card.dataset.exid, arr = exSets(id, true), n = Math.max(EX[id].sets, arr.length); if (n > 1) { pad(arr, n); arr.pop(); markDirty(curSession(true).k); renderTrain(); } }
  else if (act === 'copylast') {
    const id = card.dataset.exid, last = lastFor(id); if (!last) return;
    const arr = exSets(id, true), n = Math.max(EX[id].sets, arr.length); pad(arr, n);
    for (let i = 0; i < n; i++) { const p = last.sets[i] || last.sets[last.sets.length - 1]; if (arr[i].w === '') arr[i].w = String(p.w); if (arr[i].r === '') arr[i].r = String(p.r); }
    markDirty(curSession(true).k); renderTrain();
  }
  else if (act === 'savebw') {
    const d = $('bwDate').value, w = num($('bwVal').value), wa = num($('bwWaist').value), m = $('bwMsg');
    if (!d) { m.textContent = 'Pick a date.'; return; }
    if (w === null || w < 50 || w > 700) { m.textContent = 'Enter a weight between 50 and 700 lb.'; return; }
    if (wa !== null && (wa < 15 || wa > 80)) { m.textContent = 'Waist should be 15 to 80 inches, or leave it blank.'; return; }
    S.bw = S.bw.filter(x => x.d !== d);
    const it = { d, w: Math.round(w * 10) / 10 }; if (wa > 0) it.wa = Math.round(wa * 10) / 10;
    S.bw.push(it); markDirty('meta'); renderWeight();
  }
  else if (act === 'delbw') { S.bw = S.bw.filter(x => x.d !== a.dataset.d); markDirty('meta'); renderWeight(); }
  else if (act === 'rtstart') rtStart();
  else if (act === 'rtpause') rtPause();
  else if (act === 'rtstop') rtStop();
  else if (act === 'saverun') {
    const m = $('runMsg'), d = runDraft.d || today(), mi = num(runDraft.mi), tot = (num(runDraft.min) || 0) * 60 + (num(runDraft.sec) || 0);
    if (mi === null || mi <= 0) { m.textContent = 'Enter a distance greater than 0.'; return; }
    if (tot <= 0) { m.textContent = 'Enter the time in minutes and seconds.'; return; }
    S.runs.push({ id: Date.now().toString(36), d, mi: Math.round(mi * 100) / 100, sec: tot, eff: runDraft.eff || 'Easy' });
    runDraft = {}; if (RT && RT.done) RT = null; markDirty('meta'); renderRun();
  }
  else if (act === 'delrun') { S.runs = S.runs.filter(r => r.id !== a.dataset.id); markDirty('meta'); renderRun(); }
});

// Account sheet and plan form
$('sheetBody').addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const act = a.dataset.act;
  if (act === 'export') { const m = $('dataMsg'); m.className = 'msg ok'; m.textContent = await doExport(); }
  else if (act === 'rmfam') { const em = a.dataset.email; if (confirm('Remove ' + em + ' from the family? Their data stays, but they lose access.')) saveFamily(familyCache.filter(x => x !== em), 'Removed ' + em + '.'); }
  else if (act === 'signout') { closeSheet(); if (be) be.signOutUser(); }
  else if (act === 'editplan') { sheetView = 'plan'; startPlanDraft(); renderSheet(); }
  else if (act === 'pe') { planDraft.equip = a.dataset.v; if (!PROGRAMS[planDraft.prog].equip.includes(planDraft.equip)) planDraft.prog = 'full2'; renderPlanForm(); }
  else if (act === 'pp') { planDraft.prog = a.dataset.v; renderPlanForm(); }
  else if (act === 'pd') { const v = +a.dataset.v, ds = planDraft.days; planDraft.days = ds.includes(v) ? ds.filter(x => x !== v) : ds.concat(v).sort(); renderPlanForm(); }
  else if (act === 'saveplan') savePlan();
  else if (act === 'cancelplan') { if (P().set) { sheetView = 'main'; planDraft = null; renderSheet(); } else closeSheet(); }
  else if (act === 'resetswaps') { if (confirm('Go back to the default exercises in every workout?')) { S.profile.lists = {}; markDirty('meta'); renderPlanForm(); if (tab === 'train') renderTrain(); } }
});
$('sheetBody').addEventListener('input', e => { if (e.target.id === 'dbsIn' && planDraft) planDraft.dbsText = e.target.value.slice(0, 60); });
$('sheetBody').addEventListener('change', e => {
  if (e.target.id !== 'importFile') return;
  const f = e.target.files && e.target.files[0], m = $('dataMsg'); if (!f) return;
  if (f.size > 5 * 1024 * 1024) { m.className = 'msg'; m.textContent = 'That file is too large to be a backup.'; return; }
  const rd = new FileReader();
  rd.onload = () => { try { m.className = 'msg ok'; m.textContent = doImport(String(rd.result)); render(); } catch (err) { m.className = 'msg'; m.textContent = err.message; } e.target.value = ''; };
  rd.readAsText(f);
});
$('sheetBody').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, kind = f.dataset.form;
  if (kind === 'name') {
    const n = f.elements.namedItem('name').value.trim(); if (!n) return;
    try { await be.setName(n); me.name = n; $('acctBtn').textContent = n.charAt(0).toUpperCase(); renderAccount(); } catch (err) { /* keep form */ }
  }
  if (kind === 'addfam') {
    const em = f.elements.namedItem('email').value.trim().toLowerCase(), m = $('famMsg');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { m.className = 'msg'; m.textContent = 'Enter a valid email.'; return; }
    if (familyCache === null) { m.className = 'msg'; m.textContent = 'Family list has not loaded yet.'; return; }
    if (familyCache.includes(em) || em === OWNER_EMAIL.toLowerCase()) { m.className = 'msg'; m.textContent = 'Already on the list.'; return; }
    if (familyCache.length >= 50) { m.className = 'msg'; m.textContent = 'The list is full (50).'; return; }
    await saveFamily(familyCache.concat(em), 'Added ' + em + '. They can now create an account.');
    f.elements.namedItem('email').value = '';
  }
});

// Sign-in gate
$('gate').addEventListener('click', async e => {
  const g = e.target.closest('[data-gate]');
  if (g) { const em = $('gate').querySelector('input[name=email]'); showGate(g.dataset.gate, { email: em ? em.value : '' }); return; }
  const a = e.target.closest('[data-act]'); if (!a) return;
  if (a.dataset.act === 'signout') { be.signOutUser(); return; }
  if (a.dataset.act === 'resend') { try { await be.resendVerification(); gateMsg('Sent. Check your inbox.', true); } catch (err) { gateMsg(authMsg(err)); } return; }
  if (a.dataset.act === 'verified') {
    try { const u = await be.refreshUser(); if (u && u.emailVerified) enter(u); else gateMsg("Not verified yet. Tap the link in the email first."); } catch (err) { gateMsg(authMsg(err)); }
    return;
  }
  if (a.dataset.act === 'recheck') { try { const u = await be.refreshUser(); enter(u || gateUser); } catch (err) { enter(gateUser); } }
});
$('gate').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, kind = f.dataset.form, btn = f.querySelector('button');
  btn.disabled = true; gateMsg('');
  try {
    if (kind === 'signin') await be.signIn(f.elements.namedItem('email').value, f.pw.value);   // onUser() takes it from here
    if (kind === 'signup') { if (f.pw.value.length < 8) throw { code: 'auth/weak-password' }; await be.signUp(f.elements.namedItem('name').value, f.elements.namedItem('email').value, f.pw.value); }
    if (kind === 'reset') { await be.resetPassword(f.elements.namedItem('email').value); gateMsg('If that email has an account, a reset link is on its way.', true); }
  } catch (err) {
    if (kind === 'reset' && err && err.code === 'auth/user-not-found') gateMsg('If that email has an account, a reset link is on its way.', true);
    else gateMsg(authMsg(err));
  } finally { btn.disabled = false; }
});

/* ---------- Boot ---------- */
document.title = APP_NAME;
$('appName').textContent = APP_NAME;
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => { /* offline install unavailable */ });

(async function boot() {
  if (!FIREBASE_CONFIG) {
    me = { role: 'local', name: '', email: '' };
    store = localStore('local');
    await startApp();
    $('acctBtn').textContent = '⚙';
    return;
  }
  showGate('loading');
  try {
    be = await import('./backend.js');
    be.init(FIREBASE_CONFIG);
    be.onUser(u => { enter(u); });
  } catch (e) {
    $('gate').innerHTML = `<div class="gatebox"><h1>${esc(APP_NAME)}</h1><p class="msg">Could not start: ${esc(e.message || e)}. Check FIREBASE_CONFIG in js/config.js.</p></div>`;
  }
})();
