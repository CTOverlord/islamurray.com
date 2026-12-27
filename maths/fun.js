/* Isla's rewards: points, the lucky dip after a lesson, and the slalom (added 21 December 2026).
   ONE copy of this file is built into BOTH of her apps (science and maths) by their tools/build_app.py.

   Isla asked for something fun at the end of a lesson. What this adds:
   - Points for every lesson and mini exam, DOUBLED when her backlog in that subject is empty (keeping up to date pays).
   - A lucky dip on the lesson's Done screen: pick one of three cards for bonus points.
   - Three slalom runs for every lesson (she holds at most six). The slalom is the game on the #/fun page.
   - Gear for her skier, bought with points. Some gear only opens while her streak is long enough.

   One pile of points for both subjects: her two apps live on the same site, so they share one saved copy in this
   browser (LS_FUN). Each app also carries a copy inside its own progress (S.fun), so it reaches both progress sheets
   and her other device. Every merge is "keep everything from both", so the copies always agree in the end.

   Rules for whoever changes this file (the weekly rewards agent: projects/learning-rewards/README.md):
   - Nothing here may break a lesson. The apps call in only through their own fun(...) helper, which swallows any
     fault, and every click handler below is wrapped the same way.
   - Never write to anything outside S.fun and LS_FUN. Lessons, streaks, the plan and the laptop lock never read this.
   - Never change or remove a gear id or an earn id that has shipped: she may own it.
   - merge() must stay order-free: merge(a, b) and merge(b, a) give the same thing, and merging twice changes nothing.
   - No regex lookbehind, no dependencies, no network calls. An older iPhone has to run it.
   - The weekly agent may ONLY add lines to GEAR, one piece of gear to a line, each with since: 'YYYY-MM-DD' (the day
     it was added: for two weeks it carries a New tag and is named on her Today card). Every other line of this file,
     and every GEAR line that has shipped, is pinned by projects/learning-rewards/tools/check_rewards.js, which must
     pass before anything is published. A change to the code itself is made in a session with Dad, who then re-pins it. */
'use strict';

const FUN = (() => {
  const LS_FUN = 'isla-fun-v1';
  const RUNS_PER_LESSON = 3, RUN_BAG = 6;
  const PTS = { lesson: 20, sharp: 10, exam: 30, examSharp: 20, welcomeEach: 10, welcomeMax: 300, finish: 5, clean: 10, better: 5 };
  const DIP = [[5, 30], [10, 30], [15, 20], [25, 12], [40, 6], [75, 2]]; // [points, chances out of 100]
  // the slalom
  const W = 360, H = 560, SKIER_Y = 150, GATES = 40, MAXLAT = 320, ACC = 2200, MAX_RANK = 10, RANK_UP_AT = 37;

  /* ---- gear: one line each. kind: suit, helmet, trail or theme. price 0 = hers from the start.
     streak: n = can only be bought while her streak in the app she is using is n days or more. ---- */
  const GEAR = [
    { id: 'suit-red', kind: 'suit', name: 'Race red', price: 0, col: '#e2483d' },
    { id: 'suit-blue', kind: 'suit', name: 'Glacier blue', price: 150, col: '#2f7fd1' },
    { id: 'suit-pink', kind: 'suit', name: 'Hot pink', price: 150, col: '#f0569c' },
    { id: 'suit-mint', kind: 'suit', name: 'Mint', price: 200, col: '#35c4a8' },
    { id: 'suit-black', kind: 'suit', name: 'Stealth black', price: 300, col: '#23242e' },
    { id: 'suit-purple', kind: 'suit', name: 'Team purple', price: 300, col: '#7a5bd6' },
    { id: 'suit-gold', kind: 'suit', name: 'Gold medal suit', price: 700, col: '#e9b949', streak: 5 },
    { id: 'helmet-white', kind: 'helmet', name: 'White', price: 0, col: '#f4f6fa' },
    { id: 'helmet-black', kind: 'helmet', name: 'Matt black', price: 150, col: '#23242e' },
    { id: 'helmet-pink', kind: 'helmet', name: 'Pink', price: 150, col: '#f0569c' },
    { id: 'helmet-teal', kind: 'helmet', name: 'Teal', price: 200, col: '#18a39a' },
    { id: 'helmet-chrome', kind: 'helmet', name: 'Chrome', price: 350, col: '#c3cedc' },
    { id: 'helmet-gold', kind: 'helmet', name: 'Gold', price: 600, col: '#e9b949', streak: 7 },
    { id: 'trail-tracks', kind: 'trail', name: 'Fresh tracks', price: 0, cols: ['#b9c9da'] },
    { id: 'trail-ice', kind: 'trail', name: 'Blue ice', price: 250, cols: ['#4aa3e8', '#9fd2ff'] },
    { id: 'trail-fire', kind: 'trail', name: 'Fire', price: 400, cols: ['#ff5a2a', '#ffb02e', '#ffe45c'] },
    { id: 'trail-aurora', kind: 'trail', name: 'Aurora', price: 500, cols: ['#3ee6a3', '#39c0f0', '#9a6bff'] },
    { id: 'trail-rainbow', kind: 'trail', name: 'Rainbow', price: 800, cols: ['#ef5b5b', '#f6a13c', '#f7d94c', '#5bc470', '#4aa3e8', '#8a6bd8'], streak: 3 },
    { id: 'theme-day', kind: 'theme', name: 'Bluebird day', price: 0, t: { snow: '#f3f7fb', shade: '#dde7f1', tree: '#2f6b4a', ink: '#1b2a3a', hud: 'rgba(255,255,255,.86)' } },
    { id: 'theme-sunset', kind: 'theme', name: 'Sunset run', price: 500, t: { snow: '#fde8de', shade: '#f6cfc0', tree: '#5a3d52', ink: '#3a2233', hud: 'rgba(255,244,238,.88)' } },
    { id: 'theme-night', kind: 'theme', name: 'Night slalom', price: 900, t: { snow: '#1c2942', shade: '#27375a', tree: '#0e1c2c', ink: '#eaf1ff', hud: 'rgba(16,24,44,.82)', night: true } },
    { id: 'theme-aurora', kind: 'theme', name: 'Aurora night', price: 1400, t: { snow: '#16233c', shade: '#203354', tree: '#0b1826', ink: '#eaf1ff', hud: 'rgba(12,20,38,.82)', night: true, aurora: true }, streak: 10 },
    { id: 'suit-holly', kind: 'suit', name: 'Holly green', price: 300, col: '#1f7a4a', since: '2026-12-21' },
    { id: 'trail-tinsel', kind: 'trail', name: 'Tinsel', price: 450, cols: ['#e2483d', '#e9b949', '#2e9e5b'], since: '2026-12-21' },
    { id: 'theme-eve', kind: 'theme', name: 'Christmas Eve', price: 1000, t: { snow: '#1a2640', shade: '#253556', tree: '#2a8a55', ink: '#fff3e2', hud: 'rgba(20,24,44,.82)', night: true }, streak: 7, since: '2026-12-21' },
    { id: 'suit-midnight', kind: 'suit', name: 'Midnight blue', price: 300, col: '#1d3a8a', since: '2026-12-27' },
    { id: 'trail-fireworks', kind: 'trail', name: 'Fireworks', price: 450, cols: ['#f0569c', '#ffd23f', '#5fd4f0', '#b46bff'], since: '2026-12-27' },
    { id: 'theme-newyear', kind: 'theme', name: 'New Year night', price: 1000, t: { snow: '#1e1b40', shade: '#2b2756', tree: '#3f8f8a', ink: '#fff0f6', hud: 'rgba(26,22,52,.82)', night: true }, streak: 5, since: '2026-12-27' },
  ];
  const GEAR_BY = {};
  GEAR.forEach((g) => { GEAR_BY[g.id] = g; });
  const KINDS = [['suit', 'Suits'], ['helmet', 'Helmets'], ['trail', 'Trails'], ['theme', 'Courses']];
  const START = { suit: 'suit-red', helmet: 'helmet-white', trail: 'trail-tracks', theme: 'theme-day' };
  // gear added in the last two weeks carries a New tag (a day early is fine: the agent works on New Zealand time)
  const NEW_DAYS = 14;
  const isNew = (g) => { if (!g.since) return false; const d = Math.round((Date.parse(today()) - Date.parse(g.since)) / 864e5); return d >= -1 && d < NEW_DAYS; };

  let F = null;   // the rewards state: see blank()
  let G = null;   // the run on screen
  const UI = { kind: 'suit', arm: '', armT: null, dip: null, result: null, overAt: 0 };

  /* ---------------- state ---------------- */
  // earn: [{ id, t, d, p, r, w, x, s }] one line per reward (id is unique, so the same lesson never pays twice)
  // days: { 'YYYY-MM-DD': { n: runs started, p: points won on the slope, b: best score } }
  // buys: [{ id, item, c, t }]   wear: { suit, helmet, trail, theme } + setAt   best: { s, d }   rank: slalom level
  const blank = () => ({ v: 1, earn: [], days: {}, buys: [], wear: {}, setAt: 0, best: null, rank: 1 });
  const appName = () => (typeof LS_STATE === 'string' && LS_STATE.indexOf('maths') >= 0 ? 'maths' : 'science');
  const ok = () => typeof S !== 'undefined' && !!S && (typeof MODE === 'undefined' || MODE !== 'parent');
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);

  function merge(a, b) {
    a = a || {}; b = b || {};
    const out = blank();
    const js = (o) => JSON.stringify(o);
    const byId = (better) => {
      const m = new Map();
      for (const e of [].concat(a[better.key] || [], b[better.key] || [])) {
        if (!e || !e.id) continue;
        const o = m.get(e.id);
        m.set(e.id, !o || better.fn(e, o) ? e : o);
      }
      return [...m.values()].sort((p, q) => (num(p.t) - num(q.t)) || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));
    };
    // the same reward on two copies: the bigger one, then the earlier one, then whichever sorts first as text
    out.earn = byId({ key: 'earn', fn: (e, o) => num(e.p) !== num(o.p) ? num(e.p) > num(o.p) : num(e.t) !== num(o.t) ? num(e.t) < num(o.t) : js(e) < js(o) });
    out.buys = byId({ key: 'buys', fn: (e, o) => num(e.t) !== num(o.t) ? num(e.t) < num(o.t) : js(e) < js(o) });
    const days = {};
    for (const src of [a.days || {}, b.days || {}]) {
      for (const d of Object.keys(src)) {
        const x = days[d] || { n: 0, p: 0, b: 0 }, y = src[d] || {};
        days[d] = { n: Math.max(x.n, num(y.n)), p: Math.max(x.p, num(y.p)), b: Math.max(x.b, num(y.b)) };
      }
    }
    Object.keys(days).sort().forEach((d) => { out.days[d] = days[d]; });
    const wa = { w: a.wear || {}, t: num(a.setAt) }, wb = { w: b.wear || {}, t: num(b.setAt) };
    const w = wa.t !== wb.t ? (wa.t > wb.t ? wa : wb) : (js(wa.w) <= js(wb.w) ? wa : wb);
    for (const [k] of KINDS) if (typeof w.w[k] === 'string') out.wear[k] = w.w[k];
    out.setAt = w.t;
    const best = [a.best, b.best].filter((x) => x && num(x.s) > 0).map((x) => ({ s: num(x.s), d: String(x.d || '') }))
      .sort((p, q) => (q.s - p.s) || (p.d < q.d ? -1 : 1))[0];
    out.best = best || null;
    out.rank = Math.max(1, Math.min(MAX_RANK, Math.max(num(a.rank), num(b.rank))));
    return out;
  }
  function loadShared() { try { return JSON.parse(localStorage.getItem(LS_FUN)) || null; } catch (e) { return null; } }
  // bring the shared copy and this app's copy together; anything new goes to both, and on to this app's sheet
  function sync() {
    if (!ok()) return false;
    const shared = loadShared();
    const merged = merge(shared, S.fun);
    welcome(merged);
    const mj = JSON.stringify(merged);
    if (mj !== JSON.stringify(shared)) localStorage.setItem(LS_FUN, mj);
    F = merged;
    if (mj !== JSON.stringify(S.fun || null)) { S.fun = JSON.parse(mj); save(); }
    return true;
  }
  // after a change made here: write both copies; the caller says whether to save now (a lesson saves by itself)
  function push(doSave) {
    F = merge(F, null);
    const mj = JSON.stringify(F);
    localStorage.setItem(LS_FUN, mj);
    S.fun = JSON.parse(mj);
    if (doSave) save();
  }
  // the first time she opens an app with this in it: points for the lessons she has already done there
  function welcome(f) {
    const id = 'welcome-' + appName();
    if (f.earn.some((e) => e.id === id)) return;
    const n = Object.keys(S.lessons || {}).filter((k) => S.lessons[k] && S.lessons[k].done).length;
    if (!n) return;
    f.earn.push({ id, t: Date.now(), d: today(), p: Math.min(PTS.welcomeMax, PTS.welcomeEach * n), r: RUNS_PER_LESSON, w: 'welcome' });
  }

  const sum = (list, k) => list.reduce((s, e) => s + num(e[k]), 0);
  const earned = () => sum(F.earn, 'p') + sum(Object.values(F.days), 'p');
  const spent = () => sum(F.buys, 'c');
  const points = () => Math.max(0, earned() - spent());
  const runsLeft = () => Math.max(0, Math.min(RUN_BAG, sum(F.earn, 'r') - sum(Object.values(F.days), 'n')));
  const owns = (id) => { const g = GEAR_BY[id]; return !!g && (!g.price || F.buys.some((b) => b.item === id)); };
  const worn = (kind) => { const v = F.wear[kind]; return v && owns(v) && GEAR_BY[v].kind === kind ? v : START[kind]; };
  const streakNow = () => { try { return streakInfo().now || 0; } catch (e) { return 0; } };
  const backlog = () => { try { return Math.max(0, -status().diff); } catch (e) { return 0; } };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const nice = (n) => Number(n).toLocaleString('en-NZ');

  /* ---------------- what a lesson and a mini exam pay ---------------- */
  // called by the app when a lesson is finished for the first time (after it is recorded, before the app saves)
  function onLesson(lessonId, right, of) {
    if (!sync()) return;
    const id = `les-${appName()}-${lessonId}`;
    if (F.earn.some((e) => e.id === id)) return;
    const sharp = of > 0 && right / of >= 0.8, x = backlog() === 0 ? 2 : 1;
    const r = Math.min(RUNS_PER_LESSON, Math.max(0, RUN_BAG - runsLeft()));
    F.earn.push({ id, t: Date.now(), d: today(), p: (PTS.lesson + (sharp ? PTS.sharp : 0)) * x, r, w: 'lesson', x, s: sharp ? 1 : 0 });
    push(false);
  }
  // called by the app when a mini exam is saved
  function onExam(examId, score, of) {
    if (!sync()) return;
    const id = `exam-${appName()}-${examId}`;
    if (F.earn.some((e) => e.id === id)) return;
    const sharp = of > 0 && score / of >= 0.8, x = backlog() === 0 ? 2 : 1;
    F.earn.push({ id, t: Date.now(), d: today(), p: (PTS.exam + (sharp ? PTS.examSharp : 0)) * x, r: 0, w: 'exam', x, s: sharp ? 1 : 0 });
    push(false);
  }
  function pickDip() { let r = Math.random() * 100; for (const [p, c] of DIP) { if ((r -= c) < 0) return p; } return DIP[0][0]; }
  function dip(lessonId, i) {
    const les = F.earn.find((e) => e.id === `les-${appName()}-${lessonId}`), id = `dip-${appName()}-${lessonId}`;
    if (!les || F.earn.some((e) => e.id === id)) return;
    const x = les.x || 1, vals = [pickDip(), pickDip(), pickDip()].map((v) => v * x);
    F.earn.push({ id, t: Date.now(), d: today(), p: vals[i], r: 0, w: 'dip', x });
    UI.dip = { lessonId, i, vals };
    push(true);
  }

  /* ---------------- the cards the apps show ---------------- */
  function doneCard(lessonId, repeat) {
    if (!sync()) return '';
    return `<div id="fun-done" data-lesson="${esc(lessonId)}" data-repeat="${repeat ? 1 : 0}">${doneInner(lessonId, repeat)}</div>`;
  }
  function slopeLine() {
    const left = runsLeft();
    return left ? `<p style="margin-top:12px"><b>${plural(left, 'slalom run')} ready.</b></p><div class="step-nav" style="margin-top:10px"><a class="btn" href="#/fun">Hit the slope</a></div>`
      : `<p class="small muted" style="margin-top:12px">No slalom runs left. Your next lesson earns ${RUNS_PER_LESSON} more.</p><div class="step-nav" style="margin-top:10px"><a class="btn soft" href="#/fun">Gear and points</a></div>`;
  }
  function doneInner(lessonId, repeat) {
    const les = F.earn.find((e) => e.id === `les-${appName()}-${lessonId}`), dp = F.earn.find((e) => e.id === `dip-${appName()}-${lessonId}`);
    if (repeat || !les) return `<div class="card fun-card"><p><b>${nice(points())} points</b> to spend on gear.</p>${slopeLine()}</div>`;
    const behind = backlog();
    const lines = [`<li><span>Lesson done</span><b>+${PTS.lesson}</b></li>`];
    if (les.s) lines.push(`<li><span>Sharp quick check</span><b>+${PTS.sharp}</b></li>`);
    if (les.x > 1) lines.push('<li><span>Up to date, so it counts double</span><b>×2</b></li>');
    let dipHTML;
    if (dp) {
      const shown = UI.dip && UI.dip.lessonId === lessonId ? UI.dip : null;
      dipHTML = `<p class="fun-sub">Lucky dip</p><div class="fun-dip">${[0, 1, 2].map((i) => shown
        ? `<span class="fun-dipcard ${i === shown.i ? 'won' : 'other'}">+${shown.vals[i]}</span>`
        : (i === 1 ? `<span class="fun-dipcard won">+${dp.p}</span>` : '<span class="fun-dipcard other">·</span>')).join('')}</div>
        <p class="small" style="margin-top:8px"><b>+${dp.p} points</b> from the lucky dip.</p>`;
    } else {
      dipHTML = `<p class="fun-sub">Lucky dip: pick one</p><div class="fun-dip">${[0, 1, 2].map((i) => `<button type="button" class="fun-dipcard" data-fun="dip" data-i="${i}" aria-label="Card ${i + 1}">?</button>`).join('')}</div>
        <p class="tiny muted" style="margin-top:8px">Each card hides between ${DIP[0][0] * (les.x || 1)} and ${DIP[DIP.length - 1][0] * (les.x || 1)} bonus points.</p>`;
    }
    return `<div class="card fun-card">
      <div class="fun-big">+${les.p} points</div>
      <ul class="fun-lines">${lines.join('')}</ul>
      ${les.x > 1 ? '' : `<p class="small muted" style="margin-top:6px">${behind ? `${plural(behind, 'lesson')} in your backlog. Clear it and every lesson pays double.` : 'Stay up to date and every lesson pays double.'}</p>`}
      ${dipHTML}
      <p class="small" style="margin-top:12px">You have <b>${nice(points())} points</b>.</p>
      ${slopeLine()}</div>`;
  }
  function todayCard() {
    if (!sync()) return '';
    const left = runsLeft(), behind = backlog();
    const line = left ? `<b>${plural(left, 'slalom run')} ready.</b> ${nice(points())} points to spend on gear.`
      : `Each lesson earns ${RUNS_PER_LESSON} slalom runs and a lucky dip. ${nice(points())} points so far.`;
    const fresh = GEAR.filter((g) => isNew(g) && !owns(g.id));
    const newLine = fresh.length ? `<p class="small"><span class="fun-new">New</span> ${fresh.slice(0, 3).map((g) => `<b>${esc(g.name)}</b>`).join(', ')}${fresh.length > 3 ? ` and ${fresh.length - 3} more` : ''} in the gear shop.</p>` : '';
    return `<div class="card fun-today"><div class="fun-row"><span class="fun-ico">${skierSVG(worn('suit'), worn('helmet'))}</span>
      <div class="fun-grow"><p>${line}</p><p class="small muted">${behind ? `Lessons pay double once your backlog (${behind}) is clear.` : 'You are up to date, so lessons pay double.'}</p>${newLine}</div>
      <a class="btn small ${left ? '' : 'soft'}" href="#/fun">${left ? 'Slalom' : 'Gear'}</a></div></div>`;
  }
  // one line for the parent view
  function parentLine(st) {
    const f = merge(st && st.fun, null);
    const pts = Math.max(0, sum(f.earn, 'p') + sum(Object.values(f.days), 'p') - sum(f.buys, 'c'));
    const runs = sum(Object.values(f.days), 'n');
    return `Rewards: ${nice(pts)} points to spend, ${plural(f.buys.length, 'piece')} of gear bought, ${plural(runs, 'slalom run')} played${f.best ? `, best score ${nice(f.best.s)}` : ''}. Points come only from lessons, mini exams and the runs a lesson earns.`;
  }

  /* ---------------- drawings for the gear shelves ---------------- */
  // colour sums, shared with the slope further down. A colour that cannot be read comes out grey rather than stopping a run.
  const rgbOf = (h) => { const s = String(h || '').replace('#', ''), f = s.length === 3 ? s.replace(/./g, '$&$&') : s, n = parseInt(f, 16); return f.length === 6 && Number.isFinite(n) ? [n >> 16, (n >> 8) & 255, n & 255] : [128, 128, 128]; };
  const mix = (a, b, t) => { const p = rgbOf(a), q = rgbOf(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const rgba = (h, o) => { const p = rgbOf(h); return `rgba(${p[0]},${p[1]},${p[2]},${o})`; };
  const SNOW_TILE = '<rect width="48" height="48" fill="#e4eef8"/><path d="M0 36L36 0h9L0 45z" fill="#fff" opacity=".75"/>';
  function skierSVG(suitId, helmetId) { // seen from above, as she is on the slope
    const s = (GEAR_BY[suitId] || GEAR_BY[START.suit]).col, h = (GEAR_BY[helmetId] || GEAR_BY[START.helmet]).col;
    return `<svg viewBox="0 0 48 48" aria-hidden="true">${SNOW_TILE}<path d="M9 2q7 9 2 20M16 1q7 9 3 19" fill="none" stroke="#bccfe2" stroke-width="1.6" stroke-linecap="round"/>`
      + '<g transform="rotate(-16 24 25)"><ellipse cx="27.5" cy="29" rx="10" ry="14" fill="#1e3c64" opacity=".17"/>'
      + `<rect x="17.4" y="7" width="4" height="35" rx="2" fill="#2b2f3a"/><rect x="26.6" y="7" width="4" height="35" rx="2" fill="#2b2f3a"/><rect x="17.4" y="36" width="4" height="6" rx="2" fill="${s}"/><rect x="26.6" y="36" width="4" height="6" rx="2" fill="${s}"/>`
      + '<path d="M13.4 25.6l-4.8-14.6M34.6 25.6l4.8-14.6" fill="none" stroke="#4a4f5c" stroke-width="1.4" stroke-linecap="round"/>'
      + `<path d="M18 22.6l-4.6 3M30 22.6l4.6 3" fill="none" stroke="${s}" stroke-width="4.8" stroke-linecap="round"/><circle cx="13.4" cy="25.6" r="2.5" fill="#23242e"/><circle cx="34.6" cy="25.6" r="2.5" fill="#23242e"/>`
      + `<ellipse cx="24" cy="22.6" rx="8.6" ry="10" fill="${s}"/><path d="M24 12.6a8.6 10 0 0 1 0 20z" fill="#000" opacity=".16"/><ellipse cx="21" cy="19.2" rx="3" ry="4.4" fill="#fff" opacity=".24"/>`
      + `<circle cx="24" cy="30" r="6.7" fill="${h}"/><circle cx="24" cy="30" r="6.7" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="1"/>`
      + '<path d="M19.3 26.8a5.6 5.6 0 0 1 9.4 0" fill="none" stroke="#23242e" stroke-width="2" stroke-linecap="round"/><path d="M19.6 33.2a5.4 5.4 0 0 0 8.8 0" fill="none" stroke="#ff9d3c" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="21.7" cy="27.6" rx="2.2" ry="1.4" fill="#fff" opacity=".45"/></g></svg>';
  }
  function gearSVG(g) {
    if (g.kind === 'suit') return skierSVG(g.id, worn('helmet'));
    if (g.kind === 'helmet') return skierSVG(worn('suit'), g.id);
    if (g.kind === 'trail') { // two ski tracks down the tile, banded in the trail's colours
      const n = g.cols.length, steps = Math.max(4, Math.ceil(20 / n)), piece = (i, off) => { const pts = []; for (let k = 0; k <= steps; k++) { const t = (i + k / steps) / n; pts.push(`${(24 + off + Math.sin(t * 5.2 + 0.4) * 9).toFixed(1)},${(4 + t * 36).toFixed(1)}`); } return pts.join(' '); };
      const line = (c, i, off, w, o) => `<polyline points="${piece(i, off)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`;
      return `<svg viewBox="0 0 48 48" aria-hidden="true">${SNOW_TILE}${g.cols.map((c, i) => [-4.5, 4.5].map((off) => (n > 1 ? line(c, i, off, 7.5, '.22') : '') + line(c, i, off, 3, '1')).join('')).join('')}`
        + '<ellipse cx="19.6" cy="43.4" rx="5.4" ry="2.2" fill="#1e3c64" opacity=".16"/><circle cx="18.4" cy="41.4" r="4.2" fill="#2b2f3a"/><path d="M15.6 43.6a3.6 3.6 0 0 0 5.6 0" fill="none" stroke="#ff9d3c" stroke-width="1.6" stroke-linecap="round"/></svg>';
    }
    // a course: a postcard of the hill in its own colours
    const t = g.t, sky = t.night ? mix(t.snow, '#000000', 0.42) : mix(t.shade, '#ffffff', 0.3), far = mix(t.shade, t.tree, 0.32);
    const fir = (x, y) => `<path d="M${x} ${y - 13}l4.6 7.4h-2.2l4 6.6h-12.8l4-6.6h-2.2z" fill="${t.tree}"/><path d="M${x} ${y - 13}l4.6 7.4h-2.2l4 6.6h-6.4z" fill="#000" opacity=".16"/><path d="M${x} ${y - 13}l2.4 3.9-2.4-.9-2.4.9z" fill="#fff" opacity="${t.night ? '.55' : '.92'}"/><rect x="${x - 0.9}" y="${y + 1}" width="1.8" height="2.6" fill="#6b4a35"/>`;
    const flag = (x, y, c, d) => `<rect x="${x}" y="${y}" width="1.6" height="9" rx=".8" fill="${d}"/><rect x="${x + 1.2}" y="${y + 0.4}" width="5.4" height="4" rx=".9" fill="${c}"/>`;
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" fill="${sky}"/>`
      + (t.night ? '<g fill="#fff"><circle cx="7" cy="7" r=".9"/><circle cx="17" cy="4.5" r=".7"/><circle cx="26" cy="9" r=".8"/><circle cx="44" cy="5" r=".7"/><circle cx="12" cy="13" r=".6"/><circle cx="31" cy="3.5" r=".6"/></g><circle cx="38" cy="11" r="4.4" fill="#fff3c4"/><circle cx="38" cy="11" r="7.4" fill="#fff3c4" opacity=".16"/>'
        : '<circle cx="37" cy="11" r="8.6" fill="#ffd45e" opacity=".28"/><circle cx="37" cy="11" r="5.2" fill="#ffd45e"/>')
      + (t.aurora ? '<path d="M1 13q10-9 21-2t25-4" fill="none" stroke="#3ee6a3" stroke-width="3.6" stroke-linecap="round" opacity=".75"/><path d="M2 19q12-8 21-2t24-3" fill="none" stroke="#9a6bff" stroke-width="2.6" stroke-linecap="round" opacity=".6"/>' : '')
      + `<path d="M0 31l12-14 8 9 9-13 19 19v16h-48z" fill="${far}"/><path d="M12 17l-3.8 4.5 2.8-.9 1.4 2.2 1.9-2.4 2.3.9zM29 13l-3.5 5.1 2.6-1 1.5 2 1.9-2.3 2.5 1.4z" fill="#fff" opacity="${t.night ? '.5' : '.92'}"/>`
      + `<path d="M0 32q12-6 24-1t24-3v20h-48z" fill="${t.snow}"/><path d="M0 40q13-5 25-1t23-2v11h-48z" fill="${t.shade}" opacity=".75"/>`
      + `<path d="M22 31q7 5 1 10t2 7M25.4 31q7 5 1 10t2 7" fill="none" stroke="${mix(t.shade, t.ink, 0.3)}" stroke-width="1" stroke-linecap="round" opacity=".8"/>`
      + fir(7, 36) + fir(42, 39) + flag(15, 33, '#e2483d', '#b0332a') + flag(31, 36, '#2f7fd1', '#1f5a9e') + '</svg>';
  }

  /* ---------------- the #/fun page ---------------- */
  function page() {
    if (!ok()) { location.hash = '#/today'; return; }
    if (G && G.state !== 'over' && document.getElementById('fun-cv')) return; // a sync must never redraw over a run
    sync();
    halt();
    const left = runsLeft(), now = streakNow(), pts = points(), behind = backlog();
    const shelf = GEAR.filter((g) => g.kind === UI.kind).sort((p, q) => (owns(q.id) - owns(p.id)) || (p.price - q.price)).map((g) => {
      const mine = owns(g.id), on = worn(g.kind) === g.id, locked = !mine && g.streak && now < g.streak, short = !mine && pts < g.price;
      const foot = on ? '<span class="fun-tag on">In use</span>' : mine ? '<span class="fun-tag">Yours</span>'
        : UI.arm === g.id ? '<span class="fun-tag buy">Tap again to buy</span>'
        : locked ? `<span class="fun-tag lock">${g.streak}-day streak</span><span class="fun-price short">${nice(g.price)}</span>`
        : `<span class="fun-price${short ? ' short' : ''}">${nice(g.price)} points</span>`;
      return `<button type="button" class="fun-item${on ? ' on' : ''}${locked ? ' locked' : ''}${g.streak ? ' special' : ''}" data-fun="gear" data-id="${g.id}">${!mine && isNew(g) ? '<span class="fun-new corner">New</span>' : ''}<span class="fun-prev">${gearSVG(g)}</span><b>${esc(g.name)}</b>${foot}</button>`;
    }).join('');
    const newIn = {}; GEAR.forEach((g) => { if (isNew(g) && !owns(g.id)) newIn[g.kind] = true; });
    const res = UI.result;
    app().innerHTML = `<section class="hello"><h1>Slalom</h1><p class="sub">Your reward for lessons done. Level ${F.rank} course${F.best ? ` · best score ${nice(F.best.s)}` : ''}</p></section>
      <div class="card fun-game"><div class="fun-stage"><canvas id="fun-cv" data-fun="slope" width="${W}" height="${H}" aria-label="Slalom course. Tap it to start a run."></canvas></div>
        <div id="fun-panel">${res ? resultHTML(res) : startHTML(left)}</div></div>
      <div class="card"><h2>${nice(pts)} points</h2>
        <p class="small">A lesson is ${PTS.lesson} points, plus ${PTS.sharp} for a sharp quick check, plus a lucky dip. A mini exam is ${PTS.exam}, plus ${PTS.examSharp} for 8 out of 10 or better. ${behind ? `<b>All of it doubles once your backlog (${behind}) is clear.</b>` : '<b>You are up to date, so all of it counts double.</b>'}</p>
        <p class="small muted" style="margin-top:6px">A finished run is ${PTS.finish} points, a clean run ${PTS.clean} more, and beating your best of the day ${PTS.better} more. Maths and science share the same points and gear.</p></div>
      <div class="card"><h2>Gear</h2><div class="fun-chips" role="group" aria-label="Kinds of gear">${KINDS.map(([k, n]) => `<button type="button" class="fun-chip${UI.kind === k ? ' on' : ''}" data-fun="kind" data-k="${k}" aria-pressed="${UI.kind === k}">${n}${newIn[k] ? '<i class="fun-dot" title="Something new"></i>' : ''}</button>`).join('')}</div>
        <div class="fun-grid">${shelf}</div>
        <p class="tiny muted" style="margin-top:10px">Tap gear that is yours to use it. Tap a price to buy, then tap again to say yes. Streak gear opens while your streak is that long, and stays yours once bought.</p></div>
      <div class="step-nav"><a class="btn ghost" href="#/today">Back to Today</a></div>`;
    fit();
    drawIdle();
  }
  function startHTML(left) {
    return left ? `<button type="button" class="btn fun-start" data-fun="start">Start a run · ${left} left</button>
        <p class="tiny muted" style="margin-top:8px">Tap the slope to start. Steer through every gate: slide a finger or the mouse across the slope, or use the arrow keys or A and D. Space starts and P pauses on a keyboard.</p>`
      : `<p><b>No runs left.</b></p><p class="small muted">Every lesson earns ${RUNS_PER_LESSON} more, in maths or science. You can hold up to ${RUN_BAG}.</p>
        <div class="step-nav" style="margin-top:10px"><a class="btn soft" href="#/today">Back to Today</a></div>`;
  }
  function resultHTML(r) {
    const left = runsLeft();
    const bits = [`<li><span>Finished the course</span><b>+${PTS.finish}</b></li>`];
    if (r.clean) bits.push(`<li><span>Clean run: every gate</span><b>+${PTS.clean}</b></li>`);
    if (r.better) bits.push(`<li><span>Beat your best today</span><b>+${PTS.better}</b></li>`);
    return `<div class="fun-big">${nice(r.score)}</div><p class="small muted" style="text-align:center">${r.cleared} of ${GATES} gates · best combo ${r.combo} · ${plural(r.perfect, 'perfect line')}</p>
      ${r.record ? '<p style="text-align:center;margin-top:6px"><b>Your best score yet.</b></p>' : ''}
      ${r.rankUp ? `<p style="text-align:center;margin-top:6px"><b>Level up.</b> Your next course is level ${r.rankUp}: tighter gates, more speed.</p>` : ''}
      <ul class="fun-lines">${bits.join('')}</ul>
      ${left ? `<button type="button" class="btn fun-start" data-fun="start">Go again · ${left} left</button>` : `<p class="small muted" style="margin-top:10px;text-align:center">That was your last run. Your next lesson earns ${RUNS_PER_LESSON} more.</p>`}`;
  }
  function gearTap(id) {
    const g = GEAR_BY[id]; if (!g) return;
    if (owns(id)) { F.wear[g.kind] = id; F.setAt = Date.now(); push(true); return page(); }
    const now = streakNow(), pts = points();
    if (g.streak && now < g.streak) return toast(`${g.name} opens at a ${g.streak}-day streak. You are on ${now}.`);
    if (pts < g.price) return toast(`${nice(g.price - pts)} more points and ${g.name} is yours.`);
    if (UI.arm !== id) { // first tap arms it, the second buys (never a browser pop-up)
      UI.arm = id; clearTimeout(UI.armT);
      UI.armT = setTimeout(() => { if (UI.arm === id) { UI.arm = ''; if (onPage()) page(); } }, 6000);
      return page();
    }
    UI.arm = ''; clearTimeout(UI.armT);
    F.buys.push({ id: 'buy-' + id, item: id, c: g.price, t: Date.now() });
    F.wear[g.kind] = id; F.setAt = Date.now();
    push(true); page(); toast(`${g.name} is yours.`);
  }
  const onPage = () => (location.hash || '').replace(/^#\/?/, '').split('/')[0] === 'fun';

  /* ---------------- the slalom ---------------- */
  function rng(seedText) { // a small seeded generator, so today's course is the same on every run and every device
    let h = 2166136261;
    for (let i = 0; i < seedText.length; i++) { h ^= seedText.charCodeAt(i); h = Math.imul(h, 16777619); }
    return () => { h = (h + 0x6D2B79F5) | 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function buildCourse(date, rank) {
    const r = rng(`${date}:${rank}`);
    const v0 = 165 + rank * 8, v1 = 240 + rank * 14, spacing = 172 - rank * 3, gap = Math.max(56, 96 - rank * 4);
    const reach = 0.7 * MAXLAT * (spacing / v1); // how far she can get across between two gates at top speed
    const gates = [];
    let x = W / 2, side = r() < 0.5 ? -1 : 1, d = 420;
    for (let i = 0; i < GATES; i++) {
      const stepX = Math.min(reach, 44 + r() * (40 + rank * 6));
      let nx = x + side * stepX;
      if (nx < 56 || nx > W - 56) { side = -side; nx = x + side * stepX; }
      x = Math.max(56, Math.min(W - 56, nx));
      gates.push({ x, d, hit: null });
      d += spacing * (0.9 + r() * 0.2);
      if (r() < 0.8) side = -side;
    }
    return { gates, gap, v0, v1, len: d + 120 };
  }
  function fit() {
    const cv = document.getElementById('fun-cv'); if (!cv) return;
    const box = cv.parentElement.getBoundingClientRect();
    const k = Math.max(0.5, Math.min(box.width / W, (window.innerHeight - 190) / H, 1.25));
    cv.style.width = Math.round(W * k) + 'px'; cv.style.height = Math.round(H * k) + 'px';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const themeNow = () => (GEAR_BY[worn('theme')] || GEAR_BY[START.theme]).t;
  function start() {
    if (!sync()) return;
    if (runsLeft() <= 0) { toast('No runs left. Your next lesson earns more.'); return page(); }
    const cv = document.getElementById('fun-cv'); if (!cv) return;
    const d = today(), c = buildCourse(d, F.rank);
    // a run is used when it starts, so leaving half way still counts
    const day = F.days[d] || { n: 0, p: 0, b: 0 };
    day.n += 1; F.days[d] = day; push(true);
    UI.result = null;
    G = { state: 'count', count: 3, countT: 0, date: d, rank: F.rank, c, dist: 0, x: W / 2, vx: 0, keys: { l: false, r: false }, ptr: null,
      gi: 0, score: 0, combo: 0, bestCombo: 0, cleared: 0, perfect: 0, missed: 0, trail: [], pops: [], flash: 0, last: 0, raf: 0 };
    const panel = document.getElementById('fun-panel');
    if (panel) panel.innerHTML = '<p class="small muted" style="text-align:center">Through every gate. P pauses.</p><div class="step-nav" style="margin-top:8px;justify-content:center"><button type="button" class="btn small ghost" data-fun="pause">Pause</button></div>';
    cv.classList.add('run');
    cv.scrollIntoView({ block: 'center' });
    G.raf = requestAnimationFrame(frame);
  }
  function halt() { if (G) { cancelAnimationFrame(G.raf); G = null; } }
  // called by the apps when she leaves the page: the run ends and the last result is put away
  function stop() { halt(); UI.result = null; }
  const canStart = () => !G && Date.now() - UI.overAt > 900; // a finger still down at the finish must not start the next run
  function frame(ts) {
    const g = G; if (!g) return;
    const cv = document.getElementById('fun-cv');
    if (!cv) { G = null; return; } // she left the page
    const dt = Math.min(0.05, g.last ? (ts - g.last) / 1000 : 0); g.last = ts;
    if (g.state === 'count') { g.countT += dt; if (g.countT >= 0.7) { g.countT = 0; g.count -= 1; if (g.count <= 0) g.state = 'play'; } }
    else if (g.state === 'play') step(g, dt);
    draw(cv.getContext('2d'), g);
    if (G === g && g.state !== 'over') g.raf = requestAnimationFrame(frame);
  }
  function step(g, dt) {
    const c = g.c, prog = Math.min(1, g.dist / c.len), v = c.v0 + (c.v1 - c.v0) * prog;
    let target = g.keys.l && !g.keys.r ? -MAXLAT : g.keys.r && !g.keys.l ? MAXLAT : 0;
    if (!g.keys.l && !g.keys.r && g.ptr != null) target = Math.max(-MAXLAT, Math.min(MAXLAT, (g.ptr - g.x) * 9));
    const dv = target - g.vx, lim = ACC * dt;
    g.vx += Math.max(-lim, Math.min(lim, dv));
    g.x = Math.max(22, Math.min(W - 22, g.x + g.vx * dt));
    g.dist += v * dt;
    g.trail.push({ x: g.x, d: g.dist }); if (g.trail.length > 46) g.trail.shift();
    while (g.gi < c.gates.length && c.gates[g.gi].d <= g.dist) { judge(g, c.gates[g.gi]); g.gi += 1; }
    for (const p of g.pops) p.age += dt;
    g.pops = g.pops.filter((p) => p.age < 0.9);
    if (g.flash > 0) g.flash -= dt;
    if (g.dist >= c.len) finish(g);
  }
  function judge(g, gate) {
    const dx = Math.abs(g.x - gate.x), half = g.c.gap / 2;
    if (dx <= half - 5) {
      const perfect = dx <= g.c.gap * 0.16, pts = 100 + 20 * Math.min(g.combo, 10) + (perfect ? 50 : 0);
      gate.hit = true; g.cleared += 1; g.combo += 1; g.bestCombo = Math.max(g.bestCombo, g.combo); g.score += pts;
      if (perfect) g.perfect += 1;
      g.pops.push({ x: gate.x, d: gate.d, txt: perfect ? `Perfect +${pts}` : `+${pts}`, age: 0, good: true });
    } else {
      gate.hit = false; g.missed += 1; g.combo = 0; g.flash = 0.25;
      g.pops.push({ x: gate.x, d: gate.d, txt: 'Missed', age: 0, good: false });
    }
  }
  function finish(g) {
    g.state = 'over';
    cancelAnimationFrame(g.raf);
    sync();
    const day = F.days[g.date] || { n: 1, p: 0, b: 0 };
    const clean = g.missed === 0, better = day.b > 0 && g.score > day.b, record = !F.best || g.score > F.best.s;
    const won = PTS.finish + (clean ? PTS.clean : 0) + (better ? PTS.better : 0);
    day.p += won;
    day.b = Math.max(day.b, g.score); F.days[g.date] = day;
    if (record) F.best = { s: g.score, d: g.date };
    let rankUp = 0;
    if (g.cleared >= RANK_UP_AT && g.rank === F.rank && F.rank < MAX_RANK) { F.rank += 1; rankUp = F.rank; }
    push(true);
    UI.result = { score: g.score, cleared: g.cleared, combo: g.bestCombo, perfect: g.perfect, clean, better, record, rankUp, pts: won };
    UI.overAt = Date.now();
    G = null;
    if (onPage()) page();
  }
  function pause(toggle) {
    if (!G) return;
    if (G.state === 'play' && toggle !== 'resume') { G.state = 'paused'; G.keys.l = G.keys.r = false; }
    else if (G.state === 'paused' && toggle !== 'hold') { G.state = 'play'; G.last = 0; }
    const b = document.querySelector('[data-fun="pause"]'); if (b) b.textContent = G.state === 'paused' ? 'Carry on' : 'Pause';
  }

  /* ---- drawing ---- */
  // Everything below only draws. The course, the steering and the scoring are above and know nothing about it.
  // Colours are worked out from a course's own five, so a new course needs nothing more than its line in GEAR.
  // Whatever never changes (the snow and trees, a gate pole, the skier at one lean, the score chips) is drawn once
  // onto a spare canvas and stamped from there: a frame is then a few dozen strokes, and stays smooth on a phone.
  const FACE = 'px system-ui, -apple-system, "Segoe UI", sans-serif', TAU = Math.PI * 2, STRIP = 840;
  const frac = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); }; // the same "random" number for the same n, every time
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  const oval = (ctx, x, y, rx, ry, rot) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU); ctx.fill(); };
  const wrap = (n, span) => ((n % span) + span) % span;
  const dprNow = () => Math.min(2, window.devicePixelRatio || 1);
  function sheet(w, h, paint, old) { // a spare canvas, w by h in slope units and as sharp as the screen
    const dpr = dprNow(), cv = old || document.createElement('canvas');
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); // setting the size also wipes it
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.lineCap = 'round'; c.lineJoin = 'round'; paint(c);
    return cv;
  }
  const SPARE = new Map();
  function spare(key, w, h, paint) { // a small picture, drawn the first time it is asked for and kept
    const k = `${key}@${dprNow()}`; let cv = SPARE.get(k);
    if (!cv) { if (SPARE.size > 120) SPARE.clear(); cv = sheet(w, h, paint); SPARE.set(k, cv); } // gear swapped many times: start again rather than grow for ever
    return cv;
  }
  const LOOK = new WeakMap(); let LOOKS = 0;
  function look(th) { // a course's own colours, worked out once
    let k = LOOK.get(th);
    if (!k) {
      k = { id: `c${LOOKS += 1}`, low: mix(th.snow, th.shade, 0.5), cast: th.night ? 'rgba(0,0,0,.32)' : rgba(mix(th.shade, th.ink, 0.35), 0.3),
        under: th.night ? 'rgba(0,0,0,.36)' : rgba(mix(th.shade, th.ink, 0.4), 0.34), spray: rgba(mix(th.shade, th.ink, th.night ? 0 : 0.18), 0.8), dash: th.night ? 'rgba(255,255,255,.3)' : rgba(th.ink, 0.2) };
      LOOK.set(th, k);
    }
    return k;
  }
  function tree(ctx, x, y, s, th) {
    ctx.fillStyle = th.night ? 'rgba(0,0,0,.3)' : rgba(mix(th.shade, th.ink, 0.35), 0.28); oval(ctx, x + 8 * s, y + 17 * s, 14 * s, 5 * s);
    ctx.fillStyle = '#6b4a35'; ctx.fillRect(x - 1.7 * s, y + 12 * s, 3.4 * s, 6.5 * s);
    for (const [top, half, base] of [[-22, 8, -7], [-14, 11, 4], [-5, 14, 15]]) {
      ctx.fillStyle = th.tree; ctx.beginPath(); ctx.moveTo(x, y + top * s); ctx.lineTo(x + half * s, y + base * s); ctx.lineTo(x - half * s, y + base * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.17)'; ctx.beginPath(); ctx.moveTo(x, y + top * s); ctx.lineTo(x + half * s, y + base * s); ctx.lineTo(x + 1.5 * s, y + base * s); ctx.closePath(); ctx.fill();
      const cap = top + (base - top) * 0.5;
      ctx.fillStyle = th.night ? 'rgba(206,220,242,.5)' : 'rgba(255,255,255,.92)';
      ctx.beginPath(); ctx.moveTo(x, y + top * s); ctx.lineTo(x + half * 0.42 * s, y + cap * s); ctx.lineTo(x + half * 0.12 * s, y + (cap - 2.4) * s); ctx.lineTo(x - half * 0.2 * s, y + (cap + 1.2) * s); ctx.lineTo(x - half * 0.5 * s, y + cap * s); ctx.closePath(); ctx.fill();
    }
    if (th.night) for (const [lx, ly] of [[-4, -3], [3.5, 6], [-6.5, 11]]) { // a few warm lights after dark
      ctx.fillStyle = 'rgba(255,226,150,.22)'; oval(ctx, x + lx * s, y + ly * s, 4.2, 4.2);
      ctx.fillStyle = '#ffe9a8'; oval(ctx, x + lx * s, y + ly * s, 1.5, 1.5);
    }
  }
  let LAND = null; // the snow and trees of the course in use: one tall strip that repeats down the slope
  function land(th) {
    const dpr = dprNow();
    if (LAND && LAND.th === th && LAND.dpr === dpr) return LAND.cv;
    const cv = sheet(W, STRIP, (c) => {
      const each = (y, reach, fn) => { fn(y); if (y + reach > STRIP) fn(y - STRIP); if (y - reach < 0) fn(y + STRIP); }; // what runs off one end shows at the other
      c.fillStyle = rgba(th.shade, th.night ? 0.42 : 0.5); // long soft rolls in the piste, so the speed can be seen
      for (let i = 0; i < STRIP / 120; i++) each(i * 120, 60, (y) => {
        const bend = (frac(i * 3.1) - 0.5) * 120;
        c.beginPath(); c.moveTo(-10, y + 8); c.quadraticCurveTo(W / 2 + bend, y + 30, W + 10, y);
        c.lineTo(W + 10, y + 9); c.quadraticCurveTo(W / 2 + bend, y + 52, -10, y + 22); c.closePath(); c.fill();
      });
      const lit = rgba(mix(th.snow, '#ffffff', th.night ? 0.12 : 0.9), 0.9), dip = rgba(th.shade, 0.85); // bumps and sparkle
      for (let i = 0; i < 36; i++) each(wrap(i * 131, STRIP), 10, (y) => {
        const px = 40 + frac(i * 7.7) * (W - 80), w = 9 + frac(i * 2.3) * 9;
        c.fillStyle = dip; oval(c, px + 1.5, y + 2, w, w * 0.3);
        c.fillStyle = lit; oval(c, px - 1, y - 0.6, w * 0.82, w * 0.2);
      });
      c.fillStyle = th.night ? 'rgba(255,255,255,.4)' : 'rgba(255,255,255,.95)';
      for (let i = 0; i < 46; i++) c.fillRect(22 + frac(i * 5.3) * (W - 44), wrap(i * 173, STRIP), 1.6, 1.6);
      for (const [x0, x1] of [[0, 78], [W, W - 78]]) { // the trees close in on both sides
        const edge = c.createLinearGradient(x0, 0, x1, 0), dark = mix(th.shade, th.tree, 0.4);
        edge.addColorStop(0, rgba(dark, 0.6)); edge.addColorStop(1, rgba(dark, 0));
        c.fillStyle = edge; c.fillRect(Math.min(x0, x1), 0, 78, STRIP);
      }
      const rows = []; for (let i = 0; i < 22; i++) rows.push([wrap(i * 71 + 30, STRIP), i]);
      rows.sort((a, b) => a[0] - b[0]); // the nearer tree is drawn over the one behind it
      for (const [py, i] of rows) each(py, 30, (y) => { const in0 = 14 + frac(i * 1.9) * 16; tree(c, i % 2 ? in0 : W - in0, y, 0.78 + frac(i * 4.1) * 0.24, th); });
    });
    LAND = { th, dpr, cv };
    return cv;
  }
  function scene(ctx, th, dist) {
    const k = look(th), base = ctx.createLinearGradient(0, 0, 0, H); base.addColorStop(0, th.snow); base.addColorStop(1, k.low);
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    if (th.aurora) { // the lights overhead, thrown across the snow
      [['rgba(62,230,163,', 0.2], ['rgba(57,192,240,', 0.16], ['rgba(154,107,255,', 0.15]].forEach(([c, o], i) => {
        const top = 40 + i * 120, band = ctx.createLinearGradient(0, top - 70, 0, top + 110);
        band.addColorStop(0, c + '0)'); band.addColorStop(0.5, c + o + ')'); band.addColorStop(1, c + '0)');
        ctx.fillStyle = band; ctx.beginPath(); ctx.moveTo(-20, top - 70);
        for (let x = -20; x <= W + 20; x += 20) ctx.lineTo(x, top - 70 + Math.sin((x + dist * 0.12) / 70 + i * 1.7) * 26);
        for (let x = W + 20; x >= -20; x -= 20) ctx.lineTo(x, top + 110 + Math.sin((x + dist * 0.12) / 55 + i * 2.3) * 30);
        ctx.closePath(); ctx.fill();
      });
    }
    const dpr = dprNow(), strip = land(th), y = -Math.round(wrap(dist, STRIP) * dpr) / dpr; // kept on whole screen dots, so the snow stays crisp
    ctx.drawImage(strip, 0, y, W, STRIP); if (y + STRIP < H) ctx.drawImage(strip, 0, y + STRIP, W, STRIP);
    const big = spare(`tree|${k.id}`, 60, 72, (c) => tree(c, 24, 36, 1.5, th)), span = H + 120; // a nearer row of trees slides past a little faster
    for (let i = 0; i < 10; i++) {
      const py = wrap(i * 139 - dist * 1.12, span) - 50, in0 = frac(i * 9.2) * 7, f = (1.25 + frac(i * 6.7) * 0.25) / 1.5;
      if (py > -40 && py < H + 40) ctx.drawImage(big, (i % 2 ? W - in0 : in0) - 24 * f, py - 36 * f, 60 * f, 72 * f);
    }
  }
  function pole(c, blue, s, k) { // one gate pole and its flag, drawn around (18, 26)
    const col = blue ? '#2f7fd1' : '#e2483d', dark = blue ? '#1f5a9e' : '#b0332a', px = 18, y = 26, fx = s < 0 ? px - 16 : px + 2;
    c.fillStyle = k.cast; oval(c, px + 6, y + 4.5, 10, 3.4);
    c.fillStyle = dark; rr(c, px - 2.4, y - 25, 4.8, 29, 2.4); c.fill();
    c.fillStyle = col; rr(c, px - 2.4, y - 25, 2.9, 29, 1.4); c.fill();
    c.fillStyle = col; rr(c, fx, y - 24, 14, 12, 2.2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(fx + 1.6, y - 22.4, 10.8, 2.4);
    c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(fx + 0.4, y - 15.6, 13.2, 3.2);
  }
  function lamp(c) { const glow = c.createRadialGradient(36, 36, 2, 36, 36, 36); glow.addColorStop(0, 'rgba(255,232,160,.36)'); glow.addColorStop(1, 'rgba(255,232,160,0)'); c.fillStyle = glow; c.fillRect(0, 0, 72, 72); }
  function drawGate(ctx, gate, y, i, gap, th, next) {
    const k = look(th), half = gap / 2;
    ctx.globalAlpha = gate.hit === false ? 0.35 : 1;
    if (th.night) for (const s of [-1, 1]) ctx.drawImage(spare('lamp', 72, 72, lamp), gate.x + s * half - 36, y - 42, 72, 72); // each pole carries a lamp after dark
    if (next && gate.hit == null) { ctx.fillStyle = th.night ? 'rgba(125,255,181,.16)' : 'rgba(47,174,102,.14)'; rr(ctx, gate.x - half + 3, y - 5, gap - 6, 10, 5); ctx.fill(); } // the one to aim for
    ctx.strokeStyle = k.dash; ctx.lineWidth = 2; ctx.setLineDash([5, 6]);
    ctx.beginPath(); ctx.moveTo(gate.x - half + 3, y); ctx.lineTo(gate.x + half - 3, y); ctx.stroke(); ctx.setLineDash([]);
    for (const s of [-1, 1]) ctx.drawImage(spare(`pole|${k.id}|${i % 2}|${s}`, 36, 36, (c) => pole(c, i % 2, s, k)), gate.x + s * half - 18, y - 26, 36, 36);
    if (gate.hit === true) { // through: a tick
      ctx.fillStyle = '#2fae66'; oval(ctx, gate.x, y - 9, 7.5, 7.5);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(gate.x - 3.4, y - 9); ctx.lineTo(gate.x - 0.8, y - 6.3); ctx.lineTo(gate.x + 3.6, y - 11.6); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function skier(c, suit, helmet, night, lean) { // the skier at one lean, seen from above and drawn around (28, 24)
    c.translate(28, 24); c.scale(1.25, 1.25);
    for (const sx of [-5, 5]) { // skis, with tips in her suit colour
      c.fillStyle = night ? '#dfe7f2' : '#2b2f3a'; rr(c, sx - 2, -16, 4, 35, 2); c.fill();
      c.fillStyle = suit; rr(c, sx - 2, 13, 4, 6, 2); c.fill();
      c.fillStyle = '#8a93a3'; c.fillRect(sx - 2.4, -3.5, 4.8, 6);
    }
    const stick = night ? '#c9d3e2' : '#4a4f5c'; // poles trail behind her
    c.strokeStyle = stick; c.lineWidth = 1.3; c.beginPath();
    c.moveTo(-10.5, 1.5); c.lineTo(-15 + lean * 2.5, -13); c.moveTo(10.5, 1.5); c.lineTo(15 + lean * 2.5, -13); c.stroke();
    c.fillStyle = stick; oval(c, -15 + lean * 2.5, -13, 1.9, 1.9); oval(c, 15 + lean * 2.5, -13, 1.9, 1.9);
    c.fillStyle = mix(suit, '#000000', 0.28); rr(c, -7.2, -4.5, 5, 10, 2.4); c.fill(); rr(c, 2.2, -4.5, 5, 10, 2.4); c.fill(); // legs
    c.translate(lean * 1.8, 0); // her body leans into the turn
    c.strokeStyle = suit; c.lineWidth = 4.6; c.beginPath(); c.moveTo(-6, -1.5); c.lineTo(-10.5 - lean * 1.8, 1.5); c.moveTo(6, -1.5); c.lineTo(10.5 - lean * 1.8, 1.5); c.stroke();
    c.fillStyle = '#23242e'; oval(c, -10.5 - lean * 1.8, 1.5, 2.4, 2.4); oval(c, 10.5 - lean * 1.8, 1.5, 2.4, 2.4);
    c.fillStyle = suit; oval(c, 0, -1.5, 8.2, 9.6);
    c.fillStyle = 'rgba(0,0,0,.16)'; c.beginPath(); c.ellipse(0, -1.5, 8.2, 9.6, 0, -Math.PI / 2, Math.PI / 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.24)'; oval(c, -2.8, -4.6, 2.8, 4.2, -0.3);
    c.fillStyle = helmet; oval(c, 0, 5.6, 6.3, 6.3); // she faces down the slope
    c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 1; c.beginPath(); c.arc(0, 5.6, 6.3, 0, TAU); c.stroke();
    c.strokeStyle = '#23242e'; c.lineWidth = 2; c.beginPath(); c.arc(0, 5.6, 5.2, Math.PI * 1.14, Math.PI * 1.86); c.stroke(); // goggle strap
    c.strokeStyle = '#ff9d3c'; c.lineWidth = 2.6; c.beginPath(); c.arc(0, 5.6, 4.7, Math.PI * 0.2, Math.PI * 0.8); c.stroke(); // and the lens
    c.fillStyle = 'rgba(255,255,255,.45)'; oval(c, -2.3, 3.2, 2.2, 1.4, -0.5);
  }
  function drawSkier(ctx, x, y, vx) {
    const suit = GEAR_BY[worn('suit')].col, helmet = GEAR_BY[worn('helmet')].col, th = themeNow();
    const lean = Math.max(-1, Math.min(1, vx / MAXLAT)), notch = Math.round(lean * 8); // seventeen leans are plenty for the eye
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = look(th).under; oval(ctx, 6, 7, 13, 19, -lean * 0.5); // her shadow on the snow
    ctx.rotate(-lean * 0.5);
    ctx.drawImage(spare(`skier|${suit}|${helmet}|${th.night ? 1 : 0}|${notch}`, 56, 52, (c) => skier(c, suit, helmet, th.night, notch / 8)), -28, -24, 56, 52);
    ctx.restore();
  }
  function chip(ctx, th, txt, x, side, hot) {
    ctx.font = `700 14${FACE}`;
    const w = Math.ceil(ctx.measureText(txt).width) + 22, left = side < 0 ? x : side > 0 ? x - w : x - w / 2;
    ctx.fillStyle = th.night ? 'rgba(0,0,0,.28)' : 'rgba(30,60,100,.12)'; rr(ctx, left, 11.5, w, 26, 13); ctx.fill();
    ctx.fillStyle = hot ? '#f2b632' : th.hud; rr(ctx, left, 10, w, 26, 13); ctx.fill();
    ctx.fillStyle = hot ? '#1b1d23' : th.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, left + w / 2, 23.5);
  }
  let CHIPS = null; // the three chips, drawn again only when what they say changes
  function hud(ctx, th, left, mid, right, prog, hot) {
    if (prog != null) { // how far down the course she is
      ctx.fillStyle = th.night ? 'rgba(255,255,255,.16)' : 'rgba(20,40,70,.12)'; ctx.fillRect(0, 0, W, 4);
      ctx.fillStyle = '#2fae66'; ctx.fillRect(0, 0, W * Math.max(0, Math.min(1, prog)), 4);
    }
    const key = `${left}|${mid}|${right}|${hot ? 1 : 0}|${look(th).id}|${dprNow()}`;
    if (!CHIPS || CHIPS.key !== key) CHIPS = { key, cv: sheet(W, 44, (c) => { if (left) chip(c, th, left, 10, -1); if (mid) chip(c, th, mid, W / 2, 0); if (right) chip(c, th, right, W - 10, 1, hot); }, CHIPS && CHIPS.cv) };
    ctx.drawImage(CHIPS.cv, 0, 0, W, 44);
  }
  function banner(ctx, th, big, small, tiny) {
    const tall = tiny ? 172 : 140, top = H / 2 - 70, x = 18, w = W - 36;
    ctx.fillStyle = th.night ? 'rgba(0,0,0,.34)' : 'rgba(30,60,100,.16)'; rr(ctx, x + 1, top + 5, w, tall, 22); ctx.fill();
    ctx.fillStyle = th.night ? 'rgba(14,22,42,.88)' : 'rgba(255,255,255,.93)'; rr(ctx, x, top, w, tall, 22); ctx.fill();
    ctx.fillStyle = th.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let size = 54; ctx.font = `800 ${size}${FACE}`;
    while (size > 26 && ctx.measureText(big).width > w - 36) { size -= 2; ctx.font = `800 ${size}${FACE}`; }
    ctx.fillText(big, W / 2, top + 62);
    if (small) { ctx.font = `600 15${FACE}`; ctx.fillText(small, W / 2, top + 110); }
    if (tiny) { ctx.font = `700 14${FACE}`; ctx.fillText(tiny, W / 2, top + 142); }
  }
  function draw(ctx, g) {
    const th = themeNow(), k = look(th), c = g.c;
    scene(ctx, th, g.dist);
    const fy = SKIER_Y + (c.len - g.dist); // the finish line
    if (fy < H + 30) {
      ctx.fillStyle = th.night ? 'rgba(0,0,0,.3)' : 'rgba(30,60,100,.16)'; ctx.fillRect(0, fy + 16, W, 4);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, fy, W, 16);
      ctx.fillStyle = '#22242c'; ctx.beginPath(); for (let i = 0; i < 18; i++) ctx.rect(i * 20, fy + (i % 2 ? 0 : 8), 20, 8); ctx.fill();
      ctx.font = `800 13${FACE}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = rgba(th.ink, 0.55); ctx.fillText('F I N I S H', W / 2, fy - 12);
    }
    c.gates.forEach((gate, i) => { const y = SKIER_Y + (gate.d - g.dist); if (y > -40 && y < H + 40) drawGate(ctx, gate, y, i, c.gap, th, i === g.gi); });
    // her tracks, in the colours of her trail: drawn in a few fading lengths, not one stroke for every step
    const cols = GEAR_BY[worn('trail')].cols, tr = g.trail, n = tr.length, yOf = (p) => SKIER_Y + (p.d - g.dist);
    const colAt = (i) => cols[Math.floor(tr[i].d / 28) % cols.length], fade = (i) => Math.floor(i * 10 / n);
    ctx.lineJoin = 'round';
    if (cols.length > 1) { // a soft glow where the tracks are newest
      ctx.lineCap = 'round'; ctx.lineWidth = 8;
      for (let i = Math.max(1, n - 16); i < n; i++) {
        ctx.globalAlpha = (1 - (n - 1 - i) / 16) * 0.2; ctx.strokeStyle = colAt(i); ctx.beginPath();
        for (const off of [-6.2, 6.2]) { ctx.moveTo(tr[i - 1].x + off, yOf(tr[i - 1])); ctx.lineTo(tr[i].x + off, yOf(tr[i])); }
        ctx.stroke();
      }
    }
    ctx.lineCap = 'butt'; ctx.lineWidth = 2.6;
    for (let from = 1; from < n;) {
      const col = colAt(from), f = fade(from); let to = from;
      while (to + 1 < n && fade(to + 1) === f && colAt(to + 1) === col) to += 1;
      ctx.beginPath();
      for (const off of [-6.2, 6.2]) { ctx.moveTo(tr[from - 1].x + off, yOf(tr[from - 1])); for (let i = from; i <= to; i++) ctx.lineTo(tr[i].x + off, yOf(tr[i])); }
      ctx.strokeStyle = col; ctx.globalAlpha = (from + to) / 2 / n * 0.9; ctx.stroke();
      from = to + 1;
    }
    ctx.lineCap = 'round';
    // snow thrown out by a hard turn: worked out from the tracks, so it keeps no state of its own
    const puffs = [];
    for (let i = Math.max(1, n - 18); i < n; i++) {
      const a = tr[i - 1], b = tr[i], fwd = b.d - a.d, dx = b.x - a.x, age = n - 1 - i;
      if (fwd <= 0 || Math.abs(dx / fwd) < 0.5) continue;
      const out = dx > 0 ? -1 : 1, j = frac(b.d);
      puffs.push([b.x + out * (10 + age * 1.5 + j * 7), yOf(b) - j * 6, 2.2 + j * 2.8 + age * 0.14, Math.floor(age / 3)]);
    }
    for (let band = 0; band < 6 && puffs.length; band++) { // six fading lots, each one fill
      const lot = puffs.filter((p) => p[3] === band); if (!lot.length) continue;
      ctx.globalAlpha = Math.max(0, 0.62 - (band * 3 + 1) * 0.035);
      ctx.fillStyle = k.spray; ctx.beginPath(); for (const [px, py, r] of lot) { ctx.moveTo(px + 1 + r, py + 1.4); ctx.arc(px + 1, py + 1.4, r, 0, TAU); } ctx.fill();
      ctx.fillStyle = th.night ? '#dfe9f7' : '#ffffff'; ctx.beginPath(); for (const [px, py, r] of lot) { ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, TAU); } ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawSkier(ctx, g.x, SKIER_Y, g.vx);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const p of g.pops) {
      const best = p.good && p.txt.charAt(0) === 'P', px = Math.max(62, Math.min(W - 62, p.x)), py = Math.max(56, SKIER_Y + (p.d - g.dist) - 32 - p.age * 34);
      ctx.globalAlpha = Math.max(0, 1 - p.age / 0.9); ctx.font = `800 ${best ? 17 : 15}${FACE}`;
      ctx.lineWidth = 4; ctx.strokeStyle = th.night ? 'rgba(10,16,32,.9)' : 'rgba(255,255,255,.96)'; ctx.strokeText(p.txt, px, py);
      ctx.fillStyle = !p.good ? (th.night ? '#ff9a8f' : '#c2372d') : best ? (th.night ? '#ffd76a' : '#a86a00') : (th.night ? '#7dffb5' : '#17804a'); ctx.fillText(p.txt, px, py);
    }
    ctx.globalAlpha = 1;
    if (g.flash > 0) { ctx.fillStyle = `rgba(226,72,61,${Math.min(0.3, g.flash)})`; ctx.fillRect(0, 0, W, H); }
    hud(ctx, th, nice(g.score), `Gate ${Math.min(GATES, g.gi + (g.state === 'over' ? 0 : 1))} of ${GATES}`, g.combo > 1 ? `Combo ${g.combo}` : `Level ${g.rank}`, g.dist / c.len, g.combo >= 3);
    if (g.state === 'count') banner(ctx, th, String(g.count), 'Get ready');
    if (g.state === 'paused') banner(ctx, th, 'Paused', 'Tap the slope or press P to carry on');
  }
  function drawIdle() {
    const cv = document.getElementById('fun-cv'); if (!cv || !F) return;
    const ctx = cv.getContext('2d'), th = themeNow(), c = buildCourse(today(), F.rank);
    scene(ctx, th, 0);
    c.gates.forEach((gate, i) => { const y = SKIER_Y + gate.d - 200; if (y > -40 && y < H + 40) drawGate(ctx, gate, y, i, c.gap, th, false); });
    drawSkier(ctx, W / 2, SKIER_Y, 0);
    hud(ctx, th, "Today's course", '', `Level ${F.rank}`);
    // the slope says where she stands, so nothing has to be scrolled to between runs
    const left = runsLeft(), r = UI.result, keys = !(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); // a phone has no Space key
    if (r) banner(ctx, th, nice(r.score), `${r.cleared} of ${GATES} gates · +${r.pts} points`, left ? `${keys ? 'Tap or press Space' : 'Tap'} to go again · ${left} left` : `Last run. Your next lesson earns ${RUNS_PER_LESSON} more.`);
    else if (left) banner(ctx, th, 'Ready?', `${plural(left, 'run')} left`, keys ? 'Tap here or press Space to start' : 'Tap here to start');
    else banner(ctx, th, 'No runs left', `Your next lesson earns ${RUNS_PER_LESSON} more`);
  }

  /* ---- input ---- */
  const guardFun = (fn) => (ev) => { try { fn(ev); } catch (e) { console.error(e); } };
  document.addEventListener('click', guardFun((ev) => {
    const el = ev.target.closest && ev.target.closest('[data-fun]');
    if (!el || !ok()) return;
    const a = el.dataset.fun;
    if (a === 'dip') {
      const box = document.getElementById('fun-done'); if (!box || !sync()) return;
      dip(box.dataset.lesson, Number(el.dataset.i));
      box.innerHTML = doneInner(box.dataset.lesson, box.dataset.repeat === '1');
    } else if (a === 'kind') { UI.kind = el.dataset.k; UI.arm = ''; page(); }
    else if (a === 'gear') { if (sync()) gearTap(el.dataset.id); }
    else if (a === 'start') start();
    else if (a === 'slope') { if (G) { if (G.state === 'paused') pause('resume'); } else if (canStart()) start(); }
    else if (a === 'pause') pause();
  }));
  const keyDir = (ev) => (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A' ? 'l' : ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D' ? 'r' : '');
  document.addEventListener('keydown', guardFun((ev) => {
    if (!G) { // Space or Enter starts a run, unless a button has the focus (then the key belongs to that button)
      if ((ev.key === ' ' || ev.key === 'Enter') && onPage() && ok() && canStart() && document.getElementById('fun-cv')) {
        const at = document.activeElement;
        if (!at || !/^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(at.tagName)) { ev.preventDefault(); start(); }
      }
      return;
    }
    const k = keyDir(ev);
    if (k) { G.keys[k] = true; G.ptr = null; ev.preventDefault(); }
    else if (ev.key === 'p' || ev.key === 'P' || ev.key === 'Escape') { pause(); ev.preventDefault(); }
    else if (ev.key === ' ' || ev.key === 'ArrowUp' || ev.key === 'ArrowDown') ev.preventDefault(); // the page must not scroll mid-run
  }));
  document.addEventListener('keyup', guardFun((ev) => { const k = keyDir(ev); if (G && k) G.keys[k] = false; }));
  const point = guardFun((ev) => {
    if (!G || !ev.target || ev.target.id !== 'fun-cv') return;
    const r = ev.target.getBoundingClientRect();
    G.ptr = ((ev.clientX - r.left) / r.width) * W;
    if (ev.type !== 'pointermove' || ev.pointerType === 'touch') ev.preventDefault();
  });
  document.addEventListener('pointerdown', point, { passive: false });
  document.addEventListener('pointermove', point, { passive: false });
  document.addEventListener('visibilitychange', guardFun(() => { if (document.hidden) pause('hold'); }));
  window.addEventListener('resize', guardFun(() => { if (onPage() && document.getElementById('fun-cv')) { fit(); if (!G) drawIdle(); } }));

  return { merge, sync, onLesson, onExam, doneCard, todayCard, parentLine, page, stop,
    _test: { buildCourse, points: () => points(), runsLeft: () => runsLeft(), state: () => F, game: () => G, GEAR, PTS, DIP, GATES, isNew,
      // for tools/check_rewards.js: the numbers that must not drift, and a picture of one piece of gear
      rules: { RUNS_PER_LESSON, RUN_BAG, MAX_RANK, RANK_UP_AT, NEW_DAYS, START, KINDS: KINDS.map((k) => k[0]) },
      picture: (g) => { const keep = F; F = F || blank(); try { return gearSVG(g); } finally { F = keep; } } } };
})();
