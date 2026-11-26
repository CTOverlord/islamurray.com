/* Isla's Science: a daily study app for Cambridge IGCSE Combined Science (0653).
   Everything works offline. Progress lives on the phone and is copied to a Google Sheet when online. */
'use strict';

const VERSION = '20261127-091853';
const LS_STATE = 'isla-science-v1';
const LS_KEY = 'isla-science-key';
const LS_PARENT = 'isla-science-parent';
const LS_SYNC = 'isla-science-sync';
const LS_PARENT_CACHE = 'isla-science-parent-cache';
const INTERVALS = [1, 3, 7, 14, 30, 60]; // days until an item comes back, by box
const REVIEW_LIMIT = 8;
const QUIZ_SIZE = 10;

let COURSE = null, S = null, MODE = 'student', RUN = null, CHECKUPS = null;
const LESSONS = {};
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

/* ---------------- state ---------------- */
function blankState() {
  return { v: 1, created: Date.now(), updatedAt: 0,
    profile: { name: 'Isla', start: null, days: [1, 2, 3, 4, 5], daysOff: [] },
    lessons: {}, items: {}, sessions: [], quizzes: [], checkups: {}, flags: [] };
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

/* ---------------- schedule ---------------- */
const startDate = () => (S.profile.start || COURSE.start);
const breakOn = (d) => (COURSE.breaks || []).find((b) => d >= b.from && d <= b.to);
function isStudyDay(d, st = S) {
  return st.profile.days.includes(parseISO(d).getDay()) && !breakOn(d) && !(st.profile.daysOff || []).includes(d);
}
function studyDaysBetween(from, to, st = S) {
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (isStudyDay(d, st)) n++;
  return n;
}
const doneIds = (st = S) => Object.keys(st.lessons).filter((id) => st.lessons[id].done);
const lessonDoneOn = (d, st = S) => (st.sessions || []).some((x) => x.date === d && x.kind === 'lesson');
function status(st = S) {
  const t = today(), start = st.profile.start || COURSE.start;
  const done = doneIds(st).length;
  const todayStudy = t >= start && isStudyDay(t, st);
  const todayDone = lessonDoneOn(t, st);
  const upTo = todayStudy && !todayDone ? addDays(t, -1) : t;
  const expected = upTo < start ? 0 : studyDaysBetween(start, upTo, st);
  return { done, expected, diff: done - expected, todayStudy, todayDone, before: t < start };
}
function statusChip(st = S) {
  const s = status(st);
  if (s.before) return `<span class="chip acc">Starts ${fmt(st.profile.start || COURSE.start)}</span>`;
  if (s.diff === 0) return '<span class="chip ok">On track</span>';
  if (s.diff > 0) return `<span class="chip ok">${s.diff} ahead</span>`;
  return `<span class="chip ${s.diff <= -3 ? 'bad' : 'warn'}">${-s.diff} behind</span>`;
}
function nextLesson(st = S) { return COURSE.lessons.find((l) => !(st.lessons[l.id] && st.lessons[l.id].done)); }
function projection(st = S) {
  // walk forward through study days, one lesson each, from today (or the start date)
  const remaining = COURSE.lessons.filter((l) => !(st.lessons[l.id] && st.lessons[l.id].done));
  const t = today(), start = st.profile.start || COURSE.start;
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
function streak(st = S) {
  let d = today(), n = 0, guard = 0;
  const start = st.profile.start || COURSE.start;
  if (isStudyDay(d, st) && !lessonDoneOn(d, st)) d = addDays(d, -1);
  while (d >= start && guard++ < 500) {
    if (isStudyDay(d, st)) { if (lessonDoneOn(d, st)) n++; else break; }
    d = addDays(d, -1);
  }
  return n;
}
function weekCount(st = S) {
  const ws = weekStart(today());
  const we = addDays(ws, 6);
  const start = st.profile.start || COURSE.start;
  const done = (st.sessions || []).filter((x) => x.kind === 'lesson' && x.date >= ws && x.date <= we).length;
  const planned = we < start ? 0 : studyDaysBetween(ws < start ? start : ws, we, st);
  return { done, planned };
}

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
  const union = (x = [], y = []) => { const m = new Map(); x.concat(y).forEach((e) => m.set(e.id, e)); return [...m.values()].sort((p, q) => (p.t || 0) - (q.t || 0)); };
  base.sessions = union(base.sessions, other.sessions);
  base.quizzes = union(base.quizzes, other.quizzes);
  base.flags = union(base.flags, other.flags);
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
  const last = (st.sessions || []).filter((x) => x.kind === 'lesson').slice(-1)[0];
  const onPlan = s.before ? `Starts ${fmt(st.profile.start || COURSE.start, true)}` : s.diff === 0 ? 'On track' : s.diff > 0 ? `${s.diff} lessons ahead` : `${-s.diff} lessons behind`;
  const quiz = (st.quizzes || []).slice(-1)[0];
  const summary = [
    ['Last updated', `${fmt(today(), true)} ${fmtTime(Date.now())}`],
    ['Lessons done', `${s.done} of ${COURSE.lessons.length}`],
    ['Against the plan', onPlan],
    ['Today', s.todayDone ? 'Done' : s.todayStudy ? 'Not done yet' : 'No session planned'],
    ['Streak (study days in a row)', String(streak(st))],
    ['This week', `${wk.done} of ${wk.planned} sessions`],
    ['Finish date at this pace', p.finish ? `${fmt(p.finish, true)} (target ${fmt(COURSE.target, true)})` : '-'],
    ['Quick-check score, last 10 lessons', sc.check === null ? '-' : `${sc.check}%`],
    ['Exam questions (self-marked), last 10', sc.exam === null ? '-' : `${sc.exam}%`],
    ['Last weekly quiz', quiz ? `${quiz.score}/${quiz.of} on ${fmt(quiz.date)}` : '-'],
    ['Biology lessons', `${subj.Biology.done} of ${subj.Biology.total}`],
    ['Chemistry lessons', `${subj.Chemistry.done} of ${subj.Chemistry.total}`],
    ['Physics lessons', `${subj.Physics.done} of ${subj.Physics.total}`],
    ['Last lesson', last ? `${fmt(last.date)}: ${last.lesson} ${(lessonMeta(last.lesson) || {}).title || ''}` : '-'],
    ['Confusing bits flagged', String((st.flags || []).length)],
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
  const quizzes = (st.quizzes || []).slice().reverse().map((q) => [fmt(q.date, true), 'Weekly quiz', `${q.score}/${q.of}`]);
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
  document.body.classList.toggle('in-run', ['lesson', 'review', 'quiz', 'checkup'].includes(page));
  window.scrollTo(0, 0);
  if (MODE === 'parent') return renderParent();
  if (updateWaiting && ['today', 'plan', 'progress', 'settings', ''].includes(page)) { location.reload(); return; }
  if (page !== 'lesson' && page !== 'review' && page !== 'quiz' && page !== 'checkup') RUN = null;
  switch (page) {
    case 'plan': setTab('plan'); return renderPlan();
    case 'progress': setTab('progress'); return renderProgress();
    case 'settings': setTab('settings'); return renderSettings();
    case 'lesson': return guard(openLesson)(arg);
    case 'review': return guard(openReview)();
    case 'quiz': return guard(openQuiz)();
    case 'checkup': return guard(openCheckup)(arg);
    default: setTab('today'); return renderToday();
  }
}
const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

/* ---------------- Today ---------------- */
function renderToday() {
  const s = status(), next = nextLesson(), t = today(), br = breakOn(t);
  const due = dueCount();
  const cu = ['biology', 'chemistry', 'physics'];
  const cuDone = cu.filter((k) => S.checkups[k]);
  let main = '';
  if (!next) {
    main = `<div class="card feature"><h2>Every lesson is done</h2><p>That is the whole course. From here it is review and past papers. Keep the daily review going.</p>
      ${due ? `<div class="row" style="margin-top:14px"><a class="btn" href="#/review">Review ${due} questions</a></div>` : ''}</div>`;
  } else if (!next.ready) {
    main = `<div class="card"><h2>Next lesson coming soon</h2><p class="muted">${esc(next.id)} ${esc(next.title)} is still being written. Keep your review going in the meantime.</p></div>`;
  } else if (s.todayDone) {
    main = `<div class="card feature"><h2>Done for today ✓</h2><p>Nice work. Your next lesson is <b>${esc(next.title)}</b>.</p>
      <div class="row" style="margin-top:14px"><a class="btn ghost small" href="#/lesson/${next.id}">Get ahead: do it now</a>
      ${due ? `<a class="btn ghost small" href="#/review">Review ${due} more</a>` : ''}</div></div>`;
  } else {
    const planned = s.todayStudy;
    const head = s.before ? `Your plan starts ${fmt(startDate())}` : br ? `${esc(br.label)}: nothing due` : planned ? 'Today' : 'No session planned today';
    const note = s.before ? 'You can start early. Anything you do now puts you ahead.' : br ? 'Enjoy the break. A lesson now just puts you ahead.' : planned ? '' : 'You can still do one now to get ahead.';
    const rev = Math.min(dueCount(), REVIEW_LIMIT);
    main = `<div class="card feature">
      <div class="step-label">${head}</div>
      <h2><span class="subj ${next.subject}"></span> ${esc(next.title)}</h2>
      <p class="muted small">${esc(next.subject === 'Start' ? 'Start here' : next.subject)} · about ${next.minutes} minutes${next.ext ? ' · includes Extended content' : ''}</p>
      ${note ? `<p class="small" style="margin-top:8px">${note}</p>` : ''}
      <ol class="small" style="margin-top:10px">
        ${rev ? `<li>Review: ${rev} questions on earlier lessons (about ${Math.max(2, Math.round(rev * 0.4))} minutes)</li>` : ''}
        <li>New lesson: Plain English, Exam level, In depth</li>
        <li>Five quick questions and one exam question</li>
      </ol>
      <button class="btn full" style="margin-top:14px" data-action="start-session">Start ${planned || s.before ? "today's session" : 'a lesson'}</button>
      ${planned ? `<div class="row between" style="margin-top:6px"><button class="link dim small" data-action="day-off">Taking today off (ski day or trip)</button></div>` : ''}
    </div>`;
  }
  const checkCard = cuDone.length < 3 ? `<div class="card">
      <h2>Before you start: three check-ups</h2>
      <p class="small">Twelve questions per subject, about 10 minutes each. They show what you already know, so the app knows where to focus. "Not sure" is a perfectly good answer: it is not a test.</p>
      <div class="row" style="margin-top:12px">${cu.map((k) => S.checkups[k]
        ? `<span class="chip ok">${k[0].toUpperCase() + k.slice(1)} ✓ ${S.checkups[k].score}/${S.checkups[k].of}</span>`
        : `<a class="btn soft small" href="#/checkup/${k}">${k[0].toUpperCase() + k.slice(1)}</a>`).join('')}</div>
    </div>` : '';
  const sinceQuiz = lessonsSinceQuiz();
  const quizCard = sinceQuiz.length >= 5 ? `<div class="card"><h2>Weekly quiz ready</h2>
      <p class="small">${QUIZ_SIZE} mixed questions on your last ${sinceQuiz.length} lessons and a few older ones. About 8 minutes.</p>
      <a class="btn soft small" style="margin-top:12px" href="#/quiz">Start the quiz</a></div>` : '';
  const extraReview = s.todayDone && due ? '' : '';
  const p = projection();
  app().innerHTML = `
    <section class="hello"><h1>Kia ora, ${esc(S.profile.name || 'Isla')}</h1>
      <p class="sub">${fmt(t)} ${statusChip()}</p></section>
    ${main}${checkCard}${quizCard}${extraReview}
    <div class="kpis section">
      <div class="kpi"><b>${s.done}</b><span>of ${COURSE.lessons.length} lessons</span></div>
      <div class="kpi"><b>${streak()}</b><span>day streak</span></div>
      <div class="kpi"><b>${p.finish ? fmt(p.finish).replace(/^\w+ /, '') : '-'}</b><span>finish at this pace</span></div>
    </div>`;
}
function lessonsSinceQuiz() {
  const last = (S.quizzes || []).slice(-1)[0];
  const since = last ? last.t : 0;
  return doneIds().filter((id) => (S.lessons[id].t || 0) > since && id !== 'S00');
}

/* ---------------- lesson runner ---------------- */
const STEPS = ['Plain English', 'Exam level', 'In depth', 'Must know', 'Quick check', 'Exam question', 'Done'];
async function startSession() {
  const next = nextLesson();
  if (!next || !next.ready) return;
  const due = dueItems();
  if (due.length) {
    RUN = { kind: 'review', queue: await buildReviewQueue(due), i: 0, score: 0, of: 0, then: next.id, inSession: true };
    go('#/review');
  } else {
    RUN = null;
    go(`#/lesson/${next.id}`);
  }
}
async function openLesson(id) {
  const meta = lessonMeta(id);
  if (!meta || !meta.ready) { toast('That lesson is not ready yet.'); return go('#/today'); }
  const lesson = await getLesson(id);
  if (!RUN || RUN.kind !== 'lesson' || RUN.id !== id) {
    const carried = RUN && RUN.kind === 'review-done' ? RUN.review : null;
    RUN = { kind: 'lesson', id, step: 0, q: 0, answers: [], exam: 0, examScores: [], examText: [], revealed: false,
      started: Date.now(), review: carried, repeat: !!(S.lessons[id] && S.lessons[id].done), saved: false };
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
  <div class="step-label">${esc(stepName)}${RUN.repeat && RUN.step < 6 ? ' · practice run, your scores stay as they were' : ''}</div>`;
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
    body = `${intro}<div class="prose">${lesson.layers[key]}</div>
      <div class="step-nav">${st > 0 ? '<button class="btn ghost" data-action="step" data-d="-1">Back</button>' : ''}<button class="btn" data-action="step" data-d="1">${nextLabel} →</button></div>
      ${flagBox(STEPS[st])}`;
  } else if (st === 3) {
    body = `<p class="small muted">Read each one out loud once. These come back in your reviews.</p>
      <ul class="mustknow" style="margin-top:10px">${lesson.mustknow.map((m) => `<li>${m}</li>`).join('')}</ul>
      <div class="step-nav"><button class="btn ghost" data-action="step" data-d="-1">Back</button><button class="btn" data-action="step" data-d="1">Next: Quick check →</button></div>`;
  } else if (st === 4) {
    const i = RUN.q, q = lesson.check[i], a = RUN.answers[i];
    const answered = a !== undefined;
    body = `<div class="q-count">Question ${i + 1} of ${lesson.check.length}</div>
      <div class="q-text">${q.q}</div>
      <div class="opts">${q.options.map((o, k) => {
        let cls = '';
        if (answered) cls = k === q.answer ? 'right' : k === a ? 'wrong' : '';
        return `<button class="opt ${cls}" data-action="answer" data-k="${k}" ${answered ? 'disabled' : ''}><span class="k">${'ABCD'[k]}</span><span>${o}</span></button>`;
      }).join('')}</div>
      ${answered ? `<div class="why"><b class="${a === q.answer ? 'ok' : 'bad'}">${a === q.answer ? 'Right.' : 'Not quite.'}</b> ${q.why}</div>
        <div class="step-nav"><button class="btn" data-action="next-q">${i + 1 < lesson.check.length ? 'Next question →' : 'Next: Exam question →'}</button></div>` : ''}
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
  if (!RUN.saved) finishLesson(lesson, right, ex, exOf);
  const next = nextLesson();
  const msg = right === 5 ? 'Five out of five. Excellent.' : right >= 4 ? 'Strong work.' : right >= 3 ? 'Good. The ones you missed will come back in your reviews.' : 'That one was hard. The questions you missed come back tomorrow, which is exactly how it sticks.';
  return `<div class="card feature" style="text-align:center">
      <div class="big-score">${right}/5</div><p class="muted">quick check</p>
      <p style="margin-top:8px"><b>${ex}/${exOf}</b> on the exam question${lesson.examQs.length > 1 ? 's' : ''}${RUN.review ? ` · review ${RUN.review.score}/${RUN.review.of}` : ''}</p>
      <p style="margin-top:12px">${RUN.repeat ? 'Practice run done. Your saved scores have not changed.' : msg}</p>
    </div>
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
    const key = `${lesson.id}:q${i}`;
    if (RUN.answers[i] === q.answer) { S.items[key] = { box: 1, seen: 1, right: 1, due: addDays(t, INTERVALS[1]), last: Date.now() }; }
    else { S.items[key] = { box: 0, seen: 1, right: 0, due: addDays(t, 1), last: Date.now() }; }
  });
  lesson.cards.forEach((_, i) => { S.items[`${lesson.id}:c${i}`] = { box: 0, seen: 0, right: 0, due: addDays(t, 1), last: Date.now() }; });
  S.sessions.push({ id: uid(), t: Date.now(), date: t, kind: 'lesson', lesson: lesson.id, check: right, checkOf: lesson.check.length,
    exam: ex, examOf: exOf, minutes, review: RUN.review || null });
  save();
}

/* ---------------- review ---------------- */
async function buildReviewQueue(keys) {
  const out = [];
  for (const key of keys) {
    const [id, ref] = key.split(':');
    const meta = lessonMeta(id);
    if (!meta || !meta.ready) continue;
    const lesson = await getLesson(id);
    const n = Number(ref.slice(1));
    if (ref[0] === 'q' && lesson.check[n]) {
      const q = lesson.check[n];
      const order = shuffle([0, 1, 2, 3]);
      out.push({ key, type: 'q', lesson: id, q: q.q, options: order.map((k) => q.options[k]), answer: order.indexOf(q.answer), why: q.why });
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
    if (r.then) {
      app().innerHTML = head + `<div class="card feature" style="text-align:center"><div class="big-score">${r.score}/${r.of}</div><p class="muted">${msg}</p>
        <p style="margin-top:10px">Now for today's new lesson.</p></div>
        <div class="step-nav"><button class="btn" data-action="review-continue">Start the lesson →</button></div>`;
    } else {
      app().innerHTML = head + `<div class="card feature" style="text-align:center"><div class="big-score">${r.score}/${r.of}</div><p class="muted">${msg}</p></div>
        <div class="step-nav"><a class="btn" href="#/today">Back to Today</a></div>`;
    }
    return;
  }
  const meta = lessonMeta(item.lesson);
  const from = `<p class="tiny muted" style="margin-bottom:6px">From: ${esc(meta ? meta.title : item.lesson)}</p>`;
  if (item.type === 'q') {
    const a = item.picked;
    app().innerHTML = head + `<div class="q-count">Item ${r.i + 1} of ${r.queue.length}</div>${from}<div class="q-text">${item.q}</div>
      <div class="opts">${item.options.map((o, k) => {
        let cls = ''; if (a !== undefined) cls = k === item.answer ? 'right' : k === a ? 'wrong' : '';
        return `<button class="opt ${cls}" data-action="review-answer" data-k="${k}" ${a !== undefined ? 'disabled' : ''}><span class="k">${'ABCD'[k]}</span><span>${o}</span></button>`;
      }).join('')}</div>
      ${a !== undefined ? `<div class="why"><b class="${a === item.answer ? 'ok' : 'bad'}">${a === item.answer ? 'Right.' : 'Not quite.'}</b> ${item.why}</div>
        <div class="step-nav"><button class="btn" data-action="review-next">Next →</button></div>` : ''}`;
  } else {
    app().innerHTML = head + `<div class="q-count">Item ${r.i + 1} of ${r.queue.length}</div>${from}
      <div class="card flip"><div class="front">${item.front}</div>${item.shown ? `<div class="back">${item.back}</div>` : ''}</div>
      ${item.shown ? `<p class="small muted" style="margin-top:12px;text-align:center">Did you remember it?</p>
        <div class="step-nav"><button class="btn ghost" data-action="card-grade" data-ok="0">Not yet</button><button class="btn" data-action="card-grade" data-ok="1">Got it</button></div>`
      : `<div class="step-nav"><button class="btn" data-action="card-show">Show the answer</button></div>`}`;
  }
}

/* ---------------- weekly quiz ---------------- */
async function openQuiz() {
  if (!RUN || RUN.kind !== 'quiz') {
    const recent = lessonsSinceQuiz();
    const older = doneIds().filter((id) => !recent.includes(id) && id !== 'S00');
    const pool = [];
    for (const id of recent.concat(older)) {
      const meta = lessonMeta(id);
      if (!meta || !meta.ready) continue;
      const l = await getLesson(id);
      l.check.forEach((q, i) => pool.push({ id, i, q, recent: recent.includes(id) }));
    }
    if (!pool.length) { toast('Do a few lessons first.'); return go('#/today'); }
    const fromRecent = shuffle(pool.filter((p) => p.recent)).slice(0, older.length ? 7 : QUIZ_SIZE);
    const fromOlder = shuffle(pool.filter((p) => !p.recent)).slice(0, QUIZ_SIZE - fromRecent.length);
    const qs = shuffle(fromRecent.concat(fromOlder)).map((p) => {
      const order = shuffle([0, 1, 2, 3]);
      return { key: `${p.id}:q${p.i}`, lesson: p.id, q: p.q.q, options: order.map((k) => p.q.options[k]), answer: order.indexOf(p.q.answer), why: p.q.why };
    });
    RUN = { kind: 'quiz', qs, i: 0, picks: [], lessons: recent };
  }
  renderQuiz();
}
function renderQuiz() {
  const r = RUN, q = r.qs[r.i];
  const head = `<div class="run-head"><div class="row between"><a class="back" href="#/today">← Today</a><span class="chip acc">Weekly quiz</span></div>
    <h1>Weekly quiz</h1><div class="dots">${r.qs.map((_, i) => `<i class="${i < r.i ? 'done' : i === r.i ? 'on' : ''}"></i>`).join('')}</div></div>`;
  if (!q) {
    const score = r.qs.filter((x, i) => r.picks[i] === x.answer).length;
    if (!r.saved) {
      r.saved = true;
      S.quizzes.push({ id: uid(), t: Date.now(), date: today(), kind: 'week', score, of: r.qs.length, lessons: r.lessons });
      r.qs.forEach((x, i) => { if (r.picks[i] !== x.answer) scheduleItem(x.key, false); });
      save();
    }
    const wrong = r.qs.map((x, i) => ({ x, p: r.picks[i] })).filter((o) => o.p !== o.x.answer);
    app().innerHTML = head + `<div class="card feature" style="text-align:center"><div class="big-score">${score}/${r.qs.length}</div>
      <p class="muted">${score >= 8 ? 'Excellent. That is real learning.' : score >= 6 ? 'Solid. The misses are now in your review.' : 'The ones you missed come back in your reviews from tomorrow.'}</p></div>
      ${wrong.length ? `<div class="section"><h2>Worth another look</h2><ul class="result-list">${wrong.map((o) => `<li><div><b>${o.x.q}</b></div>
        <div class="small" style="margin-top:4px">Answer: ${o.x.options[o.x.answer]}</div><div class="small muted" style="margin-top:4px">${o.x.why}</div></li>`).join('')}</ul></div>` : ''}
      <div class="step-nav"><a class="btn" href="#/today">Back to Today</a></div>`;
    return;
  }
  const a = r.picks[r.i];
  app().innerHTML = head + `<div class="q-count">Question ${r.i + 1} of ${r.qs.length}</div><div class="q-text">${q.q}</div>
    <div class="opts">${q.options.map((o, k) => {
      let cls = ''; if (a !== undefined) cls = k === q.answer ? 'right' : k === a ? 'wrong' : '';
      return `<button class="opt ${cls}" data-action="quiz-answer" data-k="${k}" ${a !== undefined ? 'disabled' : ''}><span class="k">${'ABCD'[k]}</span><span>${o}</span></button>`;
    }).join('')}</div>
    ${a !== undefined ? `<div class="why"><b class="${a === q.answer ? 'ok' : 'bad'}">${a === q.answer ? 'Right.' : 'Not quite.'}</b> ${q.why}</div>
      <div class="step-nav"><button class="btn" data-action="quiz-next">Next →</button></div>` : ''}`;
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
    const items = weeks.get(w).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.brk ? 1 : -1));
    html += `<div class="week ${w === thisWeek ? 'now' : ''}"><h3>${w === thisWeek ? 'This week' : 'Week of ' + fmt(w)}</h3><ul class="list">${items.map(({ l, rec, date, brk }) => {
      if (brk) return `<li class="break-row">${esc(brk.label)}: ${fmt(brk.from)} to ${fmt(brk.to, true)}</li>`;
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
  return `
    <div class="kpis">
      <div class="kpi"><b>${s.done}</b><span>of ${COURSE.lessons.length} lessons</span></div>
      <div class="kpi"><b>${wk.done}${wk.planned ? '/' + wk.planned : ''}</b><span>this week</span></div>
      <div class="kpi"><b>${streak(st)}</b><span>day streak</span></div>
    </div>
    <div class="card" style="margin-top:14px"><div class="row between"><h2>Against the plan</h2>${chip}</div>
      <p class="small">${p.finish ? `Finishing new lessons at this pace: <b>${fmt(p.finish, true)}</b> (target ${fmt(COURSE.target, true)}).` : 'All lessons done.'}</p></div>
    <div class="card"><h2>Subjects</h2>${['Biology', 'Chemistry', 'Physics'].map((k) => `<div class="subject-row"><span class="small"><span class="subj ${k}"></span> ${k}</span>
        <div class="bar ${k}"><i style="width:${Math.round((100 * subj[k].done) / Math.max(1, subj[k].total))}%"></i></div>
        <span class="small muted">${subj[k].done}/${subj[k].total}${subj[k].check !== null ? ` · ${subj[k].check}%` : ''}</span></div>`).join('')}
      <p class="tiny muted" style="margin-top:10px">Lessons done, and the quick-check average for that subject.</p></div>
    <div class="card"><h2>Scores</h2>
      <p class="small">Quick checks, last ${sc.n || 0} lessons: <b>${sc.check === null ? '-' : sc.check + '%'}</b></p>
      <p class="small">Exam questions (self-marked): <b>${sc.exam === null ? '-' : sc.exam + '%'}</b></p>
      <p class="small">Weekly quizzes: ${(st.quizzes || []).length ? (st.quizzes || []).slice(-5).map((q) => `<span class="chip" style="margin:2px 4px 2px 0">${q.score}/${q.of} ${fmt(q.date).replace(/^\w+ /, '')}</span>`).join('') : 'none yet'}</p></div>
    <div class="card"><h2>Check-ups</h2>${cu.map(({ k, c }) => `<p class="small"><b>${k[0].toUpperCase() + k.slice(1)}</b>: ${c ? `${c.score}/${c.of} on ${fmt(c.date)}${checkupGaps(c).length ? `<br><span class="muted">To build up: ${esc(checkupGaps(c).join(', '))}</span>` : ''}` : '<span class="muted">not done yet</span>'}</p>`).join('')}</div>
    <div class="card"><h2>Worth another look</h2>${weak.length ? `<ul class="list">${weak.map((w) => `<li><span class="subj ${w.subject}"></span><span class="grow small"><b>${esc(w.title)}</b><br><span class="muted">${esc(w.why)}</span></span>${parent ? '' : `<a class="btn small ghost" href="#/lesson/${w.id}">Redo</a>`}</li>`).join('')}</ul>` : '<p class="small muted">Nothing stands out yet.</p>'}</div>
    <div class="card"><h2>Recent lessons</h2>${sessions.length ? `<ul class="list">${sessions.map((x) => `<li><span class="when">${fmt(x.date).replace(/ \w+$/, '')}</span><span class="grow small">${esc((lessonMeta(x.lesson) || {}).title || x.lesson)}</span>
        <span class="chip">${x.check}/${x.checkOf}</span>${x.examOf ? `<span class="chip">${x.exam}/${x.examOf}</span>` : ''}</li>`).join('')}</ul><p class="tiny muted" style="margin-top:8px">Quick check, then exam question.</p>` : '<p class="small muted">No lessons yet.</p>'}</div>
    ${(st.flags || []).length ? `<div class="card"><h2>Things ${parent ? 'Isla' : 'you'} flagged as confusing</h2><ul class="list">${st.flags.slice(-8).reverse().map((f) => `<li><span class="when">${fmt(f.date).replace(/ \w+$/, '')}</span><span class="grow small"><b>${esc((lessonMeta(f.lesson) || {}).title || f.lesson)}</b>, ${esc(f.where)}<br><span class="muted">${esc(f.note)}</span></span></li>`).join('')}</ul></div>` : ''}`;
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
    <div class="card"><h2>Study days</h2><p class="small muted">The plan gives you one lesson on each of these days.</p>
      <div class="toggle-days" style="margin-top:10px">${days.map((d) => `<button type="button" class="${S.profile.days.includes(d) ? 'on' : ''}" data-action="toggle-day" data-d="${d}">${DAYS[d]}</button>`).join('')}</div>
      <label class="lab small" for="start">Plan starts</label><input class="field" type="date" id="start" value="${esc(startDate())}" data-action-change="start">
    </div>
    <div class="card"><h2>Days off</h2><p class="small muted">Ski days, races and trips. The plan moves around them.</p>
      <div class="row" style="margin-top:8px"><input class="field" type="date" id="off-date" style="flex:1;margin-top:0"><button class="btn small" data-action="add-off">Add</button></div>
      ${offs.length ? `<ul class="list" style="margin-top:8px">${offs.map((d) => `<li><span class="grow small">${fmt(d, true)}</span><button class="link dim small" data-action="remove-off" data-d="${d}">Remove</button></li>`).join('')}</ul>` : ''}
    </div>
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
  const st = Object.assign(blankState(), cached.state || {});
  const synced = cached.syncedAt ? Date.parse(cached.syncedAt) : 0;
  const stale = cached.fetchedAt && Date.now() - cached.fetchedAt > 15 * 60000;
  app().innerHTML = `<section class="hello"><h1>${esc(st.profile.name || 'Isla')}'s science</h1>
      <p class="sub">Parent view · ${fmt(today())}</p></section>
    <div class="card quiet small">${hasProgress(cached.state) ? `Last saved from ${esc(st.profile.name || 'Isla')}'s phone <b>${ago(synced)}</b>${synced ? ` (${fmt(isoDate(new Date(synced)))} ${fmtTime(synced)})` : ''}.` : 'Connected, but nothing from Isla\'s phone yet. Her progress appears here after her first check-up or lesson with the app linked.'}
      ${stale ? `<br><span class="chip warn" style="margin-top:6px">Could not refresh since ${fmtTime(cached.fetchedAt)}</span>` : `<br><span class="muted">Checked ${ago(cached.fetchedAt)}. Updates itself every few minutes.</span>`}
      <div class="row" style="margin-top:10px"><button class="btn small soft" data-action="parent-refresh">Refresh now</button></div></div>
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
}

/* ---------------- events ---------------- */
document.addEventListener('click', guard((ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  if (a === 'start-session') return startSession();
  if (a === 'day-off') {
    const t = today();
    S.profile.daysOff = (S.profile.daysOff || []).concat(t); save(); renderToday();
    return toast('Marked today as a day off. The plan has moved.', { label: 'Undo', fn: () => { S.profile.daysOff = S.profile.daysOff.filter((d) => d !== t); save(); renderToday(); } });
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
  // lesson steps
  if (RUN && RUN.kind === 'lesson') {
    const lesson = LESSONS[RUN.id];
    if (a === 'step') {
      const d = Number(el.dataset.d);
      if (RUN.step === 5 && d < 0) { RUN.step = 3; RUN.q = 0; }
      else RUN.step = Math.max(0, Math.min(6, RUN.step + d));
      window.scrollTo(0, 0); return renderLesson(lesson);
    }
    if (a === 'answer') { RUN.answers[RUN.q] = Number(el.dataset.k); return renderLesson(lesson); }
    if (a === 'next-q') {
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
    if (a === 'review-answer') { item.picked = Number(el.dataset.k); RUN.of++; if (item.picked === item.answer) RUN.score++; scheduleItem(item.key, item.picked === item.answer); save(); return renderReview(); }
    if (a === 'card-show') { item.shown = true; return renderReview(); }
    if (a === 'card-grade') { const ok = el.dataset.ok === '1'; RUN.of++; if (ok) RUN.score++; scheduleItem(item.key, ok); save(); RUN.i++; window.scrollTo(0, 0); return renderReview(); }
    if (a === 'review-next') { RUN.i++; window.scrollTo(0, 0); return renderReview(); }
    if (a === 'review-continue') { const then = RUN.then; RUN = { kind: 'review-done', review: { score: RUN.score, of: RUN.of } }; return go(`#/lesson/${then}`); }
  }
  if (RUN && RUN.kind === 'quiz') {
    if (a === 'quiz-answer') { RUN.picks[RUN.i] = Number(el.dataset.k); return renderQuiz(); }
    if (a === 'quiz-next') { RUN.i++; window.scrollTo(0, 0); return renderQuiz(); }
  }
  if (RUN && RUN.kind === 'checkup' && a === 'checkup-answer') { RUN.picks[RUN.i] = Number(el.dataset.k); RUN.i++; window.scrollTo(0, 0); return renderCheckup(); }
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
document.addEventListener('change', guard((ev) => {
  const el = ev.target;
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
  if (!S.profile.start) { S.profile.start = COURSE.start; save(false); }
  if (S.updatedAt && !syncMeta().lastOk) setSyncMeta({ dirtySince: S.updatedAt });
  window.addEventListener('hashchange', route);
  route();
  paintSyncPill();
  if (joined === 'join') toast('This phone is linked. Progress will be saved to the sheet.');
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
