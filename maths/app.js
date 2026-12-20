/* Isla's Maths: a daily study app for Cambridge IGCSE Mathematics (0580).
   The maths twin of Isla's Science (islamurray.com/science), built from the same proven pieces: a daily plan,
   a streak, three explanation levels, spaced review, a mini exam after every five lessons, monthly tests in exam format, help after a
   wrong answer, What's helping, and a parent view. New for maths: a placement check that decides which
   catch-up lessons she needs, worked examples that fade out step by step, questions made fresh each time by
   the generators in gen.js (answered on a keypad), and questions done on paper and marked against mark points.
   Everything works offline. Progress lives on the phone and is copied to a Google Sheet when online. */
'use strict';

const VERSION = '20261221-095922';
// the science app shares this origin (islamurray.com), so every key here starts with isla-maths-
const LS_STATE = 'isla-maths-v1';
const LS_KEY = 'isla-maths-key';
const LS_PARENT = 'isla-maths-parent';
const LS_SYNC = 'isla-maths-sync';
const LS_PARENT_CACHE = 'isla-maths-parent-cache';
const LS_TEST = 'isla-maths-test-draft'; // a monthly test in progress, so closing the app loses nothing
const LS_PLACE = 'isla-maths-placement-draft'; // the placement check in progress
const SS_LINKED = 'isla-maths-linked';
const LS_SCIENCE = 'isla-science-v1'; // the science app's progress: only ever read, for the "Science today" line
const LS_GATE = 'isla-maths-gate'; // the laptop lock as the sheet last reported it (the science app reads it too)
const INTERVALS = [1, 3, 7, 14, 30, 60]; // days until an item comes back, by box
const REVIEW_LIMIT = 8;
const QUIZ_SIZE = 10;
const TURN_SIZE = 5; // questions in a lesson's Your turn
const STRANDS = ['Basics', 'Number', 'Algebra', 'Geometry', 'Data'];

let COURSE = null, S = null, MODE = 'student', RUN = null, GATE = null;
const LESSONS = {};
let hadController = false, updateWaiting = false;

/* ---------------- small helpers ---------------- */
const app = () => document.getElementById('app');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const M = (s) => G.mtx(s == null ? '' : String(s)); // maths markup ({3/4}, **bold**) to HTML; escapes everything else
const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => isoDate(new Date());
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return isoDate(d); };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmt = (s, withYear) => { const d = parseISO(s); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`; }; // a DATE, never a number
const fmtTime = (ts) => { const d = new Date(ts); let h = d.getHours(); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${pad(d.getMinutes())}${ap}`; };
const ago = (ts) => {
  if (!ts) return 'never';
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24); return `${d} day${d === 1 ? '' : 's'} ago`;
};
const pct = (a, b) => (b ? Math.round((100 * a) / b) : null);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = (o) => JSON.parse(JSON.stringify(o));
function shuffle(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
const weekStart = (s) => { const d = parseISO(s); const off = (d.getDay() + 6) % 7; d.setDate(d.getDate() - off); return isoDate(d); };
const rndSeed = () => 1 + Math.floor(Math.random() * 2147483646);
function hashSeed(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) || 1; }
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

let toastTimer = null;
function toast(msg, action) {
  const t = document.getElementById('toast');
  t.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button type="button">${esc(action.label)}</button>` : '');
  if (action) t.querySelector('button').onclick = () => { t.classList.remove('show'); guard(action.fn)(); };
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), action ? 6000 : 3200);
}
function guard(fn) {
  return (...args) => {
    try { const r = fn(...args); if (r && r.catch) r.catch(report); return r; } catch (e) { report(e); }
  };
}
function report(e) { console.error(e); toast('Something went wrong: ' + (e && e.message ? e.message : e)); }

// The rewards layer (points, the lucky dip, the slalom: projects/learning-rewards/isla/fun.js, built in as fun.js).
// Lessons never depend on it: every call goes through here, and a missing file or a fault inside it gives nothing.
const fun = (name, ...args) => { try { return typeof FUN !== 'undefined' && FUN[name] ? FUN[name](...args) : ''; } catch (e) { console.error(e); return ''; } };
const funParent = (st) => { const line = fun('parentLine', st); return line ? `<div class="card small" style="margin-bottom:14px">${esc(line)}</div>` : ''; };

async function loadJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`could not load ${url} (${r.status})`);
  return r.json();
}
async function getLesson(id) {
  if (!LESSONS[id]) LESSONS[id] = await loadJSON(`lessons/${id}.json`);
  return LESSONS[id];
}
const lessonMeta = (id) => COURSE.lessons.find((l) => l.id === id);
const testMeta = (id) => (COURSE.tests || []).find((t) => t.id === id);
const skillTitle = (k) => (G.SK[k] ? G.SK[k].title : k);
const skillLesson = (k) => (COURSE.skillLesson || {})[k] || null; // the lesson that teaches a skill, for "Explain it simply"
const strandOf = (l) => (l ? l.strand : '');
const strandLabel = (l) => (!l ? '' : l.kind === 'start' || l.kind === 'placement' ? 'Start here' : l.kind === 'catchup' ? 'Back to basics' : l.kind === 'paper-sit' || l.kind === 'paper-mark' ? 'Past papers' : l.strand);
const isPaperItem = (l) => !!l && (l.kind === 'paper-sit' || l.kind === 'paper-mark');
// past papers start on COURSE.papersFrom (Mon 2 Aug 2027), never earlier, however far ahead she is
const paperWait = (l, t = today()) => isPaperItem(l) && !!COURSE.papersFrom && t < COURSE.papersFrom;

/* ---------------- state ---------------- */
function blankState() {
  return { v: 1, created: Date.now(), updatedAt: 0,
    profile: { name: 'Isla', start: null, days: [1, 2, 3, 4, 5], daysOff: [] },
    lessons: {}, items: {}, sessions: [], quizzes: [], flags: [],
    misses: [], followups: [], // what she does after a miss, and how it went the next time
    placement: null, papers: [],
    offAsks: [], // days off she has asked Dad for (the lock only counts the ones he approves)
    help: [] }; // the Needs help list: things missed more than once
}
function loadState() {
  try {
    const raw = localStorage.getItem(LS_STATE);
    if (raw) { const s = JSON.parse(raw); return Object.assign(blankState(), s, { profile: Object.assign(blankState().profile, s.profile || {}) }); }
  } catch (e) { console.error(e); }
  return blankState();
}
function save(sync = true) {
  S.updatedAt = Date.now();
  localStorage.setItem(LS_STATE, JSON.stringify(S));
  if (!syncMeta().dirtySince) setSyncMeta({ dirtySince: S.updatedAt });
  if (sync) scheduleSync();
}
const syncMeta = () => { try { return JSON.parse(localStorage.getItem(LS_SYNC)) || {}; } catch (e) { return {}; } };
const setSyncMeta = (m) => { localStorage.setItem(LS_SYNC, JSON.stringify(Object.assign(syncMeta(), m))); paintSyncPill(); };
const hasProgress = (s) => s && (Object.keys(s.lessons || {}).length || (s.sessions || []).length || s.placement);

/* ---------------- the laptop lock ----------------
   Andrew's rule (8 December 2026): Isla has all day to do each weekday's maths lesson and science lesson. From
   midnight, if any lesson up to yesterday is still not done in either subject, her laptop loses nearly all of the
   internet until she catches up; these apps, Google and WhatsApp keep working. The sheet script works it out and
   switches NextDNS; the app only shows it. While the lock is on, the plan here follows the lock's own rules:
   Monday to Friday from the course start, less the days off Dad approves, so the app and the lock always agree. */
function loadGate() { try { GATE = JSON.parse(localStorage.getItem(LS_GATE)); } catch (e) { GATE = null; } }
function setGate(g) {
  if (g === undefined) return; // an answer from a sheet script without the lock says nothing about it
  GATE = g ? Object.assign({}, g, { got: Date.now() }) : null;
  try { if (GATE) localStorage.setItem(LS_GATE, JSON.stringify(GATE)); else localStorage.removeItem(LS_GATE); } catch (e) { /* kept in memory */ }
}
const lockOn = () => !!(GATE && GATE.on);
const approvedOff = () => (lockOn() ? Object.keys(GATE.off || {}).filter((d) => GATE.off[d] === true).sort() : []);
const planStart = (st = S) => (lockOn() ? COURSE.start : st.profile.start || COURSE.start);
const planDays = (st = S) => (lockOn() ? [1, 2, 3, 4, 5] : st.profile.days);
// weekends count too from COURSE.weekendsFrom while the lock is on (Andrew, 19 December 2026), as in the lock's own rule
const dayInPlan = (d, st = S) => planDays(st).includes(parseISO(d).getDay()) || (lockOn() && !!COURSE.weekendsFrom && d >= COURSE.weekendsFrom);
const planOff = (st = S) => (lockOn() ? approvedOff() : st.profile.daysOff || []);

/* ---------------- the plan ----------------
   COURSE.lessons is every item in order: the placement check (PC), Start here (S00), the catch-up lessons (K01 to
   K11), the syllabus lessons, then the past-paper days. A catch-up lesson the placement check says she does not
   need, and that she has not put back, is out of her plan: it never counts as due, behind or ahead. */
const inPlan = (l, st = S) => !!l && !(l.kind === 'catchup' && st.placement && st.placement.chosen && st.placement.chosen[l.id] === false);
const planList = (st = S) => COURSE.lessons.filter((l) => inPlan(l, st));
const isDone = (id, st = S) => !!(st.lessons[id] && st.lessons[id].done);
const doneIds = (st = S) => Object.keys(st.lessons).filter((id) => st.lessons[id].done);
const startDate = () => planStart();
const breakOn = (d) => (COURSE.breaks || []).find((b) => d >= b.from && d <= b.to);
function isStudyDay(d, st = S) {
  return dayInPlan(d, st) && !breakOn(d) && !planOff(st).includes(d);
}
function studyDaysBetween(from, to, st = S) {
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (isStudyDay(d, st)) n++;
  return n;
}
const lessonDoneOn = (d, st = S) => (st.sessions || []).some((x) => x.date === d && x.kind === 'lesson');
function counts(st = S) {
  const pl = planList(st);
  return { done: pl.filter((l) => isDone(l.id, st)).length, total: pl.length,
    lessonsDone: pl.filter((l) => !isPaperItem(l) && isDone(l.id, st)).length, lessonsTotal: pl.filter((l) => !isPaperItem(l)).length };
}
function doable(st = S) {
  // she works through the plan in order, so nothing past the first lesson still being written can be expected of her
  // (the lock counts the same way)
  const pl = planList(st);
  let stop = pl.findIndex((l) => !l.ready && !isDone(l.id, st));
  if (stop < 0) stop = pl.length;
  const out = { lessons: 0, papers: 0 };
  pl.forEach((l, i) => { if (isDone(l.id, st) || i < stop) out[isPaperItem(l) ? 'papers' : 'lessons']++; });
  return out;
}
function expectedBy(upTo, st = S) {
  // items the plan expects done by the end of upTo (the lock counts the same way)
  const start = planStart(st), can = doable(st), pf = COURSE.papersFrom;
  if (upTo < start) return 0;
  if (!pf) return Math.min(studyDaysBetween(start, upTo, st), can.lessons + can.papers);
  // one item per study day, except that past papers wait for August: before then the plan expects at most
  // every lesson, so finishing early never turns into "behind" over June and July
  const before = studyDaysBetween(start, upTo < pf ? upTo : addDays(pf, -1), st);
  const after = upTo >= pf ? studyDaysBetween(pf > start ? pf : start, upTo, st) : 0;
  return Math.min(before, can.lessons) + Math.min(after, can.papers);
}
function status(st = S) {
  const t = today(), start = planStart(st);
  const done = counts(st).done;
  const todayStudy = t >= start && isStudyDay(t, st);
  const todayDone = lessonDoneOn(t, st);
  const upTo = todayStudy && !todayDone ? addDays(t, -1) : t;
  const expected = expectedBy(upTo, st);
  return { done, expected, diff: done - expected, todayStudy, todayDone, before: t < start };
}
function statusChip(st = S) {
  const s = status(st);
  if (s.before) return `<span class="chip acc">Starts ${fmt(planStart(st))}</span>`;
  if (s.diff === 0) return '<span class="chip ok">On track</span>';
  if (s.diff > 0) return `<span class="chip ok">${s.diff} ahead</span>`;
  return `<span class="chip ${s.diff <= -3 ? 'bad' : 'warn'}">${-s.diff} behind</span>`;
}
function nextLesson(st = S) { return planList(st).find((l) => !isDone(l.id, st)); }
function projection(st = S) {
  // walk forward through study days, one item each, from today (or the start date)
  const remaining = planList(st).filter((l) => !isDone(l.id, st));
  const t = today(), start = planStart(st);
  let d = t < start ? start : t;
  if (lessonDoneOn(t, st) && d === t) d = addDays(d, 1);
  const dates = {};
  let g = 0;
  for (const l of remaining) {
    if (isPaperItem(l) && COURSE.papersFrom && d < COURSE.papersFrom) d = COURSE.papersFrom;
    while (!isStudyDay(d, st) && g++ < 3000) d = addDays(d, 1);
    dates[l.id] = d; d = addDays(d, 1);
  }
  const last = (pred) => { const r = remaining.filter(pred); return r.length ? dates[r[r.length - 1].id] : null; };
  // finish: the last new lesson (the target is the end of July); papers: the first past-paper day; end: the last one
  const anyLeft = remaining.some((l) => !isPaperItem(l));
  const finish = anyLeft ? last((l) => !isPaperItem(l)) : (doneIds(st).length ? today() : null);
  const end = remaining.length ? dates[remaining[remaining.length - 1].id] : null;
  const firstPaper = planList(st).find(isPaperItem);
  const papers = firstPaper ? ((st.lessons[firstPaper.id] || {}).done || dates[firstPaper.id] || null) : null;
  return { dates, finish, end, papers };
}

/* ---------------- streak ----------------
   A day counts when Isla does a new lesson, the placement check, a past-paper day or a monthly test. When no new
   lesson is waiting for her (the next one is still being written, or the course is finished), her review or
   mini exam counts instead. Weekends, days off, breaks and days before the plan starts never break the run,
   and a session on one of them adds a bonus day. Worked out from her history each time, so it is the same on
   every device. */
const STREAK_MILESTONES = { 5: 'The habit is forming.', 10: 'Double figures.', 15: '', 20: 'This is a real habit now.', 25: '', 30: '', 40: '', 50: 'That is serious consistency.', 60: '', 75: '', 100: 'One hundred. That is how exams get won.', 125: '', 150: '' };
const STREAK_RULES = 'A day counts when you do a new lesson, a past-paper day or a monthly test. Days off and breaks never break your streak, and a lesson on one of those days adds a bonus day. If there is no new lesson waiting for you, your review counts instead.';
const plannedDay = (d, st = S) => d >= planStart(st) && isStudyDay(d, st);
const lessonWaiting = (st = S) => { const n = nextLesson(st); return !!(n && n.ready && !paperWait(n)); };
function streakDays(st = S) {
  const days = new Set();
  for (const x of st.sessions || []) if (x.kind === 'lesson' || (x.kind === 'review' && x.noLesson)) days.add(x.date);
  for (const q of st.quizzes || []) if (q.kind === 'month' || q.noLesson) days.add(q.date);
  return days;
}
function streakInfo(st = S) {
  const t = today(), days = streakDays(st), first = [...days].sort()[0];
  let now = 0, best = 0;
  if (first) {
    for (let d = first, g = 0; d <= t && g < 4000; d = addDays(d, 1), g++) {
      if (days.has(d)) { now++; if (now > best) best = now; }
      else if (d < t && plannedDay(d, st)) now = 0; // a missed study day ends the run; today is not over yet
    }
  }
  return { now, best, days, today: days.has(t), todayPlanned: plannedDay(t, st) };
}
const streak = (st = S) => streakInfo(st).now;
const nextMilestone = (n) => Object.keys(STREAK_MILESTONES).map(Number).find((m) => m > n);
function recentDaysOff(st = S) {
  const t = today(), from = addDays(t, -27);
  return planOff(st).filter((d) => d >= from && d <= t && dayInPlan(d, st) && !breakOn(d)).sort();
}
const flame = (n) => `<svg class="flame${n ? '' : ' cold'}" viewBox="0 0 24 24" aria-hidden="true"><path class="o" d="M12 1.5C12.8 4.6 15.6 6.6 17.3 9.3c1.8 2.8 2.1 6.6.1 9.4-1.9 2.8-5.7 3.9-8.8 2.6C5.4 20 3.6 16.4 4.5 13c.5-2 1.9-3.6 3.3-5 .1 1.6.8 3 2 3.7C9.5 8 10.4 4.4 12 1.5z"/><path class="i" d="M12.3 11.2c1.3 1.5 2.9 3 2.8 5.2-.1 2.2-1.9 3.8-3.9 3.6-2-.2-3.3-2.2-2.8-4.1.3-1.1 1.1-2 1.8-2.8.2.8.7 1.5 1.4 1.8-.4-1.3-.1-2.6.7-3.7z"/></svg>`;
const DAY_WORDS = { done: 'done', off: 'day off', rest: 'no session planned', todo: 'to do today', missed: 'missed', plan: 'planned' };
function dayState(d, st, info, t) {
  if (info.days.has(d)) return 'done';
  if (planOff(st).includes(d) && dayInPlan(d, st) && !breakOn(d)) return 'off';
  if (!plannedDay(d, st)) return 'rest';
  if (d === t) return 'todo';
  return d < t ? 'missed' : 'plan';
}
function streakWeeks(st, info, weeks) {
  // Monday-to-Sunday rows ending with this week; each circle is a date
  const t = today(), first = addDays(weekStart(t), -7 * (weeks - 1)), col = (parseISO(t).getDay() + 6) % 7;
  let html = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => `<span class="dl${i === col ? ' now' : ''}">${x}</span>`).join('');
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(first, i), s = dayState(d, st, info, t);
    html += `<span class="sd ${s}${d === t ? ' is-today' : ''}" title="${fmt(d)}: ${DAY_WORDS[s]}">${parseISO(d).getDate()}</span>`;
  }
  return `<div class="wk">${html}</div>`;
}
function streakMessage(info, st = S) {
  const s = status(st), what = lessonWaiting(st) ? 'lesson' : 'review', nx = nextMilestone(info.now);
  if (info.today) return info.now === 1 ? 'Day one done. Your next study day makes it two.' : `Today counts.${nx ? ` ${nx - info.now} more to reach ${nx}.` : ''}`;
  if (s.before && !info.now) return `Your plan starts ${fmt(planStart(st))}. Starting before then starts your streak early.`;
  if (info.todayPlanned) return info.now ? `Do today's ${what} to make it ${info.now + 1}.` : info.best ? `Start a new run today. Your best is ${info.best}.` : `Do today's ${what} to start your streak.`;
  return info.now ? `No session planned today, so your streak is safe. A ${what} today adds a bonus day.` : `No session planned today. A ${what} today starts your streak.`;
}
function streakCard(st = S) {
  const info = streakInfo(st);
  const best = info.now > 1 && info.now === info.best ? '<span class="chip acc">Best yet</span>' : info.best ? `<span class="small muted">Best ${info.best}</span>` : '';
  return `<div class="card streak">
      <div class="streak-head"><div class="streak-num">${flame(info.now)}<b>${info.now}</b><span>day streak</span></div>${best}</div>
      ${streakWeeks(st, info, 1)}
      <p class="small" style="margin-top:10px">${streakMessage(info, st)}</p>
      <details class="how"><summary class="link dim tiny">How the streak works</summary><p class="tiny muted">${STREAK_RULES}</p></details>
    </div>`;
}
function streakNote(before) {
  // shown on a Done screen when that session is the one that made today count
  if (!before) return '';
  const info = streakInfo();
  if (!info.today || before.today) return '';
  const newBest = info.now > 1 && info.now === info.best && info.best > before.best;
  const ms = STREAK_MILESTONES[info.now];
  return `<div class="streak-done">${flame(info.now)}<span><b>${info.now}-day streak</b>${newBest ? ' · your best yet' : ''}</span></div>
    ${ms !== undefined ? `<div class="callout remember" style="text-align:left"><b>${info.now} study days in a row.</b> ${ms}</div>` : ''}`;
}
function weekCount(st = S) {
  const ws = weekStart(today());
  const we = addDays(ws, 6);
  const start = planStart(st);
  const done = (st.sessions || []).filter((x) => x.kind === 'lesson' && x.date >= ws && x.date <= we).length;
  const planned = we < start ? 0 : studyDaysBetween(ws < start ? start : ws, we, st);
  return { done, planned };
}

/* ---------------- monthly tests ----------------
   One per month from January 2027. Each covers the lessons the plan puts in its month (the first one also
   covers December) and falls due once all of them are done, so it follows Isla's real pace. The app builds
   each test from its lessons: Section A without a calculator, Section B with one, plus questions on paper. */
const monthTests = (st = S) => (st.quizzes || []).filter((q) => q.kind === 'month');
const weekQuizzes = (st = S) => (st.quizzes || []).filter((q) => q.kind !== 'month');
const testTaken = (id, st = S) => monthTests(st).find((q) => q.test === id);
const testLessons = (t, st = S) => t.lessons.filter((id) => inPlan(lessonMeta(id), st));
function testDue(st = S) {
  return (COURSE.tests || []).find((t) => { const ls = testLessons(t, st); return !testTaken(t.id, st) && ls.length && ls.every((id) => isDone(id, st)); });
}
function nextTest(st = S) { return (COURSE.tests || []).find((t) => !testTaken(t.id, st)); }
function testDate(t, st = S, p = projection(st)) {
  // the day of the test's last lesson: when it was done, or when the plan expects it
  let last = null;
  for (const id of testLessons(t, st)) {
    const rec = st.lessons[id];
    const d = rec && rec.done ? rec.done : p.dates[id];
    if (d && (!last || d > last)) last = d;
  }
  return last;
}
const testDraft = () => { try { return JSON.parse(localStorage.getItem(LS_TEST)); } catch (e) { return null; } };

/* ---------------- spaced review ----------------
   Three kinds of item: a lesson's multiple choice question (C05:q1), a must-know card (C05:c2), and a skill
   (g:frac-addsub), which comes back as a brand new question each time, so she can never pass it by memory. */
function scheduleItem(key, right) {
  const it = S.items[key] || { box: 0, seen: 0, right: 0 };
  it.seen++; if (right) it.right++;
  it.box = right ? Math.min(it.box + 1, INTERVALS.length - 1) : 0;
  it.due = addDays(today(), INTERVALS[it.box]);
  it.last = Date.now();
  S.items[key] = it;
}
function dueItems(limit = REVIEW_LIMIT) {
  const t = today();
  return Object.entries(S.items).filter(([, it]) => it.due <= t)
    .sort((a, b) => (a[1].due < b[1].due ? -1 : a[1].due > b[1].due ? 1 : a[1].box - b[1].box))
    .slice(0, limit).map(([k]) => k);
}
const dueCount = () => Object.values(S.items).filter((it) => it.due <= today()).length;

/* ---------------- sync ---------------- */
let syncTimer = null, syncing = false, syncAgain = false;
const studentKey = () => localStorage.getItem(LS_KEY);
const parentKey = () => localStorage.getItem(LS_PARENT);
function scheduleSync(ms = 2500) { clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(), ms); }
function paintSyncPill() {
  const p = document.getElementById('sync-pill');
  if (!p || MODE !== 'student' || !COURSE) return;
  if (!COURSE.api || !studentKey()) { p.hidden = false; p.className = 'sync-pill off'; p.textContent = 'This phone only'; return; }
  const m = syncMeta();
  p.hidden = false;
  if (m.lastOk && (!m.dirtySince || m.lastOk >= m.dirtySince)) { p.className = 'sync-pill ok'; p.textContent = 'Saved'; }
  else { p.className = 'sync-pill wait'; p.textContent = navigator.onLine ? 'Saving…' : 'Offline'; }
}
function mergeStates(a, b) {
  if (!a || !hasProgress(a)) return clone(b);
  if (!b || !hasProgress(b)) return clone(a);
  const aNewer = (a.updatedAt || 0) >= (b.updatedAt || 0);
  const base = clone(aNewer ? a : b), other = aNewer ? b : a;
  for (const [id, l] of Object.entries(other.lessons || {})) if (!base.lessons[id] || (!base.lessons[id].done && l.done)) base.lessons[id] = l;
  for (const [id, it] of Object.entries(other.items || {})) if (!base.items[id] || (it.last || 0) > (base.items[id].last || 0)) base.items[id] = it;
  // every entry from both copies; for the same id the newer copy's entry wins (a miss is updated in place while she uses its panel)
  const union = (x = [], y = []) => { const m = new Map(); y.concat(x).forEach((e) => m.set(e.id, e)); return [...m.values()].sort((p, q) => (p.t || 0) - (q.t || 0)); };
  base.sessions = union(base.sessions, other.sessions);
  base.quizzes = union(base.quizzes, other.quizzes);
  base.flags = union(base.flags, other.flags);
  base.misses = union(base.misses, other.misses);
  base.followups = union(base.followups, other.followups);
  base.papers = union(base.papers, other.papers);
  base.offAsks = union(base.offAsks, other.offAsks);
  base.help = union(base.help, other.help);
  { const f = fun('merge', base.fun, other.fun) || base.fun || other.fun; if (f) base.fun = f; } // her rewards: everything from both copies
  if (other.placement && (!base.placement || (other.placement.t || 0) > (base.placement.t || 0))) base.placement = other.placement;
  base.updatedAt = Math.max(a.updatedAt || 0, b.updatedAt || 0);
  return base;
}
/* A new Apps Script deployment can leave a request hanging with no answer at all (seen on Briar's app, 4 Dec 2026),
   and fetch has no time limit of its own, so every call gives up after API_TIMEOUT and a failed save tries again
   by itself (scheduleRetry). */
const API_TIMEOUT = { GET: 20000, POST: 30000 };
async function api(method, payload) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), API_TIMEOUT[method] || 30000);
  try {
    const r = method === 'GET'
      ? await fetch(`${COURSE.api}?a=${payload.a || 'get'}&k=${encodeURIComponent(payload.k)}`, { cache: 'no-store', signal: ctl.signal })
      : await fetch(COURSE.api, { method: 'POST', body: JSON.stringify(payload), signal: ctl.signal });
    return await r.json();
  } catch (e) {
    throw ctl.signal.aborted ? new Error('the sheet did not answer in time') : e;
  } finally {
    clearTimeout(timer);
  }
}
let retryTimer = null, retryDelay = 0;
function scheduleRetry() { // 10 s, then 20, 40 and so on, never more than 5 minutes apart
  retryDelay = Math.min(retryDelay ? retryDelay * 2 : 10000, 300000);
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => syncNow(), retryDelay);
}
async function syncNow(opts = {}) {
  if (!COURSE || !S || MODE !== 'student' || !COURSE.api || !studentKey()) { paintSyncPill(); return; }
  if (syncing) { syncAgain = true; return; }
  syncing = true;
  const sentAt = S.updatedAt;
  setSyncMeta({ lastTry: Date.now(), dirtySince: syncMeta().dirtySince || S.updatedAt });
  try {
    const j = await api('POST', { k: studentKey(), state: S, summary: buildSummary(S) });
    if (!j.ok) throw Object.assign(new Error(j.error || 'not saved'), { refused: j.error === 'key' });
    retryDelay = 0; clearTimeout(retryTimer);
    setGate(j.gate); paintLock();
    if (j.newer && j.state) {
      S = mergeStates(S, j.state); save(false); syncAgain = true;
    } else if (S.updatedAt === sentAt) {
      setSyncMeta({ lastOk: Date.now(), dirtySince: 0, error: '' });
    } else {
      setSyncMeta({ lastOk: Date.now(), error: '' }); syncAgain = true; // changed while saving: send again
    }
    if (opts.loud) toast('Progress saved to the sheet.');
  } catch (e) {
    setSyncMeta({ error: String(e.message || e) });
    if (navigator.onLine && !e.refused) scheduleRetry(); // offline: the 'online' event saves instead
    if (opts.loud) toast(navigator.onLine ? 'Could not reach the sheet. It will try again.' : 'Offline. It will save when you are back online.');
  } finally {
    syncing = false;
    if (syncAgain) { syncAgain = false; scheduleSync(1500); }
  }
}
async function pullAndMerge() {
  if (!COURSE || !S || !COURSE.api || !studentKey()) return;
  try {
    const j = await api('GET', { k: studentKey() });
    if (j.ok) { setGate(j.gate); paintLock(); }
    if (j.ok && j.state) {
      const before = JSON.stringify(S);
      S = mergeStates(S, j.state);
      if (JSON.stringify(S) !== before) { localStorage.setItem(LS_STATE, JSON.stringify(S)); route(); }
    }
  } catch (e) { /* offline is fine */ }
  syncNow();
}

/* ---------------- summary for the sheet and the parent page ---------------- */
function scoreStats(st) {
  const ls = doneIds(st).map((id) => st.lessons[id]).filter((l) => l.checkOf && !l.placement).sort((a, b) => (a.t || 0) - (b.t || 0)).slice(-10);
  const c = ls.reduce((a, l) => [a[0] + l.check, a[1] + l.checkOf], [0, 0]);
  const e = ls.filter((l) => l.examOf).reduce((a, l) => [a[0] + l.exam, a[1] + l.examOf], [0, 0]);
  return { check: pct(c[0], c[1]), exam: pct(e[0], e[1]), n: ls.length };
}
function byStrand(st) {
  const out = {};
  for (const k of STRANDS) {
    const all = planList(st).filter((l) => l.strand === k && (l.kind === 'lesson' || l.kind === 'catchup'));
    const done = all.filter((l) => isDone(l.id, st));
    const c = done.reduce((a, l) => [a[0] + (st.lessons[l.id].check || 0), a[1] + (st.lessons[l.id].checkOf || 0)], [0, 0]);
    out[k] = { total: all.length, done: done.length, check: pct(c[0], c[1]) };
  }
  return out;
}
function stuckSkills(st) {
  // skills that keep coming back wrong in review
  return Object.entries(st.items || {}).filter(([k, it]) => k.startsWith('g:') && it.box === 0 && it.seen >= 2)
    .map(([k, it]) => ({ skill: k.slice(2), seen: it.seen, right: it.right })).sort((a, b) => b.seen - a.seen);
}
function weakSpots(st) {
  const out = [];
  for (const id of doneIds(st)) {
    const l = st.lessons[id], m = lessonMeta(id);
    if (!m || m.kind === 'start' || m.kind === 'placement' || isPaperItem(m)) continue;
    const c = pct(l.check, l.checkOf), e = pct(l.exam, l.examOf);
    const missed = Object.entries(st.items).filter(([k, it]) => k.startsWith(id + ':') && it.box === 0 && it.seen >= 2).length;
    if ((c !== null && c < 60) || (e !== null && e < 50) || missed >= 2) {
      const why = [];
      if (c !== null && c < 60) why.push(`your turn ${l.check}/${l.checkOf}`);
      if (e !== null && e < 50) why.push(`on paper ${l.exam}/${l.examOf}`);
      if (missed >= 2) why.push(`${missed} review questions keep coming back`);
      out.push({ id, title: m.title, strand: m.strand, why: why.join(', ') });
    }
  }
  return out;
}
const kTitle = (id) => (lessonMeta(id) || {}).title || id;
function placementLine(pl) {
  if (!pl) return 'Not done yet';
  const chosen = Object.keys(pl.chosen || {}).filter((k) => pl.chosen[k]).sort();
  return `${pl.score}/${pl.of} on ${fmt(pl.date)}. Catch-up lessons in the plan: ${chosen.length ? chosen.map((k) => `${k} ${kTitle(k)}`).join(', ') : 'none'}`;
}
function buildSummary(st) {
  const s = status(st), n = counts(st), sc = scoreStats(st), p = projection(st), wk = weekCount(st), str = byStrand(st);
  const si = streakInfo(st), offs = recentDaysOff(st), hs = helpStats(st), lv = levelStats(st);
  const last = (st.sessions || []).filter((x) => x.kind === 'lesson').slice(-1)[0];
  const onPlan = s.before ? `Starts ${fmt(planStart(st), true)}` : s.diff === 0 ? 'On track' : s.diff > 0 ? `${s.diff} days ahead` : `${-s.diff} days behind`;
  const quiz = weekQuizzes(st).slice(-1)[0];
  const mt = monthTests(st).slice(-1)[0], due = testDue(st), nt = nextTest(st), ntDate = nt && !due ? testDate(nt, st, p) : null;
  const pp = (st.papers || []).slice(-1)[0];
  const stuck = stuckSkills(st);
  const summary = [
    ['Last updated', `${fmt(today(), true)} ${fmtTime(Date.now())}`],
    ['Lessons done', `${n.lessonsDone} of ${n.lessonsTotal}`],
    ['Against the plan', onPlan],
    ['Today', s.todayDone ? 'Done' : s.todayStudy ? 'Not done yet' : 'No session planned'],
    ['Streak (study days in a row)', String(si.now)],
    ['Best streak', String(si.best)],
    ['Days off, last 4 weeks', offs.length ? `${offs.length} (${offs.map((d) => fmt(d)).join(', ')})` : 'None'],
    ['This week', wk.planned ? `${wk.done} of ${wk.planned} sessions` : `${wk.done} (none planned this week)`],
    ['New lessons finish at this pace', p.finish ? `${fmt(p.finish, true)} (target ${fmt(COURSE.target, true)})` : '-'],
    ['Past papers at this pace', p.papers && p.end ? `${fmt(p.papers, true)} to ${fmt(p.end, true)} (exams from about ${fmt(COURSE.examFrom, true)})` : p.papers ? 'All done' : '-'],
    ['Placement check', placementLine(st.placement)],
    ['Your turn score, last 10 lessons', sc.check === null ? '-' : `${sc.check}%`],
    ['On paper (self-marked), last 10', sc.exam === null ? '-' : `${sc.exam}%`],
    ['Last mini exam', quiz ? `${quiz.score}/${quiz.of} on ${fmt(quiz.date)}` : '-'],
    ['Last monthly test', mt ? `${mt.title}: ${mt.score}/${mt.of} (${pct(mt.score, mt.of)}%) on ${fmt(mt.date)}` : 'None yet'],
    ['Next monthly test', due ? `${due.title}: ready now` : nt ? `${nt.title}${ntDate ? `, planned for ${fmt(ntDate, true)}` : ''}` : '-'],
    ...STRANDS.map((k) => [`${k} lessons`, `${str[k].done} of ${str[k].total}${str[k].check !== null ? `, your turn ${str[k].check}%` : ''}`]),
    ['Past papers marked', (st.papers || []).length ? `${st.papers.length}; last ${pp.paper} ${pp.score}/${pp.of} (${pct(pp.score, pp.of)}%) on ${fmt(pp.date)}` : 'None yet (they start in August)'],
    ['Skills that keep coming back', stuck.length ? stuck.slice(0, 6).map((x) => skillTitle(x.skill)).join('; ') : 'None'],
    ['Last lesson', last ? `${fmt(last.date)}: ${last.lesson} ${(lessonMeta(last.lesson) || {}).title || ''}` : '-'],
    ['Confusing bits flagged', String((st.flags || []).length)],
    ['Laptop lock', lockSummary()],
    ['Days off asked for', (st.offAsks || []).filter((a) => !a.cancelled && a.to >= addDays(today(), -14)).map((a) => `${rangeTxt(a)} (${ASK_WORDS[askState(a)]})`).join('; ') || 'None'],
    ['Needs help', openHelp(st).length ? `${openHelp(st).length}: ${openHelp(st).map((h) => h.q).join('; ')}` : 'Nothing open'],
    // what she does after a wrong answer, and whether that question was right the next time it came up on a later day
    ...hs.rows.map((r) => [`After a miss: ${r.label.toLowerCase()}`, r.n ? `${plural(r.n, 'time')}; right next time ${nextTimeTxt(r)}` : '-']),
    ['Questions like it, right first go', hs.twinOf ? `${hs.twinRight} of ${hs.twinOf}` : '-'],
    ['Right but guessed', String(hs.guessed)],
    ['Reading time per lesson (Plain / Exam / In depth)', lv ? `${lv.avg.map((m) => m.toFixed(1)).join(' / ')} min, last ${lv.n} lesson${lv.n === 1 ? '' : 's'}${lv.back ? `; went back to a simpler level in ${lv.back}` : ''}` : '-'],
    ['App version', VERSION],
  ];
  const sessions = (st.sessions || []).filter((x) => x.kind === 'lesson').slice().reverse().map((x) => [
    fmt(x.date, true), x.lesson, (lessonMeta(x.lesson) || {}).title || '',
    x.review ? `${x.review.score}/${x.review.of}` : '-', x.checkOf ? `${x.check}/${x.checkOf}` : '-',
    x.examOf ? `${x.exam}/${x.examOf}` : '-', String(x.minutes || ''),
  ]);
  const pl = st.placement;
  const placement = pl ? (pl.items || []).map((x) => [fmt(pl.date, true), x.k, skillTitle(x.skill), x.unsure ? 'Not learnt yet' : x.ok ? 'Right' : 'Not right',
    x.unsure ? '' : String(x.given || ''), x.answer || '']) : [];
  const quizzes = (st.quizzes || []).slice().reverse().map((q) => (q.kind === 'month'
    ? [fmt(q.date, true), q.title || 'Monthly test', `${q.score}/${q.of} (${pct(q.score, q.of)}%): no calculator ${q.a}/${q.aOf}, calculator and on paper ${q.b}/${q.bOf}`]
    : [fmt(q.date, true), 'Mini exam', `${q.score}/${q.of}`]));
  const papers = (st.papers || []).slice().reverse().map((x) => [fmt(x.date, true), x.paper, x.series || '', `${x.score}/${x.of}`, `${pct(x.score, x.of)}%`, x.note || '']);
  const flags = (st.flags || []).slice().reverse().map((f) => [fmt(f.date, true), f.lesson, f.where, f.note]);
  const help = (st.help || []).filter((h) => !h.done || h.done >= addDays(today(), -60)).slice().reverse().map((h) => [fmt(h.date, true), h.lesson || '', h.q, h.why,
    h.done ? `Sorted ${fmt(h.done)} (${h.how || ''})` : `Open${(h.right || []).length ? `, right on ${fmt(h.right[0])}` : ''}`]);
  return { summary, sessions, placement, quizzes, papers, flags, help };
}

/* ---------------- routing ---------------- */
const RUN_PAGES = ['lesson', 'review', 'quiz', 'placement', 'test', 'paper'];
function setTab(name) {
  document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === name));
}
function route() {
  if (/^#(join|parent)=/.test(location.hash)) { readHashKeys(); location.reload(); return; } // link opened in a tab that already had the app
  const parts = (location.hash || '#/today').replace(/^#\/?/, '').split('/');
  const [page, arg] = parts;
  document.body.classList.toggle('in-run', RUN_PAGES.includes(page));
  window.scrollTo(0, 0);
  if (MODE === 'parent') return renderParent();
  fun('sync'); if (page !== 'fun') fun('stop'); // her rewards: catch up with the other app's copy; a slalom run ends when she leaves its page
  if (updateWaiting && ['today', 'plan', 'progress', 'settings', ''].includes(page)) { location.reload(); return; }
  if (!RUN_PAGES.includes(page)) { RUN = null; KP = null; }
  switch (page) {
    case 'plan': setTab('plan'); return renderPlan();
    case 'progress': setTab('progress'); return renderProgress();
    case 'settings': setTab('settings'); return renderSettings();
    case 'lesson': return guard(openLesson)(arg);
    case 'review': return guard(openReview)();
    case 'quiz': return guard(openQuiz)();
    case 'placement': return guard(openPlacement)();
    case 'test': return guard(openTest)(arg);
    case 'paper': return guard(openPaper)(arg);
    case 'fun': if (typeof FUN !== 'undefined') { setTab('today'); return fun('page'); } // the slalom and its gear; without the file, Today
    // falls through
    default: setTab('today'); return renderToday();
  }
}
const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

/* ---------------- Today ---------------- */
function scienceLine() {
  // Isla's science progress on this phone (same site, so it can be read; it is never changed from here)
  if (lockOn()) return ''; // the lock card shows science
  let sc = null;
  try { sc = JSON.parse(localStorage.getItem(LS_SCIENCE)); } catch (e) { return ''; }
  if (!sc || !sc.profile || !Array.isArray(sc.sessions)) return '';
  const t = today(), p = sc.profile;
  const done = sc.sessions.some((x) => x.date === t && x.kind === 'lesson');
  const planned = ((p.days || [1, 2, 3, 4, 5]).includes(parseISO(t).getDay()) || (lockOn() && !!COURSE.weekendsFrom && t >= COURSE.weekendsFrom)) && !(p.daysOff || []).includes(t) && (!p.start || t >= p.start) && !breakOn(t);
  if (!done && !planned) return '';
  return `<div class="card quiet science-line"><span class="small">${done ? 'Science today: <b>done</b> ✓' : 'Science today: <b>not done yet</b>'}</span>
    ${done ? '' : '<a class="btn small ghost" href="/science/">Open science</a>'}</div>`;
}
const itemHash = (l) => (l.kind === 'placement' ? '#/placement' : isPaperItem(l) ? `#/paper/${l.id}` : `#/lesson/${l.id}`);
function todayMain(next, s, br, planned) {
  const head = s.before ? `Your plan starts ${fmt(startDate())}` : br ? `${esc(br.label)}: nothing due` : planned ? 'Today' : 'No session planned today';
  const note = s.before ? 'You can start early. Anything you do now puts you ahead.' : br ? 'Enjoy the break. A lesson now just puts you ahead.' : planned ? '' : 'You can still do one now to get ahead.';
  const rev = Math.min(dueCount(), REVIEW_LIMIT);
  const revLi = next.kind !== 'placement' && quizReady() ? `<li>Mini exam: ${QUIZ_SIZE} questions on your last few lessons and older topics, marked at the end (about 10 minutes)</li>` : rev ? `<li>Review: ${rev} questions on earlier lessons (about ${Math.max(2, Math.round(rev * 0.6))} minutes)</li>` : '';
  const offBtn = planned && !lockOn() ? '<div class="row between" style="margin-top:6px"><button class="link dim small" data-action="day-off">Taking today off (ski day or trip)</button></div>' : '';
  let title = esc(next.title), what = '', btn = `Start ${planned || s.before ? "today's session" : 'a lesson'}`;
  if (next.kind === 'placement') {
    what = `<ol class="small" style="margin-top:10px"><li>28 short questions on the basics: number, fractions, percentages, ratio and algebra</li>
      <li>Type each answer on the keypad. Scrap paper is fine, a calculator is not</li><li>No answers until the end, and "I haven't learnt this yet" is a fine answer</li></ol>
      <p class="small muted" style="margin-top:8px">It decides which Back to basics lessons go into your plan, so the course starts in the right place for you. About 25 minutes.</p>`;
    btn = 'Start the placement check';
  } else if (isPaperItem(next)) {
    what = `<p class="small" style="margin-top:8px">${next.kind === 'paper-sit' ? `Sit a full ${esc(next.paperName)} in exam conditions. Get the paper and its mark scheme from your teacher.` : `Mark yesterday's paper with its mark scheme, enter your score, and redo what went wrong.`}</p>`;
    btn = next.kind === 'paper-sit' ? "Open today's paper" : 'Mark it';
  } else {
    what = `<p class="muted small">${esc(strandLabel(next))} · about ${next.minutes} minutes${next.ext ? ' · includes Extended content' : ''}</p>
      <ol class="small" style="margin-top:10px">${revLi}
        <li>New lesson: Plain English, Exam level, In depth</li>
        ${next.gen ? '<li>A worked example: watch one, then finish one</li>' : ''}
        <li>${next.skills && next.skills.length ? 'Your turn: five questions, typed on the keypad' : 'Five quick questions'}</li>
        ${next.paper ? `<li>${next.paper === 1 ? 'One question' : `${next.paper} questions`} on paper, marked by you</li>` : ''}
      </ol>`;
  }
  return `<div class="card feature">
      <div class="step-label">${head}</div>
      <h2><span class="subj ${next.strand}"></span> ${title}</h2>
      ${note ? `<p class="small" style="margin-top:8px">${note}</p>` : ''}
      ${next.kind === 'placement' && rev ? `<ol class="small" style="margin-top:10px">${revLi}</ol>` : ''}${what}
      <button class="btn full" style="margin-top:14px" data-action="start-session">${btn}</button>
      ${offBtn}
    </div>`;
}
function renderToday() {
  const t = today(), due = dueCount();
  // a study day with nothing to do (no new lesson written yet and no review due) still counts, so the streak never breaks for that
  const si0 = streakInfo();
  if (!si0.today && si0.todayPlanned && !lessonWaiting() && !due) {
    S.sessions.push({ id: uid(), t: Date.now(), date: t, kind: 'review', noLesson: true, score: 0, of: 0, auto: true }); save();
  }
  const s = status(), next = nextLesson(), br = breakOn(t), n = counts();
  let main = '';
  if (!next) {
    main = `<div class="card feature"><h2>Everything in the plan is done</h2><p>Every lesson and every past-paper day. From here it is review until the exam. Keep the daily review going.</p>
      ${due ? `<div class="row" style="margin-top:14px"><a class="btn" href="#/review">Review ${Math.min(due, REVIEW_LIMIT)} questions</a></div>` : ''}</div>`;
  } else if (paperWait(next)) {
    const weak = weakSpots(S);
    main = `<div class="card feature"><h2>All the new lessons are done</h2><p>That is well ahead of the plan. Past papers start on <b>${fmt(COURSE.papersFrom, true)}</b>. Until then, keep your daily review going${weak.length ? ' and redo the lessons on your Progress page that are worth another look' : ''}.</p>
      ${due ? `<div class="row" style="margin-top:14px"><a class="btn" href="#/review">Review ${Math.min(due, REVIEW_LIMIT)} questions</a></div>` : ''}
      <p class="tiny muted" style="margin-top:8px">Until the papers start, your review counts for your streak.</p></div>`;
  } else if (!next.ready) {
    main = `<div class="card"><h2>Next lesson coming soon</h2><p class="muted">${esc(next.title)} is still being written. Keep your review going in the meantime.</p>
      ${due ? `<div class="row" style="margin-top:12px"><a class="btn small" href="#/review">Review ${Math.min(due, REVIEW_LIMIT)} questions</a></div>
        <p class="tiny muted" style="margin-top:8px">Until it arrives, your review counts for your streak.</p>` : ''}</div>`;
  } else if (s.todayDone) {
    main = `<div class="card feature"><h2>Done for today ✓</h2><p>Nice work. Next up: <b>${esc(next.title)}</b>.</p>
      <div class="row" style="margin-top:14px"><a class="btn ghost small" href="${itemHash(next)}">Get ahead: do it now</a>
      ${due ? `<a class="btn ghost small" href="#/review">Review ${Math.min(due, REVIEW_LIMIT)} more</a>` : ''}</div></div>`;
  } else {
    main = todayMain(next, s, br, s.todayStudy);
  }
  const tdue = testDue();
  let testCard = '';
  if (tdue) {
    const draft = testDraft(), going = draft && draft.id === tdue.id && draft.stage !== 'intro';
    testCard = `<div class="card feature"><div class="step-label">Monthly test</div><h2>${esc(tdue.title)} is ready</h2>
      <p class="small">Exam format: Section A without a calculator, then Section B with one, including questions you do on paper and mark yourself. About ${tdue.minutes || 40} minutes, best done in one go with no notes.</p>
      <p class="small muted" style="margin-top:6px">It covers ${esc(tdue.first ? `everything up to the end of ${tdue.monthName}` : `your ${tdue.monthName} lessons, plus a few questions from earlier months`)}, and stands in for your next mini exam.</p>
      <a class="btn small" style="margin-top:12px" href="#/test/${tdue.id}">${going ? 'Carry on with the test' : 'Start the test'}</a></div>`;
  }
  const sinceQuiz = lessonsSinceQuiz();
  // while a monthly test is waiting it stands in for the mini exam, so there are never two tests at once
  const quizCard = quizReady() ? `<div class="card"><h2>Mini exam ready</h2>
      <p class="small">${QUIZ_SIZE} questions on your last ${sinceQuiz.length} lessons, plus older topics you have found harder. Nothing is marked until the end, like the real thing. About 10 minutes. It comes before your next new lesson.</p>
      <a class="btn soft small" style="margin-top:12px" href="#/quiz">Start the mini exam</a></div>` : '';
  const p = projection(), wk = weekCount();
  app().innerHTML = `
    <section class="hello"><h1>Kia ora, ${esc(S.profile.name || 'Isla')}</h1>
      <p class="sub">${fmt(t)} ${statusChip()}</p></section>
    ${lockCard()}
    ${streakCard()}
    ${main}${helpTodayCard()}${testCard}${quizCard}${scienceLine()}${fun('todayCard')}
    <div class="kpis section">
      <div class="kpi"><b>${n.lessonsDone}</b><span>of ${n.lessonsTotal} lessons</span></div>
      <div class="kpi"><b>${wk.done}${wk.planned ? '/' + wk.planned : ''}</b><span>this week</span></div>
      <div class="kpi"><b>${p.finish ? fmt(p.finish).replace(/^\w+ /, '') : '-'}</b><span>new lessons done by</span></div>
    </div>`;
  if (lockOn() && navigator.onLine && Date.now() - (GATE.got || 0) > 5 * 60000) refreshGate(false); // the lock card catches up by itself
}
const quizReady = () => !testDue() && lessonsSinceQuiz().length >= 5;

/* ---------------- the lock card ----------------
   What the sheet last said about the laptop lock, how old that is, and what keeps tomorrow open. Refreshes by
   itself (every save, every 5 minutes while Today is open, and when the app comes back to the front). */
let gateBusy = false;
const pageNow = () => (location.hash || '#/today').replace(/^#\/?/, '').split('/')[0] || 'today';
async function refreshGate(loud) {
  const k = MODE === 'parent' ? parentKey() : studentKey();
  if (!COURSE || !COURSE.api || !k || gateBusy) return;
  gateBusy = true; paintLock();
  try {
    if (MODE === 'student' && syncMeta().dirtySince) await syncNow(); // the sheet needs her latest progress first
    const j = await api('GET', { k, a: 'gate' });
    if (!j.ok) throw new Error(j.error || 'no answer');
    setGate(j.gate);
    if (MODE === 'parent' && parentData) { parentData.gate = j.gate; localStorage.setItem(LS_PARENT_CACHE, JSON.stringify(parentData)); }
    if (loud) toast(!lockOn() ? 'The lock is not switched on.' : GATE.open === false ? 'Checked: still locked. See what is left below.' : 'Checked: your laptop is open.');
  } catch (e) {
    if (loud) toast('Could not reach the progress sheet just now. Try again in a minute.');
  }
  gateBusy = false;
  if (MODE === 'parent') renderParent(); else paintLock();
}
function paintLock() {
  if (MODE === 'parent') return renderParent();
  const el = document.getElementById('lock-status');
  if (el && lockOn()) { el.innerHTML = lockStatusHTML(); el.closest('.lock').className = lockClass(); }
  else if (MODE === 'student' && pageNow() === 'today' && !!el !== lockOn()) renderToday(); // switched on or off: redraw Today
}
/* The lock's day is the day where the lock runs (New Zealand, unless the sheet says otherwise), wherever her devices
   are: in January 2027 they are in Canada, where that day ends at about 3am. */
const lockTz = () => (GATE && GATE.tz) || 'Pacific/Auckland';
const lockDay = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: lockTz(), year: 'numeric', month: '2-digit', day: '2-digit' }).format(ts == null ? new Date() : new Date(ts));
const lessonLockDay = (rec) => (rec && rec.t > 1e12 ? lockDay(rec.t) : rec && typeof rec.done === 'string' ? rec.done : ''); // as the sheet counts it
function lockEnds() {
  // when the lock's day ends, said in this device's own time
  const p = {};
  new Intl.DateTimeFormat('en-GB', { timeZone: lockTz(), hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).forEach((x) => { p[x.type] = Number(x.value); });
  const end = new Date(Date.now() + (86400 - (p.hour * 3600 + p.minute * 60 + p.second)) * 1000), m = end.getHours() * 60 + end.getMinutes();
  return m < 2 || m > 1437 ? 'midnight' : `${fmtTime(end.getTime())} your time, when the lock's day ends`;
}
function lockNow() {
  const g = GATE, t = lockDay(), info = g.info || {};
  const before = !!(g.from && t < g.from);
  const known = g.today === t && info.day === t;
  const locked = !before && known && (g.open === false || (g.open == null && info.open === false));
  const live = g.live && g.live.at && Date.now() - g.live.at < 30 * 60000 ? g.live.blocked : null;
  const hand = known && !before && g.open != null && live !== null && live === g.open; // NextDNS differs from the lock's answer
  // an answer from before the rule changed (19 December 2026) has no daily fields: read it as that rule meant it
  const daily = info.rule === 'daily';
  const subs = ((known ? info.subjects : []) || []).map((s) => (daily || s.error ? s
    : Object.assign({}, s, { locks: s.behind > 0, backlog: s.behind || 0, banked: 0, didToday: 0, plan5: null })));
  // shut: what her laptop actually has now (a change Dad makes by hand in NextDNS wins until the answer next changes)
  return { before, known, locked, shut: hand ? live : locked, live, hand, daily, subs };
}
const lockClass = () => { const n = lockNow(); return `card lock ${n.before || !n.known ? '' : n.shut ? 'locked' : 'open'}`; };
function ownRow(s) {
  // maths as this device has it right now, which can be newer than the lock's last look (never less than the lock saw)
  if (s.id !== 'maths' || s.error || MODE !== 'student') return s;
  const day = lockDay(), done = Math.max(counts().done, s.done || 0), extra = done - (s.done || 0);
  const didToday = Math.max(s.didToday || 0, planList().filter((l) => isDone(l.id) && lessonLockDay(S.lessons[l.id]) === day).length);
  const short = Math.max(0, (s.dueTonight || 0) - done);
  return Object.assign({}, s, { done, didToday, behind: Math.max(0, (s.due || 0) - done), locks: !!s.locks && !extra,
    leftTonight: s.leftTonight && short > 0 && !didToday ? 1 : 0, backlog: Math.max(0, short - (s.today && !didToday ? 1 : 0)),
    banked: Math.max(0, done - (s.dueTonight || 0)), plan5: s.plan5 == null ? null : s.plan5 + extra });
}
function lockLine(s) {
  const what = s.id === 'science' ? 'science' : 'maths';
  if (s.error) return `<li><b>${esc(s.name)}</b>: could not be checked just now, so it does not count against you. <span class="muted">${esc(s.error)}</span></li>`;
  if (s.locks) return `<li class="behind"><b>${esc(s.name)}</b>: one ${what} lesson opens it</li>`;
  if (s.leftTonight) return `<li><b>${esc(s.name)}</b>: one ${what} lesson still to do today</li>`;
  return `<li class="done"><b>${esc(s.name)}</b>: ${s.didToday ? 'done for today' : s.today ? 'you are ahead, so nothing is needed today' : 'nothing needed today'} ✓</li>`;
}
const paceTxt = (n) => (n > 0 ? `${n} ahead` : n < 0 ? `${-n} behind` : 'on track');
function rewardsHTML(ok, all) {
  // Dad's rewards, as he set them in his parent view
  const list = ((GATE && GATE.rewards) || []).filter((r) => !r.given || r.given >= addDays(today(), -30));
  if (!list.length) return '';
  const total = ok.reduce((a, s) => a + (s.done || 0), 0), waiting = ok.reduce((a, s) => a + (s.backlog || 0), 0);
  const line = (r) => (r.given ? `<li class="done"><b>${esc(r.what)}</b>: given ${fmt(r.given)} ✓</li>`
    : r.reached || (all && (r.kind === 'clear' ? waiting === 0 : total >= r.n)) ? `<li><b>${esc(r.what)}</b>: earned${r.reached ? ` on ${fmt(r.reached)}` : ''}. Ask Dad!</li>`
    : r.kind === 'clear' ? `<li><b>${esc(r.what)}</b>: when your backlog is empty in both subjects${all ? ` (${plural(waiting, 'lesson')} to go)` : ''}</li>`
    : `<li><b>${esc(r.what)}</b>: at ${r.n} lessons in all, maths and science together${all ? ` (you are on ${total}, ${r.n - total} to go)` : ''}</li>`);
  return `<p class="small" style="margin-top:8px"><b>Rewards from Dad</b></p><ul class="lock-lines small">${list.map(line).join('')}</ul>`;
}
function lockMoreHTML(subs) {
  // the backlog, days banked, the exam pace and Dad's rewards. None of these lock the laptop.
  const ok = subs.filter((s) => !s.error);
  if (!ok.length) return '';
  const by = (k) => ok.filter((s) => s[k] > 0).map((s) => `${s.name.toLowerCase()} ${s[k]}`).join(', ');
  const waiting = ok.reduce((a, s) => a + (s.backlog || 0), 0), banked = ok.reduce((a, s) => a + (s.banked || 0), 0);
  const list = waiting ? `<b>Backlog: ${plural(waiting, 'lesson')}</b> (${by('backlog')}). It never locks your laptop, and any extra lesson takes one off.${banked ? ` Days banked: ${by('banked')}.` : ''}`
    : banked ? `<b>All caught up, with days banked</b> (${by('banked')}). A banked day is one you can skip in that subject with your laptop still open.`
    : '<b>All caught up.</b> An extra lesson now banks a day: one you can skip in that subject with your laptop still open.';
  const pace = ok.every((s) => s.plan5 != null) ? `<p class="tiny muted">Exam pace (five lessons a week): ${ok.map((s) => `${s.name.toLowerCase()} ${paceTxt(s.plan5)}`).join(', ')}.</p>` : '';
  return `<div class="lock-more"><p class="small">${list}</p>${pace}${rewardsHTML(ok, ok.length === subs.length)}</div>`;
}
function lockStatusHTML() {
  const g = GATE, n = lockNow(), subs = n.subs.map(ownRow), ok = subs.filter((s) => !s.error);
  const left = ok.reduce((a, s) => a + (s.leftTonight || 0), 0);
  const need = ok.filter((s) => s.locks).map((s) => `one ${s.name.toLowerCase()} lesson`).join(' and ');
  const sciLeft = ok.some((s) => s.id === 'science' && (s.locks || s.leftTonight));
  let head, body = '';
  if (n.before) {
    head = `The laptop lock starts ${fmt(g.from)}`;
    body = "From then, each day's maths and science lesson needs doing by midnight, weekends included. Skip a subject for a day and your laptop locks the next morning until you do one lesson in it. These apps, Google and WhatsApp keep working, so you can always do it.";
  } else if (!n.known) {
    head = 'Laptop lock'; body = gateBusy ? 'Checking today…' : 'Not checked yet today.';
  } else if (n.shut) {
    head = 'Your laptop is locked';
    body = n.hand ? 'Dad has locked it himself for now.' : !need ? 'That was the lesson it needed. It opens within a few minutes, once the sheet has your progress.'
      : `Do ${need} and it opens within a few minutes. Your backlog does not have to be cleared first. These apps, Google and WhatsApp still work.`;
  } else {
    head = 'Your laptop is open';
    body = n.hand && n.locked && need ? `Dad has opened it for now. It still needs ${need} today.`
      : left ? `To keep it open tomorrow, before ${lockEnds()} do:` : 'Nothing more is needed today, so tomorrow is open too.';
  }
  const offToday = approvedOff().includes(lockDay()) ? '<p class="small">Today is a day off, approved by Dad.</p>' : '';
  const lines = subs.length && (n.locked || left || n.before) ? `<ul class="lock-lines small">${subs.map(lockLine).join('')}</ul>` : '';
  return `<div class="row between"><h2>${esc(head)}</h2>${n.known && !n.before ? `<span class="chip ${n.shut ? 'bad' : 'ok'}">${n.shut ? 'Locked' : 'Open'}</span>` : ''}</div>
    <p class="small">${body}</p>${offToday}${lines}${n.known && !n.before && n.daily ? lockMoreHTML(subs) : ''}
    ${g.error && n.known ? '<p class="tiny muted">The lock could not be switched the last time it tried. It tries again every 10 minutes.</p>' : ''}
    <div class="row between lock-foot"><span class="tiny muted">Checked ${g.infoAt ? ago(g.infoAt) : 'not yet'}${g.infoAt && Date.now() - g.infoAt > 30 * 60000 ? ' (could be out of date)' : ''}</span>
      <span class="row">${sciLeft ? '<a class="btn small ghost" href="/science/">Open science</a>' : ''}<button class="btn small soft" data-action="gate-check" ${gateBusy ? 'disabled' : ''}>${gateBusy ? 'Checking…' : 'Check now'}</button></span></div>
    <p class="tiny muted">Did a lesson in the other app? Tap Check now.</p>`;
}
function lockCard() {
  if (!lockOn()) return '';
  return `<div class="${lockClass()}"><div id="lock-status">${lockStatusHTML()}</div>${offAskHTML()}</div>`;
}
function lockSummary() {
  if (!lockOn()) return 'Not switched on';
  const n = lockNow();
  if (n.before) return `Starts ${fmt(GATE.from, true)}`;
  if (!n.known) return 'Not checked yet today';
  const subs = n.subs.map((s) => `${s.name.toLowerCase()} ${s.error ? 'not checked' : s.locks ? 'skipped a day' : s.backlog ? `${s.backlog} in the backlog` : 'up to date'}`).join(', ');
  return `${n.shut ? 'Locked' : 'Open'} (${subs}), checked ${fmtTime(GATE.infoAt)}${n.hand ? '; changed by hand in NextDNS' : ''}`;
}
function lockDoneLine() {
  // on a lesson's Done screen: what this lesson means for the lock
  if (!lockOn()) return '';
  const n = lockNow(), subs = n.subs.map(ownRow), me = subs.find((s) => s.id === 'maths' && !s.error), sci = subs.find((s) => s.id === 'science' && !s.error);
  const other = sci && sci.locks ? 'Your laptop still needs one science lesson to open.' : sci && sci.leftTonight ? 'One science lesson today keeps it open tomorrow too.' : '';
  const first = n.shut && !n.hand && !other ? 'That maths lesson is what your laptop needed. It opens within a few minutes, once the sheet has your progress.'
    : 'Maths is done for today, so it will not lock your laptop tomorrow.';
  const more = !me || !n.daily ? '' : me.backlog ? ` ${plural(me.backlog, 'maths lesson')} still in your backlog: another lesson today takes one off.`
    : me.banked ? ` You have ${plural(me.banked, 'maths day')} banked.` : '';
  return `<div class="callout ${other ? 'remember' : 'tip'}" style="text-align:left">${first}${other ? ` ${other}` : ''}${more}</div>`;
}
/* days off while the lock is on: she asks, Dad approves in his parent view, and only then does the lock count it */
const ASK_WORDS = { waiting: 'waiting for Dad', approved: 'approved ✓', declined: 'Dad said not this time', none: 'weekend only, nothing to ask' };
function weekdaysIn(from, to) {
  const out = [];
  for (let d = from, g = 0; d <= to && g < 62; d = addDays(d, 1), g++) if ([1, 2, 3, 4, 5].includes(parseISO(d).getDay()) || (!!COURSE.weekendsFrom && d >= COURSE.weekendsFrom)) out.push(d);
  return out;
}
function askState(a, off = (GATE && GATE.off) || {}) {
  const days = weekdaysIn(a.from, a.to);
  if (!days.length) return 'none';
  if (days.some((d) => off[d] === false)) return 'declined';
  return days.every((d) => off[d] === true) ? 'approved' : 'waiting';
}
const rangeTxt = (a) => (a.from === a.to ? fmt(a.from) : `${fmt(a.from)} to ${fmt(a.to)}`);
function offAskHTML() {
  const t = today();
  const asks = (S.offAsks || []).filter((a) => !a.cancelled && a.to >= addDays(t, -7)).sort((x, y) => (x.from < y.from ? -1 : 1));
  return `<details class="ask-off"><summary class="link small">Need a day off? Ask Dad</summary>
      <p class="small muted" style="margin-top:6px">For ski days, races and trips. Once Dad approves it, that day is not a study day and your laptop stays open. Message him on WhatsApp too, so he knows to look. A day you have banked needs no asking: just skip it.</p>
      <div class="row" style="gap:8px;margin-top:8px"><div style="flex:1"><label class="lab tiny" for="ask-from">From</label><input class="field" type="date" id="ask-from" value="${t}"></div>
        <div style="flex:1"><label class="lab tiny" for="ask-to">To (if more than a day)</label><input class="field" type="date" id="ask-to"></div></div>
      <input class="field" id="ask-why" maxlength="80" placeholder="What for? (ski race, trip)" autocomplete="off" style="margin-top:8px">
      <button class="btn small" style="margin-top:8px" data-action="ask-off">Send to Dad</button></details>
    ${asks.length ? `<ul class="list ask-list">${asks.map((a) => { const st = askState(a); return `<li><span class="grow small"><b>${rangeTxt(a)}</b>${a.why ? ` · ${esc(a.why)}` : ''}<br><span class="muted">${ASK_WORDS[st]}</span></span>${st === 'waiting' && a.to >= t ? `<button class="link dim small" data-action="ask-cancel" data-id="${a.id}">Cancel</button>` : ''}</li>`; }).join('')}</ul>` : ''}`;
}
function lessonsSinceQuiz() {
  const last = (S.quizzes || []).slice(-1)[0]; // a monthly test counts as that week's quiz
  const since = last ? last.t : 0;
  return doneIds().filter((id) => { const m = lessonMeta(id); return (S.lessons[id].t || 0) > since && m && (m.kind === 'lesson' || m.kind === 'catchup'); });
}

/* ---------------- the keypad ----------------
   Answers are typed on this keypad, never the phone's own keyboard: the right keys for each kind of answer
   (fractions, negatives, algebra, ratios), nothing popping up over the question, and the same on every phone.
   A physical keyboard works too, on a computer. */
let KP = null; // the keypad on screen: { holder: object with .typed, kind, submit() }
function bindKP(holder, kind, submit) { KP = { holder, kind: kind || { kind: 'num' }, submit }; }
const SF_KEY = '× 10ⁿ'; // standard form: the number, then this key, then the power
const supTyped = (t) => esc(t).replace(/\^(−?[0-9]*)/g, (m, d) => (d ? `<sup>${d}</sup>` : '<sup class="ph">□</sup>')); // a power typed with ^ shows raised: x^12 as x¹²
const kpShow = (t) => (t ? supTyped(t) : '<span class="ph">Type your answer</span>');
function keypadHTML(kind, typed, opts = {}) {
  const k = kind || { kind: 'num' };
  const extra = k.kind === 'expr' ? (k.letters || []).concat(k.pow ? ['^'] : k.sq ? ['²'] : [], ['+', '(', ')']) : k.kind === 'ratio' ? [':'] : k.kind === 'pf' ? ['×', '^'] : k.kind === 'sf' ? [SF_KEY] : k.kind === 'list' || k.kind === 'pair' ? [','] : [];
  const key = (x, cls = '') => `<button type="button" class="kk ${cls}" data-action="kp" data-k="${esc(x)}">${x === 'space' ? 'space' : x === 'back' ? '⌫' : esc(x)}</button>`;
  const rows = [['7', '8', '9', 'back'], ['4', '5', '6', '/'], ['1', '2', '3', '−'], ['0', '.', 'space']];
  const hint = opts.hint !== false && k.kind === 'num' ? '<p class="tiny muted kp-hint">Fractions: 3/4. Mixed numbers: 2 3/4, with a space. Negatives: − first.</p>' : k.kind === 'pf' ? '<p class="tiny muted kp-hint">Like 2 × 2 × 3, or 2^2 × 3 for powers.</p>' : k.kind === 'ratio' ? '<p class="tiny muted kp-hint">Like 2:3, with a colon between the parts.</p>' : k.kind === 'list' ? '<p class="tiny muted kp-hint">Commas between the numbers, like −1, 0, 1.</p>' : k.kind === 'pair' ? '<p class="tiny muted kp-hint">x first, then a comma, then y: like 3, −2.</p>' : k.kind === 'sf' ? '<p class="tiny muted kp-hint">Like 3.2 × 10⁻⁴: type 3.2, tap × 10ⁿ, then type the power.</p>' : k.kind === 'expr' && k.pow ? '<p class="tiny muted kp-hint">Powers: tap ^, then the power. x^5 shows as x⁵.</p>' : '';
  return `<div class="keypad">
    <div class="kp-row-display">${opts.money ? '<span class="kp-unit">$</span>' : ''}<div class="kp-display" id="kp-display" aria-live="polite">${kpShow(typed)}</div>${opts.unit ? `<span class="kp-unit">${esc(opts.unit)}</span>` : ''}</div>
    ${hint}
    ${extra.length ? `<div class="kp-extra">${extra.map((x) => key(x, 'alt')).join('')}</div>` : ''}
    <div class="kp-grid">${rows.map((r) => r.map((x) => key(x, x === 'back' ? 'del' : x === 'space' ? 'wide' : /\d/.test(x) ? '' : 'alt')).join('')).join('')}</div>
    <button type="button" class="btn full kp-go" data-action="kp-go">${esc(opts.label || 'Check')}</button></div>`;
}
function kpPress(x) {
  if (!KP) return;
  let t = KP.holder.typed || '';
  if (x === 'back') t = / × 10\^$/.test(t) ? t.replace(/ × 10\^$/, '') : t.slice(0, -1); // the × 10ⁿ key goes in one tap, never leaving "80 × 1" (found in testing, 7 Dec 2026)
  else if (x === 'space') { if (t && !t.endsWith(' ')) t += ' '; }
  else if (x === ',') t = t.replace(/\s+$/, '') + ', ';
  else if (x === SF_KEY) t = t.replace(/\s+$/, '') + ' × 10^';
  else t += x;
  KP.holder.typed = t.slice(0, 40);
  const d = document.getElementById('kp-display');
  if (d) d.innerHTML = kpShow(KP.holder.typed);
}
const cleanTyped = (raw) => String(raw || '').replace(/[%$]/g, '').replace(/\s*°\s*C?\s*$/i, '').trim(); // a unit typed on a computer keyboard is not an error
// maths markup as plain text, for the sheet and the own-words log ({3/4} becomes 3/4)
const mpPart = (x) => (/^([A-Za-z]+|\d+(\.\d+)?)$/.test(x.trim()) ? x.trim() : `(${x.trim()})`); // brackets only where they are needed
const MP = (s) => String(s == null ? '' : s).replace(/\{nl:[^{}]+\}/g, '(number line)').replace(/\{(?:tb|sl):[^{}]+\}/g, '(table)').replace(/\{f:([^|{}]+)\|([^{}]+)\}/g, (_, a, b) => `${mpPart(a)}/${mpPart(b)}`).replace(/\{(\d+) (\d+)\/(\d+)\}/g, '$1 $2/$3').replace(/\{([^{}/]+)\/([^{}]+)\}/g, '$1/$2').replace(/\*\*/g, '');
function ansPlain(inst) {
  const a = inst.ans;
  if (a.type === 'choice') return MP(a.options[a.answer]);
  return `${a.money ? '$' : ''}${MP(G.showVal(a.money ? moneyTxt(a.v) : a.v, a.type))}${a.unit ? (/^[%°]$/.test(a.unit) ? a.unit : ' ' + a.unit) : ''}`;
}

/* ---------------- questions from the generators ---------------- */
function moneyTxt(v) { const s = String(v); return /\.\d$/.test(s) ? s + '0' : s; }
function ansText(inst) {
  // the right answer as HTML, named by its value (never by a letter)
  const a = inst.ans;
  if (a.type === 'choice') return `<b>${M(a.options[a.answer])}</b>`;
  const u = a.unit ? (/^[%°]$/.test(a.unit) ? a.unit : ` ${esc(a.unit)}`) : '';
  return `<b>${a.money ? '$' : ''}${M(G.showVal(a.money ? moneyTxt(a.v) : a.v, a.type))}${u}</b>`;
}
const stepVal = (st) => (st.v === undefined ? '' : `<b class="v">${M(G.showVal(st.v, st.type))}</b>`);
function stepsHTML(inst, upto) {
  const steps = (inst.steps || []).slice(0, upto === undefined ? undefined : upto);
  return `<ol class="work">${steps.map((st) => `<li>${M(st.t)}${stepVal(st)}${st.a ? M(st.a) : ''}</li>`).join('')}</ol>`;
}
function answerArea(h, pickAction, opts = {}) {
  // h: { inst, typed, res, given, nearly, pick }: one question being answered
  const a = h.inst.ans;
  if (a.type === 'choice') {
    return `<div class="opts">${a.options.map((o, k) => {
      let cls = '';
      if (h.res) cls = k === a.answer ? 'right' : String(k) === String(h.given) ? 'wrong' : '';
      else if (opts.select && h.pick === k) cls = 'picked';
      return `<button class="opt ${cls}" data-action="${pickAction}" data-k="${k}" ${h.res && !opts.select ? 'disabled' : ''}><span class="k">${'ABCD'[k]}</span><span>${M(o)}</span></button>`;
    }).join('')}</div>`;
  }
  if (h.res && !opts.select) return `<p class="given small">You wrote: <b>${a.money ? '$' : ''}${supTyped(h.given)}${a.unit ? (/^[%°]$/.test(a.unit) ? a.unit : ' ' + esc(a.unit)) : ''}</b></p>`;
  return `${h.nearly ? `<div class="nearly small"><b>Nearly.</b> ${esc(h.nearly)}</div>` : ''}${keypadHTML(G.keypad(a), h.typed, { unit: a.unit, money: a.money, label: opts.label, hint: opts.hint })}`;
}
function markGen(h, raw) {
  // returns false when nothing was typed or the answer was nearly right (she fixes it; that is never a miss)
  const res = G.check(h.inst.ans, h.inst.ans.type === 'choice' ? String(raw) : cleanTyped(raw), h.inst.traps);
  if (res.empty) { toast('Type an answer first.'); return false; }
  if (res.nearly) { h.nearly = res.msg; return false; }
  h.res = res; h.given = h.inst.ans.type === 'choice' ? Number(raw) : cleanTyped(raw); h.nearly = null;
  return true;
}
const genItem = (skill, seed, lesson) => ({ type: 'g', key: `g:${skill}`, skill, lesson: lesson || skillLesson(skill), h: { inst: G.make(skill, seed), typed: '' } });
// a generated question whose wording is new to this batch (some skills have only a few formulas or shapes to pick from)
function freshSeed(skill, seen, seedFn) {
  let seed = seedFn(0), q = G.make(skill, seed).q;
  for (let j = 1; seen.has(q) && j < 30; j++) { seed = seedFn(j); q = G.make(skill, seed).q; }
  seen.add(q);
  return seed;
}
const freshGen = (skill, seen, lesson) => genItem(skill, freshSeed(skill, seen, () => rndSeed()), lesson);
function mcqItem(lessonId, idx, q, shuffled) {
  const order = shuffled ? shuffle([0, 1, 2, 3]) : [0, 1, 2, 3];
  return { type: 'q', key: `${lessonId}:q${idx}`, lesson: lessonId, q: q.q, options: order.map((k) => q.options[k]), answer: order.indexOf(q.answer),
    why: q.why, more: q.more, twin: twinFor(q.twin) };
}
function genQ(inst) {
  // a generated question in the shape the help panel expects
  return { gen: true, skill: inst.skill, q: inst.q, more: stepsHTML(inst), twin: { gen: true, skill: inst.skill },
    own: `how do you get ${ansText(inst)}?`, compare: stepsHTML(inst), plainQ: inst.q };
}
function itemHTML(item, ctx) {
  // one question in Your turn or a review. ctx: { n, from, next: {action, label, link} }
  if (item.type === 'g') {
    const h = item.h, inst = h.inst;
    let html = `<div class="q-count">${ctx.n}${inst.ext ? ' <span class="badge ext">Extended</span>' : ''}</div>${ctx.from || ''}<div class="q-text">${M(inst.q)}</div>${answerArea(h, 'it-pick')}`;
    if (!h.res) { if (inst.ans.type !== 'choice') bindKP(h, G.keypad(inst.ans), () => submitItem(item, h.typed)); return html; }
    const ok = h.res.ok;
    html += `<div class="why"><b class="${ok ? 'ok' : 'bad'}">${ok ? 'Right.' : 'Not quite.'}</b> ${ok ? '' : `${h.res.msg ? esc(h.res.msg) + ' ' : ''}The answer is ${ansText(inst)}.`}</div>`;
    html += item.ui ? missPanel(item.ui, genQ(inst), item.lesson, ctx.next)
      : `${ok ? `<details class="explain"><summary>See the working</summary>${stepsHTML(inst)}</details>${guessLink()}` : ''}<div class="step-nav"><button class="btn" data-action="${ctx.next.action}">${ctx.next.label}</button></div>`;
    return html;
  }
  const a = item.picked, answered = a !== undefined, ok = a === item.answer;
  return `<div class="q-count">${ctx.n}</div>${ctx.from || ''}<div class="q-text">${item.q}</div>
    <div class="opts">${item.options.map((o, k) => {
      const cls = answered ? (k === item.answer ? 'right' : k === a ? 'wrong' : '') : '';
      return `<button class="opt ${cls}" data-action="it-answer" data-k="${k}" ${answered ? 'disabled' : ''}><span class="k">${'ABCD'[k]}</span><span>${o}</span></button>`;
    }).join('')}</div>
    ${answered ? `<div class="why"><b class="${ok ? 'ok' : 'bad'}">${ok ? 'Right.' : 'Not quite.'}</b> ${item.why}</div>
      ${item.ui ? missPanel(item.ui, item, item.lesson, ctx.next) : `${ok ? guessLink() : ''}<div class="step-nav"><button class="btn" data-action="${ctx.next.action}">${ctx.next.label}</button></div>`}` : ''}`;
}
const itemRight = (item) => (item.type === 'g' ? !!(item.h.res && item.h.res.ok) : item.picked === item.answer);
const itemAnswered = (item) => (item.type === 'g' ? !!item.h.res : item.picked !== undefined);

/* ---------------- help after a wrong answer ----------------
   From Isla's science feedback (3 Dec 2026): after a wrong answer the app moved on too fast. So a wrong answer,
   or "Right, but I guessed", opens a panel: Step by step (for a generated question, its full working), Explain it
   simply, Try one like it (for a generated question, a brand new one of the same kind), Put it in my own words,
   and a Move on button that is only ever her choice. Each miss is logged in S.misses as it happens and updated as
   she uses the panel; the next time that question (or skill) comes up on a later day, S.followups records whether
   she got it right, so Progress and the sheet can show which kind of help is working for her. */
let CUR_UI = null, CUR_Q = null, CUR_RENDER = null; // the panel on screen, its question, and how to redraw that screen
const plain = (h) => String(h || '').replace(/<span class="dg nlq">[\s\S]*?<\/span>/g, '(number line)').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const missRec = (id) => (S.misses || []).find((x) => x.id === id);
function startMiss(key, where, lesson, guessed) {
  const m = { id: uid(), t: Date.now(), date: today(), key, lesson, where };
  if (guessed) m.guessed = true;
  const before = (S.misses || []).some((x) => x.key === key && x.date < m.date);
  (S.misses = S.misses || []).push(m);
  if (before) flagHelp(key, lesson, 'Missed on two different days');
  save();
  return { missId: m.id, t0: Date.now(), guessed: !!guessed }; // the panel's own state; the log entry is found by id
}
function updMiss(ui, patch) {
  const m = ui && missRec(ui.missId);
  if (!m) return;
  Object.assign(m, patch); save();
}
function closeUi(ui) { if (ui && !ui.closed) { ui.closed = true; updMiss(ui, { ms: Date.now() - ui.t0 }); } }
function markGuessed(key) {
  // right, but a guess: it comes back tomorrow like a miss (the score stays)
  const it = S.items[key] || { box: 0, seen: 1, right: 1 };
  it.box = 0; it.due = addDays(today(), 1); it.last = Date.now();
  S.items[key] = it;
}
function noteFollowup(key, right, where) {
  // the next time a missed question comes up on a later day: did it stick?
  const t = today(), linked = new Set((S.followups || []).map((f) => f.miss));
  const h = openHelp().find((x) => x.key === key);
  if (h && right && t > h.date && !(h.right = h.right || []).includes(t)) {
    h.right.push(t);
    if (h.right.length >= 2) { h.done = t; h.how = 'right on two later days'; }
  }
  const m = (S.misses || []).filter((x) => x.key === key && x.date < t && !linked.has(x.id)).pop();
  if (m) (S.followups = S.followups || []).push({ id: uid(), t: Date.now(), date: t, miss: m.id, key, right: !!right, where });
}
function twinFor(t) {
  if (!t) return null;
  const order = shuffle([0, 1, 2, 3]);
  return { q: t.q, options: order.map((k) => t.options[k]), answer: order.indexOf(t.answer), why: t.why };
}
const guessLink = () => '<div class="guess-row"><button class="link dim small" data-action="guessed">Right, but I guessed</button></div>';
function missPanel(ui, q, lessonId, nav) {
  const tw = q.twin;
  const picked = !!tw && (tw.gen ? !!(ui.tw && ui.tw.res) : ui.twinPick !== undefined);
  const twinRight = picked && (tw.gen ? ui.tw.res.ok : ui.twinPick === tw.answer);
  let twin = '';
  if (tw && ui.twinShown && tw.gen) {
    const h = ui.tw;
    twin = `<div class="twin"><div class="q-count">One like it</div><div class="q-text">${M(h.inst.q)}</div>${answerArea(h, 'm-twin-pick')}
      ${picked ? `<div class="why"><b class="${twinRight ? 'ok' : 'bad'}">${twinRight ? 'Right. You have got it.' : 'Not quite.'}</b> ${twinRight ? '' : `${h.res.msg ? esc(h.res.msg) + ' ' : ''}The answer is ${ansText(h.inst)}.`}
        ${twinRight ? '' : '<p class="small" style="margin-top:6px">Its working is just below, and the step by step above is open too: read them through once, slowly. Then try putting it in your own words.</p>'}</div>
        <details class="explain" ${twinRight ? '' : 'open'}><summary>The working for this one</summary>${stepsHTML(h.inst)}</details>` : ''}</div>`;
    if (!picked && h.inst.ans.type !== 'choice') bindKP(h, G.keypad(h.inst.ans), () => submitTwin());
  } else if (tw && ui.twinShown) {
    twin = `<div class="twin"><div class="q-count">One like it</div><div class="q-text">${tw.q}</div>
      <div class="opts">${tw.options.map((o, k) => {
        const cls = picked ? (k === tw.answer ? 'right' : k === ui.twinPick ? 'wrong' : '') : '';
        return `<button class="opt ${cls}" data-action="m-twin-pick" data-k="${k}" ${picked ? 'disabled' : ''}><span class="k">${'ABCD'[k]}</span><span>${o}</span></button>`;
      }).join('')}</div>
      ${picked ? `<div class="why"><b class="${twinRight ? 'ok' : 'bad'}">${twinRight ? 'Right. You have got it.' : 'Not quite.'}</b> ${tw.why}
        ${twinRight ? '' : `<p class="small" style="margin-top:6px">${q.more ? 'The step by step is open above: read it through once, slowly.' : 'Explain it simply is open above: read it through once.'} Then try putting it in your own words.</p>`}</div>` : ''}</div>`;
  }
  const ownQ = q.own || `why is the answer “${q.options[q.answer]}”?`;
  let own = '';
  if (ui.ownOpen) {
    own = ui.ownText === undefined
      ? `<div class="own"><label class="lab small" for="own-text">In your own words: ${ownQ}</label>
        <textarea id="own-text" rows="3" placeholder="One or two sentences, as if you were explaining it to a friend.">${esc(ui.ownDraft || '')}</textarea>
        <button class="btn small soft" style="margin-top:8px" data-action="m-own-check">Compare with the working</button></div>`
      : `<div class="own"><p class="small"><b>You wrote:</b> ${esc(ui.ownText)}</p><div class="small" style="margin-top:6px"><b>${q.gen ? 'The working:' : 'The explanation:'}</b> ${q.compare || q.why}</div>
        ${ui.ownRate === undefined ? `<p class="small muted" style="margin-top:10px">How close was yours?</p>
          <div class="rate">${[[2, 'Spot on'], [1, 'Partly'], [0, 'Not really']].map(([r, l]) => `<button class="btn small ghost" data-action="m-own-rate" data-r="${r}">${l}</button>`).join('')}</div>`
        : `<p class="tiny muted" style="margin-top:8px">You said ${['not really', 'partly', 'spot on'][ui.ownRate]}. Saved.${ui.ownRate < 2 && q.more && !ui.moreOpen ? ' The step by step above fills the gap.' : ''}</p>`}</div>`;
  }
  const waiting = !!tw && !picked; // a question like it is on offer or on screen: moving on stays her choice, but not the big button
  const btns = [];
  if (tw && !ui.twinShown) btns.push('<button class="btn" data-action="m-twin">Try one like it</button>');
  else if (!waiting) btns.push(`<button class="btn" data-action="${nav.action}">${nav.label}</button>`);
  if (!ui.ownOpen) btns.push('<button class="btn soft" data-action="m-own">Put it in my own words</button>');
  if (waiting) btns.push(`<button class="btn ghost" data-action="${nav.action}">Move on →</button>`);
  const mr = missRec(ui.missId), helpNow = mr && openHelp().some((x) => x.key === mr.key);
  return `<div class="miss"><p class="miss-lead small">${ui.guessed ? 'Good call to say so. It comes back tomorrow, and here is the reasoning.' : 'Take your time with this one. Nothing moves on until you choose.'}</p>
    ${helpNow ? `<div class="callout trap"><b>Ask for help with this one.</b> It has caught you out more than once, so it is on your Needs help list. Ask Dad, Mum, your teacher or a friend to go through it with you. Read the explanation below first, then show them where it stops making sense.</div>` : ''}
    ${q.more ? `<details class="explain step" data-track="more" ${ui.moreOpen ? 'open' : ''}><summary>Step by step</summary><div class="prose">${q.more}</div></details>` : ''}
    ${explainSimply(lessonId, nav.link, ui.simpleOpen)}
    ${twin}${own}
    <div class="step-nav col">${btns.join('')}</div></div>`;
}
function explainSimply(id, link, open) {
  // the lesson's Plain English layer, folded away under a wrong answer, so being unsure always has a way back to basics
  const l = LESSONS[id];
  if (!l || !l.layers || !l.layers.simple) return '';
  return `<details class="explain" data-track="simple" ${open ? 'open' : ''}><summary>Explain it simply</summary><div class="prose">${l.layers.simple}</div>
    <p class="tiny muted" style="margin-top:8px">From <b>${esc(l.title)}</b>.${link ? ` <a href="#/lesson/${l.id}">Open the whole lesson</a>` : ''}</p></details>`;
}
/* ---------------- needs help ----------------
   Andrew (8 December 2026): if she does not understand something, explain it further or tell her to ask for help.
   The help panel after a miss is the further explanation. When that has not been enough (the same question or skill
   missed on two different days, or missed and then one like it missed too) it goes on her Needs help list, with a
   plain "ask for help" message. The list shows on Today, Progress, the parent view and the sheet. An item comes off
   by itself once she gets it right on two later days, or when she taps Sorted after someone has been through it. */
const openHelp = (st = S) => (st.help || []).filter((h) => !h.done);
function helpLabel(key) {
  if (key.startsWith('g:')) return skillTitle(key.slice(2));
  const [id, ref = ''] = key.split(':'), l = LESSONS[id], n = Number(ref.slice(1));
  if (l && ref[0] === 'q' && (l.check || [])[n]) return plain(l.check[n].q).slice(0, 160);
  if (l && ref[0] === 'c' && (l.cards || [])[n]) return plain(l.cards[n].front).slice(0, 160);
  return kTitle(id);
}
function flagHelp(key, lesson, why) {
  if (!key || openHelp().some((x) => x.key === key)) return;
  (S.help = S.help || []).push({ id: uid(), t: Date.now(), date: today(), key, q: helpLabel(key), why,
    lesson: lesson || (key.startsWith('g:') ? skillLesson(key.slice(2)) : key.split(':')[0]) || '', right: [] });
}
function missedTwin(ui) {
  const m = ui && missRec(ui.missId);
  if (m) { flagHelp(m.key, m.lesson, 'Missed it, then one like it too'); save(); }
}
function helpList(st, parent) {
  const hs = openHelp(st);
  return `<ul class="list">${hs.map((h) => { const m = lessonMeta(h.lesson);
    return `<li><span class="grow small"><b>${esc(h.q)}</b><br><span class="muted">${m ? `${esc(m.title)} · ` : ''}${esc(h.why)} · since ${fmt(h.date)}${(h.right || []).length ? ` · right on ${fmt(h.right[0])}, once more takes it off` : ''}</span></span>
      ${parent ? '' : `<span class="help-btns">${m && m.ready ? `<a class="btn small ghost" href="#/lesson/${m.id}">Lesson</a>` : ''}<button class="btn small soft" data-action="help-sorted" data-id="${h.id}">Sorted</button></span>`}</li>`; }).join('')}</ul>`;
}
function helpTodayCard() {
  if (!openHelp().length) return '';
  return `<div class="card needs-help"><h2>Needs help (${openHelp().length})</h2>
    <p class="small">These have caught you out more than once. Ask Dad, Mum, your teacher or a friend to go through them with you. Each one comes off by itself once you get it right on two more days, or tap Sorted once someone has explained it and it makes sense.</p>
    ${helpList(S, false)}</div>`;
}
function needsHelpCard(st, parent) {
  const open = openHelp(st), recent = (st.help || []).filter((h) => h.done && h.done >= addDays(today(), -30));
  if (!open.length && !recent.length) return '';
  return `<div class="card needs-help"><h2>Needs help</h2>
    ${open.length ? `<p class="small muted">Missed on two different days, or missed and then one like it missed too. ${parent ? `Worth going through with ${esc(st.profile.name || 'Isla')}.` : 'Ask someone to go through these with you.'}</p>${helpList(st, parent)}` : '<p class="small muted">Nothing open right now.</p>'}
    ${recent.length ? `<p class="small" style="margin-top:8px">Sorted in the last month: ${recent.map((h) => `${esc(h.q)} <span class="muted">(${fmt(h.done)}, ${esc(h.how || 'sorted')})</span>`).join('; ')}</p>` : ''}</div>`;
}
function firstPerLesson(rows, idOf) {
  const seen = new Set();
  return rows.map((r) => { const id = idOf(r); const first = !seen.has(id); seen.add(id); return first; });
}

/* what is helping: each kind of help after a miss, and how often that question was right the next time */
const PATHS = [['twin', 'Tried one like it'], ['more', 'Read the step by step'], ['simple', 'Read Explain it simply'],
  ['own', 'Put it in own words'], ['again', 'Saw the card again'], ['none', 'Moved straight on']];
function missPaths(m) {
  const p = [];
  if (typeof m.twin === 'boolean') p.push('twin');
  if (m.more) p.push('more');
  if (m.simple) p.push('simple');
  if (m.own) p.push('own');
  if (m.again) p.push('again');
  return p.length ? p : ['none'];
}
function helpStats(st) {
  const fu = new Map();
  (st.followups || []).forEach((f) => { if (!fu.has(f.miss)) fu.set(f.miss, f); });
  const rows = PATHS.map(([k, label]) => ({ k, label, n: 0, f: 0, r: 0 })), by = {};
  rows.forEach((r) => { by[r.k] = r; });
  const ms = st.misses || [];
  for (const m of ms) {
    const f = fu.get(m.id);
    for (const k of missPaths(m)) { const r = by[k]; r.n++; if (f) { r.f++; if (f.right) r.r++; } }
  }
  const tw = ms.filter((m) => typeof m.twin === 'boolean');
  return { rows, total: ms.length, twinOf: tw.length, twinRight: tw.filter((m) => m.twin).length,
    guessed: ms.filter((m) => m.guessed).length, own: ms.filter((m) => m.own).slice(-5).reverse() };
}
function levelStats(st) {
  const ls = (st.sessions || []).filter((x) => x.kind === 'lesson' && x.levels).slice(-10);
  if (!ls.length) return null;
  const avg = [0, 1, 2].map((k) => ls.reduce((a, x) => a + (x.levels[k] || 0), 0) / ls.length / 60);
  return { n: ls.length, avg, back: ls.filter((x) => x.back).length };
}
const nextTimeTxt = (r) => (r.f ? `${r.r} of ${r.f}${r.f >= 5 ? ` (${pct(r.r, r.f)}%)` : ''}` : 'not asked again yet');
const minTxt = (m) => (m < 1 ? 'under a minute' : `${Math.round(m)} min`);
function helpCard(st, parent) {
  const h = helpStats(st), lv = levelStats(st);
  if (!h.total && !lv) return '';
  const name = parent ? esc(st.profile.name || 'Isla') : 'you';
  return `<div class="card helps"><h2>What's helping</h2>
    ${h.total ? `<p class="small muted">After a wrong answer or a guess: what ${name} did, and how it went the next time that question or skill came up on a later day.</p>
      <div class="tbl"><table><thead><tr><th>After a miss</th><th>Times</th><th>Right next time</th></tr></thead><tbody>
      ${h.rows.filter((r) => r.n).map((r) => `<tr><td>${r.label}</td><td>${r.n}</td><td>${nextTimeTxt(r)}</td></tr>`).join('')}</tbody></table></div>
      ${h.twinOf ? `<p class="small">Questions like it, right first go: <b>${h.twinRight} of ${h.twinOf}</b>.</p>` : ''}
      ${h.guessed ? `<p class="small">Right but guessed: <b>${h.guessed}</b>. Those come back the next day, like a miss.</p>` : ''}` : ''}
    ${lv ? `<p class="small">Reading time per lesson, last ${lv.n}: Plain English <b>${minTxt(lv.avg[0])}</b>, Exam level <b>${minTxt(lv.avg[1])}</b>, In depth <b>${minTxt(lv.avg[2])}</b>.${lv.back ? ` Went back to a simpler level in ${lv.back} of them.` : ''}</p>` : ''}
    ${h.own.length ? `<h3>In ${parent ? `${name}'s` : 'your'} own words</h3><ul class="result-list">${h.own.map((m) => `<li><div class="tiny muted">${fmt(m.date)} · ${esc((lessonMeta(m.lesson) || {}).title || m.lesson || '')}${m.rate !== undefined ? ` · rated it ${['not really', 'partly', 'spot on'][m.rate]}` : ''}</div>
      ${m.q ? `<div class="small" style="margin-top:2px"><b>${esc(m.q)}</b></div>` : ''}<div class="small" style="margin-top:2px">${esc(m.own)}</div></li>`).join('')}</ul>` : ''}
    <p class="tiny muted" style="margin-top:10px">Early days. A row needs about 10 next times before its number means much, and one miss can use several kinds of help, so the rows overlap.</p></div>`;
}
function flagBox(where) {
  return `<details class="flag-box"><summary class="link dim small">Something here doesn't make sense</summary>
    <textarea id="flag-note" rows="3" placeholder="What is confusing? Even 'all of it' is useful."></textarea>
    <button class="btn small soft" style="margin-top:8px" data-action="flag" data-where="${esc(where)}">Send</button></details>`;
}

/* ---------------- placement check ----------------
   About 28 generated questions on the foundations, two or three per catch-up lesson (K01 to K11). No answers
   until the end. A catch-up lesson stays in her plan unless every one of its questions was right; on the results
   page she can take any of them out or put them back. Kept as a draft, so stopping halfway loses nothing. */
const placeDraft = () => { try { return JSON.parse(localStorage.getItem(LS_PLACE)); } catch (e) { return null; } };
function savePlaceDraft() {
  if (!RUN || RUN.kind !== 'placement' || RUN.stage === 'done') return;
  const { stage, i, items, started } = RUN;
  try { localStorage.setItem(LS_PLACE, JSON.stringify({ stage, i, started, items: items.map((x) => ({ k: x.k, skill: x.skill, seed: x.seed, typed: x.h.typed || '', pick: x.h.pick, unsure: !!x.unsure })) })); } catch (e) { /* storage full: the check still works */ }
}
function openPlacement() {
  if (S.placement) { RUN = { kind: 'placement', stage: 'results' }; return renderPlacement(); }
  if (!RUN || RUN.kind !== 'placement') {
    const d = placeDraft();
    const items = d && d.items && d.items.length ? d.items.map((x) => ({ k: x.k, skill: x.skill, seed: x.seed, unsure: x.unsure, h: { inst: G.make(x.skill, x.seed), typed: x.typed || '', pick: x.pick } }))
      : (() => { const seen = new Set(); return (COURSE.placement || []).flatMap((g) => g.skills.map((sk) => ({ k: g.k, skill: sk }))).map((x) => { x.seed = freshSeed(x.skill, seen, () => rndSeed()); return Object.assign(x, { h: { inst: G.make(x.skill, x.seed), typed: '' } }); }); })();
    RUN = { kind: 'placement', stage: d ? d.stage : 'intro', i: d ? d.i : 0, items, started: d ? d.started : null };
  }
  renderPlacement();
}
function placementGiven(x) { return x.h.inst.ans.type === 'choice' ? (x.h.pick === undefined ? '' : String(x.h.pick)) : (x.h.typed || '').trim(); }
function finishPlacement() {
  const r = RUN, items = r.items.map((x) => {
    const given = placementGiven(x);
    const res = x.unsure || !given ? { ok: false } : G.check(x.h.inst.ans, x.h.inst.ans.type === 'choice' ? given : cleanTyped(given), x.h.inst.traps);
    const a = x.h.inst.ans;
    return { k: x.k, skill: x.skill, seed: x.seed, given: a.type === 'choice' && given !== '' ? MP(a.options[Number(given)]) : given, ok: !!res.ok, nearly: !!res.nearly, unsure: !!x.unsure || !given,
      answer: ansPlain(x.h.inst) };
  });
  const need = {};
  for (const g of COURSE.placement || []) need[g.k] = !items.filter((x) => x.k === g.k).every((x) => x.ok);
  const score = items.filter((x) => x.ok).length, t = today();
  const minutes = r.started ? Math.max(1, Math.min(120, Math.round((Date.now() - r.started) / 60000))) : null;
  S.placement = { t: Date.now(), date: t, score, of: items.length, items, need, chosen: Object.assign({}, need), minutes };
  if (!isDone('PC')) {
    S.lessons.PC = { done: t, t: Date.now(), check: score, checkOf: items.length, placement: true, minutes };
    S.sessions.push({ id: uid(), t: Date.now(), date: t, kind: 'lesson', lesson: 'PC', check: score, checkOf: items.length, minutes });
  }
  save();
  try { localStorage.removeItem(LS_PLACE); } catch (e) { /* nothing to clear */ }
}
function renderPlacement() {
  const r = RUN;
  KP = null; CUR_UI = null;
  const head = (title, dots) => `<div class="run-head"><div class="row between"><a class="back" href="#/today">← Today</a><span class="chip acc">Placement check</span></div>
    <h1>${title}</h1>${dots ? `<div class="dots">${r.items.map((_, i) => `<i class="${i < r.i ? 'done' : i === r.i ? 'on' : ''}"></i>`).join('')}</div>` : ''}</div>`;
  if (r.stage === 'results') return renderPlacementResults(head);
  if (r.stage === 'intro') {
    app().innerHTML = head('Where to start') + `<div class="card feature">
      <p>${r.items.length} short questions on the basics that the rest of IGCSE maths is built on. It is not a test, and nobody gets a mark for it. It just finds the gaps, so your plan starts in the right place.</p>
      <ul class="small" style="margin-top:10px"><li>Type each answer on the keypad. Use scrap paper for working; no calculator.</li>
        <li>If you have not learnt something yet, tap <b>I haven't learnt this yet</b>. That is useful, not a fail.</li>
        <li>No answers are shown until the end. If you stop halfway, it keeps your place.</li></ul>
      <p class="small muted" style="margin-top:10px">About 25 minutes.</p></div>
      <div class="step-nav"><button class="btn" data-action="pl-start">Start →</button></div>`;
    return;
  }
  const x = r.items[r.i], inst = x.h.inst, choice = inst.ans.type === 'choice', last = r.i + 1 === r.items.length;
  const meta = lessonMeta(x.k);
  app().innerHTML = head('Placement check', true) + `<div class="q-count">Question ${r.i + 1} of ${r.items.length}</div>
    <p class="tiny muted" style="margin-bottom:6px">${esc(meta ? meta.title : x.k)}</p>
    <div class="q-text">${M(inst.q)}</div>
    ${answerArea(x.h, 'pl-pick', { select: true, label: last ? 'Finish →' : 'Next →' })}
    ${choice ? `<div class="step-nav"><button class="btn" data-action="pl-next" ${x.h.pick === undefined ? 'disabled' : ''}>${last ? 'Finish →' : 'Next →'}</button></div>` : ''}
    <div class="row between" style="margin-top:12px">${r.i > 0 ? '<button class="link dim small" data-action="pl-back">← Back</button>' : '<span></span>'}
      <button class="link small" data-action="pl-unsure">I haven't learnt this yet</button></div>`;
  if (!choice) bindKP(x.h, G.keypad(inst.ans), () => placementNext());
}
function placementNext(unsure) {
  const r = RUN, x = r.items[r.i];
  if (unsure) { x.unsure = true; x.h.typed = ''; x.h.pick = undefined; }
  else {
    if (!placementGiven(x)) return toast(x.h.inst.ans.type === 'choice' ? 'Pick an answer, or tap "I haven\'t learnt this yet".' : 'Type an answer, or tap "I haven\'t learnt this yet".');
    x.unsure = false;
  }
  if (r.i + 1 < r.items.length) { r.i++; savePlaceDraft(); window.scrollTo(0, 0); return renderPlacement(); }
  finishPlacement();
  RUN = { kind: 'placement', stage: 'results', fresh: true, streakBefore: r.streakBefore };
  window.scrollTo(0, 0); renderPlacement();
}
function renderPlacementResults(head) {
  const pl = S.placement, ks = (COURSE.placement || []).map((g) => g.k);
  const chosen = ks.filter((k) => pl.chosen[k]);
  const rows = ks.map((k) => {
    const its = pl.items.filter((x) => x.k === k), right = its.filter((x) => x.ok).length, inP = !!pl.chosen[k];
    return `<li><span class="subj Basics"></span><span class="grow small"><b>${esc(kTitle(k))}</b><br><span class="muted">${right} of ${its.length} right${pl.need[k] ? '' : ', so not needed'}${inP !== pl.need[k] ? ' · your choice' : ''}</span></span>
      ${inP ? `<span class="chip acc">In your plan</span><button class="link dim small" data-action="pl-toggle" data-k="${k}">Take out</button>` : `<span class="chip">Skipped</span><button class="link small" data-action="pl-toggle" data-k="${k}">Put in</button>`}</li>`;
  }).join('');
  const qs = pl.items.map((x, i) => {
    const inst = G.make(x.skill, x.seed);
    const tag = x.ok ? '<span class="chip ok">Right</span>' : x.unsure ? '<span class="chip">Not learnt yet</span>' : x.nearly ? '<span class="chip warn">Nearly</span>' : '<span class="chip bad">Not quite</span>';
    return `<li><div class="row between"><b class="small">${i + 1}. ${esc(skillTitle(x.skill))}</b>${tag}</div><div style="margin-top:4px">${M(inst.q)}</div>
      ${x.unsure ? '' : `<div class="small" style="margin-top:4px">You wrote: ${esc(x.given)}</div>`}<div class="small" style="margin-top:2px">Answer: ${ansText(inst)}</div>
      ${x.ok ? '' : `<details class="explain"><summary>See the working</summary>${stepsHTML(inst)}</details>`}</li>`;
  }).join('');
  app().innerHTML = head('Your starting point') + `<div class="card feature" style="text-align:center"><div class="big-score">${pl.score}/${pl.of}</div>
      <p class="muted">That is where you are starting from, nothing more.</p>${RUN.fresh ? streakNote(RUN.streakBefore) : ''}</div>
    <div class="card"><h2>Your Back to basics lessons</h2>
      <p class="small">${chosen.length ? `${chosen.length} of the ${ks.length} go into your plan, straight after Start here. Each one fills a gap before the syllabus lessons build on it.` : 'You got every question right, so none are in your plan. Straight on to the syllabus lessons.'}</p>
      <p class="small muted" style="margin-top:6px">Nothing is lost by a lesson being skipped: you can put it back here at any time. Take one out only if you are sure you know it.</p>
      <ul class="list" style="margin-top:8px">${rows}</ul></div>
    <div class="section"><h2>The answers</h2><ul class="result-list">${qs}</ul></div>
    <div class="step-nav"><a class="btn" href="#/today">Back to Today</a></div>`;
}

/* ---------------- lesson runner ----------------
   Plain English, Exam level, In depth, Must know, then a worked example (watch one worked in full, step by step,
   then finish one where the later steps are left for her), Your turn (five questions: generated ones on the
   keypad, plus the lesson's own multiple choice), On paper (exam-style, marked against mark points), Done. */
const STEP_NAMES = { simple: 'Plain English', exam: 'Exam level', deep: 'In depth', must: 'Must know', worked: 'Worked example', turn: 'Your turn', paper: 'On paper', done: 'Done' };
function lessonSteps(l) {
  const s = ['simple', 'exam', 'deep', 'must'];
  if ((l.gen || []).length) s.push('worked');
  if ((l.practice || []).length || (l.check || []).length) s.push('turn');
  if ((l.paper || []).length) s.push('paper');
  s.push('done');
  return s;
}
async function startSession() {
  const next = nextLesson();
  if (!next || !next.ready) return;
  const target = itemHash(next);
  if (isPaperItem(next) || next.kind === 'placement' || !(await preLesson(target))) { RUN = null; go(target); }
}
async function preLesson(target) {
  // Andrew (8 December 2026): lots of going back over what she has learned. So before every new lesson, however she
  // gets to it: the mini exam when it is ready, otherwise the review that is due. Returns false when nothing is.
  if (quizReady()) { RUN = { kind: 'pre-quiz', then: target }; go('#/quiz'); return true; }
  const due = dueItems();
  if (!due.length) return false;
  const queue = await buildReviewQueue(due);
  if (!queue.length) return false;
  RUN = { kind: 'review', queue, i: 0, score: 0, of: 0, then: target, inSession: true };
  go('#/review');
  return true;
}
function turnItems(lesson) {
  const mcq = (lesson.check || []).map((q, i) => mcqItem(lesson.id, i, q, false));
  // the lesson's main skills (its worked examples) first, then the others in a random order
  const main = (lesson.gen || []).filter((k) => (lesson.practice || []).includes(k));
  const skills = main.concat(shuffle((lesson.practice || []).filter((k) => !main.includes(k))));
  const nGen = skills.length ? Math.max(0, TURN_SIZE - mcq.length) : 0;
  const gens = [], seen = new Set();
  for (let k = 0; k < nGen; k++) gens.push(freshGen(skills[k % skills.length], seen, lesson.id));
  return gens.concat(mcq);
}
function newWorked(skill) {
  const watch = G.make(skill, rndSeed());
  let fin = G.make(skill, rndSeed()), g = 0;
  while (fin.q === watch.q && g++ < 20) fin = G.make(skill, rndSeed());
  const n = (fin.steps || []).length;
  const can = (st) => st.v !== undefined && (st.type !== 'text' || fin.ans.type === 'choice');
  let blanks = (fin.steps || []).map((st, i) => i).filter((i) => i >= Math.floor(n / 2) && can(fin.steps[i]));
  if (!blanks.length) blanks = (fin.steps || []).map((st, i) => i).filter((i) => can(fin.steps[i])).slice(-1);
  return { skill, watch, shown: 1, stage: 'watch', fin: { inst: fin, blanks, k: 0, typed: '', tries: 0, filled: {}, h: null } };
}
async function openLesson(id) {
  const meta = lessonMeta(id);
  if (!meta || !meta.ready || isPaperItem(meta) || meta.kind === 'placement') { toast('That lesson is not ready yet.'); return go('#/today'); }
  const fresh = !RUN || !((RUN.kind === 'lesson' && RUN.id === id) || RUN.kind === 'review-done');
  if (fresh && !isDone(id) && (await preLesson(`#/lesson/${id}`))) return;
  const lesson = await getLesson(id);
  if (!RUN || RUN.kind !== 'lesson' || RUN.id !== id) {
    const carried = RUN && RUN.kind === 'review-done' ? RUN.review : null;
    RUN = { kind: 'lesson', id, steps: lessonSteps(lesson), step: 0, started: Date.now(), review: carried, repeat: isDone(id), saved: false,
      worked: (lesson.gen || []).slice(0, 2).map(newWorked), wi: 0, turn: turnItems(lesson), ti: 0,
      paper: { i: 0, revealed: false, scores: [], h: (lesson.paper || []).map((q) => (q.answer ? { inst: { ans: q.answer, traps: [] }, typed: '' } : null)), open: [] },
      levelMs: [0, 0, 0], levelAt: Date.now(), back: 0 };
  }
  renderLesson(lesson);
}
const stepKey = () => RUN.steps[RUN.step];
function runHead(lesson) {
  const meta = lessonMeta(lesson.id), key = stepKey();
  return `<div class="run-head">
    <div class="row between"><a class="back" href="#/today">← Today</a>
      <span class="chip ${meta.strand}"><span class="subj ${meta.strand}"></span>${esc(strandLabel(meta))}</span></div>
    <h1>${esc(lesson.title)}</h1>
    <div class="dots">${RUN.steps.map((_, i) => `<i class="${i < RUN.step ? 'done' : i === RUN.step ? 'on' : ''}"></i>`).join('')}</div>
  </div>
  ${RUN.step <= 2 ? `<div class="levels" role="group" aria-label="Explanation level">${['simple', 'exam', 'deep'].map((k, i) => `<button type="button" class="${i === RUN.step ? 'on' : ''}" aria-pressed="${i === RUN.step}" data-action="level" data-l="${i}">${STEP_NAMES[k]}</button>`).join('')}</div>
    ${RUN.repeat ? '<p class="tiny muted" style="margin:-6px 0 12px">Practice run, your scores stay as they were.</p>' : ''}${RUN.step === 0 ? bookLine(meta) : ''}`
  : `<div class="step-label">${esc(STEP_NAMES[key])}${RUN.repeat && key !== 'done' ? ' · practice run, your scores stay as they were' : ''}</div>`}`;
}
function bookLine(meta) { // the matching sections of Isla's textbook, so she can open it at the same topic
  const b = (meta && meta.book) || [];
  if (!b.length) return '';
  return `<p class="tiny muted book-line">In your textbook: ${b.map((x) => `${esc(x.sec)} ${esc(x.title)} (page ${x.page})`).join('; ')}</p>`;
}
// The book's six units each end with "Past paper questions for Unit N". Once her lessons cover a unit, the app points
// her to that page. Only the page number is in the app, never the questions. A catch-up lesson the placement check
// took out of her plan does not count.
function bookUnits(st = S) {
  return (COURSE.bookUnits || []).map((u) => {
    const ls = u.lessons.map(lessonMeta).filter((l) => l && inPlan(l, st));
    return Object.assign({}, u, { total: ls.length, done: ls.filter((l) => st.lessons[l.id]).length });
  });
}
function unitDoneCards(lesson) { // on the Done screen of the lesson that finishes a unit
  if (RUN && RUN.repeat) return '';
  return bookUnits().filter((u) => u.lessons.includes(lesson.id) && u.total && u.done === u.total).map((u) => `<div class="card">
      <h2>Textbook Unit ${u.n}: covered</h2>
      <p class="small">You have now done every lesson that matches Unit ${u.n} of your textbook (chapters ${esc(u.chapters)}). The book's <b>Past paper questions for Unit ${u.n}</b> start on <b>page ${u.page}</b>. Try them on paper when you have time: they come from real exams.</p>
      <p class="small muted" style="margin-top:6px">The printed book has no answers section, so check them with your teacher, or in the book's Digital Version if you have it.</p></div>`).join('');
}
function bookCard(st, parent) { // Progress: how far her lessons have got through each unit of the book
  const us = bookUnits(st);
  if (!us.length) return '';
  const whose = parent ? `${esc(st.profile.name || 'Isla')}'s` : 'Your';
  return `<div class="card"><h2>${whose} textbook</h2><ul class="list">${us.map((u) => `<li><span class="grow small"><b>Unit ${u.n}</b>, chapters ${esc(u.chapters)}<br><span class="muted">Past paper questions on page ${u.page}</span></span>
      <span class="chip ${u.total && u.done === u.total ? 'ok' : ''}">${u.total && u.done === u.total ? 'ready' : `${u.done}/${u.total}`}</span></li>`).join('')}</ul>
    <p class="tiny muted" style="margin-top:8px">Lessons done that match each unit of the book. Once a unit is ready, its past paper questions are worth doing on paper.</p></div>`;
}
function trackLevel(next) {
  // reading time per level (at most 10 minutes a visit, in case the phone was put down) and steps back to a simpler level
  const now = Date.now();
  RUN.levelMs = RUN.levelMs || [0, 0, 0];
  if (RUN.step <= 2) {
    RUN.levelMs[RUN.step] += Math.min(now - (RUN.levelAt || now), 600000);
    if (next < RUN.step) RUN.back = (RUN.back || 0) + 1;
  }
  RUN.levelAt = now;
}
const nextName = () => STEP_NAMES[RUN.steps[RUN.step + 1]] || 'Done';
const navRow = (back = true) => `<div class="step-nav">${back ? '<button class="btn ghost" data-action="step" data-d="-1">Back</button>' : ''}<button class="btn" data-action="step" data-d="1">Next: ${esc(nextName())} →</button></div>`;
function workedHTML(lesson) {
  const w = RUN.worked[RUN.wi], many = RUN.worked.length > 1;
  const label = `${many ? `Example ${RUN.wi + 1} of ${RUN.worked.length}: ` : ''}${esc(skillTitle(w.skill))}`;
  if (w.stage === 'watch') {
    const n = w.watch.steps.length, all = w.shown >= n;
    return `<p class="small muted">${label}. Watch this one worked out, one step at a time. Say each step to yourself before you tap.</p>
      <div class="card worked"><div class="q-count">Watch one</div><div class="q-text">${M(w.watch.q)}</div>${stepsHTML(w.watch, w.shown)}
        ${all ? `<p class="small" style="margin-top:8px">Answer: ${ansText(w.watch)}</p>` : ''}</div>
      <div class="step-nav">${all ? '<button class="btn" data-action="w-finish">Now finish one yourself →</button>'
        : `<button class="btn ghost" data-action="w-all">Show all</button><button class="btn" data-action="w-next">Next step →</button>`}</div>
      ${flagBox('Worked example')}`;
  }
  const f = w.fin, inst = f.inst, steps = inst.steps || [], cur = f.blanks[f.k], doneAll = f.k >= f.blanks.length;
  let rows = '';
  for (let j = 0; j < steps.length; j++) {
    const st = steps[j];
    if (!doneAll && j > cur) break;
    if (!doneAll && j === cur) {
      rows += `<li class="now">${M(st.t)}<span class="blank">${f.reveal ? M(G.showVal(st.v, st.type)) : '?'}</span>${st.a ? M(st.a) : ''}</li>`;
      break;
    }
    rows += `<li class="${f.filled[j] === 'shown' ? 'shown' : f.filled[j] ? 'filled' : ''}">${M(st.t)}${stepVal(st)}${st.a ? M(st.a) : ''}</li>`;
  }
  let input = '';
  if (!doneAll) {
    const st = steps[cur];
    if (f.reveal) {
      input = `<div class="why"><b class="bad">Not quite.</b> It is ${M(G.showVal(st.v, st.type))}. Look at the step again and see where that comes from.</div>
        <div class="step-nav"><button class="btn" data-action="f-cont">Carry on →</button></div>`;
    } else {
      const ansLike = st.type === 'text' && inst.ans.type === 'choice' ? inst.ans : { type: st.type || 'num', v: st.v, n: inst.ans.n, form: st.form, dp: st.dp, simplest: st.simplest, sf3: st.sf3 };
      f.h = f.h && f.h.j === cur ? f.h : { j: cur, inst: { ans: ansLike, traps: [] }, typed: '' };
      input = `${f.tries ? `<div class="nearly small"><b>Not quite.</b> ${f.msg ? esc(f.msg) + ' ' : ''}Have another look at the step and try again.</div>` : ''}${answerArea(f.h, 'f-pick', { label: 'Check this step' })}`;
      if (ansLike.type !== 'choice') bindKP(f.h, G.keypad(ansLike), () => submitBlank());
    }
  }
  return `<p class="small muted">${label}. Now a new one. The first steps are done for you: fill in the ${f.blanks.length === 1 ? 'missing step' : 'missing steps'}.</p>
    <div class="card worked"><div class="q-count">Finish one</div><div class="q-text">${M(inst.q)}</div><ol class="work">${rows}</ol>
      ${doneAll ? `<p class="small" style="margin-top:8px">Answer: ${ansText(inst)}</p>` : ''}</div>
    ${input}
    ${doneAll ? `<div class="why"><b class="ok">${Object.values(f.filled).includes('shown') ? 'Done.' : 'All yours. Well done.'}</b> ${RUN.wi + 1 < RUN.worked.length ? 'One more example, then your turn.' : 'Now five on your own.'}</div>
      <div class="step-nav"><button class="btn" data-action="w-done">${RUN.wi + 1 < RUN.worked.length ? 'Next example →' : `Next: ${esc(nextName())} →`}</button></div>` : ''}
    ${flagBox('Worked example')}`;
}
function submitBlank() {
  const w = RUN.worked[RUN.wi], f = w.fin, st = f.inst.steps[f.blanks[f.k]];
  const h = f.h;
  let ok, msg = '';
  if (h.inst.ans.type === 'choice') ok = h.inst.ans.options[Number(h.pick)] === st.v;
  else {
    const res = G.check(h.inst.ans, cleanTyped(h.typed));
    if (res.empty) return toast('Type an answer first.');
    if (res.nearly) { toast(res.msg || 'Nearly. Check the form of your answer.'); return; }
    ok = res.ok; msg = res.msg || ''; // the reason, such as "One number does not belong in the list", shown with "Not quite"
  }
  if (ok) { f.filled[f.blanks[f.k]] = 'ok'; f.k++; f.tries = 0; f.msg = ''; f.h = null; }
  else if (f.tries >= 1) f.reveal = true; // second miss on this step: show it, and wait for her tap
  else { f.tries = 1; f.msg = msg; h.typed = ''; h.pick = undefined; }
  renderLesson(LESSONS[RUN.id]);
}
function turnHTML(lesson) {
  const items = RUN.turn, i = RUN.ti, item = items[i];
  const label = i + 1 < items.length ? 'Next question →' : `Next: ${esc(nextName())} →`;
  CUR_Q = item.type === 'g' ? genQ(item.h.inst) : item; CUR_UI = item.ui || null; CUR_RENDER = () => renderLesson(lesson);
  return itemHTML(item, { n: `Question ${i + 1} of ${items.length}`, next: { action: 'turn-next', label, link: false } }) + flagBox(`Your turn ${i + 1}`);
}
function paperHTML(lesson) {
  const P = RUN.paper, i = P.i, q = lesson.paper[i], h = P.h[i];
  const tags = `${q.ext ? '<span class="badge ext">Extended</span>' : ''} <span class="badge ${q.calc ? 'calc' : 'nocalc'}">${q.calc ? 'Calculator allowed' : 'No calculator'}</span>`;
  let finalA = '';
  if (h && !P.revealed) {
    if (h.res) finalA = `<div class="why"><b class="${h.res.ok ? 'ok' : 'bad'}">${h.res.ok ? 'Your final answer is right.' : 'Your final answer is not right.'}</b> ${h.res.ok ? 'Now check the working against the mark scheme.' : 'The mark scheme shows where it went wrong, and method marks can still count.'}</div>`;
    else if (P.open[i]) { finalA = answerArea(h, 'pa-pick', { label: 'Check my final answer' }); if (h.inst.ans.type !== 'choice') bindKP(h, G.keypad(h.inst.ans), () => submitPaperAnswer()); }
    else finalA = '<button class="link small" data-action="pa-open">Check my final answer first (optional)</button>';
  }
  return `<div class="q-count">On paper ${i + 1} of ${lesson.paper.length} <span class="marks">[${q.marks} mark${q.marks === 1 ? '' : 's'}]</span> ${tags}</div>
    ${!P.revealed ? '<div class="callout note"><b>On paper</b> Write out every step, as you would in the exam: most of the marks are for the working. Then check.</div>' : ''}
    <div class="q-text prose">${q.q}</div>
    ${finalA}
    ${P.revealed ? `<p class="small" style="margin-top:14px"><b>Mark scheme.</b> Tick each mark you earned. <b>M</b> is a method mark, for a correct step even if a number slips later. <b>A</b> is an accuracy mark, for the right answer after that method. <b>B</b> stands on its own.</p>
      <ul class="points">${q.points.map((p, k) => `<li><label><input type="checkbox" data-point="${k}"><span><b class="code">${esc(p.code)}</b> ${p.text}</span></label></li>`).join('')}</ul>
      ${q.work ? `<div class="card worked"><div class="q-count">Worked solution</div><div class="prose">${q.work}</div></div>` : ''}
      ${q.tip ? `<div class="callout tip"><b>Tip</b> ${q.tip}</div>` : ''}
      <div class="step-nav"><button class="btn" data-action="paper-score">${i + 1 < lesson.paper.length ? 'Save and next →' : 'Save my mark →'}</button></div>`
    : `<div class="step-nav"><button class="btn ghost" data-action="step" data-d="-1">Back</button><button class="btn" data-action="paper-reveal">Show the mark scheme</button></div>`}
    ${flagBox(`On paper ${i + 1}`)}`;
}
function submitPaperAnswer() {
  const P = RUN.paper, h = P.h[P.i];
  const res = G.check(h.inst.ans, h.inst.ans.type === 'choice' ? String(h.pick) : cleanTyped(h.typed));
  if (res.empty) return toast('Type an answer first.');
  if (res.nearly) { h.nearly = res.msg; return renderLesson(LESSONS[RUN.id]); }
  h.res = res; h.given = cleanTyped(h.typed);
  renderLesson(LESSONS[RUN.id]);
}
function renderLesson(lesson) {
  const key = stepKey();
  KP = null; CUR_UI = null;
  let body = '';
  if (RUN.step <= 2) {
    const k = ['simple', 'exam', 'deep'][RUN.step];
    const intro = RUN.step === 2 ? (lesson.hasExt
      ? '<div class="callout remember"><b>Stretch</b> Parts marked Extended are needed for grades above C. Read them, even if they feel hard at first.</div>'
      : '<div class="callout note">Going deeper: the why behind it, and the traps.</div>') : '';
    body = `${intro}<div class="prose">${lesson.layers[k]}</div>${navRow(RUN.step > 0)}${flagBox(STEP_NAMES[k])}`;
  } else if (key === 'must') {
    body = `<p class="small muted">Read each one out loud once. These come back in your reviews.</p>
      <ul class="mustknow" style="margin-top:10px">${lesson.mustknow.map((m) => `<li>${m}</li>`).join('')}</ul>${navRow()}`;
  } else if (key === 'worked') body = workedHTML(lesson);
  else if (key === 'turn') body = turnHTML(lesson);
  else if (key === 'paper') body = paperHTML(lesson);
  else body = renderDone(lesson);
  app().innerHTML = runHead(lesson) + body;
}
function renderDone(lesson) {
  const right = RUN.turn.filter(itemRight).length, of = RUN.turn.length;
  const ex = RUN.paper.scores.reduce((a, b) => a + b, 0), exOf = (lesson.paper || []).reduce((a, q) => a + q.marks, 0);
  if (!RUN.saved) { RUN.streakBefore = streakInfo(); finishLesson(lesson, right, of, ex, exOf); }
  const next = nextLesson();
  const msg = !of ? 'Done.' : right === of ? 'All of them right. Excellent.' : right >= of - 1 ? 'Strong work.' : right >= of / 2 ? 'Good. The ones you missed come back in your reviews.' : 'That one was hard. What you missed comes back tomorrow, which is exactly how it sticks.';
  return `<div class="card feature" style="text-align:center">
      ${of ? `<div class="big-score">${right}/${of}</div><p class="muted">your turn</p>` : ''}
      ${exOf ? `<p style="margin-top:8px"><b>${ex}/${exOf}</b> on paper${RUN.review ? ` · ${RUN.review.quiz ? 'mini exam' : 'review'} ${RUN.review.score}/${RUN.review.of}` : ''}</p>` : RUN.review ? `<p style="margin-top:8px">${RUN.review.quiz ? 'Mini exam' : 'Review'} ${RUN.review.score}/${RUN.review.of}</p>` : ''}
      <p style="margin-top:12px">${RUN.repeat ? 'Practice run done. Your saved scores have not changed.' : msg}</p>
      ${streakNote(RUN.streakBefore)}
    </div>
    ${RUN.repeat ? '' : lockDoneLine()}
    ${fun('doneCard', lesson.id, !!RUN.repeat)}
    ${unitDoneCards(lesson)}
    <div class="step-nav"><a class="btn" href="#/today">Back to Today</a></div>
    ${next && next.ready && !RUN.repeat ? `<p class="small muted" style="margin-top:14px;text-align:center">Next time: ${esc(next.title)}</p>` : ''}`;
}
function finishLesson(lesson, right, of, ex, exOf) {
  RUN.saved = true;
  if (RUN.repeat) return;
  const minutes = Math.max(1, Math.min(90, Math.round((Date.now() - RUN.started) / 60000)));
  const t = today(), now = Date.now();
  S.lessons[lesson.id] = { done: t, t: now, check: right, checkOf: of, exam: ex, examOf: exOf, minutes };
  const set = (key, ok) => { // a miss or a guess comes back tomorrow; a right answer in 3 days
    if (S.items[key]) scheduleItem(key, ok);
    else S.items[key] = ok ? { box: 1, seen: 1, right: 1, due: addDays(t, INTERVALS[1]), last: now } : { box: 0, seen: 1, right: 0, due: addDays(t, 1), last: now };
  };
  const bySkill = {};
  RUN.turn.forEach((item) => {
    const ok = itemRight(item) && !item.guessed;
    if (item.type === 'g') bySkill[item.skill] = (bySkill[item.skill] !== false) && ok;
    else set(item.key, ok);
  });
  Object.entries(bySkill).forEach(([k, ok]) => set(`g:${k}`, ok));
  // every other skill the lesson teaches gets its first review in two days
  [...new Set((lesson.gen || []).concat(lesson.practice || []))].forEach((k) => {
    if (bySkill[k] === undefined && !S.items[`g:${k}`]) S.items[`g:${k}`] = { box: 0, seen: 0, right: 0, due: addDays(t, 2), last: now };
  });
  (lesson.cards || []).forEach((_, i) => { S.items[`${lesson.id}:c${i}`] = { box: 0, seen: 0, right: 0, due: addDays(t, 1), last: now }; });
  S.sessions.push({ id: uid(), t: now, date: t, kind: 'lesson', lesson: lesson.id, check: right, checkOf: of,
    exam: ex, examOf: exOf, minutes, review: RUN.review || null,
    levels: (RUN.levelMs || [0, 0, 0]).map((ms) => Math.round(ms / 1000)), back: RUN.back || 0 }); // seconds on each level
  fun('onLesson', lesson.id, right, of); // points, a lucky dip and slalom runs for a lesson done
  save();
}

/* ---------------- review ---------------- */
async function buildReviewQueue(keys) {
  const out = [];
  for (const key of keys) {
    if (key.startsWith('g:')) { // a skill: a brand new question every time
      const skill = key.slice(2), lid = skillLesson(skill);
      if (!G.SK[skill]) continue;
      if (lid && (lessonMeta(lid) || {}).ready) await getLesson(lid).catch(() => null); // for "Explain it simply"
      out.push(genItem(skill, rndSeed(), lid));
      continue;
    }
    const [id, ref] = key.split(':');
    const n = Number(ref.slice(1)), meta = lessonMeta(id);
    if (!meta || !meta.ready) continue;
    try {
      const lesson = await getLesson(id);
      if (ref[0] === 'q' && (lesson.check || [])[n]) out.push(mcqItem(id, n, lesson.check[n], true));
      else if (ref[0] === 'c' && (lesson.cards || [])[n]) out.push({ key, type: 'c', lesson: id, front: lesson.cards[n].front, back: lesson.cards[n].back });
    } catch (e) { /* offline and not saved yet: it comes back next time */ }
  }
  return shuffle(out);
}
async function openReview() {
  if (!RUN || RUN.kind !== 'review') {
    const due = dueItems();
    if (!due.length) { toast('Nothing to review right now.'); return go('#/today'); }
    RUN = { kind: 'review', queue: await buildReviewQueue(due), i: 0, score: 0, of: 0, then: null };
  }
  renderReview();
}
function renderReview() {
  KP = null; CUR_UI = null;
  const r = RUN, item = r.queue[r.i];
  const head = `<div class="run-head"><div class="row between"><a class="back" href="#/today">← Today</a><span class="chip">Review</span></div>
    <h1>Quick review</h1><div class="dots">${r.queue.map((_, i) => `<i class="${i < r.i ? 'done' : i === r.i ? 'on' : ''}"></i>`).join('')}</div></div>`;
  if (!item) {
    const msg = r.of ? `${r.score} of ${r.of} remembered.` : 'Review done.';
    if (!r.then && !r.saved && r.of) {
      // a review on its own is saved as a session; it counts for the streak when no new lesson is waiting
      r.saved = true; r.streakBefore = streakInfo();
      S.sessions.push({ id: uid(), t: Date.now(), date: today(), kind: 'review', score: r.score, of: r.of, noLesson: !lessonWaiting() });
      save();
    }
    if (r.then) {
      app().innerHTML = head + `<div class="card feature" style="text-align:center"><div class="big-score">${r.score}/${r.of}</div><p class="muted">${msg}</p>
        <p style="margin-top:10px">Now for today's new lesson.</p></div>
        <div class="step-nav"><button class="btn" data-action="review-continue">Carry on →</button></div>`;
    } else {
      app().innerHTML = head + `<div class="card feature" style="text-align:center"><div class="big-score">${r.score}/${r.of}</div><p class="muted">${msg}</p>${streakNote(r.streakBefore)}</div>
        <div class="step-nav"><a class="btn" href="#/today">Back to Today</a></div>`;
    }
    return;
  }
  const meta = lessonMeta(item.lesson);
  const src = item.type === 'g' ? `${skillTitle(item.skill)}${meta ? ` (${meta.title})` : ''}` : meta ? meta.title : item.lesson;
  const from = `<p class="tiny muted" style="margin-bottom:6px">${item.again ? 'Second look · ' : ''}From: ${esc(src)}${item.type === 'g' ? ' · new numbers' : ''}</p>`;
  if (item.type !== 'c') {
    CUR_Q = item.type === 'g' ? genQ(item.h.inst) : item; CUR_UI = item.ui || null; CUR_RENDER = renderReview;
    app().innerHTML = head + itemHTML(item, { n: `Item ${r.i + 1} of ${r.queue.length}`, from, next: { action: 'review-next', label: 'Next →', link: true } });
  } else if (item.ui) {
    // "Not yet" on a card: no rush to the next one. Read it again, and see it once more at the end if she wants
    CUR_UI = item.ui; CUR_Q = null; CUR_RENDER = renderReview;
    app().innerHTML = head + `<div class="q-count">Item ${r.i + 1} of ${r.queue.length}</div>${from}
      <div class="card flip"><div class="front">${item.front}</div><div class="back">${item.back}</div></div>
      <div class="why"><b class="bad">Not yet.</b> That is what reviews are for. Read it once more: it comes back tomorrow.</div>
      <div class="miss">${explainSimply(item.lesson, true, item.ui.simpleOpen)}
        <div class="step-nav col"><button class="btn" data-action="card-again">Show it again at the end</button><button class="btn ghost" data-action="review-next">Move on →</button></div></div>`;
  } else {
    app().innerHTML = head + `<div class="q-count">Item ${r.i + 1} of ${r.queue.length}</div>${from}
      <div class="card flip"><div class="front">${item.front}</div>${item.shown ? `<div class="back">${item.back}</div>` : ''}</div>
      ${!item.shown ? '<div class="step-nav"><button class="btn" data-action="card-show">Show the answer</button></div>'
      : item.again ? `<p class="small muted" style="margin-top:12px;text-align:center">Did it stick this time?</p>
        <div class="step-nav"><button class="btn ghost" data-action="card-grade" data-ok="0">Still not</button><button class="btn" data-action="card-grade" data-ok="1">Got it now</button></div>
        <p class="tiny muted" style="margin-top:8px;text-align:center">A second look is not scored. It comes back tomorrow either way.</p>`
      : `<p class="small muted" style="margin-top:12px;text-align:center">Did you remember it?</p>
        <div class="step-nav"><button class="btn ghost" data-action="card-grade" data-ok="0">Not yet</button><button class="btn" data-action="card-grade" data-ok="1">Got it</button></div>
        ${explainSimply(item.lesson, true)}`}`;
  }
}

/* ---------------- answering a question (Your turn and review share this; the mini exam holds its answers) ---------------- */
function curItem() {
  if (!RUN) return null;
  if (RUN.kind === 'lesson') return RUN.turn[RUN.ti];
  if (RUN.kind === 'review') return RUN.queue[RUN.i];
  return null;
}
function rerun() {
  if (RUN.kind === 'lesson') return renderLesson(LESSONS[RUN.id]);
  return renderReview();
}
function afterAnswer(item, ok) {
  const where = RUN.kind === 'lesson' ? (RUN.repeat ? 'redo' : 'lesson') : RUN.kind;
  if (RUN.kind === 'review') {
    RUN.of++; if (ok) RUN.score++;
    noteFollowup(item.key, ok, 'review');
    scheduleItem(item.key, ok);
  }
  if (ok) save(); else item.ui = startMiss(item.key, where, item.lesson);
}
function submitItem(item, raw) {
  if (item.type !== 'g' || item.h.res) return;
  const before = item.h.nearly;
  if (!markGen(item.h, raw)) { if (item.h.nearly && item.h.nearly !== before) rerun(); else if (item.h.nearly) toast(item.h.nearly); return; }
  afterAnswer(item, item.h.res.ok);
  rerun();
}
function submitTwin() {
  const ui = CUR_UI, h = ui && ui.tw;
  if (!h || h.res) return;
  if (!markGen(h, h.inst.ans.type === 'choice' ? h.pick : h.typed)) { if (h.nearly) CUR_RENDER(); return; }
  const ok = h.res.ok;
  updMiss(ui, { twin: ok });
  if (!ok) { ui.moreOpen = true; updMiss(ui, { more: true }); missedTwin(ui); }
  CUR_RENDER();
}

/* ---------------- mini exam (the weekly quiz until 20 December 2026) ----------------
   Andrew (20 December 2026): after every fifth lesson, a 10-minute review of those lessons as a mini exam. The quiz
   that was already here marked each answer as she gave it. Now nothing is marked until the end, like the monthly
   test and the real papers: she can go back and change an answer, then the score and the working for every miss
   come together. Up to four of the ten questions still come from older topics, the ones she has found hardest
   first. It is saved as before (kind 'week' in S.quizzes), so the sheet, the streak and the lock are unchanged. One
   in progress is held in memory only: leaving the page starts a fresh one next time, and its first screen says so. */
async function openQuiz() {
  if (!RUN || RUN.kind !== 'quiz') {
    const then = RUN && RUN.kind === 'pre-quiz' ? RUN.then : null; // on the way to a new lesson
    const recent = lessonsSinceQuiz();
    const older = doneIds().filter((id) => { const m = lessonMeta(id); return !recent.includes(id) && m && (m.kind === 'lesson' || m.kind === 'catchup'); });
    const skillsOf = (ids) => [...new Set(ids.flatMap((id) => (lessonMeta(id) || {}).skills || []))].filter((k) => G.SK[k]);
    // older topics: the ones she has found hardest first (lowest review box, then fewest right), ties in a random order
    const weak = (k) => { const it = S.items['g:' + k]; return it ? it.box + (it.seen ? it.right / it.seen : 1) : 3; };
    const rs = shuffle(skillsOf(recent)), os = shuffle(skillsOf(older).filter((k) => !rs.includes(k))).sort((x, y) => weak(x) - weak(y));
    const pool = [];
    for (const id of recent.concat(older)) {
      const meta = lessonMeta(id);
      if (!meta || !meta.ready) continue;
      const l = await getLesson(id).catch(() => null);
      if (l) (l.check || []).forEach((q, i) => pool.push({ id, i, q, recent: recent.includes(id) }));
    }
    const items = [], nOld = Math.min(4, os.length * 2), nMcq = Math.min(2, pool.filter((p) => p.recent).length);
    const seen = new Set();
    for (let k = 0; k < QUIZ_SIZE - nOld - nMcq && rs.length; k++) items.push(freshGen(rs[k % rs.length], seen));
    for (let k = 0; k < nOld; k++) items.push(Object.assign(freshGen(os[k % os.length], seen), { older: true }));
    const picked = shuffle(pool.filter((p) => p.recent)).slice(0, nMcq);
    picked.forEach((p) => items.push(mcqItem(p.id, p.i, p.q, true)));
    shuffle(pool.filter((p) => !picked.includes(p))).slice(0, Math.max(0, QUIZ_SIZE - items.length)).forEach((p) => items.push(Object.assign(mcqItem(p.id, p.i, p.q, true), { older: !p.recent })));
    if (!items.length) { if (then) { RUN = { kind: 'review-done', review: null }; return go(then); } toast('Do a few lessons first.'); return go('#/today'); }
    await Promise.all([...new Set(items.map((x) => x.lesson).filter((l) => l && (lessonMeta(l) || {}).ready))].map((l) => getLesson(l).catch(() => null)));
    RUN = { kind: 'quiz', qs: shuffle(items), i: 0, lessons: recent, then, stage: 'intro', started: null };
  }
  renderQuiz();
}
function quizNext() {
  const r = RUN;
  if (r.i + 1 < r.qs.length) r.i++; else r.stage = 'done';
  window.scrollTo(0, 0); renderQuiz();
}
function wroteText(h, res) {
  // what she gave for a generated question, for the results page
  const a = h.inst.ans;
  if (res.blank) return '-';
  if (a.type === 'choice') return esc(MP(a.options[h.pick]));
  return `${a.money ? '$' : ''}${supTyped(cleanTyped(h.typed))}${a.unit ? (/^[%°]$/.test(a.unit) ? a.unit : ' ' + esc(a.unit)) : ''}`;
}
function renderQuiz() {
  KP = null; CUR_UI = null;
  const r = RUN, n = r.qs.length, q = r.qs[r.i];
  const head = `<div class="run-head"><div class="row between"><a class="back" href="#/today">← Today</a><span class="chip acc">Mini exam</span></div>
    <h1>Mini exam</h1>${r.stage === 'intro' ? '' : `<div class="dots">${r.qs.map((_, i) => `<i class="${r.stage === 'done' || i < r.i ? 'done' : i === r.i ? 'on' : ''}"></i>`).join('')}</div>`}</div>`;
  if (r.stage === 'intro') {
    const nOld = r.qs.filter((x) => x.older).length, last = `your last ${r.lessons.length === 1 ? 'lesson' : `${r.lessons.length} lessons`}`;
    app().innerHTML = head + `<div class="card feature">
        <ul class="small"><li><b>${n} questions, about 10 minutes.</b> ${nOld ? `${n - nOld} on ${last} and ${nOld} on earlier topics you have found harder.` : `All on ${last}.`}</li>
          <li><b>Exam rules:</b> no notes and no looking things up. Working on paper is fine.</li>
          <li><b>Nothing is marked until the end</b>, like the real thing. You can go back and change an answer until you finish.</li>
          <li>Then you get your score, and the working for anything you missed.</li></ul>
        <p class="small muted" style="margin-top:10px">There is no clock and no pass mark. Do it in one sitting: if you leave this page, the next one starts fresh.${r.then ? ' Your new lesson comes straight after.' : ''}</p></div>
      <div class="step-nav"><button class="btn" data-action="qz-start">Start →</button></div>`;
    return;
  }
  if (r.stage === 'q' && q) {
    const label = r.i + 1 === n ? 'Finish →' : 'Next →';
    const back = r.i > 0 ? '<button class="btn ghost" data-action="qz-back">Back</button>' : '';
    const older = q.older ? ' <span class="badge older">Earlier topic</span>' : '';
    if (q.type === 'g') {
      const inst = q.h.inst, choice = inst.ans.type === 'choice';
      app().innerHTML = head + `<div class="q-count">Question ${r.i + 1} of ${n}${inst.ext ? ' <span class="badge ext">Extended</span>' : ''}${older}</div>
        <div class="q-text">${M(inst.q)}</div>
        ${answerArea(q.h, 'qz-pick', { select: true, label })}
        <div class="step-nav">${back}${choice ? `<button class="btn" data-action="qz-next">${label}</button>` : ''}</div>
        ${choice ? '' : '<p class="tiny muted" style="margin-top:12px">Not sure? Write down your best attempt. A blank scores nothing; a try might.</p>'}`;
      if (!choice) bindKP(q.h, G.keypad(inst.ans), () => quizNext());
      return;
    }
    app().innerHTML = head + `<div class="q-count">Question ${r.i + 1} of ${n}${older}</div><div class="q-text">${q.q}</div>
      <div class="opts">${q.options.map((o, k) => `<button class="opt ${q.pick === k ? 'picked' : ''}" data-action="qz-pick" data-k="${k}"><span class="k">${'ABCD'[k]}</span><span>${o}</span></button>`).join('')}</div>
      <div class="step-nav">${back}<button class="btn" data-action="qz-next">${label}</button></div>`;
    return;
  }
  // done: mark everything once, save, then show the result
  if (!r.saved) {
    r.saved = true; r.streakBefore = streakInfo();
    r.qs.forEach((x) => { if (x.type === 'g') x.h.res = testMark(x); else x.picked = x.pick; });
    r.minutes = r.started ? Math.max(1, Math.min(120, Math.round((Date.now() - r.started) / 60000))) : null;
    const rec = { id: uid(), t: Date.now(), date: today(), kind: 'week', score: r.qs.filter(itemRight).length, of: n, lessons: r.lessons, noLesson: !lessonWaiting() };
    if (r.minutes) rec.minutes = r.minutes;
    S.quizzes.push(rec);
    fun('onExam', rec.lessons && rec.lessons.length ? rec.lessons[rec.lessons.length - 1] : rec.id, rec.score, rec.of); // points for a mini exam
    // each miss is logged as before (so "missed on two different days" still asks for help) and comes back in her reviews
    r.qs.forEach((x) => {
      const ok = itemRight(x);
      noteFollowup(x.key, ok, 'quiz');
      if (!ok) { scheduleItem(x.key, false); startMiss(x.key, 'quiz', x.lesson); }
    });
    save();
  }
  const score = r.qs.filter(itemRight).length, part = n ? score / n : 0;
  const wrong = r.qs.map((x, k) => ({ x, n: k + 1 })).filter((o) => !itemRight(o.x));
  const firstW = firstPerLesson(wrong, (o) => o.x.lesson);
  const row = (o, k) => {
    const x = o.x, tag = `<div class="small muted">Question ${o.n}${x.older ? ' · earlier topic' : ''}</div>`, simple = firstW[k] ? explainSimply(x.lesson, true) : '';
    if (x.type === 'g') {
      const res = x.h.res, inst = x.h.inst;
      return `<li>${tag}<div><b>${M(inst.q)}</b></div>
        <div class="small" style="margin-top:4px">${inst.ans.type === 'choice' ? 'You chose' : 'You wrote'}: ${wroteText(x.h, res)}${res.nearly ? ` <span class="muted">(${esc(res.msg)})</span>` : ''}</div>
        <div class="small" style="margin-top:2px">Answer: ${ansText(inst)}</div>
        <details class="explain" open><summary>The working</summary>${stepsHTML(inst)}</details>${simple}</li>`;
    }
    return `<li>${tag}<div><b>${x.q}</b></div><div class="small" style="margin-top:4px">You chose: ${x.options[x.pick]}</div>
      <div class="small" style="margin-top:2px">Answer: ${x.options[x.answer]}</div><div class="small muted" style="margin-top:4px">${x.why}</div>${simple}</li>`;
  };
  app().innerHTML = head + `<div class="card feature" style="text-align:center"><div class="big-score">${score}/${n}</div>
      <p class="muted">${!wrong.length ? 'Every one right, in exam conditions. Excellent.' : part >= 0.8 ? 'Excellent. That is real learning.' : part >= 0.6 ? 'Solid. What you missed is below, with the working.' : 'What you missed is below, with the working. Read each one through once.'}</p>
      ${wrong.length ? '<p class="tiny muted" style="margin-top:6px">The ones you missed come back in your reviews from tomorrow.</p>' : ''}
      ${r.minutes ? `<p class="tiny muted" style="margin-top:6px">Done in ${r.minutes} minute${r.minutes === 1 ? '' : 's'}.</p>` : ''}${streakNote(r.streakBefore)}</div>
    ${wrong.length ? `<div class="section"><h2>Questions to learn from</h2><ul class="result-list">${wrong.map(row).join('')}</ul></div>` : ''}
    ${r.then ? `<p style="margin-top:14px;text-align:center">Now for today's new lesson.</p><div class="step-nav"><button class="btn" data-action="quiz-continue">Carry on →</button></div>`
      : '<div class="step-nav"><a class="btn" href="#/today">Back to Today</a></div>'}`;
}

/* ---------------- monthly test ----------------
   Built by the app from the lessons it covers, the same on every device (each question's seed comes from the
   test's id). Section A: no calculator, answers typed, nothing marked until the end, like the real paper.
   Section B: calculator allowed, then questions done on paper and marked against the mark scheme. */
function seededRand(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function seededShuffle(arr, rnd) { const b = arr.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
function buildTest(meta) {
  const rnd = seededRand(hashSeed('test:' + meta.id));
  const lids = testLessons(meta).filter((id) => (lessonMeta(id) || {}).ready);
  const skills = [...new Set(lids.flatMap((id) => (lessonMeta(id) || {}).skills || []))].filter((k) => G.SK[k]);
  const nc = seededShuffle(skills.filter((k) => !G.SK[k].calc), rnd), cs = seededShuffle(skills.filter((k) => G.SK[k].calc), rnd);
  const seen = new Set(); // the same test on every device: re-rolls are seeded too
  const make = (list, n, tag) => Array.from({ length: list.length ? n : 0 }, (_, k) => {
    const skill = list[k % list.length], seed = freshSeed(skill, seen, (j) => hashSeed(`${meta.id}:${tag}${k}${j ? ':' + j : ''}`));
    return { skill, seed, h: { inst: G.make(skill, seed), typed: '' } };
  });
  const a = make(nc, Math.min(12, Math.max(8, nc.length)), 'a'), b = make(cs, Math.min(6, Math.max(4, cs.length)), 'b');
  // from the second test on, three no-calculator questions on earlier months' topics (seeded on their own, so adding
  // them changes nothing else in the test)
  const idx = (COURSE.tests || []).findIndex((t) => t.id === meta.id);
  if (idx > 0) {
    const earlier = (COURSE.tests || []).slice(0, idx).flatMap((t) => testLessons(t)).filter((id) => (lessonMeta(id) || {}).ready);
    const os = [...new Set(earlier.flatMap((id) => (lessonMeta(id) || {}).skills || []))].filter((k) => G.SK[k] && !G.SK[k].calc && !skills.includes(k));
    const pick = seededShuffle(os, seededRand(hashSeed('older:' + meta.id))).slice(0, 3);
    make(pick, pick.length, 'o').forEach((x) => { x.older = true; a.push(x); });
  }
  const cands = [];
  lids.forEach((id) => ((LESSONS[id] || {}).paper || []).forEach((q, j) => cands.push({ id, j, q, r: rnd() })));
  cands.sort((x, y) => y.q.marks - x.q.marks || x.r - y.r);
  const paper = [];
  for (const c of cands) if (paper.length < 2 && !paper.some((p) => p.id === c.id)) paper.push(c);
  for (const c of cands) if (paper.length < 2 && !paper.includes(c)) paper.push(c);
  const pOf = paper.reduce((s, p) => s + p.q.marks, 0);
  return { id: meta.id, title: meta.title, a, b, paper, aOf: a.length, bOf: b.length + pOf, marks: a.length + b.length + pOf,
    minutes: Math.round(a.length * 1.5 + b.length * 2 + pOf * 1.5) };
}
async function openTest(id) {
  const meta = testMeta(id);
  if (!meta) { toast('That test is not ready yet.'); return go('#/today'); }
  await Promise.all(testLessons(meta).filter((l) => (lessonMeta(l) || {}).ready).map((l) => getLesson(l).catch(() => null)));
  if (!RUN || RUN.kind !== 'test' || RUN.id !== id) {
    const test = buildTest(meta), d = testDraft();
    if (!test.a.length && !test.b.length && !test.paper.length && !testTaken(id)) { toast('That test is not ready yet: its lessons are still to come.'); return go('#/today'); }
    RUN = { kind: 'test', id, test, stage: 'intro', i: 0, j: 0, ticks: [], revealed: false, started: null };
    if (d && d.id === id && !testTaken(id)) {
      Object.assign(RUN, { stage: d.stage, i: d.i, j: d.j, ticks: d.ticks || [], revealed: d.revealed, started: d.started });
      ['a', 'b'].forEach((s) => test[s].forEach((x, k) => { const v = (d.ans || {})[s + k]; if (v) { x.h.typed = v.typed || ''; x.h.pick = v.pick; } }));
    }
  }
  renderTest();
}
function saveTestDraft() {
  if (!RUN || RUN.kind !== 'test' || RUN.stage === 'done') return;
  const ans = {};
  ['a', 'b'].forEach((s) => RUN.test[s].forEach((x, k) => { if (x.h.typed || x.h.pick !== undefined) ans[s + k] = { typed: x.h.typed, pick: x.h.pick }; }));
  const { id, stage, i, j, ticks, revealed, started } = RUN;
  try { localStorage.setItem(LS_TEST, JSON.stringify({ id, stage, i, j, ticks, revealed, started, ans })); } catch (e) { /* storage full: the test still works */ }
}
function testMark(x) {
  const a = x.h.inst.ans, g = a.type === 'choice' ? (x.h.pick === undefined ? '' : String(x.h.pick)) : (x.h.typed || '').trim();
  if (!g) return { ok: false, blank: true };
  return G.check(a, a.type === 'choice' ? g : cleanTyped(g), x.h.inst.traps);
}
function testScores(test, r) {
  const aRes = test.a.map(testMark), bRes = test.b.map(testMark);
  const pScores = test.paper.map((p, j) => Math.min((r.ticks[j] || []).length, p.q.marks));
  const a = aRes.filter((x) => x.ok).length, b = bRes.filter((x) => x.ok).length + pScores.reduce((s, v) => s + v, 0);
  const revisit = [], add = (id) => { if (id && !revisit.includes(id)) revisit.push(id); };
  test.a.forEach((x, k) => { if (!aRes[k].ok) add(skillLesson(x.skill)); });
  test.b.forEach((x, k) => { if (!bRes[k].ok) add(skillLesson(x.skill)); });
  test.paper.forEach((p, j) => { if (pScores[j] < p.q.marks / 2) add(p.id); });
  const order = COURSE.lessons.map((l) => l.id);
  revisit.sort((x, y) => order.indexOf(x) - order.indexOf(y));
  return { aRes, bRes, pScores, a, b, score: a + b, of: test.marks, revisit };
}
function renderTest() {
  KP = null; CUR_UI = null;
  const r = RUN, test = r.test, taken = testTaken(test.id);
  const nA = test.a.length, nB = test.b.length, nP = test.paper.length, total = nA + nB + nP;
  const pos = r.stage === 'a' ? r.i : r.stage === 'b' ? nA + r.i : r.stage === 'p' ? nA + nB + r.j : total;
  const head = `<div class="run-head"><div class="row between"><a class="back" href="#/today">← Today</a><span class="chip acc">Monthly test</span></div>
    <h1>${esc(test.title)}</h1>${r.stage === 'intro' ? '' : `<div class="dots">${Array.from({ length: total }, (_, k) => `<i class="${k < pos ? 'done' : k === pos ? 'on' : ''}"></i>`).join('')}</div>`}</div>`;
  if (taken && r.stage !== 'done') {
    app().innerHTML = head + `<div class="card"><h2>Done on ${fmt(taken.date)}</h2><p class="small">You scored <b>${taken.score}/${taken.of}</b> (${pct(taken.score, taken.of)}%). Your results are on the Progress page.</p></div>
      <div class="step-nav"><a class="btn" href="#/progress">See Progress</a></div>`;
    return;
  }
  if (r.stage === 'intro') {
    app().innerHTML = head + `<div class="card feature">
        <ul class="small">${nA ? `<li><b>Section A, no calculator</b>: ${nA} questions, 1 mark each${test.a.some((x) => x.older) ? `, ${test.a.filter((x) => x.older).length} of them on topics from earlier months` : ''}. Type each answer; working on paper.</li>` : ''}
          ${nB ? `<li><b>Section B, calculator allowed</b>: ${nB} questions, 1 mark each.</li>` : ''}
          ${nP ? `<li><b>On paper</b>: ${nP} longer question${nP === 1 ? '' : 's'} you write out in full, then mark yourself against the mark scheme. Each one says whether a calculator is allowed.</li>` : ''}</ul>
        <p class="small" style="margin-top:10px"><b>${test.marks} marks, about ${test.minutes} minutes.</b> Exam rules: no notes and no looking things up. Nothing is marked until the end, like the real thing.</p>
        <p class="small muted" style="margin-top:8px">If you have to stop, everything you have done is kept. Come back to it from the Today page.</p></div>
      <div class="step-nav"><button class="btn" data-action="test-start">${nA ? 'Start Section A →' : 'Start →'}</button></div>`;
    return;
  }
  if (r.stage === 'a' || r.stage === 'b') {
    const list = test[r.stage], x = list[r.i], inst = x.h.inst, choice = inst.ans.type === 'choice';
    const last = r.i + 1 === list.length, label = last ? (r.stage === 'a' && nB ? 'Go to Section B →' : nP ? 'Go to the paper questions →' : 'Finish →') : 'Next →';
    app().innerHTML = head + `<div class="step-label">${r.stage === 'a' ? 'Section A · no calculator' : 'Section B · calculator allowed'}</div>
      <div class="q-count">Question ${(r.stage === 'a' ? 0 : nA) + r.i + 1} <span class="marks">[1]</span>${inst.ext ? ' <span class="badge ext">Extended</span>' : ''}${x.older ? ' <span class="badge older">Earlier topic</span>' : ''}</div>
      <div class="q-text">${M(inst.q)}</div>
      ${answerArea(x.h, 'tq-pick', { select: true, label })}
      <div class="step-nav">${r.i > 0 || (r.stage === 'b' && nA) ? '<button class="btn ghost" data-action="test-back">Back</button>' : ''}${choice ? `<button class="btn" data-action="test-next">${label}</button>` : ''}</div>
      <p class="tiny muted" style="margin-top:12px">Not sure? Write down your best attempt. A blank scores nothing; a try might.</p>`;
    if (!choice) bindKP(x.h, G.keypad(inst.ans), () => testNext());
    return;
  }
  if (r.stage === 'p') {
    const p = test.paper[r.j], ticks = r.ticks[r.j] || [];
    app().innerHTML = head + `<div class="step-label">On paper ${r.j + 1} of ${nP}</div>
      ${!r.revealed ? '<div class="callout note"><b>On paper</b> Write every step. Then show the mark scheme and tick the marks you earned.</div>' : ''}
      <div class="q-count">Question ${nA + nB + r.j + 1} <span class="marks">[${p.q.marks} mark${p.q.marks === 1 ? '' : 's'}]</span> ${p.q.ext ? '<span class="badge ext">Extended</span>' : ''} <span class="badge ${p.q.calc ? 'calc' : 'nocalc'}">${p.q.calc ? 'Calculator allowed' : 'No calculator'}</span></div>
      <div class="q-text prose">${p.q.q}</div>
      ${r.revealed ? `<p class="small" style="margin-top:12px"><b>Mark scheme.</b> M is a method mark, A an accuracy mark after it, B a mark on its own.</p>
        <ul class="points">${p.q.points.map((pt, k) => `<li><label><input type="checkbox" data-tpoint="${k}" ${ticks.includes(k) ? 'checked' : ''}><span><b class="code">${esc(pt.code)}</b> ${pt.text}</span></label></li>`).join('')}</ul>
        ${p.q.work ? `<div class="card worked"><div class="q-count">Worked solution</div><div class="prose">${p.q.work}</div></div>` : ''}
        <div class="step-nav"><button class="btn" data-action="test-save-paper">${r.j + 1 < nP ? 'Save my marks and go on →' : 'Save my marks and see my score →'}</button></div>`
      : '<div class="step-nav"><button class="btn ghost" data-action="test-back">Back</button><button class="btn" data-action="test-reveal">Show the mark scheme</button></div>'}`;
    return;
  }
  // done: save once, then show the result
  const sc = testScores(test, r);
  if (!r.saved && !taken) {
    r.saved = true; r.streakBefore = streakInfo();
    const minutes = r.started ? Math.max(1, Math.min(180, Math.round((Date.now() - r.started) / 60000))) : null;
    S.quizzes.push({ id: uid(), t: Date.now(), date: today(), kind: 'month', test: test.id, title: test.title, score: sc.score, of: sc.of,
      a: sc.a, aOf: test.aOf, b: sc.b, bOf: test.bOf, minutes, revisit: sc.revisit });
    test.a.concat(test.b).forEach((x, k) => { const res = k < nA ? sc.aRes[k] : sc.bRes[k - nA]; if (!res.ok) scheduleItem(`g:${x.skill}`, false); });
    save();
    try { localStorage.removeItem(LS_TEST); } catch (e) { /* nothing to clear */ }
  }
  const p100 = pct(sc.score, sc.of);
  const msg = p100 >= 70 ? 'That is a strong result in exam conditions.' : p100 >= 50 ? 'Solid. The lessons below are where your next marks are.' : 'This is exactly what the test is for: it shows where to look next. Start with the lessons below.';
  const wrong = test.a.concat(test.b).map((x, k) => ({ x, res: k < nA ? sc.aRes[k] : sc.bRes[k - nA], n: k + 1 })).filter((o) => !o.res.ok);
  app().innerHTML = head + `<div class="card feature" style="text-align:center"><div class="big-score">${sc.score}/${sc.of}</div><p class="muted">${p100}%</p>
      <p style="margin-top:8px">${test.aOf ? `No calculator <b>${sc.a}/${test.aOf}</b>` : ''}${test.aOf && test.bOf ? ' · ' : ''}${test.bOf ? `${test.b.length ? 'calculator and on paper' : 'on paper'} <b>${sc.b}/${test.bOf}</b>` : ''}</p>
      <p style="margin-top:12px">${msg}</p>${streakNote(r.streakBefore)}</div>
    ${sc.revisit.length ? `<div class="card"><h2>Lessons to look at again</h2><ul class="list">${sc.revisit.map((id) => { const m = lessonMeta(id) || { title: id, strand: '' };
      return `<li><span class="subj ${m.strand}"></span><span class="grow small">${esc(m.title)}</span>${m.ready ? `<a class="btn small ghost" href="#/lesson/${id}">Redo</a>` : ''}</li>`; }).join('')}</ul>
      ${wrong.length ? '<p class="tiny muted" style="margin-top:8px">The skills you missed also come back in your daily review, with new numbers.</p>' : ''}</div>` : ''}
    ${wrong.length ? `<div class="section"><h2>Questions to learn from</h2><ul class="result-list">${wrong.map((o) => `<li><div class="small muted">Question ${o.n}</div><div>${M(o.x.h.inst.q)}</div>
      <div class="small" style="margin-top:4px">You wrote: ${o.res.blank ? '-' : esc(o.x.h.inst.ans.type === 'choice' ? MP(o.x.h.inst.ans.options[o.x.h.pick]) : o.x.h.typed)}${o.res.nearly ? ` <span class="muted">(${esc(o.res.msg)})</span>` : ''}</div>
      <div class="small" style="margin-top:2px">Answer: ${ansText(o.x.h.inst)}</div>
      <details class="explain"><summary>See the working</summary>${stepsHTML(o.x.h.inst)}</details></li>`).join('')}</ul></div>` : ''}
    <div class="step-nav"><a class="btn" href="#/today">Back to Today</a></div>`;
}
function testNext() {
  const r = RUN, test = r.test, list = test[r.stage];
  if (r.i + 1 < list.length) r.i++;
  else if (r.stage === 'a' && test.b.length) { r.stage = 'b'; r.i = 0; }
  else if (test.paper.length) { r.stage = 'p'; r.j = 0; r.revealed = false; }
  else r.stage = 'done';
  saveTestDraft(); window.scrollTo(0, 0); renderTest();
}

/* ---------------- past-paper days (from August 2027) ----------------
   The app never holds Cambridge past papers. Each paper takes two study days: sit it in exam conditions one
   day, then mark it with its mark scheme, enter the score here and redo what went wrong the next. */
function openPaper(id) {
  const meta = lessonMeta(id);
  if (!meta || !isPaperItem(meta)) return go('#/today');
  if (paperWait(meta) && !(S.lessons[id] || {}).done) { toast(`Past papers start on ${fmt(COURSE.papersFrom, true)}.`); return go('#/today'); }
  if (!RUN || RUN.kind !== 'paper' || RUN.id !== id) RUN = { kind: 'paper', id };
  renderPaperDay();
}
function renderPaperDay() {
  KP = null;
  const meta = lessonMeta(RUN.id), rec = S.lessons[RUN.id];
  const head = `<div class="run-head"><div class="row between"><a class="back" href="#/today">← Today</a><span class="chip acc">Past papers</span></div><h1>${esc(meta.title)}</h1></div>`;
  if (meta.kind === 'paper-sit') {
    app().innerHTML = head + `<div class="card feature">
        <p><b>Today: a full ${esc(meta.paperName)}, in exam conditions.</b></p>
        <ul class="small" style="margin-top:10px">${meta.calc ? '<li>Calculator allowed. Paper 3 (Core) is 1 hour 30 minutes, 80 marks. Paper 4 (Extended) is 2 hours, 100 marks.</li>'
          : '<li>No calculator. Paper 1 (Core) is 1 hour 30 minutes, 80 marks. Paper 2 (Extended) is 2 hours, 100 marks.</li>'}
          <li>Your teacher will say whether you sit Core or Extended. Ask them for a past paper and its mark scheme, and pick a series you have not done yet.</li>
          <li>Set a timer, put your phone away, and do it in one sitting. Show all your working.</li>
          <li>Do not mark it today. That is tomorrow's job, with fresh eyes.</li></ul></div>
      ${rec && rec.done ? `<div class="card"><p class="small">Sat on <b>${fmt(rec.done)}</b>${rec.paper ? `: ${esc(rec.paper)}` : ''}.</p></div><div class="step-nav"><a class="btn" href="#/today">Back to Today</a></div>`
      : `<div class="card"><label class="lab small" for="pp-name">Which paper? (for example, June 2025 Paper 2 variant 2)</label><input class="field" id="pp-name" autocomplete="off" maxlength="80">
        <button class="btn full" style="margin-top:12px" data-action="pp-sat">I have sat it</button></div>`}`;
    return;
  }
  const sat = S.lessons[meta.pair] || {}, mine = (S.papers || []).find((x) => x.item === RUN.id);
  app().innerHTML = head + `<div class="card feature">
      <ol class="small"><li>Mark ${sat.paper ? `<b>${esc(sat.paper)}</b>` : "yesterday's paper"} with its mark scheme. Be strict: an answer without its working often loses the method marks.</li>
        <li>Enter your score below.</li>
        <li>Redo every question where you lost marks, on paper, until you can get it right without looking. Note the topics below: those are your next review targets.</li></ol></div>
    ${mine ? `<div class="card"><p class="small">Saved: <b>${mine.score}/${mine.of}</b> (${pct(mine.score, mine.of)}%) on ${fmt(mine.date)}.</p>${mine.note ? `<p class="small muted" style="margin-top:4px">${esc(mine.note)}</p>` : ''}</div>
      <div class="step-nav"><a class="btn" href="#/today">Back to Today</a></div>`
    : `<div class="card"><label class="lab small" for="pp-name">Paper</label><input class="field" id="pp-name" value="${esc(sat.paper || '')}" autocomplete="off" maxlength="80">
      <div class="row" style="gap:10px;margin-top:10px"><div style="flex:1"><label class="lab small" for="pp-score">Your score</label><input class="field" id="pp-score" type="number" inputmode="numeric" min="0" max="100"></div>
        <div style="flex:1"><label class="lab small" for="pp-of">Out of</label><input class="field" id="pp-of" type="number" inputmode="numeric" min="1" max="100" value="${meta.of || 80}"></div></div>
      <p class="tiny muted" style="margin-top:6px">Core papers are out of 80, Extended out of 100.</p>
      <label class="lab small" for="pp-note">Topics where you lost marks</label><textarea id="pp-note" rows="3" placeholder="For example: bounds, simultaneous equations, the circle theorem in question 14"></textarea>
      <button class="btn full" style="margin-top:12px" data-action="pp-mark">Save my score</button></div>`}`;
}
function paperDone(extra) {
  const t = today(), now = Date.now(), r = { streakBefore: streakInfo() };
  S.lessons[RUN.id] = Object.assign({ done: t, t: now }, extra || {});
  S.sessions.push({ id: uid(), t: now, date: t, kind: 'lesson', lesson: RUN.id, paper: true });
  save();
  renderPaperDay();
  const note = streakNote(r.streakBefore);
  if (note) app().insertAdjacentHTML('beforeend', `<div class="card" style="text-align:center">${note}</div>`);
}

/* ---------------- Plan ---------------- */
function renderPlan() {
  const p = projection(), t = today(), n = counts();
  const rows = planList().map((l) => {
    const rec = S.lessons[l.id];
    return { l, rec, date: rec && rec.done ? rec.done : p.dates[l.id] };
  });
  // breaks sit in the list on their first day, so they appear after that week's lessons
  for (const b of COURSE.breaks || []) rows.push({ brk: b, date: b.from });
  // finishing the lessons before August leaves review weeks until the past papers start: show them, so the gap is explained
  const pf = COURSE.papersFrom, lastLesson = rows.filter((r) => r.l && !isPaperItem(r.l) && r.date).map((r) => r.date).sort().pop();
  if (pf && lastLesson && addDays(lastLesson, 1) < pf) rows.push({ brk: { label: 'Spare weeks for days off, review and any lessons worth another look', from: addDays(lastLesson, 1), to: addDays(pf, -1) }, date: addDays(lastLesson, 1) });
  // each monthly test sits straight after the last lesson it covers
  const due = testDue();
  for (const tm of COURSE.tests || []) {
    const taken = testTaken(tm.id);
    const date = taken ? taken.date : testDate(tm, S, p);
    if (date) rows.push({ test: tm, taken, date, due: due && due.id === tm.id });
  }
  const rank = (r) => (r.brk ? 2 : r.test ? 1 : 0);
  const weeks = new Map();
  for (const r of rows) {
    const w = weekStart(r.date || t);
    if (!weeks.has(w)) weeks.set(w, []);
    weeks.get(w).push(r);
  }
  const keys = [...weeks.keys()].sort();
  const thisWeek = weekStart(t);
  let html = '', lastUnit = null;
  for (const w of keys) {
    const items = weeks.get(w).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : rank(a) - rank(b)));
    html += `<div class="week ${w === thisWeek ? 'now' : ''}"><h3>${w === thisWeek ? 'This week' : 'Week of ' + fmt(w, parseISO(w).getFullYear() !== parseISO(t).getFullYear())}</h3><ul class="list">${items.map(({ l, rec, date, brk, test, taken, due: isDue }) => {
      if (brk) return `<li class="break-row">${esc(brk.label)}: ${brk.from === brk.to ? fmt(brk.from, true) : `${fmt(brk.from)} to ${fmt(brk.to, true)}`}</li>`;
      if (test) {
        const chip = taken ? `<span class="chip ok">✓ ${taken.score}/${taken.of}</span>` : isDue ? '<span class="chip acc">Ready</span>' : '<span class="chip">Test</span>';
        const inner = `<span class="when">${fmt(date).replace(/ \w+$/, '')}</span><span class="test-mark" aria-hidden="true">✎</span><span class="grow"><b>${esc(test.title)}</b> <span class="small muted">exam format</span></span>${chip}`;
        return `<li class="test-row">${isDue ? `<a class="item row grow" style="gap:10px" href="#/test/${test.id}">${inner}</a>` : inner}</li>`;
      }
      const unit = l.unit && l.unit !== lastUnit ? `<li class="unit-row">${esc(l.unit)}</li>` : '';
      lastUnit = l.unit || lastUnit;
      const right = rec && rec.done ? `<span class="chip ok">✓${rec.checkOf ? ` ${rec.check}/${rec.checkOf}` : ''}</span>` : !l.ready ? '<span class="chip">Coming soon</span>' : date === t ? '<span class="chip acc">Today</span>' : '';
      const inner = `<span class="when">${date ? fmt(date).replace(/ \w+$/, '') : ''}</span><span class="subj ${l.strand}"></span><span class="grow">${esc(l.title)}${l.ext ? ' <span class="badge ext">Ext</span>' : ''}</span>${right}`;
      return `${unit}<li class="${date === t && !(rec && rec.done) ? 'is-today' : ''}">${l.ready && !paperWait(l) ? `<a class="item row grow" style="gap:10px" href="${itemHash(l)}">${inner}</a>` : inner}</li>`;
    }).join('')}</ul></div>`;
  }
  const skipped = COURSE.lessons.filter((l) => l.kind === 'catchup' && !inPlan(l));
  app().innerHTML = `<section class="hello"><h1>The plan</h1>
      <p class="sub">${n.lessonsDone} of ${n.lessonsTotal} lessons done ${statusChip()}</p></section>
    <div class="card quiet small">${p.finish ? `At this pace you finish the new lessons on <b>${fmt(p.finish, true)}</b>. The target is ${fmt(COURSE.target, true)}.` : 'All the new lessons are done.'}
      ${p.end && p.papers ? ` Past papers run from <b>${fmt(p.papers, true)}</b> to <b>${fmt(p.end, true)}</b>, two days each, and the exams start about ${fmt(COURSE.examFrom, true)}.${p.end >= COURSE.examFrom ? ' At this pace the papers run past the exam start, so some days will need to cover two.' : ''}` : ''}
      Dates move by themselves if you take a day off or get ahead.</div>
    ${skipped.length ? `<div class="card quiet small">Skipped after your placement check: ${skipped.map((l) => esc(l.title)).join(', ')}. <a href="#/placement">Change this</a></div>` : ''}
    ${html}`;
}

/* ---------------- Progress (shared with the parent page) ---------------- */
function progressHTML(st, parent) {
  const s = status(st), n = counts(st), sc = scoreStats(st), str = byStrand(st), wk = weekCount(st), p = projection(st), weak = weakSpots(st);
  const sessions = (st.sessions || []).filter((x) => x.kind === 'lesson').slice(-8).reverse();
  const who = parent ? esc(st.profile.name || 'Isla') : 'you', stuck = stuckSkills(st);
  const pl = st.placement;
  return `${parent ? funParent(st) : ''}
    <div class="kpis">
      <div class="kpi"><b>${n.lessonsDone}</b><span>of ${n.lessonsTotal} lessons</span></div>
      <div class="kpi"><b>${wk.done}${wk.planned ? '/' + wk.planned : ''}</b><span>this week</span></div>
      <div class="kpi"><b>${streak(st)}</b><span>day streak</span></div>
    </div>
    ${studyDaysCard(st, parent)}
    <div class="card"><div class="row between"><h2>Against the plan</h2>${statusChip(st)}</div>
      <p class="small">${p.finish ? `Finishing new lessons at this pace: <b>${fmt(p.finish, true)}</b> (target ${fmt(COURSE.target, true)}).` : 'All the new lessons are done.'}</p></div>
    <div class="card"><h2>Placement check</h2>${pl ? `<p class="small"><b>${pl.score}/${pl.of}</b> on ${fmt(pl.date)}.</p>
      <p class="small" style="margin-top:4px">Back to basics lessons in the plan: ${(() => { const c = Object.keys(pl.chosen || {}).filter((k) => pl.chosen[k]).sort(); return c.length ? esc(c.map(kTitle).join(', ')) : 'none'; })()}.</p>
      ${parent ? '' : '<p class="small" style="margin-top:6px"><a href="#/placement">See the answers or change the lessons</a></p>'}` : `<p class="small muted">Not done yet. It is the first thing in the plan.</p>`}</div>
    <div class="card"><h2>Strands</h2>${STRANDS.map((k) => `<div class="subject-row"><span class="small"><span class="subj ${k}"></span> ${k}</span>
        <div class="bar ${k}"><i style="width:${Math.round((100 * str[k].done) / Math.max(1, str[k].total))}%"></i></div>
        <span class="small muted">${str[k].done}/${str[k].total}${str[k].check !== null ? ` · ${str[k].check}%` : ''}</span></div>`).join('')}
      <p class="tiny muted" style="margin-top:10px">Lessons done, and the Your turn average for that strand. Geometry includes mensuration, trigonometry, transformations and vectors; Data is statistics and probability.</p></div>
    <div class="card"><h2>Scores</h2>
      <p class="small">Your turn, last ${sc.n || 0} lessons: <b>${sc.check === null ? '-' : sc.check + '%'}</b></p>
      <p class="small">On paper (self-marked): <b>${sc.exam === null ? '-' : sc.exam + '%'}</b></p>
      <p class="small">Mini exams: ${weekQuizzes(st).length ? weekQuizzes(st).slice(-5).map((q) => `<span class="chip" style="margin:2px 4px 2px 0">${q.score}/${q.of} ${fmt(q.date).replace(/^\w+ /, '')}</span>`).join('') : 'none yet'}</p></div>
    ${helpCard(st, parent)}
    ${testsCard(st, parent, p)}
    ${papersCard(st)}
    ${bookCard(st, parent)}
    ${needsHelpCard(st, parent)}
    <div class="card"><h2>Worth another look</h2>${weak.length || stuck.length ? `<ul class="list">${weak.map((w) => `<li><span class="subj ${w.strand}"></span><span class="grow small"><b>${esc(w.title)}</b><br><span class="muted">${esc(w.why)}</span></span>${parent ? '' : `<a class="btn small ghost" href="#/lesson/${w.id}">Redo</a>`}</li>`).join('')}
      ${stuck.slice(0, 5).map((x) => `<li><span class="subj ${(lessonMeta(skillLesson(x.skill)) || {}).strand || ''}"></span><span class="grow small"><b>${esc(skillTitle(x.skill))}</b><br><span class="muted">keeps coming back in review: right ${x.right} of ${x.seen} times</span></span>${parent || !skillLesson(x.skill) ? '' : `<a class="btn small ghost" href="#/lesson/${skillLesson(x.skill)}">Redo</a>`}</li>`).join('')}</ul>` : '<p class="small muted">Nothing stands out yet.</p>'}</div>
    <div class="card"><h2>Recent sessions</h2>${sessions.length ? `<ul class="list">${sessions.map((x) => `<li><span class="when">${fmt(x.date).replace(/ \w+$/, '')}</span><span class="grow small">${esc((lessonMeta(x.lesson) || {}).title || x.lesson)}</span>
        ${x.checkOf ? `<span class="chip">${x.check}/${x.checkOf}</span>` : ''}${x.examOf ? `<span class="chip">${x.exam}/${x.examOf}</span>` : ''}</li>`).join('')}</ul><p class="tiny muted" style="margin-top:8px">Your turn, then on paper.</p>` : '<p class="small muted">No lessons yet.</p>'}</div>
    ${(st.flags || []).length ? `<div class="card"><h2>Things ${parent ? who : 'you'} flagged as confusing</h2><ul class="list">${st.flags.slice(-8).reverse().map((f) => `<li><span class="when">${fmt(f.date).replace(/ \w+$/, '')}</span><span class="grow small"><b>${esc((lessonMeta(f.lesson) || {}).title || f.lesson)}</b>, ${esc(f.where)}<br><span class="muted">${esc(f.note)}</span></span></li>`).join('')}</ul></div>` : ''}`;
}
function studyDaysCard(st, parent) {
  // the last four weeks as a calendar: shows the pattern behind the streak, including every day off
  const info = streakInfo(st), t = today(), who = parent ? (st.profile.name || 'Isla') : 'you';
  const from = [planStart(st), [...info.days].sort()[0]].filter(Boolean).sort()[0];
  const weeks = Math.min(4, Math.max(1, Math.round((parseISO(weekStart(t)) - parseISO(weekStart(from))) / 604800000) + 1));
  const offs = recentDaysOff(st);
  return `<div class="card streak" style="margin-top:14px">
      <div class="streak-head"><h2>Study days</h2><span class="small muted">${info.best ? `Best streak ${info.best}` : ''}</span></div>
      ${streakWeeks(st, info, weeks)}
      <p class="legend tiny muted"><span><i class="sd done"></i>done</span><span><i class="sd missed"></i>missed</span><span><i class="sd off"></i>day off</span><span><i class="sd rest"></i>nothing planned</span></p>
      <p class="small" style="margin-top:10px">Days off in the last 4 weeks: <b>${offs.length}</b>${offs.length ? ` (${offs.map((d) => fmt(d)).join(', ')})` : ''}.</p>
      ${parent ? `<p class="tiny muted" style="margin-top:6px">${lockOn() ? `${esc(who)} asks for days off in her app and you approve them in the laptop lock card above.` : `${esc(who)} marks a day off herself for ski days, races and trips.`} A day off moves the plan and does not break the streak.</p>` : ''}
    </div>`;
}
function testsCard(st, parent, p) {
  if (!(COURSE.tests || []).length) return '';
  const taken = monthTests(st).slice().reverse(), due = testDue(st), nt = nextTest(st);
  let next = '';
  if (due) next = `<p class="small"><b>${esc(due.title)}</b>: ready now.${parent ? '' : ` <a href="#/test/${due.id}">Start it</a>`}</p>`;
  else if (nt) {
    const d = testDate(nt, st, p), ls = testLessons(nt, st), last = lessonMeta(ls[ls.length - 1]);
    next = `<p class="small">Next: <b>${esc(nt.title)}</b>, after ${esc(last ? last.title : 'the last lesson of the month')}${d ? ` (planned for ${fmt(d)})` : ''}.</p>`;
  }
  const rows = taken.map((q) => {
    const good = pct(q.score, q.of) >= 50;
    const revisit = (q.revisit || []).map((id) => (lessonMeta(id) || {}).title || id);
    return `<li><div class="row between"><b>${esc(q.title)}</b><span class="chip ${good ? 'ok' : 'warn'}">${q.score}/${q.of} · ${pct(q.score, q.of)}%</span></div>
      <p class="small muted" style="margin-top:4px">${fmt(q.date)} · no calculator ${q.a}/${q.aOf} · calculator and on paper ${q.b}/${q.bOf}${q.minutes ? ` · ${q.minutes} min` : ''}</p>
      ${revisit.length ? `<p class="small" style="margin-top:4px">To look at again: <span class="muted">${esc(revisit.join('; '))}</span></p>` : ''}</li>`;
  }).join('');
  return `<div class="card"><h2>Monthly tests</h2>${next}
    ${rows ? `<ul class="result-list" style="margin-top:6px">${rows}</ul>` : '<p class="small muted">None taken yet.</p>'}
    <p class="tiny muted" style="margin-top:8px">Exam format: a section without a calculator, a section with one, and longer questions done on paper and marked against the mark scheme by ${parent ? esc(st.profile.name || 'Isla') : 'you'}.</p></div>`;
}
function papersCard(st) {
  const ps = (st.papers || []).slice().reverse();
  if (!ps.length) return '';
  return `<div class="card"><h2>Past papers</h2><ul class="result-list">${ps.slice(0, 10).map((x) => `<li><div class="row between"><b class="small">${esc(x.paper || 'Past paper')}</b><span class="chip ${pct(x.score, x.of) >= 50 ? 'ok' : 'warn'}">${x.score}/${x.of} · ${pct(x.score, x.of)}%</span></div>
    <p class="small muted" style="margin-top:4px">${fmt(x.date)}${x.note ? ` · lost marks on: ${esc(x.note)}` : ''}</p></li>`).join('')}</ul></div>`;
}
function renderProgress() {
  app().innerHTML = `<section class="hello"><h1>Progress</h1><p class="sub">${fmt(today())}</p></section>${progressHTML(S, false)}`;
}

/* ---------------- Settings ---------------- */
let armTimer = null;
function renderSettings() {
  const m = syncMeta();
  const linked = COURSE.api && studentKey();
  const days = [1, 2, 3, 4, 5, 6, 0];
  const offs = (S.profile.daysOff || []).filter((d) => d >= addDays(today(), -60)).sort();
  app().innerHTML = `<section class="hello"><h1>Settings</h1></section>
    <div class="card"><h2>Saving your progress</h2>
      ${linked ? `<p class="small">Progress saves to your family's progress sheet whenever you are online. Last saved: <b>${m.lastOk ? `${fmt(isoDate(new Date(m.lastOk)))} ${fmtTime(m.lastOk)} (${ago(m.lastOk)})` : 'not yet'}</b>.</p>
        <button class="btn small soft" style="margin-top:10px" data-action="sync-now">Save now</button>`
      : studentKey() ? `<p class="small">This phone is linked. Saving to the progress sheet switches on with the next app update, and everything you have done so far goes up then.</p>`
      : `<p class="small">Progress is only on this phone right now. Open the setup link you were sent to link it, so it is backed up and nothing is lost if the phone is.</p>`}
    </div>
    ${lockOn() ? `<div class="card"><h2>Study days</h2><p class="small">${COURSE.weekendsFrom ? `Every day, weekends included (weekends from ${fmt(COURSE.weekendsFrom, true)})` : `Monday to Friday, from ${fmt(COURSE.start, true)}`}. While the laptop lock is on, the lock sets these, so your plan here and the lock always agree.</p></div>
    <div class="card"><h2>Days off</h2>${offAskHTML()}
      ${approvedOff().filter((d) => d >= addDays(today(), -14)).length ? `<p class="small" style="margin-top:10px">Approved by Dad: ${approvedOff().filter((d) => d >= addDays(today(), -14)).map((d) => fmt(d)).join(', ')}.</p>` : ''}</div>`
    : `<div class="card"><h2>Study days</h2><p class="small muted">The plan gives you one lesson on each of these days.</p>
      <div class="toggle-days" style="margin-top:10px">${days.map((d) => `<button type="button" class="${S.profile.days.includes(d) ? 'on' : ''}" data-action="toggle-day" data-d="${d}">${DAYS[d]}</button>`).join('')}</div>
      <label class="lab small" for="start">Plan starts</label><input class="field" type="date" id="start" value="${esc(startDate())}" data-action-change="start">
    </div>
    <div class="card"><h2>Days off</h2><p class="small muted">Ski days, races and trips. The plan moves around them.</p>
      <div class="row" style="margin-top:8px"><input class="field" type="date" id="off-date" style="flex:1;margin-top:0"><button class="btn small" data-action="add-off">Add</button></div>
      ${offs.length ? `<ul class="list" style="margin-top:8px">${offs.map((d) => `<li><span class="grow small">${fmt(d, true)}</span><button class="link dim small" data-action="remove-off" data-d="${d}">Remove</button></li>`).join('')}</ul>` : ''}
    </div>`}
    ${S.placement ? '<div class="card"><h2>Back to basics lessons</h2><p class="small">Chosen by your placement check. <a href="#/placement">See the answers or change them</a></p></div>' : ''}
    <div class="card"><h2>Your name</h2><input class="field" id="name" value="${esc(S.profile.name || '')}" data-action-change="name" autocomplete="off"></div>
    <div class="card"><h2>Put it on your home screen</h2><p class="small">In Chrome, tap the ⋮ menu, then <b>Install app</b> or <b>Add to Home screen</b>. It then opens like an app and works offline, even on the mountain.</p></div>
    <div class="card quiet"><h2>Start again</h2><p class="small muted">Wipes every lesson, score and review from this phone and the sheet, including the placement check.</p>
      <button class="btn small ghost" style="margin-top:10px" data-action="reset">Reset all progress</button></div>
    <p class="tiny muted" style="margin-top:16px;text-align:center">${esc(COURSE.exam)} · syllabus for exams in 2025 to 2027 · app ${esc(VERSION)}</p>`;
}

/* ---------------- Parent page ---------------- */
let parentTimer = null, parentData = null, parentInputs = {}, offBusy = false;
function parentLockCard(st) {
  if (!lockOn()) return '';
  const g = GATE, n = lockNow(), t = today(), who = esc(st.profile.name || 'Isla');
  const asks = (st.offAsks || []).filter((a) => !a.cancelled && a.to >= addDays(t, -7) && askState(a) === 'waiting').sort((x, y) => (x.from < y.from ? -1 : 1));
  const offs = Object.keys(g.off || {}).filter((d) => g.off[d] === true && d >= addDays(t, -14)).sort();
  const head = n.before ? `Laptop lock starts ${fmt(g.from)}` : !n.known ? 'Laptop lock: not checked yet today' : n.shut ? 'Laptop locked' : 'Laptop open';
  const line = (x) => (x.error ? `<li><b>${esc(x.name)}</b>: could not be checked (${esc(x.error)}). It does not lock her laptop while it cannot be read.</li>`
    : `<li><b>${esc(x.name)}</b>: ${x.done} done, ${x.due} due by yesterday. ${x.locks ? '<b>Locking her laptop:</b> she skipped a day, and one lesson opens it.' : x.leftTonight ? 'One lesson today keeps tomorrow open.' : 'Tomorrow is covered.'}
      ${x.backlog ? `<b>${plural(x.backlog, 'lesson')} in her backlog.</b>` : x.banked ? `${plural(x.banked, 'day')} banked.` : 'No backlog.'}${x.plan5 == null ? '' : ` Exam pace (five a week): ${paceTxt(x.plan5)}.`}</li>`);
  const ok = n.subs.filter((x) => !x.error), total = ok.reduce((a, x) => a + (x.done || 0), 0), waiting = ok.reduce((a, x) => a + (x.backlog || 0), 0);
  const rw = g.rewards || [];
  const rwLine = (r) => `<li><span class="grow small"><b>${esc(r.what)}</b><br><span class="muted">${r.kind === 'clear' ? 'When her backlog is empty in both subjects' : `At ${r.n} lessons in all`} · ${r.given ? `given ${fmt(r.given)}` : r.reached ? `<b>earned ${fmt(r.reached)}</b>` : 'not yet'}</span></span>
      <span class="help-btns">${r.reached && !r.given ? `<button class="btn small" data-action="reward-given" data-id="${esc(r.id)}" ${offBusy ? 'disabled' : ''}>Given</button>` : ''}<button class="link dim small" data-action="reward-remove" data-id="${esc(r.id)}">Remove</button></span></li>`;
  return `<div class="${lockClass()}"><div class="row between"><h2>${head}</h2>${n.known && !n.before ? `<span class="chip ${n.shut ? 'bad' : 'ok'}">${n.shut ? 'Locked' : 'Open'}</span>` : ''}</div>
    <p class="small muted">One maths lesson and one science lesson a day keeps ${who}'s laptop open. If she skips a subject for a day, it locks from midnight until she does one lesson in that subject, however many are waiting. Lessons still waiting are her backlog: they never lock it, and any extra lesson takes one off. Once the backlog is empty, each extra lesson banks a day she can skip. Her study apps, Google and WhatsApp always work.</p>
    ${n.subs.length ? `<ul class="lock-lines small">${n.subs.map(line).join('')}</ul>` : ''}
    ${g.live ? `<p class="small">NextDNS: ${g.live.blocked ? 'blocking' : 'open'}, checked ${ago(g.live.at)}.${n.hand ? ' <b>Changed by hand in NextDNS.</b> The lock leaves that alone until its own answer changes (at midnight, or when she does a lesson).' : ''}</p>` : ''}
    ${g.error ? `<p class="small"><span class="chip warn">NextDNS problem</span> ${fmtTime(g.error.at)}: ${esc(g.error.msg)}. It tries again every 10 minutes.</p>` : ''}
    <h3>Days off</h3>
    ${asks.length ? `<ul class="list ask-list">${asks.map((a) => `<li><span class="grow small"><b>${rangeTxt(a)}</b>${a.why ? ` · ${esc(a.why)}` : ''}<br><span class="muted">asked ${fmt(a.date)}</span></span>
      <span class="help-btns"><button class="btn small" data-action="off-approve" data-id="${a.id}" ${offBusy ? 'disabled' : ''}>Approve</button><button class="btn small ghost" data-action="off-decline" data-id="${a.id}" ${offBusy ? 'disabled' : ''}>Not this time</button></span></li>`).join('')}</ul>` : `<p class="small muted">No requests waiting. ${who} asks in her app; it shows here.</p>`}
    <p class="small" style="margin-top:10px">Give days off yourself:</p>
    <div class="row" style="gap:8px"><div style="flex:1"><label class="lab tiny" for="give-from">From</label><input class="field" type="date" id="give-from"></div>
      <div style="flex:1"><label class="lab tiny" for="give-to">To (optional)</label><input class="field" type="date" id="give-to"></div></div>
    <button class="btn small soft" style="margin-top:8px" data-action="off-give" ${offBusy ? 'disabled' : ''}>Give these days off</button>
    ${offs.length ? `<p class="small" style="margin-top:10px">Approved:</p><ul class="list">${offs.map((d) => `<li><span class="grow small">${fmt(d, true)}</span><button class="link dim small" data-action="off-remove" data-d="${d}">Remove</button></li>`).join('')}</ul>` : ''}
    <h3>Rewards</h3>
    <p class="small muted">Something real for the work. ${who} sees this list on her Today page in both apps.${n.known && ok.length ? ` So far: ${total} lessons done in all (${ok.map((x) => `${x.name.toLowerCase()} ${x.done}`).join(', ')}), ${waiting ? `${waiting} in her backlog` : 'no backlog'}.` : ''}</p>
    ${rw.length ? `<ul class="list ask-list">${rw.map(rwLine).join('')}</ul>` : '<p class="small muted">None set yet.</p>'}
    <label class="lab tiny" for="rw-what">New reward</label><input class="field" id="rw-what" maxlength="60" placeholder="What she gets" autocomplete="off">
    <div class="row" style="gap:8px;margin-top:8px;align-items:flex-end"><button class="btn small soft" data-action="reward-clear" ${offBusy ? 'disabled' : ''}>Add: for an empty backlog</button>
      <span class="small muted">or</span><div style="width:84px"><label class="lab tiny" for="rw-n">Lessons</label><input class="field" type="number" id="rw-n" min="1" max="500" inputmode="numeric" placeholder="${n.known && ok.length ? total + 10 : ''}"></div>
      <button class="btn small soft" data-action="reward-total" ${offBusy ? 'disabled' : ''}>Add: at that many lessons</button></div>
    <div class="row between lock-foot"><span class="tiny muted">Checked ${g.infoAt ? ago(g.infoAt) : 'not yet'}</span><button class="btn small soft" data-action="gate-check" ${gateBusy ? 'disabled' : ''}>${gateBusy ? 'Checking…' : 'Check now'}</button></div></div>`;
}
const parentOff = (days, ok, msg, undo, clear) => parentPost({ a: 'off', days, ok }, msg, undo, clear);
const parentRewards = (rewards, msg, undo, clear) => parentPost({ a: 'rewards', rewards }, msg, undo, clear);
async function parentPost(body, msg, undo, clear) {
  if (offBusy) return;
  offBusy = true; renderParent();
  try {
    const j = await api('POST', Object.assign({ k: parentKey() }, body));
    if (!j.ok) throw new Error(j.error || 'not saved');
    setGate(j.gate);
    if (parentData) { parentData.gate = j.gate; localStorage.setItem(LS_PARENT_CACHE, JSON.stringify(parentData)); }
    if (clear) { // the form just sent starts empty again (the redraw would otherwise read the boxes back)
      parentInputs = {};
      ['give-from', 'give-to', 'rw-what', 'rw-n'].forEach((id) => { const el = document.getElementById(id); if (el) el.value = ''; });
    }
    offBusy = false; renderParent();
    toast(msg, undo);
  } catch (e) {
    offBusy = false; renderParent();
    toast('Could not reach the progress sheet just now. Nothing changed. Try again.');
  }
}
function renderParent() {
  document.body.classList.add('parent');
  ['give-from', 'give-to', 'rw-what', 'rw-n'].forEach((id) => { const el = document.getElementById(id); if (el) parentInputs[id] = el.value; }); // kept across the 5-minute redraw
  if (!COURSE.api) {
    app().innerHTML = `<section class="hello"><h1>Isla's maths</h1><p class="sub">Parent view</p></section>
      <div class="card"><h2>Not connected yet</h2><p class="small">The progress sheet is not connected to the app yet. Once it is, Isla's progress shows here and this page keeps itself up to date.</p></div>`;
    return;
  }
  const cached = parentData || (() => { try { return JSON.parse(localStorage.getItem(LS_PARENT_CACHE)); } catch (e) { return null; } })();
  if (!cached) { app().innerHTML = '<p class="loading">Loading Isla\'s progress…</p>'; return; }
  const st = Object.assign(blankState(), cached.state || {});
  st.profile = Object.assign(blankState().profile, st.profile || {});
  const synced = cached.syncedAt ? Date.parse(cached.syncedAt) : 0;
  const stale = cached.fetchedAt && Date.now() - cached.fetchedAt > 15 * 60000;
  app().innerHTML = `<section class="hello"><h1>${esc(st.profile.name || 'Isla')}'s maths</h1>
      <p class="sub">Parent view · ${fmt(today())}</p></section>
    <div class="card quiet small">${hasProgress(cached.state) ? `Last saved from ${esc(st.profile.name || 'Isla')}'s phone <b>${ago(synced)}</b>${synced ? ` (${fmt(isoDate(new Date(synced)))} ${fmtTime(synced)})` : ''}.` : 'Connected, but nothing from Isla\'s phone yet. Her progress appears here after her placement check or first lesson with the app linked.'}
      ${stale ? `<br><span class="chip warn" style="margin-top:6px">Could not refresh since ${fmtTime(cached.fetchedAt)}</span>` : `<br><span class="muted">Checked ${ago(cached.fetchedAt)}. Updates itself every few minutes.</span>`}
      <div class="row" style="margin-top:10px"><button class="btn small soft" data-action="parent-refresh">Refresh now</button></div></div>
    ${parentLockCard(st)}
    <div class="section">${hasProgress(cached.state) ? progressHTML(st, true) : ''}</div>`;
  Object.entries(parentInputs).forEach(([id, v]) => { const el = document.getElementById(id); if (el && v) el.value = v; });
}
async function parentFetch(loud, again) {
  if (!COURSE.api) return renderParent();
  try {
    const j = await api('GET', { k: parentKey() });
    if (!j.ok) throw Object.assign(new Error(j.error || 'not allowed'), { refused: true });
    parentData = { state: j.state, syncedAt: j.syncedAt, fetchedAt: Date.now(), gate: j.gate };
    setGate(j.gate);
    localStorage.setItem(LS_PARENT_CACHE, JSON.stringify(parentData));
    if (loud) toast('Up to date.');
  } catch (e) {
    if (loud) toast('Could not reach the progress sheet just now.');
    if (!again && !e.refused) setTimeout(() => parentFetch(false, true), 5000); // one quick second try; the 5-minute refresh does the rest
  }
  renderParent();
}

/* ---------------- events ---------------- */
document.addEventListener('click', guard((ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const a = el.dataset.action;
  // the keypad
  if (a === 'kp') return kpPress(el.dataset.k);
  if (a === 'kp-go') { if (KP) return KP.submit(); return; }
  if (a === 'start-session') return startSession();
  if (a === 'gate-check') return refreshGate(true);
  if (a === 'ask-off') {
    const from = (document.getElementById('ask-from') || {}).value, to0 = (document.getElementById('ask-to') || {}).value;
    const why = ((document.getElementById('ask-why') || {}).value || '').trim().slice(0, 80);
    if (!from) return toast('Pick the day first.');
    if (to0 && to0 < from) return toast('The last day is before the first one.');
    const to = to0 || from;
    if (from < addDays(today(), -7)) return toast('That is more than a week ago. Talk to Dad about that one.');
    if (to > addDays(from, 30)) return toast('That is more than a month. Talk to Dad about a long trip.');
    if (!weekdaysIn(from, to).length) return toast('Those are weekend days: no lessons are due then anyway.');
    (S.offAsks = S.offAsks || []).push({ id: uid(), t: Date.now(), date: today(), from, to, why });
    save(); route();
    return toast('Sent to Dad. Message him on WhatsApp too, so he knows to look.');
  }
  if (a === 'ask-cancel') {
    const x = (S.offAsks || []).find((y) => y.id === el.dataset.id);
    if (!x) return;
    x.cancelled = true; save(); route();
    return toast('Request cancelled.', { label: 'Undo', fn: () => { x.cancelled = false; save(); route(); } });
  }
  if (a === 'help-sorted') {
    const h = (S.help || []).find((y) => y.id === el.dataset.id);
    if (!h) return;
    h.done = today(); h.how = 'tapped Sorted'; save(); route();
    return toast('Off the list. It still comes back in your reviews.', { label: 'Undo', fn: () => { delete h.done; delete h.how; save(); route(); } });
  }
  if (MODE === 'parent' && a.startsWith('off-')) {
    const st = (parentData && parentData.state) || {};
    if (a === 'off-approve' || a === 'off-decline') {
      const x = (st.offAsks || []).find((y) => y.id === el.dataset.id);
      if (!x) return;
      const yes = a === 'off-approve';
      return parentOff(weekdaysIn(x.from, x.to), yes, yes ? `Approved: ${rangeTxt(x)}. The lock counts it straight away.` : 'Saved: not this time. She sees that in her app.');
    }
    if (a === 'off-give') {
      const from = (document.getElementById('give-from') || {}).value, to0 = (document.getElementById('give-to') || {}).value;
      if (!from) return toast('Pick the first day.');
      if (to0 && to0 < from) return toast('The last day is before the first one.');
      const days = weekdaysIn(from, to0 || from);
      if (!days.length) return toast('Those are weekend days: nothing is due then anyway.');
      return parentOff(days, true, `Given: ${plural(days.length, 'day')} off.`, null, true);
    }
    if (a === 'off-remove') {
      const d = el.dataset.d;
      return parentOff([d], null, `${fmt(d)} is a study day again.`, { label: 'Undo', fn: () => parentOff([d], true, `${fmt(d)} is a day off again.`) });
    }
  }
  if (MODE === 'parent' && a.startsWith('reward-')) {
    const cur = ((GATE && GATE.rewards) || []).map((r) => Object.assign({}, r));
    if (a === 'reward-clear' || a === 'reward-total') {
      const what = ((document.getElementById('rw-what') || {}).value || '').trim().slice(0, 60);
      if (!what) return toast('Type what the reward is first.');
      if (a === 'reward-clear') return parentRewards(cur.concat({ what, kind: 'clear' }), `Added: ${what}, for an empty backlog.`, null, true);
      const n = Math.round(Number((document.getElementById('rw-n') || {}).value));
      if (!(n >= 1 && n <= 500)) return toast('Type the number of lessons it is for.');
      return parentRewards(cur.concat({ what, kind: 'total', n }), `Added: ${what}, at ${n} lessons in all.`, null, true);
    }
    const r = cur.find((x) => x.id === el.dataset.id);
    if (!r) return;
    const others = cur.filter((x) => x.id !== r.id);
    if (a === 'reward-given') {
      return parentRewards(cur.map((x) => (x === r ? Object.assign({}, x, { given: today() }) : x)), `Marked as given: ${r.what}.`,
        { label: 'Undo', fn: () => parentRewards(cur.map((x) => (x === r ? Object.assign({}, x, { given: null }) : x)), 'Not given yet.') });
    }
    if (a === 'reward-remove') return parentRewards(others, `Removed: ${r.what}.`, { label: 'Undo', fn: () => parentRewards(cur, `Put back: ${r.what}.`) });
    return;
  }
  if (a === 'day-off') {
    const t = today();
    S.profile.daysOff = (S.profile.daysOff || []).concat(t); save(); renderToday();
    return toast('Marked today as a day off. The plan has moved and your streak is safe.', { label: 'Undo', fn: () => { S.profile.daysOff = S.profile.daysOff.filter((d) => d !== t); save(); renderToday(); } });
  }
  if (a === 'sync-now') {
    if (MODE === 'parent') return parentFetch(true);
    if (!studentKey() || !COURSE.api) return go('#/settings');
    return syncNow({ loud: true });
  }
  if (a === 'parent-refresh') return parentFetch(true);
  if (a === 'flag') {
    const note = (document.getElementById('flag-note') || {}).value || '';
    if (!note.trim()) return toast('Type a few words first.');
    const id = RUN && RUN.kind === 'lesson' ? RUN.id : '';
    S.flags.push({ id: uid(), t: Date.now(), date: today(), lesson: id, where: el.dataset.where, note: note.trim().slice(0, 600) });
    save(); el.closest('details').open = false; document.getElementById('flag-note').value = '';
    return toast('Thanks. That gets fixed.');
  }
  // the help panel after a miss (Your turn and review share it)
  if (CUR_UI && a.startsWith('m-')) {
    const ui = CUR_UI, q = CUR_Q;
    if (a === 'm-twin') {
      ui.twinShown = true;
      if (q && q.twin && q.twin.gen && !ui.tw) ui.tw = { inst: G.make(q.twin.skill, rndSeed()), typed: '' };
      return CUR_RENDER();
    }
    if (a === 'm-twin-pick' && q && q.twin) {
      const k = Number(el.dataset.k);
      if (q.twin.gen) { ui.tw.pick = k; return submitTwin(); }
      const ok = k === q.twin.answer;
      ui.twinPick = k; updMiss(ui, { twin: ok });
      if (!ok) { if (q.more) { ui.moreOpen = true; updMiss(ui, { more: true }); } else { ui.simpleOpen = true; updMiss(ui, { simple: true }); } missedTwin(ui); }
      return CUR_RENDER();
    }
    if (a === 'm-own') { ui.ownOpen = true; CUR_RENDER(); const ta = document.getElementById('own-text'); if (ta) ta.focus(); return; }
    if (a === 'm-own-check' && q) {
      const text = ((document.getElementById('own-text') || {}).value || '').trim();
      if (!text) return toast('Write a sentence first, even a rough one.');
      ui.ownText = text.slice(0, 600);
      updMiss(ui, { own: ui.ownText, q: (q.gen ? MP(q.plainQ) : plain(q.q)).slice(0, 160) });
      return CUR_RENDER();
    }
    if (a === 'm-own-rate') { ui.ownRate = Number(el.dataset.r); updMiss(ui, { rate: ui.ownRate }); return CUR_RENDER(); }
  }
  // answering a question in Your turn or a review
  if (a === 'it-pick' || a === 'it-answer' || a === 'guessed') {
    const item = curItem();
    if (!item) return;
    if (a === 'it-pick') { item.h.pick = Number(el.dataset.k); return submitItem(item, el.dataset.k); }
    if (a === 'it-answer') {
      if (item.picked !== undefined) return;
      item.picked = Number(el.dataset.k);
      afterAnswer(item, item.picked === item.answer);
      return rerun();
    }
    // right, but she guessed: the help panel opens and it comes back tomorrow
    const where = RUN.kind === 'lesson' ? (RUN.repeat ? 'redo' : 'lesson') : RUN.kind;
    item.ui = startMiss(item.key, where, item.lesson, true); item.guessed = true;
    if (RUN.kind === 'review') { markGuessed(item.key); save(); }
    return rerun();
  }
  // placement check
  if (RUN && RUN.kind === 'placement') {
    if (a === 'pl-start') { RUN.stage = 'q'; RUN.i = 0; RUN.started = RUN.started || Date.now(); RUN.streakBefore = streakInfo(); savePlaceDraft(); window.scrollTo(0, 0); return renderPlacement(); }
    if (a === 'pl-pick') { RUN.items[RUN.i].h.pick = Number(el.dataset.k); RUN.items[RUN.i].unsure = false; savePlaceDraft(); return renderPlacement(); }
    if (a === 'pl-next') return placementNext();
    if (a === 'pl-unsure') return placementNext(true);
    if (a === 'pl-back') { RUN.i = Math.max(0, RUN.i - 1); savePlaceDraft(); window.scrollTo(0, 0); return renderPlacement(); }
    if (a === 'pl-toggle') {
      const k = el.dataset.k, was = !!S.placement.chosen[k];
      S.placement.chosen[k] = !was; S.placement.t = Date.now(); save(); renderPlacement();
      return toast(was ? `${kTitle(k)} is out of your plan.` : `${kTitle(k)} is back in your plan.`, { label: 'Undo', fn: () => { S.placement.chosen[k] = was; S.placement.t = Date.now(); save(); renderPlacement(); } });
    }
  }
  // lesson steps
  if (RUN && RUN.kind === 'lesson') {
    const lesson = LESSONS[RUN.id];
    if (a === 'level') { const n = Number(el.dataset.l); trackLevel(n); RUN.step = n; window.scrollTo(0, 0); return renderLesson(lesson); }
    if (a === 'step') {
      const d = Number(el.dataset.d), n = Math.max(0, Math.min(RUN.steps.length - 1, RUN.step + d));
      trackLevel(n); RUN.step = n;
      window.scrollTo(0, 0); return renderLesson(lesson);
    }
    const w = RUN.worked && RUN.worked[RUN.wi];
    if (a === 'w-next' && w) { w.shown++; return renderLesson(lesson); }
    if (a === 'w-all' && w) { w.shown = w.watch.steps.length; return renderLesson(lesson); }
    if (a === 'w-finish' && w) { w.stage = 'finish'; window.scrollTo(0, 0); return renderLesson(lesson); }
    if (a === 'f-pick' && w) { w.fin.h.pick = Number(el.dataset.k); return submitBlank(); }
    if (a === 'f-cont' && w) { const f = w.fin; f.filled[f.blanks[f.k]] = 'shown'; f.k++; f.tries = 0; f.reveal = false; f.h = null; return renderLesson(lesson); }
    if (a === 'w-done') {
      if (RUN.wi + 1 < RUN.worked.length) RUN.wi++; else RUN.step++;
      window.scrollTo(0, 0); return renderLesson(lesson);
    }
    if (a === 'turn-next') {
      const item = RUN.turn[RUN.ti];
      closeUi(item && item.ui);
      if (RUN.ti + 1 < RUN.turn.length) RUN.ti++; else RUN.step++;
      window.scrollTo(0, 0); return renderLesson(lesson);
    }
    if (a === 'pa-open') { RUN.paper.open[RUN.paper.i] = true; return renderLesson(lesson); }
    if (a === 'pa-pick') { RUN.paper.h[RUN.paper.i].pick = Number(el.dataset.k); return submitPaperAnswer(); }
    if (a === 'paper-reveal') { RUN.paper.revealed = true; return renderLesson(lesson); }
    if (a === 'paper-score') {
      const q = lesson.paper[RUN.paper.i];
      RUN.paper.scores[RUN.paper.i] = Math.min(document.querySelectorAll('.points input:checked').length, q.marks);
      if (RUN.paper.i + 1 < lesson.paper.length) { RUN.paper.i++; RUN.paper.revealed = false; } else RUN.step++;
      window.scrollTo(0, 0); return renderLesson(lesson);
    }
  }
  if (RUN && RUN.kind === 'review') {
    const item = RUN.queue[RUN.i];
    if (a === 'card-show') { item.shown = true; return renderReview(); }
    if (a === 'card-grade') {
      const ok = el.dataset.ok === '1';
      if (item.again) { RUN.i++; window.scrollTo(0, 0); return renderReview(); } // a second look is not scored
      RUN.of++; if (ok) RUN.score++;
      noteFollowup(item.key, ok, 'review');
      scheduleItem(item.key, ok);
      if (!ok) { item.ui = startMiss(item.key, 'card', item.lesson); return renderReview(); }
      save(); RUN.i++; window.scrollTo(0, 0); return renderReview();
    }
    if (a === 'card-again') {
      updMiss(item.ui, { again: true }); closeUi(item.ui);
      RUN.queue.push({ key: item.key, type: 'c', lesson: item.lesson, front: item.front, back: item.back, again: true });
      RUN.i++; window.scrollTo(0, 0); return renderReview();
    }
    if (a === 'review-next') { closeUi(item && item.ui); RUN.i++; window.scrollTo(0, 0); return renderReview(); }
    if (a === 'review-continue') { const then = RUN.then; RUN = { kind: 'review-done', review: { score: RUN.score, of: RUN.of } }; return go(then); }
  }
  if (RUN && RUN.kind === 'quiz' && a.startsWith('qz-')) {
    // the mini exam: an answer is only kept here; nothing is marked until she finishes
    const r = RUN, q = r.qs[r.i];
    if (a === 'qz-start') { if (r.stage === 'intro') { r.stage = 'q'; r.i = 0; r.started = Date.now(); window.scrollTo(0, 0); } return renderQuiz(); }
    if (r.stage !== 'q' || !q) return;
    const held = q.type === 'g' ? q.h : q;
    if (a === 'qz-pick') held.pick = Number(el.dataset.k);
    else if (a === 'qz-next') { if (held.pick === undefined) return toast('Pick an answer first. A guess is better than a blank.'); return quizNext(); }
    else if (a === 'qz-back' && r.i > 0) { r.i--; window.scrollTo(0, 0); }
    return renderQuiz();
  }
  if (RUN && RUN.kind === 'quiz' && a === 'quiz-continue' && RUN.then) {
    const then = RUN.then;
    RUN = { kind: 'review-done', review: { score: RUN.qs.filter(itemRight).length, of: RUN.qs.length, quiz: true } };
    return go(then);
  }
  if (RUN && RUN.kind === 'test' && (a.startsWith('test-') || a === 'tq-pick')) {
    const r = RUN, test = r.test;
    const keepTicks = () => { const t = []; document.querySelectorAll('input[data-tpoint]:checked').forEach((cb) => t.push(Number(cb.dataset.tpoint))); r.ticks[r.j] = t; };
    if (a === 'test-start') { r.stage = test.a.length ? 'a' : test.b.length ? 'b' : 'p'; r.i = 0; r.j = 0; r.started = r.started || Date.now(); }
    else if (a === 'tq-pick') { test[r.stage][r.i].h.pick = Number(el.dataset.k); }
    else if (a === 'test-next') { const x = test[r.stage][r.i]; if (x.h.pick === undefined) return toast('Pick an answer first. A guess is better than a blank.'); return testNext(); }
    else if (a === 'test-back') {
      if (r.stage === 'p') { if (r.j > 0) { r.j--; r.revealed = true; } else if (test.b.length) { r.stage = 'b'; r.i = test.b.length - 1; } else if (test.a.length) { r.stage = 'a'; r.i = test.a.length - 1; } }
      else if (r.i > 0) r.i--;
      else if (r.stage === 'b' && test.a.length) { r.stage = 'a'; r.i = test.a.length - 1; }
      window.scrollTo(0, 0);
    }
    else if (a === 'test-reveal') r.revealed = true;
    else if (a === 'test-save-paper') {
      keepTicks();
      if (r.j + 1 < test.paper.length) { r.j++; r.revealed = false; } else r.stage = 'done';
      window.scrollTo(0, 0);
    }
    saveTestDraft();
    return renderTest();
  }
  if (RUN && RUN.kind === 'paper') {
    const meta = lessonMeta(RUN.id), name = ((document.getElementById('pp-name') || {}).value || '').trim().slice(0, 80);
    if (a === 'pp-sat') return paperDone({ paper: name });
    if (a === 'pp-mark') {
      const score = Number((document.getElementById('pp-score') || {}).value), of = Number((document.getElementById('pp-of') || {}).value);
      if (!Number.isFinite(score) || !Number.isFinite(of) || of < 1 || score < 0 || score > of || (document.getElementById('pp-score') || {}).value === '') return toast('Enter your score and what it was out of.');
      const note = ((document.getElementById('pp-note') || {}).value || '').trim().slice(0, 300);
      (S.papers = S.papers || []).push({ id: uid(), t: Date.now(), date: today(), item: RUN.id, paper: name || meta.paperName, calc: !!meta.calc, score, of, note });
      return paperDone({ score, of });
    }
  }
  // settings
  if (a === 'toggle-day') {
    const d = Number(el.dataset.d), set = new Set(S.profile.days);
    if (set.has(d)) { if (set.size === 1) return toast('Keep at least one study day.'); set.delete(d); } else set.add(d);
    S.profile.days = [...set].sort(); save(); return renderSettings();
  }
  if (a === 'add-off') {
    const v = (document.getElementById('off-date') || {}).value;
    if (!v) return toast('Pick a date first.');
    if (!(S.profile.daysOff || []).includes(v)) S.profile.daysOff = (S.profile.daysOff || []).concat(v);
    save(); return renderSettings();
  }
  if (a === 'remove-off') { S.profile.daysOff = S.profile.daysOff.filter((d) => d !== el.dataset.d); save(); return renderSettings(); }
  if (a === 'reset') {
    if (!el.classList.contains('armed')) {
      el.classList.add('armed', 'danger'); el.classList.remove('ghost'); el.textContent = 'Tap again to wipe everything';
      clearTimeout(armTimer); armTimer = setTimeout(() => renderSettings(), 4000); return;
    }
    clearTimeout(armTimer);
    const keep = S.profile;
    S = blankState(); S.profile = Object.assign(S.profile, { name: keep.name, start: keep.start, days: keep.days });
    try { localStorage.removeItem(LS_PLACE); localStorage.removeItem(LS_TEST); } catch (e) { /* nothing to clear */ }
    save(); toast('Progress wiped.'); return go('#/today');
  }
}));
// a physical keyboard types on the keypad (on a computer); the phone's own keyboard never opens for answers
document.addEventListener('keydown', (ev) => {
  if (!KP || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const tag = (document.activeElement && document.activeElement.tagName) || '';
  if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
  const k = ev.key, kind = KP.kind.kind;
  let x = null;
  if (k === 'Enter') { ev.preventDefault(); return guard(KP.submit)(); }
  if (k === 'Backspace') x = 'back';
  else if (k === ' ') x = 'space';
  else if (k === '-' || k === '−') x = '−';
  else if (/^[0-9./]$/.test(k)) x = k;
  else if (kind === 'pf' && (k === '*' || k === 'x' || k === 'X' || k === '^')) x = k === '^' ? '^' : '×';
  else if (kind === 'ratio' && k === ':') x = ':';
  else if (kind === 'expr' && /^[a-zA-Z+()^²]$/.test(k)) x = k;
  else if (kind === 'sf' && /^[*xXeE^]$/.test(k)) x = SF_KEY;
  if (x) { ev.preventDefault(); kpPress(x); }
});
// which kinds of help she opens in the panel after a miss (toggle does not bubble, so listen while capturing)
document.addEventListener('toggle', (ev) => {
  const d = ev.target;
  if (!CUR_UI || !d.matches || !d.matches('.miss details[data-track]')) return;
  const what = d.dataset.track;
  if (what === 'more') CUR_UI.moreOpen = d.open; else CUR_UI.simpleOpen = d.open;
  if (d.open) updMiss(CUR_UI, { [what]: true });
}, true);
document.addEventListener('input', (ev) => { if (ev.target.id === 'own-text' && CUR_UI) CUR_UI.ownDraft = ev.target.value; });
document.addEventListener('change', guard((ev) => {
  const el = ev.target;
  if (RUN && RUN.kind === 'test' && el.matches('input[data-tpoint]')) {
    const t = [];
    document.querySelectorAll('input[data-tpoint]:checked').forEach((cb) => t.push(Number(cb.dataset.tpoint)));
    RUN.ticks[RUN.j] = t; saveTestDraft(); return;
  }
  if (el.dataset.actionChange === 'name') { S.profile.name = el.value.trim().slice(0, 40) || 'Isla'; save(); toast('Saved.'); }
  if (el.dataset.actionChange === 'start' && el.value) { S.profile.start = el.value; save(); toast('Plan start date saved.'); }
}));
window.addEventListener('online', () => { if (!COURSE) return; paintSyncPill(); if (MODE === 'parent') parentFetch(); else scheduleSync(500); });
window.addEventListener('offline', paintSyncPill);
document.addEventListener('visibilitychange', () => {
  if (!COURSE || (MODE === 'student' && !S)) return; // still starting up
  if (document.visibilityState !== 'visible') { if (MODE === 'student' && syncMeta().dirtySince) syncNow(); return; }
  if (MODE === 'parent') return parentFetch();
  const page = (location.hash || '#/today').replace(/^#\/?/, '').split('/')[0];
  if (['today', '', 'plan', 'progress'].includes(page)) route(); // catch up after the phone was asleep or the date changed
  pullAndMerge();
});

/* ---------------- start ---------------- */
function readHashKeys() {
  const m = location.hash.match(/^#(join|parent)=([\w-]{6,})$/);
  if (!m) return null;
  localStorage.setItem(m[1] === 'join' ? LS_KEY : LS_PARENT, m[2]);
  sessionStorage.setItem(SS_LINKED, m[1]);
  history.replaceState(null, '', location.pathname + (m[1] === 'join' ? '#/today' : '#/parent'));
  return m[1];
}
async function boot() {
  readHashKeys();
  loadGate();
  const joined = sessionStorage.getItem(SS_LINKED);
  sessionStorage.removeItem(SS_LINKED);
  COURSE = await loadJSON('course.json');
  if (parentKey() && !studentKey()) MODE = 'parent';
  if (MODE === 'parent') {
    document.getElementById('brand-name').textContent = 'Maths · parent view';
    document.getElementById('sync-pill').hidden = true;
    renderParent();
    await parentFetch();
    clearInterval(parentTimer);
    parentTimer = setInterval(() => parentFetch(), 5 * 60000);
    return;
  }
  S = loadState();
  if (!S.profile.start) { S.profile.start = COURSE.start; save(false); }
  if (S.updatedAt && !syncMeta().lastOk) setSyncMeta({ dirtySince: S.updatedAt });
  window.addEventListener('hashchange', route);
  route();
  paintSyncPill();
  if (joined === 'join') toast('This phone is linked. Progress will be saved to the sheet.');
  setInterval(() => { if (document.visibilityState === 'visible' && navigator.onLine && lockOn() && pageNow() === 'today') refreshGate(false); }, 5 * 60000);
  await pullAndMerge();
}
if ('serviceWorker' in navigator) {
  hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; }
    const page = (location.hash || '#/today').replace(/^#\/?/, '').split('/')[0];
    if (MODE === 'parent' || ['today', '', 'plan', 'progress', 'settings'].includes(page)) location.reload();
    else updateWaiting = true;
  });
}
boot().catch((e) => { report(e); app().innerHTML = `<div class="card"><h2>Could not start</h2><p class="small">${esc(e.message || e)}</p><p class="small muted">Check the internet connection and open the app again.</p></div>`; });
