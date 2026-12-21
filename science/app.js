/* Isla's Science: a daily study app for Cambridge IGCSE Combined Science (0653).
   Everything works offline. Progress lives on the phone and is copied to a Google Sheet when online. */
'use strict';

const VERSION = '20261222-111757';
const LS_STATE = 'isla-science-v1';
const LS_KEY = 'isla-science-key';
const LS_PARENT = 'isla-science-parent';
const LS_SYNC = 'isla-science-sync';
const LS_PARENT_CACHE = 'isla-science-parent-cache';
const LS_TEST = 'isla-science-test-draft'; // a monthly test in progress, so closing the app loses nothing
const LS_GATE = 'isla-maths-gate'; // the laptop lock as the maths sheet last reported it (same site: the maths app writes it, and so does this one)
const LS_MATHS_KEY = 'isla-maths-key'; // the maths app's link on this device, used only to ask the maths sheet about the lock
const LS_MATHS_PARENT = 'isla-maths-parent';
const INTERVALS = [1, 3, 7, 14, 30, 60]; // days until an item comes back, by box
const REVIEW_LIMIT = 8;
const QUIZ_SIZE = 10;
const QUIZ_OLDER = 4; // mini exam questions from older lessons, the ones she finds hardest first

let COURSE = null, S = null, MODE = 'student', RUN = null, CHECKUPS = null, GATE = null;
const LESSONS = {}, TESTS = {};
let hadController = false, updateWaiting = false;

/* ---------------- small helpers ---------------- */
const app = () => document.getElementById('app');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => isoDate(new Date());
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return isoDate(d); };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmt = (s, withYear) => { const d = parseISO(s); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`; };
const fmtTime = (ts) => { const d = new Date(ts); let h = d.getHours(); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${pad(d.getMinutes())}${ap}`; };
const ago = (ts) => {
  if (!ts) return 'never';
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24); return `${d} day${d === 1 ? '' : 's'} ago`;
};
const pct = (a, b) => (b ? Math.round((100 * a) / b) : null);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = (o) => JSON.parse(JSON.stringify(o));
function shuffle(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
const weekStart = (s) => { const d = parseISO(s); const off = (d.getDay() + 6) % 7; d.setDate(d.getDate() - off); return isoDate(d); };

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
async function getTest(id) {
  if (!TESTS[id]) TESTS[id] = await loadJSON(`tests/${id}.json`);
  return TESTS[id];
}
const testMeta = (id) => (COURSE.tests || []).find((t) => t.id === id);

/* ---------------- book page references (Isla's Collins Student's Book, 2nd edition) ---------------- */
const pagesTxt = (r) => (r.to && r.to !== r.from ? `pages ${r.from} to ${r.to}` : `page ${r.from}`);
const bookRefs = (id) => ((lessonMeta(id) || {}).book || []);
function bookLine(id) {
  const refs = bookRefs(id), main = refs.filter((r) => !r.extra), extra = refs.filter((r) => r.extra);
  if (!refs.length) return '';
  const one = (r) => `<b>${esc(r.title)}</b>, ${pagesTxt(r)}`;
  return `<div class="book-ref">${main.length ? `In your book: ${main.map(one).join(', and ')}` : ''}${main.length && extra.length ? '<br>' : ''}${extra.length ? `For the practical paper: ${extra.map(one).join(', and ')}` : ''}</div>`;
}
function bookPractice(id) {
  const ch = bookRefs(id).filter((r) => r.topic), ans = COURSE.book && COURSE.book.answers;
  if (!ch.length) return '';
  return `<p class="small muted" style="margin-top:14px;text-align:center">More practice: the questions in your book's ${ch.map((r) => `${esc(r.title)} chapter (${pagesTxt(r)})`).join(' and ')}.${ans ? ` The book's answers are at the back, ${pagesTxt(ans)}.` : ''}</p>`;
}

/* ---------------- state ---------------- */
function blankState() {
  return { v: 1, created: Date.now(), updatedAt: 0,
    profile: { name: 'Isla', start: null, days: [1, 2, 3, 4, 5], daysOff: [] },
    lessons: {}, items: {}, sessions: [], quizzes: [], checkups: {}, flags: [],
    misses: [], followups: [], opens: [], // what she does after a miss, how it went next time, simulations opened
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
const hasProgress = (s) => s && (Object.keys(s.lessons || {}).length || Object.keys(s.checkups || {}).length || (s.sessions || []).length);

/* ---------------- the laptop lock ----------------
   Andrew's rule (8 December 2026): Isla has all day to do each weekday's maths lesson and science lesson. From
   midnight, if any lesson up to yesterday is still not done in either subject, her laptop loses nearly all of the
   internet until she catches up; these apps, Google and WhatsApp keep working. The maths sheet script works it out
   (reading this app's sheet for science) and switches NextDNS. This app only shows it: it reads what the maths app
   last heard (same site), and asks the maths sheet again itself when this device has the maths link. While the lock
   is on, the plan here follows the lock's own rules: Monday to Friday from the course start, less the days off Dad
   approves (she asks in the maths app), so the plan, the streak and the lock always agree. */
function loadGate() { try { GATE = JSON.parse(localStorage.getItem(LS_GATE)); } catch (e) { GATE = null; } }
function setGate(g) {
  if (g === undefined) return; // an answer without the lock in it says nothing about it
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

/* ---------------- schedule ---------------- */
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
const doneIds = (st = S) => Object.keys(st.lessons).filter((id) => st.lessons[id].done);
const lessonDoneOn = (d, st = S) => (st.sessions || []).some((x) => x.date === d && x.kind === 'lesson');
// lessons she can be asked for: every lesson up to the first one still being written, plus any done past it (as the lock counts)
function canDoCount(st = S) {
  const isDone = (l) => !!(st.lessons[l.id] && st.lessons[l.id].done);
  const stop = COURSE.lessons.findIndex((l) => !l.ready && !isDone(l));
  return COURSE.lessons.filter((l, i) => isDone(l) || stop < 0 || i < stop).length;
}
// lessons due by the end of a day: one per study day from the plan start, never more than are written
const dueBy = (day, st = S) => (day < planStart(st) ? 0 : Math.min(studyDaysBetween(planStart(st), day, st), canDoCount(st)));
function status(st = S) {
  const t = today(), start = planStart(st);
  const done = doneIds(st).length;
  const todayStudy = t >= start && isStudyDay(t, st);
  const todayDone = lessonDoneOn(t, st);
  const upTo = todayStudy && !todayDone ? addDays(t, -1) : t;
  const expected = dueBy(upTo, st);
  return { done, expected, diff: done - expected, todayStudy, todayDone, before: t < start };
}
function statusChip(st = S) {
  const s = status(st);
  if (s.before) return `<span class="chip acc">Starts ${fmt(planStart(st))}</span>`;
  if (s.diff === 0) return '<span class="chip ok">On track</span>';
  if (s.diff > 0) return `<span class="chip ok">${s.diff} ahead</span>`;
  return `<span class="chip ${s.diff <= -3 ? 'bad' : 'warn'}">${-s.diff} behind</span>`;
}
function nextLesson(st = S) { return COURSE.lessons.find((l) => !(st.lessons[l.id] && st.lessons[l.id].done)); }
function projection(st = S) {
  // walk forward through study days, one lesson each, from today (or the start date)
  const remaining = COURSE.lessons.filter((l) => !(st.lessons[l.id] && st.lessons[l.id].done));
  const t = today(), start = planStart(st);
  let d = t < start ? start : t;
  if (lessonDoneOn(t, st) && d === t) d = addDays(d, 1);
  const dates = {};
  let guard = 0;
  for (const l of remaining) {
    while (!isStudyDay(d, st) && guard++ < 2000) d = addDays(d, 1);
    dates[l.id] = d; d = addDays(d, 1);
  }
  const finish = remaining.length ? dates[remaining[remaining.length - 1].id] : (doneIds(st).length ? today() : null);
  return { dates, finish };
}
/* ---------------- streak ----------------
   A day counts when Isla does a new lesson or a monthly test. When no new lesson is waiting for her (the next
   one is still being written, or the course is finished), her review or mini exam counts instead.
   Weekends, days off, breaks and days before the plan starts never break the run, and a session on one of them
   adds a bonus day. Worked out from her history each time, so it is the same on every device. */
const STREAK_MILESTONES = { 5: 'The habit is forming.', 10: 'Double figures.', 15: '', 20: 'This is a real habit now.', 25: '', 30: '', 40: '', 50: 'That is serious consistency.', 60: '', 75: '', 100: 'One hundred. That is how exams get won.', 125: '', 150: '' };
const STREAK_RULES = 'A day counts when you do a new lesson or a monthly test. Days off and breaks never break your streak, and a lesson on one of those days adds a bonus day. If there is no new lesson waiting for you, your review counts instead.';
const plannedDay = (d, st = S) => d >= planStart(st) && isStudyDay(d, st);
const lessonWaiting = (st = S) => { const n = nextLesson(st); return !!(n && n.ready); };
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
  if (s.before && !info.now) return `Your plan starts ${fmt(planStart(st))}. A lesson before then starts your streak early.`;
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
   One per month from January 2027. Each covers the lessons the plan puts in its month (the first one
   also covers December) and falls due once all of them are done, so it follows Isla's real pace. */
const monthTests = (st = S) => (st.quizzes || []).filter((q) => q.kind === 'month');
const weekQuizzes = (st = S) => (st.quizzes || []).filter((q) => q.kind !== 'month');
const testTaken = (id, st = S) => monthTests(st).find((q) => q.test === id);
const allDone = (ids, st = S) => ids.every((id) => st.lessons[id] && st.lessons[id].done);
function testDue(st = S) { return (COURSE.tests || []).find((t) => !testTaken(t.id, st) && t.lessons.length && allDone(t.lessons, st)); }
function nextTest(st = S) { return (COURSE.tests || []).find((t) => !testTaken(t.id, st)); }
function testDate(t, st = S, p = projection(st)) {
  // the day of the test's last lesson: when it was done, or when the plan expects it
  let last = null;
  for (const id of t.lessons) {
    const rec = st.lessons[id];
    const d = rec && rec.done ? rec.done : p.dates[id];
    if (d && (!last || d > last)) last = d;
  }
  return last;
}
const testDraft = () => { try { return JSON.parse(localStorage.getItem(LS_TEST)); } catch (e) { return null; } };

/* ---------------- spaced review ---------------- */
function itemsFor(lesson) {
  return lesson.check.map((_, i) => `${lesson.id}:q${i}`).concat(lesson.cards.map((_, i) => `${lesson.id}:c${i}`));
}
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
  if (!COURSE || !COURSE.api || !studentKey()) { p.hidden = false; p.className = 'sync-pill off'; p.textContent = 'This phone only'; return; }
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
  base.opens = union(base.opens, other.opens);
  base.help = union(base.help, other.help);
  { const f = fun('merge', base.fun, other.fun) || base.fun || other.fun; if (f) base.fun = f; } // her rewards: everything from both copies
  for (const [k, c] of Object.entries(other.checkups || {})) if (!base.checkups[k] || (c.t || 0) > (base.checkups[k].t || 0)) base.checkups[k] = c;
  base.updatedAt = Math.max(a.updatedAt || 0, b.updatedAt || 0);
  return base;
}
async function api(method, payload) {
  if (method === 'GET') {
    const r = await fetch(`${COURSE.api}?a=get&k=${encodeURIComponent(payload.k)}`, { cache: 'no-store' });
    return r.json();
  }
  const r = await fetch(COURSE.api, { method: 'POST', body: JSON.stringify(payload) });
  return r.json();
}
async function syncNow(opts = {}) {
  if (!COURSE || !S || MODE !== 'student' || !COURSE.api || !studentKey()) { paintSyncPill(); return; }
  if (syncing) { syncAgain = true; return; }
  syncing = true;
  const sentAt = S.updatedAt;
  setSyncMeta({ lastTry: Date.now(), dirtySince: syncMeta().dirtySince || S.updatedAt });
  try {
    const j = await api('POST', { k: studentKey(), state: S, summary: buildSummary(S) });
    if (!j.ok) throw new Error(j.error || 'not saved');
    if (j.newer && j.state) {
      S = mergeStates(S, j.state); save(false); syncAgain = true;
    } else if (S.updatedAt === sentAt) {
      setSyncMeta({ lastOk: Date.now(), dirtySince: 0, error: '' });
      if (gateNeedsScience()) refreshGate(false); // a lesson just reached the sheet: the lock can look again now, not in 10 minutes
    } else {
      setSyncMeta({ lastOk: Date.now(), error: '' }); syncAgain = true; // changed while saving: send again
    }
    if (opts.loud) toast('Progress saved to the sheet.');
  } catch (e) {
    setSyncMeta({ error: String(e.message || e) });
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
  const ls = doneIds(st).map((id) => st.lessons[id]).filter((l) => l.checkOf).sort((a, b) => (a.t || 0) - (b.t || 0)).slice(-10);
  const c = ls.reduce((a, l) => [a[0] + l.check, a[1] + l.checkOf], [0, 0]);
  const e = ls.filter((l) => l.examOf).reduce((a, l) => [a[0] + l.exam, a[1] + l.examOf], [0, 0]);
  return { check: pct(c[0], c[1]), exam: pct(e[0], e[1]), n: ls.length };
}
function bySubject(st) {
  const out = {};
  for (const subj of ['Biology', 'Chemistry', 'Physics']) {
    const all = COURSE.lessons.filter((l) => l.subject === subj);
    const done = all.filter((l) => st.lessons[l.id] && st.lessons[l.id].done);
    const c = done.reduce((a, l) => [a[0] + (st.lessons[l.id].check || 0), a[1] + (st.lessons[l.id].checkOf || 0)], [0, 0]);
    out[subj] = { total: all.length, done: done.length, check: pct(c[0], c[1]) };
  }
  return out;
}
function weakSpots(st) {
  const out = [];
  for (const id of doneIds(st)) {
    const l = st.lessons[id], m = lessonMeta(id);
    if (!m || id === 'S00') continue;
    const c = pct(l.check, l.checkOf), e = pct(l.exam, l.examOf);
    const missed = Object.entries(st.items).filter(([k, it]) => k.startsWith(id + ':') && it.box === 0 && it.seen >= 2).length;
    if ((c !== null && c < 60) || (e !== null && e < 50) || missed >= 2) {
      const why = [];
      if (c !== null && c < 60) why.push(`quick check ${l.check}/${l.checkOf}`);
      if (e !== null && e < 50) why.push(`exam question ${l.exam}/${l.examOf}`);
      if (missed >= 2) why.push(`${missed} review questions keep coming back`);
      out.push({ id, title: m.title, subject: m.subject, why: why.join(', ') });
    }
  }
  return out;
}
const topicName = (t) => (COURSE.units && COURSE.units[t]) || COURSE.topics[t] || t;
function checkupGaps(c) {
  return Object.entries(c.topics || {}).filter(([, ok]) => !ok).map(([t]) => topicName(t));
}
function buildSummary(st) {
  const s = status(st), sc = scoreStats(st), p = projection(st), wk = weekCount(st), subj = bySubject(st);
  const si = streakInfo(st), offs = recentDaysOff(st), hs = helpStats(st), lv = levelStats(st);
  const last = (st.sessions || []).filter((x) => x.kind === 'lesson').slice(-1)[0];
  const onPlan = s.before ? `Starts ${fmt(planStart(st), true)}` : s.diff === 0 ? 'On track' : s.diff > 0 ? `${s.diff} lessons ahead` : `${-s.diff} lessons behind`;
  const quiz = weekQuizzes(st).slice(-1)[0];
  const mt = monthTests(st).slice(-1)[0], due = testDue(st), nt = nextTest(st), ntDate = nt && !due ? testDate(nt, st, p) : null;
  const summary = [
    ['Last updated', `${fmt(today(), true)} ${fmtTime(Date.now())}`],
    ['Lessons done', `${s.done} of ${COURSE.lessons.length}`],
    ['Against the plan', onPlan],
    ['Today', s.todayDone ? 'Done' : s.todayStudy ? 'Not done yet' : 'No session planned'],
    ['Streak (study days in a row)', String(si.now)],
    ['Best streak', String(si.best)],
    ['Days off, last 4 weeks', offs.length ? `${offs.length} (${offs.map((d) => fmt(d)).join(', ')})` : 'None'],
    ['This week', `${wk.done} of ${wk.planned} sessions`],
    ['Finish date at this pace', p.finish ? `${fmt(p.finish, true)} (target ${fmt(COURSE.target, true)})` : '-'],
    ['Quick-check score, last 10 lessons', sc.check === null ? '-' : `${sc.check}%`],
    ['Exam questions (self-marked), last 10', sc.exam === null ? '-' : `${sc.exam}%`],
    ['Last mini exam', quiz ? `${quiz.score}/${quiz.of} on ${fmt(quiz.date)}` : '-'],
    ['Last monthly test', mt ? `${mt.title}: ${mt.score}/${mt.of} (${pct(mt.score, mt.of)}%) on ${fmt(mt.date)}` : 'None yet'],
    ['Next monthly test', due ? `${due.title}: ready now` : nt ? `${nt.title}${ntDate ? `, planned for ${fmt(ntDate, true)}` : ''}` : '-'],
    ['Biology lessons', `${subj.Biology.done} of ${subj.Biology.total}`],
    ['Chemistry lessons', `${subj.Chemistry.done} of ${subj.Chemistry.total}`],
    ['Physics lessons', `${subj.Physics.done} of ${subj.Physics.total}`],
    ['Last lesson', last ? `${fmt(last.date)}: ${last.lesson} ${(lessonMeta(last.lesson) || {}).title || ''}` : '-'],
    ['Confusing bits flagged', String((st.flags || []).length)],
    // Andrew (8 Dec 2026): when she does not understand something, she is told to ask for help
    ['Needs help (missed more than once)', openHelp(st).length ? openHelp(st).map((h) => `${h.q} (${(lessonMeta(h.lesson) || {}).title || h.lesson}, since ${fmt(h.date)})`).join('; ') : 'Nothing open'],
    // what she does after a wrong answer, and whether that question was right the next time it came up on a later day
    ...hs.rows.map((r) => [`After a miss: ${r.label.toLowerCase()}`, r.n ? `${r.n} time${r.n === 1 ? '' : 's'}; right next time ${nextTimeTxt(r)}` : '-']),
    ['Questions like it, right first go', hs.twinOf ? `${hs.twinRight} of ${hs.twinOf}` : '-'],
    ['Right but guessed', String(hs.guessed)],
    ['Reading time per lesson (Plain / Exam / In depth)', lv ? `${lv.avg.map((m) => m.toFixed(1)).join(' / ')} min, last ${lv.n} lesson${lv.n === 1 ? '' : 's'}${lv.back ? `; went back to a simpler level in ${lv.back}` : ''}` : '-'],
    ['Simulations opened', String((st.opens || []).filter((o) => o.kind === 'sim').length)],
    ['App version', VERSION],
  ];
  for (const k of ['biology', 'chemistry', 'physics']) {
    const c = st.checkups[k];
    summary.push([`Check-up: ${k}`, c ? `${c.score}/${c.of} on ${fmt(c.date)}` : 'Not done yet']);
  }
  const sessions = (st.sessions || []).filter((x) => x.kind === 'lesson').slice().reverse().map((x) => [
    fmt(x.date, true), x.lesson, (lessonMeta(x.lesson) || {}).title || '',
    x.review ? `${x.review.score}/${x.review.of}` : '-', x.check != null ? `${x.check}/${x.checkOf}` : '-',
    x.examOf ? `${x.exam}/${x.examOf}` : '-', String(x.minutes || ''),
  ]);
  const checkups = Object.entries(st.checkups || {}).map(([k, c]) => [fmt(c.date, true), k, `${c.score}/${c.of}`, checkupGaps(c).join('; ')]);
  const quizzes = (st.quizzes || []).slice().reverse().map((q) => (q.kind === 'month'
    ? [fmt(q.date, true), q.title || 'Monthly test', `${q.score}/${q.of} (${pct(q.score, q.of)}%): multiple choice ${q.mcq}/${q.mcqOf}, written ${q.written}/${q.writtenOf}`]
    : [fmt(q.date, true), 'Mini exam', `${q.score}/${q.of}`]));
  const flags = (st.flags || []).slice().reverse().map((f) => [fmt(f.date, true), f.lesson, f.where, f.note]);
  return { summary, sessions, checkups, quizzes, flags };
}

/* ---------------- routing ---------------- */
function setTab(name) {
  document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === name));
}
function route() {
  if (/^#(join|parent)=/.test(location.hash)) { readHashKeys(); location.reload(); return; } // link opened in a tab that already had the app
  const parts = (location.hash || '#/today').replace(/^#\/?/, '').split('/');
  const [page, arg] = parts;
  document.body.classList.toggle('in-run', ['lesson', 'review', 'quiz', 'checkup', 'test'].includes(page));
  window.scrollTo(0, 0);
  loadGate(); // the maths app may have heard something newer about the lock
  if (MODE === 'parent') return renderParent();
  fun('sync'); if (page !== 'fun') fun('stop'); // her rewards: catch up with the other app's copy; a slalom run ends when she leaves its page
  if (updateWaiting && ['today', 'plan', 'progress', 'settings', ''].includes(page)) { location.reload(); return; }
  if (!['lesson', 'review', 'quiz', 'checkup', 'test'].includes(page)) RUN = null;
  switch (page) {
    case 'plan': setTab('plan'); return renderPlan();
    case 'progress': setTab('progress'); return renderProgress();
    case 'settings': setTab('settings'); return renderSettings();
    case 'lesson': return guard(openLesson)(arg);
    case 'review': return guard(openReview)();
    case 'quiz': return guard(openQuiz)();
    case 'checkup': return guard(openCheckup)(arg);
    case 'test': return guard(openTest)(arg);
    case 'fun': if (typeof FUN !== 'undefined') { setTab('today'); return fun('page'); } // the slalom and its gear; without the file, Today
    // falls through
    default: setTab('today'); return renderToday();
  }
}
const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

/* ---------------- Today ---------------- */
function renderToday() {
  loadGate(); // the maths app may have heard something newer about the lock
  const t = today(), due = dueCount();
  // a study day with nothing to do (no new lesson written yet and no review due) still counts, so the streak never breaks for that
  const si0 = streakInfo();
  if (!si0.today && si0.todayPlanned && !lessonWaiting() && !due) {
    S.sessions.push({ id: uid(), t: Date.now(), date: t, kind: 'review', noLesson: true, score: 0, of: 0, auto: true }); save();
  }
  const s = status(), next = nextLesson(), br = breakOn(t);
  const cu = ['biology', 'chemistry', 'physics'];
  const cuDone = cu.filter((k) => S.checkups[k]);
  let main = '';
  if (!next) {
    main = `<div class="card feature"><h2>Every lesson is done</h2><p>That is the whole course. From here it is review and past papers. Keep the daily review going.</p>
      ${due ? `<div class="row" style="margin-top:14px"><a class="btn" href="#/review">Review ${due} questions</a></div>` : ''}</div>`;
  } else if (!next.ready) {
    main = `<div class="card"><h2>Next lesson coming soon</h2><p class="muted">${esc(next.id)} ${esc(next.title)} is still being written. Keep your review going in the meantime.</p>
      ${due ? `<div class="row" style="margin-top:12px"><a class="btn small" href="#/review">Review ${Math.min(due, REVIEW_LIMIT)} questions</a></div>
        <p class="tiny muted" style="margin-top:8px">Until it arrives, your review counts for your streak.</p>` : ''}</div>`;
  } else if (s.todayDone) {
    main = `<div class="card feature"><h2>Done for today ✓</h2><p>Nice work. Your next lesson is <b>${esc(next.title)}</b>.</p>
      <div class="row" style="margin-top:14px"><a class="btn ghost small" href="#/lesson/${next.id}">Get ahead: do it now</a>
      ${due ? `<a class="btn ghost small" href="#/review">Review ${due} more</a>` : ''}</div></div>`;
  } else {
    const planned = s.todayStudy;
    const head = s.before ? `Your plan starts ${fmt(startDate())}` : br ? `${esc(br.label)}: nothing due` : planned ? 'Today' : 'No session planned today';
    const note = s.before ? 'You can start early. Anything you do now puts you ahead.' : br ? 'Enjoy the break. A lesson now just puts you ahead.' : planned ? '' : 'You can still do one now to get ahead.';
    const rev = Math.min(dueCount(), REVIEW_LIMIT), quiz = quizReady();
    main = `<div class="card feature">
      <div class="step-label">${head}</div>
      <h2><span class="subj ${next.subject}"></span> ${esc(next.title)}</h2>
      <p class="muted small">${esc(next.subject === 'Start' ? 'Start here' : next.subject)} · about ${next.minutes} minutes${next.ext ? ' · includes Extended content' : ''}</p>
      ${(next.book || []).filter((r) => !r.extra).length ? `<p class="tiny muted" style="margin-top:4px">In your book: ${(next.book || []).filter((r) => !r.extra).map((r) => `${esc(r.title)}, ${pagesTxt(r)}`).join(', and ')}</p>` : ''}
      ${note ? `<p class="small" style="margin-top:8px">${note}</p>` : ''}
      <ol class="small" style="margin-top:10px">
        ${quiz ? `<li>Mini exam: ${QUIZ_SIZE} questions on your last few lessons and the older ones you have found harder, marked at the end (about 10 minutes)</li>`
          : rev ? `<li>Review: ${rev} questions on earlier lessons (about ${Math.max(2, Math.round(rev * 0.4))} minutes)</li>` : ''}
        <li>New lesson: Plain English, Exam level, In depth</li>
        <li>Five quick questions and one exam question</li>
      </ol>
      <button class="btn full" style="margin-top:14px" data-action="start-session">Start ${planned || s.before ? "today's session" : 'a lesson'}</button>
      ${planned && !lockOn() ? `<div class="row between" style="margin-top:6px"><button class="link dim small" data-action="day-off">Taking today off (ski day or trip)</button></div>` : ''}
    </div>`;
  }
  const checkCard = cuDone.length < 3 ? `<div class="card">
      <h2>Before you start: three check-ups</h2>
      <p class="small">Twelve questions per subject, about 10 minutes each. They show what you already know, so the app knows where to focus. "Not sure" is a perfectly good answer: it is not a test.</p>
      <div class="row" style="margin-top:12px">${cu.map((k) => S.checkups[k]
        ? `<span class="chip ok">${k[0].toUpperCase() + k.slice(1)} ✓ ${S.checkups[k].score}/${S.checkups[k].of}</span>`
        : `<a class="btn soft small" href="#/checkup/${k}">${k[0].toUpperCase() + k.slice(1)}</a>`).join('')}</div>
    </div>` : '';
  const tdue = testDue();
  let testCard = '';
  if (tdue && !tdue.file) {
    testCard = `<div class="card"><h2>${esc(tdue.title)}</h2><p class="small muted">You have done every lesson it covers, but the test itself is still being written. It appears here as soon as it is ready.</p></div>`;
  } else if (tdue) {
    const draft = testDraft(), going = draft && draft.id === tdue.id && draft.stage !== 'intro';
    testCard = `<div class="card feature"><div class="step-label">Monthly test</div><h2>${esc(tdue.title)} is ready</h2>
      <p class="small">The real exam format: multiple choice first, then written questions you mark yourself. ${tdue.marks} marks, about ${tdue.minutes} minutes. Best done in one go, with no notes. A calculator is fine.</p>
      <p class="small muted" style="margin-top:6px">It covers ${esc(tdue.covers ? tdue.covers.charAt(0).toLowerCase() + tdue.covers.slice(1) : 'this month\'s lessons')}, and stands in for your next mini exam.</p>
      <a class="btn small" style="margin-top:12px" href="#/test/${tdue.id}">${going ? 'Carry on with the test' : 'Start the test'}</a></div>`;
  }
  const sinceQuiz = lessonsSinceQuiz();
  // while a monthly test is waiting it stands in for the mini exam, so there are never two tests at once
  const quizCard = quizReady() ? `<div class="card"><h2>Mini exam ready</h2>
      <p class="small">${QUIZ_SIZE} multiple choice questions on your last ${sinceQuiz.length} lessons, plus older topics you have found harder. Answers are shown at the end, like the real thing. About 10 minutes. It comes before your next new lesson.</p>
      <a class="btn soft small" style="margin-top:12px" href="#/quiz">Start the mini exam</a></div>` : '';
  const p = projection(), wk = weekCount();
  app().innerHTML = `
    <section class="hello"><h1>Kia ora, ${esc(S.profile.name || 'Isla')}</h1>
      <p class="sub">${fmt(t)} ${statusChip()}</p></section>
    ${lockCard()}
    ${streakCard()}
    ${main}${helpTodayCard()}${checkCard}${testCard}${quizCard}${fun('todayCard')}
    <div class="kpis section">
      <div class="kpi"><b>${s.done}</b><span>of ${COURSE.lessons.length} lessons</span></div>
      <div class="kpi"><b>${wk.done}${wk.planned ? '/' + wk.planned : ''}</b><span>this week</span></div>
      <div class="kpi"><b>${p.finish ? fmt(p.finish).replace(/^\w+ /, '') : '-'}</b><span>finish at this pace</span></div>
    </div>`;
  paintedOff = approvedOff().join(',');
  // the lock card catches up by itself; with no lock heard of yet, ask once per opening (the lock may have just been switched on)
  if (navigator.onLine && (lockOn() ? Date.now() - (GATE.got || 0) > 5 * 60000 : !gateAsked)) { gateAsked = true; refreshGate(false); }
}
const quizReady = () => !testDue() && lessonsSinceQuiz().length >= 5;

/* ---------------- the lock card ----------------
   What the maths sheet last said about the laptop lock, how old that is, and what keeps tomorrow open. It catches
   up by itself: after a science lesson reaches the sheet, every 5 minutes while Today is open, and when the app comes
   back to the front. Asking the sheet needs the maths link on this device; without it, it shows what the maths app
   last heard. Days off are asked for in the maths app, where Dad approves them. */
let gateBusy = false, gateRetry = null, gateTries = { n: 0, done: -1 }, gateAsked = false;
const mathsKey = () => localStorage.getItem(MODE === 'parent' ? LS_MATHS_PARENT : LS_MATHS_KEY);
const pageNow = () => (location.hash || '#/today').replace(/^#\/?/, '').split('/')[0] || 'today';
const gateSci = () => (lockOn() && GATE.info ? (GATE.info.subjects || []).find((x) => x.id === 'science') : null);
// the lock last heard fewer science lessons than this device has done, or heard nothing today
const gateNeedsScience = () => lockOn() && (GATE.today !== lockDay() || (gateSci() && !gateSci().error && (gateSci().done || 0) < doneIds().length));
async function refreshGate(loud) {
  if (!COURSE || !COURSE.mathsApi || !mathsKey() || gateBusy) return;
  gateBusy = true; paintLock();
  try {
    if (MODE === 'student' && syncMeta().dirtySince) await syncNow(); // the maths sheet reads science from this app's sheet, so that goes first
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 30000);
    const r = await fetch(`${COURSE.mathsApi}?a=gate&k=${encodeURIComponent(mathsKey())}`, { cache: 'no-store', signal: ctl.signal });
    clearTimeout(timer);
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'no answer');
    setGate(j.gate);
    if (loud) toast(!lockOn() ? 'The lock is not switched on.' : GATE.open === false ? 'Checked: still locked. See what is left below.' : 'Checked: your laptop is open.');
    // the sheet looks afresh at most once a minute: if it has not seen today's lesson yet, ask once or twice more
    if (MODE === 'student' && gateNeedsScience()) {
      const d = doneIds().length;
      if (gateTries.done !== d) gateTries = { n: 0, done: d };
      if (gateTries.n++ < 2) { clearTimeout(gateRetry); gateRetry = setTimeout(() => refreshGate(false), 65000); }
    }
  } catch (e) {
    if (loud) toast('Could not reach the maths sheet just now. Try again in a minute.');
  }
  gateBusy = false;
  paintLock();
}
let paintedOff = ''; // the approved days off Today was drawn with
function paintLock() {
  if (MODE === 'parent') return renderParent();
  const el = document.getElementById('lock-status'), offNow = approvedOff().join(',');
  if (el && lockOn() && offNow === paintedOff) { el.innerHTML = lockStatusHTML(); el.closest('.lock').className = lockClass(); }
  else if (pageNow() === 'today' && (!!el !== lockOn() || offNow !== paintedOff)) renderToday(); // switched on or off, or a day off approved: redraw Today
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
function sciRow(s) {
  // science as this device has it right now, which can be newer than the lock's last look (never less than the lock saw)
  if (s.id !== 'science' || s.error || MODE !== 'student') return s;
  const day = lockDay(), ids = doneIds(), done = Math.max(ids.length, s.done || 0), extra = done - (s.done || 0);
  const didToday = Math.max(s.didToday || 0, ids.filter((id) => lessonLockDay(S.lessons[id]) === day).length);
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
  // Dad's rewards, as he set them in the maths parent view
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
  const g = GATE, n = lockNow(), subs = n.subs.map(sciRow), ok = subs.filter((s) => !s.error);
  const left = ok.reduce((a, s) => a + (s.leftTonight || 0), 0);
  const need = ok.filter((s) => s.locks).map((s) => `one ${s.name.toLowerCase()} lesson`).join(' and ');
  const mathsLeft = ok.some((s) => s.id === 'maths' && (s.locks || s.leftTonight));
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
  const canCheck = !!(COURSE.mathsApi && mathsKey());
  return `<div class="row between"><h2>${esc(head)}</h2>${n.known && !n.before ? `<span class="chip ${n.shut ? 'bad' : 'ok'}">${n.shut ? 'Locked' : 'Open'}</span>` : ''}</div>
    <p class="small">${body}</p>${offToday}${lines}${n.known && !n.before && n.daily ? lockMoreHTML(subs) : ''}
    ${g.error && n.known ? '<p class="tiny muted">The lock could not be switched the last time it tried. It tries again every 10 minutes.</p>' : ''}
    <div class="row between lock-foot"><span class="tiny muted">Checked ${g.infoAt ? ago(g.infoAt) : 'not yet'}${g.infoAt && Date.now() - g.infoAt > 30 * 60000 ? ' (could be out of date)' : ''}</span>
      <span class="row">${mathsLeft || !canCheck ? '<a class="btn small ghost" href="/maths/">Open maths</a>' : ''}${canCheck ? `<button class="btn small soft" data-action="gate-check" ${gateBusy ? 'disabled' : ''}>${gateBusy ? 'Checking…' : 'Check now'}</button>` : ''}</span></div>
    ${canCheck ? '<p class="tiny muted">Did a lesson in the other app? Tap Check now.</p>' : '<p class="tiny muted">The maths app has the latest on the lock.</p>'}`;
}
function lockCard() {
  if (!lockOn()) return '';
  return `<div class="${lockClass()}"><div id="lock-status">${lockStatusHTML()}</div>
    <div class="ask-off"><a class="link small" href="/maths/">Need a day off? Ask Dad in the maths app</a>
      <p class="tiny muted" style="margin-top:2px">Days off go through Dad now. Once he approves one, it is a day off in both apps and your laptop stays open. A day you have banked needs no asking: just skip it.</p></div></div>`;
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
  const n = lockNow(), subs = n.subs.map(sciRow), me = subs.find((s) => s.id === 'science' && !s.error), m = subs.find((s) => s.id === 'maths' && !s.error);
  const other = m && m.locks ? 'Your laptop still needs one maths lesson to open.' : m && m.leftTonight ? 'One maths lesson today keeps it open tomorrow too.' : '';
  const first = n.shut && !n.hand && !other ? 'That science lesson is what your laptop needed. It opens within a few minutes, once the sheet has your progress.'
    : 'Science is done for today, so it will not lock your laptop tomorrow.';
  const more = !me || !n.daily ? '' : me.backlog ? ` ${plural(me.backlog, 'science lesson')} still in your backlog: another lesson today takes one off.`
    : me.banked ? ` You have ${plural(me.banked, 'science day')} banked.` : '';
  return `<div class="callout ${other ? 'remember' : 'tip'}" style="text-align:left">${first}${other ? ` ${other}` : ''}${more}</div>`;
}
function lessonsSinceQuiz() {
  const last = (S.quizzes || []).slice(-1)[0]; // a monthly test counts as that week's quiz
  const since = last ? last.t : 0;
  return doneIds().filter((id) => (S.lessons[id].t || 0) > since && id !== 'S00');
}

/* ---------------- lesson runner ---------------- */
const STEPS = ['Plain English', 'Exam level', 'In depth', 'Must know', 'Quick check', 'Exam question', 'Done'];
async function startSession() {
  const next = nextLesson();
  if (!next || !next.ready) return;
  const target = `#/lesson/${next.id}`;
  if (!(await preLesson(target))) { RUN = null; go(target); }
}
async function preLesson(target) {
  // Andrew (8 December 2026): lots of going back over what she has learned. So before every new lesson, however she
  // gets to it: the mini exam when it is ready, otherwise the review that is due. Returns false when neither is.
  if (quizReady()) { RUN = { kind: 'pre-quiz', then: target }; go('#/quiz'); return true; }
  const due = dueItems();
  if (!due.length) return false;
  const queue = await buildReviewQueue(due);
  if (!queue.length) return false;
  RUN = { kind: 'review', queue, i: 0, score: 0, of: 0, then: target, inSession: true };
  go('#/review');
  return true;
}
async function openLesson(id) {
  const meta = lessonMeta(id);
  if (!meta || !meta.ready) { toast('That lesson is not ready yet.'); return go('#/today'); }
  const fresh = !RUN || !((RUN.kind === 'lesson' && RUN.id === id) || RUN.kind === 'review-done');
  if (fresh && !(S.lessons[id] && S.lessons[id].done) && (await preLesson(`#/lesson/${id}`))) return;
  const lesson = await getLesson(id);
  if (!RUN || RUN.kind !== 'lesson' || RUN.id !== id) {
    const carried = RUN && RUN.kind === 'review-done' ? RUN.review : null;
    RUN = { kind: 'lesson', id, step: 0, q: 0, answers: [], exam: 0, examScores: [], examText: [], revealed: false,
      started: Date.now(), review: carried, repeat: !!(S.lessons[id] && S.lessons[id].done), saved: false,
      ui: [], guessed: [], levelMs: [0, 0, 0], levelAt: Date.now(), back: 0 };
  }
  renderLesson(lesson);
}
function runHead(lesson, stepName) {
  const meta = lessonMeta(lesson.id);
  return `<div class="run-head">
    <div class="row between"><a class="back" href="#/today">← Today</a>
      <span class="chip ${meta.subject}"><span class="subj ${meta.subject}"></span>${esc(meta.subject === 'Start' ? 'Start here' : meta.subject)}</span></div>
    <h1>${esc(lesson.title)}</h1>
    <div class="dots">${STEPS.map((_, i) => `<i class="${i < RUN.step ? 'done' : i === RUN.step ? 'on' : ''}"></i>`).join('')}</div>
  </div>
  ${RUN.step <= 2 ? `<div class="levels" role="group" aria-label="Explanation level">${STEPS.slice(0, 3).map((n, i) => `<button type="button" class="${i === RUN.step ? 'on' : ''}" aria-pressed="${i === RUN.step}" data-action="level" data-l="${i}">${n}</button>`).join('')}</div>
    ${RUN.repeat ? '<p class="tiny muted" style="margin:-6px 0 12px">Practice run, your scores stay as they were.</p>' : ''}`
  : `<div class="step-label">${esc(stepName)}${RUN.repeat && RUN.step < 6 ? ' · practice run, your scores stay as they were' : ''}</div>`}`;
}
function explainSimply(id, link, open) {
  // the lesson's Plain English layer, folded away under a wrong answer, so being unsure always has a way back to basics
  const l = LESSONS[id];
  if (!l || !l.layers || !l.layers.simple) return '';
  return `<details class="explain" data-track="simple" ${open ? 'open' : ''}><summary>Explain it simply</summary><div class="prose">${l.layers.simple}</div>
    <p class="tiny muted" style="margin-top:8px">From <b>${esc(l.title)}</b>.${link ? ` <a href="#/lesson/${l.id}">Open the whole lesson</a>` : ''}</p></details>`;
}
function firstPerLesson(rows, idOf) {
  const seen = new Set();
  return rows.map((r) => { const id = idOf(r); const first = !seen.has(id); seen.add(id); return first; });
}

/* ---------------- help after a wrong answer ----------------
   Isla's feedback (3 Dec 2026): after a wrong answer the app moved on too fast. Now a wrong answer, or "Right, but
   I guessed", opens a panel: Step by step, Explain it simply, Try one like it, Put it in my own words, and a Move on
   button that is only ever her choice. Each miss is logged in S.misses as it happens and updated as she uses the
   panel; the next time that question comes up on a later day, S.followups records whether she got it right, so the
   Progress page and the sheet can show which kind of help is working for her. */
let CUR_UI = null, CUR_Q = null, CUR_RENDER = null; // the panel on screen, its question, and how to redraw that screen
const plain = (h) => String(h || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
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

/* ---------------- needs help ----------------
   Andrew (8 December 2026): if she does not understand something, explain it further or tell her to ask for help.
   The panel after a miss is the further explanation. When that has not been enough (the same question missed on two
   different days, or missed and then the one like it missed too) it goes on her Needs help list, with a plain "ask
   for help" message. The list shows on Today, Progress, the parent view and the sheet. An item comes off by itself
   once she gets it right on two later days, or when she taps Sorted after someone has been through it with her.
   The maths app does the same. */
const openHelp = (st = S) => (st.help || []).filter((h) => !h.done);
function helpLabel(key) {
  const [id, ref = ''] = key.split(':'), n = Number(ref.slice(1));
  if (id[0] === 'T') { const t = TESTS[id.slice(1)], q = t && t.mcq[n]; return q ? plain(q.q).slice(0, 160) : 'A question from a monthly test'; }
  const l = LESSONS[id];
  if (l && ref[0] === 'q' && l.check[n]) return plain(l.check[n].q).slice(0, 160);
  if (l && ref[0] === 'c' && l.cards[n]) return plain(l.cards[n].front).slice(0, 160);
  return (lessonMeta(id) || {}).title || id;
}
function flagHelp(key, lesson, why) {
  if (!key || openHelp().some((x) => x.key === key)) return;
  (S.help = S.help || []).push({ id: uid(), t: Date.now(), date: today(), key, q: helpLabel(key), why, lesson: lesson || key.split(':')[0], right: [] });
}
function missedTwin(ui) {
  const m = ui && missRec(ui.missId);
  if (m) { flagHelp(m.key, m.lesson, 'Missed it, then the one like it too'); save(); }
}
function helpList(st, parent) {
  return `<ul class="list">${openHelp(st).map((h) => { const m = lessonMeta(h.lesson);
    return `<li><span class="grow small"><b>${esc(h.q)}</b><br><span class="muted">${m ? `${esc(m.title)} · ` : ''}${esc(h.why)} · since ${fmt(h.date)}${(h.right || []).length ? ` · right on ${fmt(h.right[0])}, once more takes it off` : ''}</span></span>
      ${parent ? '' : `<span class="help-btns">${m && m.ready ? `<a class="btn small ghost" href="#/lesson/${m.id}">Lesson</a>` : ''}<button class="btn small soft" data-action="help-sorted" data-id="${h.id}">Sorted</button></span>`}</li>`; }).join('')}</ul>`;
}
function helpTodayCard() {
  const n = openHelp().length;
  if (!n) return '';
  return `<div class="card needs-help"><h2>Needs help (${n})</h2>
    <p class="small">${n === 1 ? 'This has' : 'These have'} caught you out more than once. Ask Dad, Mum, your teacher or a friend to go through ${n === 1 ? 'it' : 'them'} with you. Each one comes off by itself once you get it right on two more days, or tap Sorted once someone has explained it and it makes sense.</p>
    ${helpList(S, false)}</div>`;
}
function needsHelpCard(st, parent) {
  const open = openHelp(st), recent = (st.help || []).filter((h) => h.done && h.done >= addDays(today(), -30));
  if (!open.length && !recent.length) return '';
  return `<div class="card needs-help"><h2>Needs help</h2>
    ${open.length ? `<p class="small muted">Missed on two different days, or missed and then the one like it missed too. ${parent ? `Worth going through with ${esc(st.profile.name || 'Isla')}.` : 'Ask someone to go through these with you.'}</p>${helpList(st, parent)}` : '<p class="small muted">Nothing open right now.</p>'}
    ${recent.length ? `<p class="small" style="margin-top:8px">Sorted in the last month: ${recent.map((h) => `${esc(h.q)} <span class="muted">(${fmt(h.done)}, ${esc(h.how || 'sorted')})</span>`).join('; ')}</p>` : ''}</div>`;
}
function twinFor(t) {
  if (!t) return null;
  const order = shuffle([0, 1, 2, 3]);
  return { q: t.q, options: order.map((k) => t.options[k]), answer: order.indexOf(t.answer), why: t.why };
}
const guessLink = () => '<div class="guess-row"><button class="link dim small" data-action="guessed">Right, but I guessed</button></div>';
function missPanel(ui, q, lessonId, nav) {
  const tw = q.twin, picked = !!tw && ui.twinPick !== undefined, twinRight = picked && ui.twinPick === tw.answer;
  let twin = '';
  if (tw && ui.twinShown) {
    twin = `<div class="twin"><div class="q-count">One like it</div><div class="q-text">${tw.q}</div>
      <div class="opts">${tw.options.map((o, k) => {
        const cls = picked ? (k === tw.answer ? 'right' : k === ui.twinPick ? 'wrong' : '') : '';
        return `<button class="opt ${cls}" data-action="m-twin-pick" data-k="${k}" ${picked ? 'disabled' : ''}><span class="k">${'ABCD'[k]}</span><span>${o}</span></button>`;
      }).join('')}</div>
      ${picked ? `<div class="why"><b class="${twinRight ? 'ok' : 'bad'}">${twinRight ? 'Right. You have got it.' : 'Not quite.'}</b> ${tw.why}
        ${twinRight ? '' : `<p class="small" style="margin-top:6px">${q.more ? 'The step by step is open above: read it through once, slowly.' : 'Explain it simply is open above: read it through once.'} Then try putting it in your own words.</p>`}</div>` : ''}</div>`;
  }
  let own = '';
  if (ui.ownOpen) {
    own = ui.ownText === undefined
      ? `<div class="own"><label class="lab small" for="own-text">In your own words: why is the answer “${q.options[q.answer]}”?</label>
        <textarea id="own-text" rows="3" placeholder="One or two sentences, as if you were explaining it to a friend.">${esc(ui.ownDraft || '')}</textarea>
        <button class="btn small soft" style="margin-top:8px" data-action="m-own-check">Compare with the explanation</button></div>`
      : `<div class="own"><p class="small"><b>You wrote:</b> ${esc(ui.ownText)}</p><p class="small" style="margin-top:6px"><b>The explanation:</b> ${q.why}</p>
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
    ${helpNow ? '<div class="callout trap"><b>Ask for help with this one.</b> It has caught you out more than once, so it is on your Needs help list. Ask Dad, Mum, your teacher or a friend to go through it with you. Read the explanation below first, then show them where it stops making sense.</div>' : ''}
    ${q.more ? `<details class="explain step" data-track="more" ${ui.moreOpen ? 'open' : ''}><summary>Step by step</summary><div class="prose">${q.more}</div></details>` : ''}
    ${explainSimply(lessonId, nav.link, ui.simpleOpen)}
    ${twin}${own}
    <div class="step-nav col">${btns.join('')}</div></div>`;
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
  const h = helpStats(st), lv = levelStats(st), sims = (st.opens || []).filter((o) => o.kind === 'sim').length;
  if (!h.total && !lv && !sims) return '';
  const name = parent ? esc(st.profile.name || 'Isla') : 'you';
  return `<div class="card helps"><h2>What's helping</h2>
    ${h.total ? `<p class="small muted">After a wrong answer or a guess: what ${name} did, and how it went the next time that question came up on a later day.</p>
      <div class="tbl"><table><thead><tr><th>After a miss</th><th>Times</th><th>Right next time</th></tr></thead><tbody>
      ${h.rows.filter((r) => r.n).map((r) => `<tr><td>${r.label}</td><td>${r.n}</td><td>${nextTimeTxt(r)}</td></tr>`).join('')}</tbody></table></div>
      ${h.twinOf ? `<p class="small">Questions like it, right first go: <b>${h.twinRight} of ${h.twinOf}</b>.</p>` : ''}
      ${h.guessed ? `<p class="small">Right but guessed: <b>${h.guessed}</b>. Those come back the next day, like a miss.</p>` : ''}` : ''}
    ${lv ? `<p class="small">Reading time per lesson, last ${lv.n}: Plain English <b>${minTxt(lv.avg[0])}</b>, Exam level <b>${minTxt(lv.avg[1])}</b>, In depth <b>${minTxt(lv.avg[2])}</b>.${lv.back ? ` Went back to a simpler level in ${lv.back} of them.` : ''}</p>` : ''}
    ${sims ? `<p class="small">Simulations opened: <b>${sims}</b>.</p>` : ''}
    ${h.own.length ? `<h3>In ${parent ? `${name}'s` : 'your'} own words</h3><ul class="result-list">${h.own.map((m) => `<li><div class="tiny muted">${fmt(m.date)} · ${esc((lessonMeta(m.lesson) || {}).title || m.lesson)}${m.rate !== undefined ? ` · rated it ${['not really', 'partly', 'spot on'][m.rate]}` : ''}</div>
      ${m.q ? `<div class="small" style="margin-top:2px"><b>${esc(m.q)}</b></div>` : ''}<div class="small" style="margin-top:2px">${esc(m.own)}</div></li>`).join('')}</ul>` : ''}
    <p class="tiny muted" style="margin-top:10px">Early days. A row needs about 10 next times before its number means much, and one miss can use several kinds of help, so the rows overlap.</p></div>`;
}
function tryCard(t) {
  // a guided PhET simulation at the end of Plain English: a few things to do, then one thing to notice
  return `<div class="card try"><div class="row"><span class="chip acc">Try it</span><b>${esc(t.title)}</b></div>
    <ol class="small" style="margin-top:10px">${t.steps.map((s) => `<li>${s}</li>`).join('')}</ol>
    <a class="btn soft full" style="margin-top:12px" href="${esc(t.url)}" target="_blank" rel="noopener" data-action="sim-open" data-sim="${esc(t.sim)}">Open the simulation ↗</a>
    <p class="small" style="margin-top:12px"><b>Then:</b> ${t.q}</p>
    <details class="how"><summary class="link small">Show the answer</summary><p class="small">${t.a}</p></details>
    <p class="tiny muted" style="margin-top:8px">A free simulation from PhET, University of Colorado Boulder. It needs internet and opens in a new tab, so come back here when you are done.</p></div>`;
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
function flagBox(where) {
  return `<details class="flag-box"><summary class="link dim small">Something here doesn't make sense</summary>
    <textarea id="flag-note" rows="3" placeholder="What is confusing? Even 'all of it' is useful."></textarea>
    <button class="btn small soft" style="margin-top:8px" data-action="flag" data-where="${esc(where)}">Send</button></details>`;
}
function renderLesson(lesson) {
  const st = RUN.step;
  let body = '';
  if (st <= 2) {
    const key = ['simple', 'exam', 'deep'][st];
    const intro = st === 2 ? (lesson.hasExt
      ? '<div class="callout remember"><b>Stretch</b> Parts marked Extended are needed for grades above C. Read them, even if they feel hard at first.</div>'
      : '<div class="callout note">Going deeper: the why behind it, and the traps.</div>') : '';
    const nextLabel = ['Next: Exam level', 'Next: In depth', 'Next: Must know'][st];
    body = `${st === 0 ? bookLine(lesson.id) : ''}${intro}<div class="prose">${lesson.layers[key]}</div>
      ${st === 0 && lesson.try ? tryCard(lesson.try) : ''}
      <div class="step-nav">${st > 0 ? '<button class="btn ghost" data-action="step" data-d="-1">Back</button>' : ''}<button class="btn" data-action="step" data-d="1">${nextLabel} →</button></div>
      ${flagBox(STEPS[st])}`;
  } else if (st === 3) {
    body = `<p class="small muted">Read each one out loud once. These come back in your reviews.</p>
      <ul class="mustknow" style="margin-top:10px">${lesson.mustknow.map((m) => `<li>${m}</li>`).join('')}</ul>
      <div class="step-nav"><button class="btn ghost" data-action="step" data-d="-1">Back</button><button class="btn" data-action="step" data-d="1">Next: Quick check →</button></div>`;
  } else if (st === 4) {
    const i = RUN.q, q = lesson.check[i], a = RUN.answers[i], ui = (RUN.ui || [])[i];
    const answered = a !== undefined, ok = a === q.answer;
    const nextLabel = i + 1 < lesson.check.length ? 'Next question →' : 'Next: Exam question →';
    CUR_Q = q; CUR_UI = ui || null; CUR_RENDER = () => renderLesson(lesson);
    body = `<div class="q-count">Question ${i + 1} of ${lesson.check.length}</div>
      <div class="q-text">${q.q}</div>
      <div class="opts">${q.options.map((o, k) => {
        let cls = '';
        if (answered) cls = k === q.answer ? 'right' : k === a ? 'wrong' : '';
        return `<button class="opt ${cls}" data-action="answer" data-k="${k}" ${answered ? 'disabled' : ''}><span class="k">${'ABCD'[k]}</span><span>${o}</span></button>`;
      }).join('')}</div>
      ${answered ? `<div class="why"><b class="${ok ? 'ok' : 'bad'}">${ok ? 'Right.' : 'Not quite.'}</b> ${q.why}</div>
        ${ui ? missPanel(ui, q, lesson.id, { action: 'next-q', label: nextLabel, link: false })
          : `${ok ? guessLink() : ''}<div class="step-nav"><button class="btn" data-action="next-q">${nextLabel}</button></div>`}` : ''}
      ${flagBox('Quick check ' + (i + 1))}`;
  } else if (st === 5) {
    const i = RUN.exam, q = lesson.examQs[i];
    const text = RUN.examText[i] || '';
    body = `<div class="q-count">Exam question ${i + 1} of ${lesson.examQs.length} <span class="marks">[${q.marks} mark${q.marks === 1 ? '' : 's'}]</span> ${q.ext ? '<span class="badge ext">Extended</span>' : ''}</div>
      <div class="q-text">${q.q}</div>
      <textarea class="answer" id="exam-answer" placeholder="Write your answer here, or on paper. Aim for ${q.marks} separate point${q.marks === 1 ? '' : 's'}." ${RUN.revealed ? 'readonly' : ''}>${esc(text)}</textarea>
      ${RUN.revealed ? `<p class="small" style="margin-top:14px"><b>Mark scheme.</b> Tick each point you made (same idea, different words is fine). Maximum ${q.max}.</p>
        <ul class="points">${q.points.map((p, k) => `<li><label><input type="checkbox" data-point="${k}"><span>${p}</span></label></li>`).join('')}</ul>
        ${q.tip ? `<div class="callout tip"><b>Tip</b> ${q.tip}</div>` : ''}
        <div class="step-nav"><button class="btn" data-action="exam-score">${i + 1 < lesson.examQs.length ? 'Save and next →' : 'Save my mark →'}</button></div>`
      : `<div class="step-nav"><button class="btn ghost" data-action="step" data-d="-1">Back</button><button class="btn" data-action="reveal">Show the mark scheme</button></div>`}
      ${flagBox('Exam question ' + (i + 1))}`;
  } else {
    body = renderDone(lesson);
  }
  app().innerHTML = runHead(lesson, STEPS[st]) + body;
}
function renderDone(lesson) {
  const right = lesson.check.filter((q, i) => RUN.answers[i] === q.answer).length;
  const ex = RUN.examScores.reduce((a, b) => a + b, 0), exOf = lesson.examQs.reduce((a, q) => a + q.max, 0);
  if (!RUN.saved) { RUN.streakBefore = streakInfo(); finishLesson(lesson, right, ex, exOf); }
  const next = nextLesson();
  const msg = right === 5 ? 'Five out of five. Excellent.' : right >= 4 ? 'Strong work.' : right >= 3 ? 'Good. The ones you missed will come back in your reviews.' : 'That one was hard. The questions you missed come back tomorrow, which is exactly how it sticks.';
  return `<div class="card feature" style="text-align:center">
      <div class="big-score">${right}/5</div><p class="muted">quick check</p>
      <p style="margin-top:8px"><b>${ex}/${exOf}</b> on the exam question${lesson.examQs.length > 1 ? 's' : ''}${RUN.review ? ` · ${RUN.review.quiz ? 'mini exam' : 'review'} ${RUN.review.score}/${RUN.review.of}` : ''}</p>
      <p style="margin-top:12px">${RUN.repeat ? 'Practice run done. Your saved scores have not changed.' : msg}</p>
      ${streakNote(RUN.streakBefore)}
      ${RUN.repeat ? '' : lockDoneLine()}
    </div>
    ${fun('doneCard', lesson.id, !!RUN.repeat)}
    ${bookPractice(lesson.id)}
    <div class="step-nav"><a class="btn" href="#/today">Back to Today</a></div>
    ${next && next.ready && !RUN.repeat ? `<p class="small muted" style="margin-top:14px;text-align:center">Next time: ${esc(next.title)}</p>` : ''}`;
}
function finishLesson(lesson, right, ex, exOf) {
  RUN.saved = true;
  if (RUN.repeat) return;
  const minutes = Math.max(1, Math.min(90, Math.round((Date.now() - RUN.started) / 60000)));
  const t = today();
  S.lessons[lesson.id] = { done: t, t: Date.now(), check: right, checkOf: lesson.check.length, exam: ex, examOf: exOf, minutes,
    answers: RUN.examText.map((x) => (x || '').slice(0, 1500)) };
  lesson.check.forEach((q, i) => {
    const key = `${lesson.id}:q${i}`, ok = RUN.answers[i] === q.answer;
    if (ok && !(RUN.guessed || [])[i]) { S.items[key] = { box: 1, seen: 1, right: 1, due: addDays(t, INTERVALS[1]), last: Date.now() }; }
    else { S.items[key] = { box: 0, seen: 1, right: ok ? 1 : 0, due: addDays(t, 1), last: Date.now() }; } // a miss or a guess: back tomorrow
  });
  lesson.cards.forEach((_, i) => { S.items[`${lesson.id}:c${i}`] = { box: 0, seen: 0, right: 0, due: addDays(t, 1), last: Date.now() }; });
  S.sessions.push({ id: uid(), t: Date.now(), date: t, kind: 'lesson', lesson: lesson.id, check: right, checkOf: lesson.check.length,
    exam: ex, examOf: exOf, minutes, review: RUN.review || null,
    levels: (RUN.levelMs || [0, 0, 0]).map((ms) => Math.round(ms / 1000)), back: RUN.back || 0 }); // seconds on each level
  fun('onLesson', lesson.id, right, lesson.check.length); // points, a lucky dip and slalom runs for a lesson done
  save();
}

/* ---------------- review ---------------- */
async function buildReviewQueue(keys) {
  const out = [];
  for (const key of keys) {
    const [id, ref] = key.split(':');
    const n = Number(ref.slice(1));
    if (id[0] === 'T') { // a multiple choice question missed in a monthly test, e.g. T2027-01:m4
      try {
        const test = await getTest(id.slice(1)), q = test.mcq[n];
        if (!q) continue;
        const lm = lessonMeta(q.lesson);
        if (lm && lm.ready) await getLesson(q.lesson).catch(() => null); // for "Explain it simply"
        const order = shuffle([0, 1, 2, 3]);
        out.push({ key, type: 'q', lesson: q.lesson, from: test.title, q: q.q, options: order.map((k) => q.options[k]), answer: order.indexOf(q.answer), why: q.why });
      } catch (e) { /* offline and not saved yet: it comes back next time */ }
      continue;
    }
    const meta = lessonMeta(id);
    if (!meta || !meta.ready) continue;
    const lesson = await getLesson(id);
    if (ref[0] === 'q' && lesson.check[n]) {
      const q = lesson.check[n];
      const order = shuffle([0, 1, 2, 3]);
      out.push({ key, type: 'q', lesson: id, q: q.q, options: order.map((k) => q.options[k]), answer: order.indexOf(q.answer), why: q.why,
        more: q.more, twin: twinFor(q.twin) });
    } else if (ref[0] === 'c' && lesson.cards[n]) {
      out.push({ key, type: 'c', lesson: id, front: lesson.cards[n].front, back: lesson.cards[n].back });
    }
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
        <div class="step-nav"><button class="btn" data-action="review-continue">Start the lesson →</button></div>`;
    } else {
      app().innerHTML = head + `<div class="card feature" style="text-align:center"><div class="big-score">${r.score}/${r.of}</div><p class="muted">${msg}</p>${streakNote(r.streakBefore)}</div>
        <div class="step-nav"><a class="btn" href="#/today">Back to Today</a></div>`;
    }
    return;
  }
  const meta = lessonMeta(item.lesson);
  const from = `<p class="tiny muted" style="margin-bottom:6px">${item.again ? 'Second look · ' : ''}From: ${esc(item.from ? `${item.from}${meta ? ` (${meta.title})` : ''}` : meta ? meta.title : item.lesson)}</p>`;
  CUR_Q = item.type === 'q' ? item : null; CUR_UI = item.ui || null; CUR_RENDER = renderReview;
  if (item.type === 'q') {
    const a = item.picked, ok = a === item.answer;
    app().innerHTML = head + `<div class="q-count">Item ${r.i + 1} of ${r.queue.length}</div>${from}<div class="q-text">${item.q}</div>
      <div class="opts">${item.options.map((o, k) => {
        let cls = ''; if (a !== undefined) cls = k === item.answer ? 'right' : k === a ? 'wrong' : '';
        return `<button class="opt ${cls}" data-action="review-answer" data-k="${k}" ${a !== undefined ? 'disabled' : ''}><span class="k">${'ABCD'[k]}</span><span>${o}</span></button>`;
      }).join('')}</div>
      ${a !== undefined ? `<div class="why"><b class="${ok ? 'ok' : 'bad'}">${ok ? 'Right.' : 'Not quite.'}</b> ${item.why}</div>
        ${item.ui ? missPanel(item.ui, item, item.lesson, { action: 'review-next', label: 'Next →', link: true })
          : `${ok ? guessLink() : ''}<div class="step-nav"><button class="btn" data-action="review-next">Next →</button></div>`}` : ''}`;
  } else if (item.ui) {
    // "Not yet" on a card: no rush to the next one. Read it again, and see it once more at the end if she wants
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

/* ---------------- mini exam (the weekly quiz until 20 December 2026) ----------------
   Andrew (20 December 2026): after every fifth lesson, a 10-minute review of those lessons as a mini exam. The quiz
   that was already here showed right or wrong after each answer. Now nothing is shown until the end, like the
   monthly test and the real multiple choice paper: she can go back and change an answer, then the score and the
   explanation for every miss come together. Four of the ten questions still come from older lessons, the ones she
   has found hardest first. It is saved as before (kind 'week' in S.quizzes), so the sheet, the streak and the lock
   are unchanged. One in progress is held in memory only: leaving the page starts a fresh one next time, and its
   first screen says so. */
async function openQuiz() {
  if (!RUN || RUN.kind !== 'quiz') {
    const then = RUN && RUN.kind === 'pre-quiz' ? RUN.then : null; // on the way to a new lesson
    const recent = lessonsSinceQuiz();
    const older = doneIds().filter((id) => !recent.includes(id) && id !== 'S00');
    const pool = [];
    for (const id of recent.concat(older)) {
      const meta = lessonMeta(id);
      if (!meta || !meta.ready) continue;
      const l = await getLesson(id).catch(() => null);
      if (l) l.check.forEach((q, i) => pool.push({ id, i, q, recent: recent.includes(id) }));
    }
    if (!pool.length) {
      if (then) { RUN = { kind: 'review-done', review: null }; return go(then); }
      toast('Do a few lessons first.'); return go('#/today');
    }
    // older lessons: the questions she has found hardest first (lowest review box, then fewest right), one per lesson
    // before any lesson gets a second, ties in a random order
    const weak = (p) => { const it = S.items[`${p.id}:q${p.i}`]; return it ? it.box + (it.seen ? it.right / it.seen : 1) : 3; };
    const olderPool = shuffle(pool.filter((p) => !p.recent)).sort((a, b) => weak(a) - weak(b));
    const recentPool = shuffle(pool.filter((p) => p.recent));
    const fromOlder = [], fromLesson = new Set();
    const nOld = Math.min(olderPool.length, Math.max(QUIZ_OLDER, QUIZ_SIZE - recentPool.length));
    for (const p of olderPool) if (fromOlder.length < nOld && !fromLesson.has(p.id)) { fromOlder.push(p); fromLesson.add(p.id); }
    for (const p of olderPool) if (fromOlder.length < nOld && !fromOlder.includes(p)) fromOlder.push(p);
    const fromRecent = recentPool.slice(0, QUIZ_SIZE - fromOlder.length);
    const qs = shuffle(fromRecent.concat(fromOlder)).map((p) => {
      const order = shuffle([0, 1, 2, 3]);
      return { key: `${p.id}:q${p.i}`, lesson: p.id, q: p.q.q, options: order.map((k) => p.q.options[k]), answer: order.indexOf(p.q.answer), why: p.q.why,
        more: p.q.more, twin: twinFor(p.q.twin), older: !p.recent };
    });
    RUN = { kind: 'quiz', qs, i: 0, picks: [], lessons: recent, then, stage: 'intro', started: null };
  }
  renderQuiz();
}
function renderQuiz() {
  CUR_UI = null; CUR_Q = null;
  const r = RUN, n = r.qs.length, q = r.qs[r.i];
  const head = `<div class="run-head"><div class="row between"><a class="back" href="#/today">← Today</a><span class="chip acc">Mini exam</span></div>
    <h1>Mini exam</h1>${r.stage === 'intro' ? '' : `<div class="dots">${r.qs.map((_, i) => `<i class="${r.stage === 'done' || i < r.i ? 'done' : i === r.i ? 'on' : ''}"></i>`).join('')}</div>`}</div>`;
  if (r.stage === 'intro') {
    const nOld = r.qs.filter((x) => x.older).length, last = `your last ${r.lessons.length === 1 ? 'lesson' : `${r.lessons.length} lessons`}`;
    app().innerHTML = head + `<div class="card feature">
        <ul class="small"><li><b>${n} multiple choice questions, about 10 minutes.</b> ${nOld ? `${n - nOld} on ${last} and ${nOld} on earlier lessons you have found harder.` : `All on ${last}.`}</li>
          <li><b>Exam rules:</b> no notes and no looking things up. A calculator is fine.</li>
          <li><b>Answers are shown at the end</b>, not as you go, like the real thing. You can go back and change an answer until you finish.</li>
          <li>Then you get your score, and the explanation for anything you missed.</li></ul>
        <p class="small muted" style="margin-top:10px">There is no clock and no pass mark. Do it in one sitting: if you leave this page, the next one starts fresh.${r.then ? ' Your new lesson comes straight after.' : ''}</p></div>
      <div class="step-nav"><button class="btn" data-action="qz-start">Start →</button></div>`;
    return;
  }
  if (r.stage === 'q' && q) {
    const pick = r.picks[r.i];
    app().innerHTML = head + `<div class="q-count">Question ${r.i + 1} of ${n}</div>${q.older ? '<p class="tiny muted" style="margin-bottom:6px">From an earlier lesson</p>' : ''}<div class="q-text">${q.q}</div>
      <div class="opts">${q.options.map((o, k) => `<button class="opt ${pick === k ? 'picked' : ''}" data-action="qz-pick" data-k="${k}"><span class="k">${'ABCD'[k]}</span><span>${o}</span></button>`).join('')}</div>
      <div class="step-nav">${r.i > 0 ? '<button class="btn ghost" data-action="qz-back">Back</button>' : ''}
        <button class="btn" data-action="qz-next" ${pick === undefined ? 'disabled' : ''}>${r.i + 1 < n ? 'Next →' : 'Finish →'}</button></div>
      <p class="tiny muted" style="margin-top:12px">Not sure? Rule out the ones you know are wrong and pick the best of the rest. A wrong answer loses nothing.</p>`;
    return;
  }
  // done: mark everything once, save, then show the result
  const right = (x, i) => r.picks[i] === x.answer;
  const score = r.qs.filter(right).length, part = n ? score / n : 0;
  if (!r.saved) {
    r.saved = true; r.streakBefore = streakInfo();
    r.minutes = r.started ? Math.max(1, Math.min(120, Math.round((Date.now() - r.started) / 60000))) : null;
    const rec = { id: uid(), t: Date.now(), date: today(), kind: 'week', score, of: n, lessons: r.lessons, noLesson: !lessonWaiting() };
    if (r.minutes) rec.minutes = r.minutes;
    S.quizzes.push(rec);
    fun('onExam', rec.lessons && rec.lessons.length ? rec.lessons[rec.lessons.length - 1] : rec.id, rec.score, rec.of); // points for a mini exam
    // each miss is logged as before (so "missed on two different days" still asks for help) and comes back in her reviews
    r.qs.forEach((x, i) => {
      const ok = right(x, i);
      noteFollowup(x.key, ok, 'quiz');
      if (!ok) { scheduleItem(x.key, false); startMiss(x.key, 'quiz', x.lesson); }
    });
    save();
  }
  const wrong = r.qs.map((x, i) => ({ x, p: r.picks[i], n: i + 1 })).filter((o) => o.p !== o.x.answer);
  const firstW = firstPerLesson(wrong, (o) => o.x.lesson);
  app().innerHTML = head + `<div class="card feature" style="text-align:center"><div class="big-score">${score}/${n}</div>
      <p class="muted">${!wrong.length ? 'Every one right, in exam conditions. Excellent.' : part >= 0.8 ? 'Excellent. That is real learning.' : part >= 0.6 ? 'Solid. What you missed is below, with the reason.' : 'What you missed is below, with the reason. Read each one through once.'}</p>
      ${wrong.length ? '<p class="tiny muted" style="margin-top:6px">The ones you missed come back in your reviews from tomorrow.</p>' : ''}
      ${r.minutes ? `<p class="tiny muted" style="margin-top:6px">Done in ${r.minutes} minute${r.minutes === 1 ? '' : 's'}.</p>` : ''}${streakNote(r.streakBefore)}</div>
    ${wrong.length ? `<div class="section"><h2>Questions to learn from</h2><ul class="result-list">${wrong.map((o, k) => `<li><div class="small muted">Question ${o.n}${o.x.older ? ' · from an earlier lesson' : ''}</div><div><b>${o.x.q}</b></div>
        <div class="small" style="margin-top:4px">You chose: ${o.p === undefined ? '-' : o.x.options[o.p]}</div>
        <div class="small" style="margin-top:2px">Answer: ${o.x.options[o.x.answer]}</div><div class="small muted" style="margin-top:4px">${o.x.why}</div>
        ${o.x.more ? `<details class="explain step" open><summary>Step by step</summary><div class="prose">${o.x.more}</div></details>` : ''}
        ${firstW[k] ? explainSimply(o.x.lesson, true) : ''}</li>`).join('')}</ul></div>` : ''}
    ${r.then ? `<p style="margin-top:14px;text-align:center">Now for today's new lesson.</p><div class="step-nav"><button class="btn" data-action="quiz-continue">Carry on →</button></div>`
      : '<div class="step-nav"><a class="btn" href="#/today">Back to Today</a></div>'}`;
}

/* ---------------- monthly test ----------------
   Section A: multiple choice, no answers shown until the end (like the real paper). Section B: written
   questions in parts, answered first, then self-marked against the mark scheme. Saved like a quiz. */
async function openTest(id) {
  const meta = testMeta(id);
  if (!meta || !meta.file) { toast('That test is not ready yet.'); return go('#/today'); }
  const test = await getTest(id);
  // the lessons it covers, so the results can offer "Explain it simply" (offline is fine: they are just left out)
  await Promise.all([...new Set(test.mcq.map((q) => q.lesson))].filter((l) => (lessonMeta(l) || {}).ready).map((l) => getLesson(l).catch(() => null)));
  if (!RUN || RUN.kind !== 'test' || RUN.id !== id) {
    const d = testDraft();
    RUN = d && d.id === id && !testTaken(id) ? Object.assign({ kind: 'test' }, d)
      : { kind: 'test', id, stage: 'intro', i: 0, picks: [], w: 0, texts: [], ticks: [], revealed: false, started: null };
  }
  renderTest(test);
}
function saveTestDraft() {
  if (!RUN || RUN.kind !== 'test' || RUN.stage === 'done') return;
  const { id, stage, i, picks, w, texts, ticks, revealed, started } = RUN;
  try { localStorage.setItem(LS_TEST, JSON.stringify({ id, stage, i, picks, w, texts, ticks, revealed, started })); } catch (e) { /* storage full: the test still works */ }
}
function testScores(test, r) {
  const mcq = test.mcq.filter((q, k) => r.picks[k] === q.answer).length;
  const parts = test.structured.map((sq, w) => sq.parts.map((p, k) => Math.min(((r.ticks[w] || [])[k] || []).length, p.max)));
  const written = parts.flat().reduce((a, b) => a + b, 0);
  const revisit = [];
  const add = (id) => { if (id && !revisit.includes(id)) revisit.push(id); };
  test.mcq.forEach((q, k) => { if (r.picks[k] !== q.answer) add(q.lesson); });
  test.structured.forEach((sq, w) => sq.parts.forEach((p, k) => { if (parts[w][k] < p.max / 2) add(p.lesson); }));
  const order = COURSE.lessons.map((l) => l.id);
  revisit.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return { mcq, written, score: mcq + written, of: test.mcq.length + test.writtenOf, revisit };
}
function renderTest(test) {
  const r = RUN, nq = test.mcq.length, nw = test.structured.length;
  const taken = testTaken(test.id);
  const pos = r.stage === 'mcq' ? r.i : r.stage === 'written' ? nq + r.w : nq + nw;
  const head = `<div class="run-head"><div class="row between"><a class="back" href="#/today">← Today</a><span class="chip acc">Monthly test</span></div>
    <h1>${esc(test.title)}</h1>${r.stage === 'intro' ? '' : `<div class="dots">${Array.from({ length: nq + nw }, (_, k) => `<i class="${k < pos ? 'done' : k === pos ? 'on' : ''}"></i>`).join('')}</div>`}</div>`;
  if (taken && r.stage !== 'done') {
    app().innerHTML = head + `<div class="card"><h2>Done on ${fmt(taken.date)}</h2><p class="small">You scored <b>${taken.score}/${taken.of}</b> (${pct(taken.score, taken.of)}%). Your results are on the Progress page.</p></div>
      <div class="step-nav"><a class="btn" href="#/progress">See Progress</a></div>`;
    return;
  }
  if (r.stage === 'intro') {
    app().innerHTML = head + `<div class="card feature">
        ${test.covers ? `<p><b>Covers:</b> ${esc(test.covers)}.</p>` : ''}${test.intro ? `<div class="small" style="margin-top:8px">${test.intro}</div>` : ''}
        <ul class="small" style="margin-top:10px">
          <li><b>Section A</b>: ${nq} multiple choice questions, 1 mark each, like the multiple choice paper${test.mcq.some((q) => q.older) ? `. The last ${test.mcq.filter((q) => q.older).length} are on topics from earlier months` : ''}.</li>
          ${nw ? `<li><b>Section B</b>: ${nw} written question${nw === 1 ? '' : 's'} in parts, ${test.writtenOf} marks, like the written paper. You write your answers, then mark them yourself against the mark scheme.</li>` : ''}
        </ul>
        <p class="small" style="margin-top:10px"><b>${test.marks} marks, about ${test.minutes} minutes.</b> Exam rules: no notes, no looking things up, a calculator is fine. Answers are shown at the end, not as you go.</p>
        <p class="small muted" style="margin-top:8px">If you have to stop, everything you have done is kept. Come back to it from the Today page.</p>
      </div>
      <div class="step-nav"><button class="btn" data-action="test-start">Start Section A →</button></div>`;
    return;
  }
  if (r.stage === 'mcq') {
    const q = test.mcq[r.i], pick = r.picks[r.i];
    app().innerHTML = head + `<div class="step-label">Section A · multiple choice${q.older ? ' · from an earlier month' : ''}</div>
      <div class="q-count">Question ${r.i + 1} of ${nq} <span class="marks">[1]</span></div>
      <div class="q-text prose">${q.q}</div>
      <div class="opts">${q.options.map((o, k) => `<button class="opt ${pick === k ? 'picked' : ''}" data-action="test-pick" data-k="${k}"><span class="k">${'ABCD'[k]}</span><span>${o}</span></button>`).join('')}</div>
      <div class="step-nav">${r.i > 0 ? '<button class="btn ghost" data-action="test-mcq" data-d="-1">Back</button>' : ''}
        <button class="btn" data-action="test-mcq" data-d="1" ${pick === undefined ? 'disabled' : ''}>${r.i + 1 < nq ? 'Next →' : nw ? 'Go to Section B →' : 'Finish →'}</button></div>
      <p class="tiny muted" style="margin-top:12px">Not sure? Rule out the ones you know are wrong and pick the best of the rest. A wrong answer loses nothing.</p>`;
    return;
  }
  if (r.stage === 'written') {
    const sq = test.structured[r.w], texts = r.texts[r.w] || [], ticks = r.ticks[r.w] || [];
    app().innerHTML = head + `<div class="step-label">Section B · written question ${r.w + 1} of ${nw}</div>
      ${r.w === 0 && !r.revealed ? '<div class="callout note">Write an answer to every part first, then show the mark scheme. Aim for one clear point per mark.</div>' : ''}
      <div class="q-count">Question ${nq + r.w + 1} <span class="marks">[${sq.marks} marks]</span></div>
      ${sq.stem ? `<div class="prose test-stem">${sq.stem}</div>` : ''}
      ${sq.parts.map((p, k) => `<div class="${sq.parts.length > 1 || p.label ? 'test-part' : 'test-part solo'}">
        ${sq.parts.length > 1 || p.label ? `<div class="q-count">${esc(p.label)} <span class="marks">[${p.marks} mark${p.marks === 1 ? '' : 's'}]</span></div>` : ''}
        <div class="q-text prose">${p.q}</div>
        <textarea class="answer" data-part="${k}" placeholder="Your answer${p.marks > 1 ? `: aim for ${p.marks} separate points` : ''}" ${r.revealed ? 'readonly' : ''}>${esc(texts[k] || '')}</textarea>
        ${r.revealed ? `<p class="small" style="margin-top:12px"><b>Mark scheme.</b> Tick each point you made (same idea, different words is fine). Maximum ${p.max}.</p>
          <ul class="points">${p.points.map((pt, j) => `<li><label><input type="checkbox" data-tpart="${k}" data-point="${j}" ${(ticks[k] || []).includes(j) ? 'checked' : ''}><span>${pt}</span></label></li>`).join('')}</ul>
          ${p.tip ? `<div class="callout tip"><b>Tip</b> ${p.tip}</div>` : ''}` : ''}
      </div>`).join('')}
      <div class="step-nav">${r.revealed ? `<button class="btn" data-action="test-save-written">${r.w + 1 < nw ? 'Save my marks and go on →' : 'Save my marks and see my score →'}</button>`
        : `${r.w === 0 ? '<button class="btn ghost" data-action="test-back-to-a">Back</button>' : ''}<button class="btn" data-action="test-reveal">Show the mark scheme</button>`}</div>`;
    return;
  }
  // done: save once, then show the result
  const sc = testScores(test, r);
  if (!r.saved && !taken) {
    r.saved = true; r.streakBefore = streakInfo();
    const minutes = r.started ? Math.max(1, Math.min(180, Math.round((Date.now() - r.started) / 60000))) : null;
    S.quizzes.push({ id: uid(), t: Date.now(), date: today(), kind: 'month', test: test.id, title: test.title, score: sc.score, of: sc.of,
      mcq: sc.mcq, mcqOf: nq, written: sc.written, writtenOf: test.writtenOf, minutes, revisit: sc.revisit, auto: !!test.auto,
      picks: r.picks.slice(), answers: r.texts.flat().map((x) => (x || '').slice(0, 1500)) });
    test.mcq.forEach((q, k) => { if (r.picks[k] !== q.answer) scheduleItem(q.key, false); });
    save();
    try { localStorage.removeItem(LS_TEST); } catch (e) { /* nothing to clear */ }
  }
  const p100 = pct(sc.score, sc.of);
  const msg = p100 >= 70 ? 'That is a strong result in exam conditions.' : p100 >= 50 ? 'Solid. The lessons below are where your next marks are.' : 'This is exactly what the test is for: it shows where to look next. Start with the lessons below.';
  const wrong = test.mcq.map((q, k) => ({ q, k, p: r.picks[k] })).filter((o) => o.p !== o.q.answer);
  const firstW = firstPerLesson(wrong, (o) => o.q.lesson);
  app().innerHTML = head + `<div class="card feature" style="text-align:center"><div class="big-score">${sc.score}/${sc.of}</div><p class="muted">${p100}%</p>
      <p style="margin-top:8px">Multiple choice <b>${sc.mcq}/${nq}</b>${nw ? ` · written <b>${sc.written}/${test.writtenOf}</b>` : ''}</p>
      <p style="margin-top:12px">${msg}</p>${streakNote(r.streakBefore)}</div>
    ${sc.revisit.length ? `<div class="card"><h2>Lessons to look at again</h2><ul class="list">${sc.revisit.map((id) => { const m = lessonMeta(id) || { title: id, subject: '' };
      return `<li><span class="subj ${m.subject}"></span><span class="grow small">${esc(m.title)}</span>${m.ready ? `<a class="btn small ghost" href="#/lesson/${id}">Redo</a>` : ''}</li>`; }).join('')}</ul>
      ${wrong.length ? '<p class="tiny muted" style="margin-top:8px">The multiple choice questions you missed also come back in your daily review.</p>' : ''}</div>` : ''}
    ${wrong.length ? `<div class="section"><h2>Multiple choice to learn from</h2><ul class="result-list">${wrong.map((o, j) => `<li><div class="small muted">Question ${o.k + 1}</div><div class="prose">${o.q.q}</div>
      <div class="small" style="margin-top:4px">You chose: ${o.q.options[o.p] || '-'}</div><div class="small" style="margin-top:2px"><b>Answer: ${o.q.options[o.q.answer]}</b></div>
      <div class="small muted" style="margin-top:4px">${o.q.why}</div>${firstW[j] ? explainSimply(o.q.lesson, true) : ''}</li>`).join('')}</ul></div>` : ''}
    <div class="step-nav"><a class="btn" href="#/today">Back to Today</a></div>`;
}

/* ---------------- check-ups ---------------- */
async function openCheckup(subject) {
  if (!['biology', 'chemistry', 'physics'].includes(subject)) return go('#/today');
  if (!CHECKUPS) CHECKUPS = await loadJSON('checkups.json');
  if (!RUN || RUN.kind !== 'checkup' || RUN.subject !== subject) RUN = { kind: 'checkup', subject, i: 0, picks: [] };
  renderCheckup();
}
function renderCheckup() {
  const r = RUN, qs = CHECKUPS[r.subject], q = qs[r.i];
  const name = r.subject[0].toUpperCase() + r.subject.slice(1);
  const head = `<div class="run-head"><div class="row between"><a class="back" href="#/today">← Today</a><span class="chip acc">Check-up</span></div>
    <h1>${name} check-up</h1><div class="dots">${qs.map((_, i) => `<i class="${i < r.i ? 'done' : i === r.i ? 'on' : ''}"></i>`).join('')}</div></div>`;
  if (!q) {
    const score = qs.filter((x, i) => r.picks[i] === x.answer).length;
    const topics = {};
    qs.forEach((x, i) => { topics[x.topic] = (topics[x.topic] !== false) && r.picks[i] === x.answer; });
    if (!r.saved) { r.saved = true; S.checkups[r.subject] = { t: Date.now(), date: today(), score, of: qs.length, picks: r.picks, topics }; save(); }
    const gaps = checkupGaps(S.checkups[r.subject]);
    app().innerHTML = head + `<div class="card feature" style="text-align:center"><div class="big-score">${score}/${qs.length}</div>
      <p class="muted">That is your starting point, nothing more.</p></div>
      ${gaps.length ? `<div class="card"><h2>Topics to build up</h2><p class="small muted">Each of these has its own lessons coming. Nothing to do about them now.</p>
        <ul style="margin-top:8px">${gaps.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></div>` : ''}
      <div class="section"><h2>The answers</h2><ul class="result-list">${qs.map((x, i) => {
        const p = r.picks[i];
        const tag = p === x.answer ? '<span class="chip ok">Right</span>' : p === -1 ? '<span class="chip">Not sure</span>' : '<span class="chip bad">Not quite</span>';
        return `<li><div class="row between"><b class="small">${esc(topicName(x.topic))}</b>${tag}</div><div style="margin-top:4px">${x.q}</div>
          <div class="small" style="margin-top:4px">Answer: ${x.options[x.answer]}</div><div class="small muted" style="margin-top:4px">${x.why}</div></li>`;
      }).join('')}</ul></div>
      <div class="step-nav"><a class="btn" href="#/today">Back to Today</a></div>`;
    return;
  }
  app().innerHTML = head + `<div class="q-count">Question ${r.i + 1} of ${qs.length}</div><div class="q-text">${q.q}</div>
    <div class="opts">${q.options.map((o, k) => `<button class="opt" data-action="checkup-answer" data-k="${k}"><span class="k">${'ABCD'[k]}</span><span>${o}</span></button>`).join('')}
    <button class="opt unsure" data-action="checkup-answer" data-k="-1">Not sure</button></div>
    <p class="tiny muted" style="margin-top:12px">No answers shown until the end. Go with your first thought.</p>`;
}

/* ---------------- Plan ---------------- */
function renderPlan() {
  const p = projection(), t = today(), s = status();
  const rows = COURSE.lessons.map((l) => {
    const rec = S.lessons[l.id];
    const date = rec && rec.done ? rec.done : p.dates[l.id];
    return { l, rec, date };
  });
  // breaks sit in the list on their first day, so they appear after that week's lessons
  for (const b of COURSE.breaks || []) rows.push({ brk: b, date: b.from });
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
  let html = '';
  for (const w of keys) {
    const items = weeks.get(w).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : rank(a) - rank(b)));
    html += `<div class="week ${w === thisWeek ? 'now' : ''}"><h3>${w === thisWeek ? 'This week' : 'Week of ' + fmt(w)}</h3><ul class="list">${items.map(({ l, rec, date, brk, test, taken, due: isDue }) => {
      if (brk) return `<li class="break-row">${esc(brk.label)}: ${brk.from === brk.to ? fmt(brk.from, true) : `${fmt(brk.from)} to ${fmt(brk.to, true)}`}</li>`;
      if (test) {
        const chip = taken ? `<span class="chip ok">✓ ${taken.score}/${taken.of}</span>` : isDue ? '<span class="chip acc">Ready</span>' : '<span class="chip">Test</span>';
        const inner = `<span class="when">${fmt(date).replace(/ \w+$/, '')}</span><span class="test-mark" aria-hidden="true">✎</span><span class="grow"><b>${esc(test.title)}</b> <span class="small muted">exam format</span></span>${chip}`;
        return `<li class="test-row">${isDue && test.file ? `<a class="item row grow" style="gap:10px" href="#/test/${test.id}">${inner}</a>` : inner}</li>`;
      }
      const right = rec && rec.done ? `<span class="chip ok">✓ ${rec.check}/${rec.checkOf}</span>` : !l.ready ? '<span class="chip">Coming soon</span>' : date === t ? '<span class="chip acc">Today</span>' : '';
      const inner = `<span class="when">${date ? fmt(date).replace(/ \w+$/, '') : ''}</span><span class="subj ${l.subject}"></span><span class="grow">${esc(l.title)}${l.ext ? ' <span class="badge ext">Ext</span>' : ''}</span>${right}`;
      return `<li class="${date === t && !(rec && rec.done) ? 'is-today' : ''}">${l.ready ? `<a class="item row grow" style="gap:10px" href="#/lesson/${l.id}">${inner}</a>` : inner}</li>`;
    }).join('')}</ul></div>`;
  }
  app().innerHTML = `<section class="hello"><h1>The plan</h1>
      <p class="sub">${s.done} of ${COURSE.lessons.length} lessons done ${statusChip()}</p></section>
    <div class="card quiet small">${p.finish ? `At this pace you finish new lessons on <b>${fmt(p.finish, true)}</b>. The target is ${fmt(COURSE.target, true)}, leaving August to mid-October for review and past papers.` : 'All lessons done.'}
      Dates move by themselves if you take a day off or get ahead.</div>
    ${html}`;
}

/* ---------------- Progress (shared with the parent page) ---------------- */
function progressHTML(st, parent) {
  const s = status(st), sc = scoreStats(st), subj = bySubject(st), wk = weekCount(st), p = projection(st), weak = weakSpots(st);
  const sessions = (st.sessions || []).filter((x) => x.kind === 'lesson').slice(-8).reverse();
  const chip = statusChip(st);
  const cu = ['biology', 'chemistry', 'physics'].map((k) => ({ k, c: st.checkups[k] }));
  return `${parent ? funParent(st) : ''}
    <div class="kpis">
      <div class="kpi"><b>${s.done}</b><span>of ${COURSE.lessons.length} lessons</span></div>
      <div class="kpi"><b>${wk.done}${wk.planned ? '/' + wk.planned : ''}</b><span>this week</span></div>
      <div class="kpi"><b>${streak(st)}</b><span>day streak</span></div>
    </div>
    ${studyDaysCard(st, parent)}
    <div class="card"><div class="row between"><h2>Against the plan</h2>${chip}</div>
      <p class="small">${p.finish ? `Finishing new lessons at this pace: <b>${fmt(p.finish, true)}</b> (target ${fmt(COURSE.target, true)}).` : 'All lessons done.'}</p></div>
    <div class="card"><h2>Subjects</h2>${['Biology', 'Chemistry', 'Physics'].map((k) => `<div class="subject-row"><span class="small"><span class="subj ${k}"></span> ${k}</span>
        <div class="bar ${k}"><i style="width:${Math.round((100 * subj[k].done) / Math.max(1, subj[k].total))}%"></i></div>
        <span class="small muted">${subj[k].done}/${subj[k].total}${subj[k].check !== null ? ` · ${subj[k].check}%` : ''}</span></div>`).join('')}
      <p class="tiny muted" style="margin-top:10px">Lessons done, and the quick-check average for that subject.</p></div>
    <div class="card"><h2>Scores</h2>
      <p class="small">Quick checks, last ${sc.n || 0} lessons: <b>${sc.check === null ? '-' : sc.check + '%'}</b></p>
      <p class="small">Exam questions (self-marked): <b>${sc.exam === null ? '-' : sc.exam + '%'}</b></p>
      <p class="small">Mini exams: ${weekQuizzes(st).length ? weekQuizzes(st).slice(-5).map((q) => `<span class="chip" style="margin:2px 4px 2px 0">${q.score}/${q.of} ${fmt(q.date).replace(/^\w+ /, '')}</span>`).join('') : 'none yet'}</p></div>
    ${needsHelpCard(st, parent)}
    ${helpCard(st, parent)}
    ${testsCard(st, parent, p)}
    <div class="card"><h2>Check-ups</h2>${cu.map(({ k, c }) => `<p class="small"><b>${k[0].toUpperCase() + k.slice(1)}</b>: ${c ? `${c.score}/${c.of} on ${fmt(c.date)}${checkupGaps(c).length ? `<br><span class="muted">To build up: ${esc(checkupGaps(c).join(', '))}</span>` : ''}` : '<span class="muted">not done yet</span>'}</p>`).join('')}</div>
    <div class="card"><h2>Worth another look</h2>${weak.length ? `<ul class="list">${weak.map((w) => `<li><span class="subj ${w.subject}"></span><span class="grow small"><b>${esc(w.title)}</b><br><span class="muted">${esc(w.why)}</span></span>${parent ? '' : `<a class="btn small ghost" href="#/lesson/${w.id}">Redo</a>`}</li>`).join('')}</ul>` : '<p class="small muted">Nothing stands out yet.</p>'}</div>
    <div class="card"><h2>Recent lessons</h2>${sessions.length ? `<ul class="list">${sessions.map((x) => `<li><span class="when">${fmt(x.date).replace(/ \w+$/, '')}</span><span class="grow small">${esc((lessonMeta(x.lesson) || {}).title || x.lesson)}</span>
        <span class="chip">${x.check}/${x.checkOf}</span>${x.examOf ? `<span class="chip">${x.exam}/${x.examOf}</span>` : ''}</li>`).join('')}</ul><p class="tiny muted" style="margin-top:8px">Quick check, then exam question.</p>` : '<p class="small muted">No lessons yet.</p>'}</div>
    ${(st.flags || []).length ? `<div class="card"><h2>Things ${parent ? 'Isla' : 'you'} flagged as confusing</h2><ul class="list">${st.flags.slice(-8).reverse().map((f) => `<li><span class="when">${fmt(f.date).replace(/ \w+$/, '')}</span><span class="grow small"><b>${esc((lessonMeta(f.lesson) || {}).title || f.lesson)}</b>, ${esc(f.where)}<br><span class="muted">${esc(f.note)}</span></span></li>`).join('')}</ul></div>` : ''}`;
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
      ${parent ? `<p class="tiny muted" style="margin-top:6px">${lockOn() ? `While the laptop lock is on, only the days off you approve in the maths parent view count. ${esc(who)} asks for them in the maths app.` : `${esc(who)} marks a day off herself for ski days, races and trips.`} A day off moves the plan and does not break the streak.</p>` : ''}
    </div>`;
}
function testsCard(st, parent, p) {
  if (!(COURSE.tests || []).length) return '';
  const taken = monthTests(st).slice().reverse(), due = testDue(st), nt = nextTest(st);
  let next = '';
  if (due) next = `<p class="small"><b>${esc(due.title)}</b>: ready now.${parent ? '' : due.file ? ` <a href="#/test/${due.id}">Start it</a>` : ' Still being written.'}</p>`;
  else if (nt) {
    const d = testDate(nt, st, p), last = lessonMeta(nt.lessons[nt.lessons.length - 1]);
    next = `<p class="small">Next: <b>${esc(nt.title)}</b>, after ${esc(last ? last.title : 'the last lesson of the month')}${d ? ` (planned for ${fmt(d)})` : ''}.</p>`;
  }
  const rows = taken.map((q) => {
    const good = pct(q.score, q.of) >= 50;
    const revisit = (q.revisit || []).map((id) => (lessonMeta(id) || {}).title || id);
    return `<li><div class="row between"><b>${esc(q.title)}</b><span class="chip ${good ? 'ok' : 'warn'}">${q.score}/${q.of} · ${pct(q.score, q.of)}%</span></div>
      <p class="small muted" style="margin-top:4px">${fmt(q.date)} · multiple choice ${q.mcq}/${q.mcqOf} · written ${q.written}/${q.writtenOf}${q.minutes ? ` · ${q.minutes} min` : ''}</p>
      ${revisit.length ? `<p class="small" style="margin-top:4px">To look at again: <span class="muted">${esc(revisit.join('; '))}</span></p>` : ''}</li>`;
  }).join('');
  return `<div class="card"><h2>Monthly tests</h2>${next}
    ${rows ? `<ul class="result-list" style="margin-top:6px">${rows}</ul>` : '<p class="small muted">None taken yet.</p>'}
    <p class="tiny muted" style="margin-top:8px">Real exam format: multiple choice, then written questions marked against the mark scheme by ${parent ? 'Isla' : 'you'}.</p></div>`;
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
    <div class="card"><h2>Days off</h2><p class="small">Ski days, races and trips now go through Dad. Ask in the maths app, and once he approves a day it is a day off here too.</p>
      <a class="btn small soft" style="margin-top:10px" href="/maths/">Ask in the maths app</a>
      ${approvedOff().filter((d) => d >= addDays(today(), -60)).length ? `<p class="small" style="margin-top:10px">Approved: ${approvedOff().filter((d) => d >= addDays(today(), -60)).map((d) => fmt(d)).join(', ')}</p>` : ''}
    </div>`
    : `<div class="card"><h2>Study days</h2><p class="small muted">The plan gives you one lesson on each of these days.</p>
      <div class="toggle-days" style="margin-top:10px">${days.map((d) => `<button type="button" class="${S.profile.days.includes(d) ? 'on' : ''}" data-action="toggle-day" data-d="${d}">${DAYS[d]}</button>`).join('')}</div>
      <label class="lab small" for="start">Plan starts</label><input class="field" type="date" id="start" value="${esc(startDate())}" data-action-change="start">
    </div>
    <div class="card"><h2>Days off</h2><p class="small muted">Ski days, races and trips. The plan moves around them.</p>
      <div class="row" style="margin-top:8px"><input class="field" type="date" id="off-date" style="flex:1;margin-top:0"><button class="btn small" data-action="add-off">Add</button></div>
      ${offs.length ? `<ul class="list" style="margin-top:8px">${offs.map((d) => `<li><span class="grow small">${fmt(d, true)}</span><button class="link dim small" data-action="remove-off" data-d="${d}">Remove</button></li>`).join('')}</ul>` : ''}
    </div>`}
    <div class="card"><h2>Your name</h2><input class="field" id="name" value="${esc(S.profile.name || '')}" data-action-change="name" autocomplete="off"></div>
    <div class="card"><h2>Put it on your home screen</h2><p class="small">In Chrome, tap the ⋮ menu, then <b>Install app</b> or <b>Add to Home screen</b>. It then opens like an app and works offline, even on the mountain.</p></div>
    <div class="card quiet"><h2>Start again</h2><p class="small muted">Wipes every lesson, score and review from this phone and the sheet.</p>
      <button class="btn small ghost" style="margin-top:10px" data-action="reset">Reset all progress</button></div>
    <p class="tiny muted" style="margin-top:16px;text-align:center">${esc(COURSE.exam)} · syllabus for exams in 2025 to 2027 · app ${esc(VERSION)}</p>`;
}

/* ---------------- Parent page ---------------- */
let parentTimer = null, parentData = null;
function renderParent() {
  document.body.classList.add('parent');
  if (!COURSE.api) {
    app().innerHTML = `<section class="hello"><h1>Isla's science</h1><p class="sub">Parent view</p></section>
      <div class="card"><h2>Not connected yet</h2><p class="small">The progress sheet is not connected to the app yet. Once it is, Isla's progress shows here and this page keeps itself up to date.</p></div>`;
    return;
  }
  const cached = parentData || (() => { try { return JSON.parse(localStorage.getItem(LS_PARENT_CACHE)); } catch (e) { return null; } })();
  if (!cached) { app().innerHTML = '<p class="loading">Loading Isla\'s progress…</p>'; return; }
  loadGate(); // what the maths parent view last heard about the laptop lock, if it has been opened on this device
  const st = Object.assign(blankState(), cached.state || {});
  const synced = cached.syncedAt ? Date.parse(cached.syncedAt) : 0;
  const stale = cached.fetchedAt && Date.now() - cached.fetchedAt > 15 * 60000;
  app().innerHTML = `<section class="hello"><h1>${esc(st.profile.name || 'Isla')}'s science</h1>
      <p class="sub">Parent view · ${fmt(today())}</p></section>
    <div class="card quiet small">${hasProgress(cached.state) ? `Last saved from ${esc(st.profile.name || 'Isla')}'s phone <b>${ago(synced)}</b>${synced ? ` (${fmt(isoDate(new Date(synced)))} ${fmtTime(synced)})` : ''}.` : 'Connected, but nothing from Isla\'s phone yet. Her progress appears here after her first check-up or lesson with the app linked.'}
      ${stale ? `<br><span class="chip warn" style="margin-top:6px">Could not refresh since ${fmtTime(cached.fetchedAt)}</span>` : `<br><span class="muted">Checked ${ago(cached.fetchedAt)}. Updates itself every few minutes.</span>`}
      <div class="row" style="margin-top:10px"><button class="btn small soft" data-action="parent-refresh">Refresh now</button></div></div>
    ${lockOn() ? `<div class="card quiet small">Laptop lock: <b>${esc(lockSummary())}</b>.<br><span class="muted">Days off, rewards and the rest of the lock are in the maths parent view.</span></div>` : ''}
    <div class="section">${hasProgress(cached.state) ? progressHTML(st, true) : ''}</div>`;
}
async function parentFetch(loud) {
  if (!COURSE.api) return renderParent();
  try {
    const j = await api('GET', { k: parentKey() });
    if (!j.ok) throw new Error(j.error || 'not allowed');
    parentData = { state: j.state, syncedAt: j.syncedAt, fetchedAt: Date.now() };
    localStorage.setItem(LS_PARENT_CACHE, JSON.stringify(parentData));
    if (loud) toast('Up to date.');
  } catch (e) {
    if (loud) toast('Could not reach the progress sheet just now.');
  }
  renderParent();
  if (lockOn() && navigator.onLine && Date.now() - (GATE.got || 0) > 5 * 60000) refreshGate(false);
}

/* ---------------- events ---------------- */
document.addEventListener('click', guard((ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  if (a === 'start-session') return startSession();
  if (a === 'gate-check') return refreshGate(true);
  if (a === 'help-sorted') {
    const h = (S.help || []).find((y) => y.id === el.dataset.id);
    if (!h) return;
    h.done = today(); h.how = 'tapped Sorted'; save(); route();
    return toast('Off the list. It still comes back in your reviews.', { label: 'Undo', fn: () => { delete h.done; delete h.how; save(); route(); } });
  }
  if ((a === 'day-off' || a === 'add-off') && lockOn()) return toast('Days off go through Dad now. Ask in the maths app.');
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
  if (a === 'sim-open') { // the link itself opens the simulation in a new tab; this only notes that she opened it
    (S.opens = S.opens || []).push({ id: uid(), t: Date.now(), date: today(), kind: 'sim', lesson: RUN && RUN.id, sim: el.dataset.sim });
    save(); return;
  }
  // the help panel after a miss (the lesson's quick check and the review share it; the mini exam shows its misses at the end)
  if (CUR_UI && a.startsWith('m-')) {
    const ui = CUR_UI, q = CUR_Q;
    if (a === 'm-twin') { ui.twinShown = true; return CUR_RENDER(); }
    if (a === 'm-twin-pick' && q && q.twin) {
      const k = Number(el.dataset.k), ok = k === q.twin.answer;
      ui.twinPick = k; updMiss(ui, { twin: ok });
      if (!ok) { if (q.more) { ui.moreOpen = true; updMiss(ui, { more: true }); } else { ui.simpleOpen = true; updMiss(ui, { simple: true }); } missedTwin(ui); }
      return CUR_RENDER();
    }
    if (a === 'm-own') { ui.ownOpen = true; CUR_RENDER(); const ta = document.getElementById('own-text'); if (ta) ta.focus(); return; }
    if (a === 'm-own-check' && q) {
      const text = ((document.getElementById('own-text') || {}).value || '').trim();
      if (!text) return toast('Write a sentence first, even a rough one.');
      ui.ownText = text.slice(0, 600);
      updMiss(ui, { own: ui.ownText, q: plain(q.q).slice(0, 160) });
      return CUR_RENDER();
    }
    if (a === 'm-own-rate') { ui.ownRate = Number(el.dataset.r); updMiss(ui, { rate: ui.ownRate }); return CUR_RENDER(); }
  }
  // lesson steps
  if (RUN && RUN.kind === 'lesson') {
    const lesson = LESSONS[RUN.id];
    if (a === 'level') { const n = Number(el.dataset.l); trackLevel(n); RUN.step = n; window.scrollTo(0, 0); return renderLesson(lesson); }
    if (a === 'step') {
      const d = Number(el.dataset.d), n = RUN.step === 5 && d < 0 ? 3 : Math.max(0, Math.min(6, RUN.step + d));
      if (RUN.step === 5 && d < 0) RUN.q = 0;
      trackLevel(n); RUN.step = n;
      window.scrollTo(0, 0); return renderLesson(lesson);
    }
    if (a === 'answer' || a === 'guessed') {
      const i = RUN.q, key = `${lesson.id}:q${i}`, where = RUN.repeat ? 'redo' : 'lesson';
      RUN.ui = RUN.ui || []; RUN.guessed = RUN.guessed || [];
      if (a === 'answer') {
        RUN.answers[i] = Number(el.dataset.k);
        if (RUN.answers[i] !== lesson.check[i].answer) RUN.ui[i] = startMiss(key, where, lesson.id);
      } else { RUN.ui[i] = startMiss(key, where, lesson.id, true); RUN.guessed[i] = true; }
      return renderLesson(lesson);
    }
    if (a === 'next-q') {
      closeUi((RUN.ui || [])[RUN.q]);
      if (RUN.q + 1 < lesson.check.length) RUN.q++; else { RUN.step = 5; RUN.exam = 0; RUN.revealed = false; }
      window.scrollTo(0, 0); return renderLesson(lesson);
    }
    if (a === 'reveal') { RUN.examText[RUN.exam] = (document.getElementById('exam-answer') || {}).value || ''; RUN.revealed = true; return renderLesson(lesson); }
    if (a === 'exam-score') {
      const q = lesson.examQs[RUN.exam];
      const ticked = document.querySelectorAll('.points input:checked').length;
      RUN.examScores[RUN.exam] = Math.min(ticked, q.max);
      if (RUN.exam + 1 < lesson.examQs.length) { RUN.exam++; RUN.revealed = false; } else RUN.step = 6;
      window.scrollTo(0, 0); return renderLesson(lesson);
    }
  }
  if (RUN && RUN.kind === 'review') {
    const item = RUN.queue[RUN.i];
    if (a === 'review-answer') {
      item.picked = Number(el.dataset.k); RUN.of++;
      const ok = item.picked === item.answer;
      if (ok) RUN.score++;
      noteFollowup(item.key, ok, 'review');
      scheduleItem(item.key, ok);
      if (ok) save(); else item.ui = startMiss(item.key, 'review', item.lesson);
      return renderReview();
    }
    if (a === 'guessed') { item.ui = startMiss(item.key, 'review', item.lesson, true); markGuessed(item.key); save(); return renderReview(); }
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
  if (RUN && RUN.kind === 'quiz') {
    const q = RUN.qs[RUN.i];
    // the mini exam: an answer is only kept here; nothing is marked until she finishes
    if (a === 'qz-start') { if (RUN.stage === 'intro') { RUN.stage = 'q'; RUN.i = 0; RUN.started = Date.now(); window.scrollTo(0, 0); } return renderQuiz(); }
    if (RUN.stage === 'q' && q) {
      if (a === 'qz-pick') { RUN.picks[RUN.i] = Number(el.dataset.k); return renderQuiz(); }
      if (a === 'qz-next') { if (RUN.picks[RUN.i] === undefined) return; if (RUN.i + 1 < RUN.qs.length) RUN.i++; else RUN.stage = 'done'; window.scrollTo(0, 0); return renderQuiz(); }
      if (a === 'qz-back') { if (RUN.i > 0) RUN.i--; window.scrollTo(0, 0); return renderQuiz(); }
    }
    if (a === 'quiz-continue' && RUN.then) {
      const then = RUN.then;
      RUN = { kind: 'review-done', review: { score: RUN.qs.filter((x, i) => RUN.picks[i] === x.answer).length, of: RUN.qs.length, quiz: true } };
      return go(then);
    }
  }
  if (RUN && RUN.kind === 'checkup' && a === 'checkup-answer') { RUN.picks[RUN.i] = Number(el.dataset.k); RUN.i++; window.scrollTo(0, 0); return renderCheckup(); }
  if (RUN && RUN.kind === 'test' && a.startsWith('test-')) {
    const test = TESTS[RUN.id];
    if (!test) return;
    const keepTexts = () => {
      const t = RUN.texts[RUN.w] || [];
      document.querySelectorAll('textarea[data-part]').forEach((ta) => { t[Number(ta.dataset.part)] = ta.value; });
      RUN.texts[RUN.w] = t;
    };
    const keepTicks = () => {
      const t = [];
      document.querySelectorAll('input[data-tpart]:checked').forEach((cb) => { const k = Number(cb.dataset.tpart); (t[k] = t[k] || []).push(Number(cb.dataset.point)); });
      RUN.ticks[RUN.w] = t;
    };
    if (a === 'test-start') { RUN.stage = 'mcq'; RUN.i = 0; RUN.started = RUN.started || Date.now(); }
    else if (a === 'test-pick') { RUN.picks[RUN.i] = Number(el.dataset.k); }
    else if (a === 'test-mcq') {
      const d = Number(el.dataset.d);
      if (d > 0 && RUN.picks[RUN.i] === undefined) return toast('Pick an answer first. A guess is better than a blank.');
      if (d < 0) RUN.i = Math.max(0, RUN.i - 1);
      else if (RUN.i + 1 < test.mcq.length) RUN.i++;
      else { RUN.stage = test.structured.length ? 'written' : 'done'; RUN.w = 0; RUN.revealed = false; }
      window.scrollTo(0, 0);
    }
    else if (a === 'test-back-to-a') { keepTexts(); RUN.stage = 'mcq'; RUN.i = test.mcq.length - 1; window.scrollTo(0, 0); }
    else if (a === 'test-reveal') {
      keepTexts();
      const blank = test.structured[RUN.w].parts.filter((p, k) => !((RUN.texts[RUN.w] || [])[k] || '').trim()).length;
      if (blank && !el.classList.contains('armed')) {
        el.classList.add('armed'); el.textContent = `${blank} part${blank === 1 ? '' : 's'} still blank. Tap again to mark anyway`;
        return;
      }
      RUN.revealed = true;
    }
    else if (a === 'test-save-written') {
      keepTicks();
      if (RUN.w + 1 < test.structured.length) { RUN.w++; RUN.revealed = false; } else RUN.stage = 'done';
      window.scrollTo(0, 0);
    }
    saveTestDraft();
    return renderTest(test);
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
    save(); toast('Progress wiped.'); return go('#/today');
  }
}));
// which kinds of help she opens in the panel after a miss (toggle does not bubble, so listen while capturing)
document.addEventListener('toggle', (ev) => {
  const d = ev.target;
  if (!CUR_UI || !d.matches || !d.matches('.miss details[data-track]')) return;
  const what = d.dataset.track;
  if (what === 'more') CUR_UI.moreOpen = d.open; else CUR_UI.simpleOpen = d.open;
  if (d.open) updMiss(CUR_UI, { [what]: true });
}, true);
document.addEventListener('input', (ev) => { if (ev.target.id === 'own-text' && CUR_UI) CUR_UI.ownDraft = ev.target.value; });
// a monthly test keeps every keystroke and tick, so a phone that sleeps or closes the app loses nothing
let draftTimer = null;
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (!RUN || RUN.kind !== 'test' || !el.matches('textarea[data-part]')) return;
  (RUN.texts[RUN.w] = RUN.texts[RUN.w] || [])[Number(el.dataset.part)] = el.value;
  clearTimeout(draftTimer); draftTimer = setTimeout(saveTestDraft, 400);
});
document.addEventListener('change', guard((ev) => {
  const el = ev.target;
  if (RUN && RUN.kind === 'test' && el.matches('input[data-tpart]')) {
    const t = [];
    document.querySelectorAll('input[data-tpart]:checked').forEach((cb) => { const k = Number(cb.dataset.tpart); (t[k] = t[k] || []).push(Number(cb.dataset.point)); });
    RUN.ticks[RUN.w] = t; saveTestDraft(); return;
  }
  if (el.dataset.actionChange === 'name') { S.profile.name = el.value.trim().slice(0, 40) || 'Isla'; save(); toast('Saved.'); }
  if (el.dataset.actionChange === 'start' && el.value) { S.profile.start = el.value; save(); toast('Plan start date saved.'); }
}));
window.addEventListener('online', () => { if (!COURSE) return; paintSyncPill(); if (MODE === 'parent') parentFetch(); else scheduleSync(500); });
window.addEventListener('offline', paintSyncPill);
// the maths app open in another tab heard something new about the lock
window.addEventListener('storage', (ev) => { if (ev.key === LS_GATE && COURSE && (MODE === 'parent' || S)) { loadGate(); paintLock(); } });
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
  sessionStorage.setItem('isla-science-linked', m[1]);
  history.replaceState(null, '', location.pathname + (m[1] === 'join' ? '#/today' : '#/parent'));
  return m[1];
}
async function boot() {
  readHashKeys();
  const joined = sessionStorage.getItem('isla-science-linked');
  sessionStorage.removeItem('isla-science-linked');
  COURSE = await loadJSON('course.json');
  if (parentKey() && !studentKey()) MODE = 'parent';
  if (MODE === 'parent') {
    document.getElementById('brand-name').textContent = 'Science · parent view';
    document.getElementById('sync-pill').hidden = true;
    renderParent();
    await parentFetch();
    clearInterval(parentTimer);
    parentTimer = setInterval(() => parentFetch(), 5 * 60000);
    return;
  }
  S = loadState();
  loadGate();
  if (!S.profile.start) { S.profile.start = COURSE.start; save(false); }
  if (S.updatedAt && !syncMeta().lastOk) setSyncMeta({ dirtySince: S.updatedAt });
  window.addEventListener('hashchange', route);
  route();
  paintSyncPill();
  if (joined === 'join') toast('This phone is linked. Progress will be saved to the sheet.');
  // the lock card keeps itself current while Today is open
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
