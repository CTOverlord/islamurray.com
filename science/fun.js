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
  function skierSVG(suitId, helmetId) {
    const s = (GEAR_BY[suitId] || GEAR_BY[START.suit]).col, h = (GEAR_BY[helmetId] || GEAR_BY[START.helmet]).col;
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M19 6v36M29 6v36" stroke="#30343f" stroke-width="3" stroke-linecap="round"/><path d="M10 20l8 6M38 20l-8 6" stroke="#30343f" stroke-width="2" stroke-linecap="round"/><ellipse cx="24" cy="24" rx="9" ry="11" fill="${s}"/><circle cx="24" cy="29" r="6.5" fill="${h}" stroke="rgba(0,0,0,.25)" stroke-width="1"/></svg>`;
  }
  function gearSVG(g) {
    if (g.kind === 'suit') return skierSVG(g.id, worn('helmet'));
    if (g.kind === 'helmet') return skierSVG(worn('suit'), g.id);
    if (g.kind === 'trail') return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="8" fill="#eef3f8"/>${g.cols.map((c, i) => `<path d="M${10 + i * (28 / Math.max(1, g.cols.length - 1) || 0)} 6q10 10 0 18t0 18" fill="none" stroke="${c}" stroke-width="3.5" stroke-linecap="round"/>`).join('')}</svg>`;
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="8" fill="${g.t.snow}"/><path d="M0 30q12-8 24 0t24 0v18h-48z" fill="${g.t.shade}"/>${g.t.aurora ? '<path d="M4 12q10-8 20 0t20 0" fill="none" stroke="#3ee6a3" stroke-width="3" opacity=".8"/>' : ''}<path d="M10 40l5-12 5 12z" fill="${g.t.tree}"/><rect x="29" y="16" width="3" height="12" fill="#e2483d"/><rect x="39" y="22" width="3" height="12" fill="#2f7fd1"/></svg>`;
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
      return `<button type="button" class="fun-item${on ? ' on' : ''}${locked ? ' locked' : ''}" data-fun="gear" data-id="${g.id}">${!mine && isNew(g) ? '<span class="fun-new corner">New</span>' : ''}<span class="fun-prev">${gearSVG(g)}</span><b>${esc(g.name)}</b>${foot}</button>`;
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
  function tree(ctx, x, y, col) {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(x, y - 16); ctx.lineTo(x + 10, y + 6); ctx.lineTo(x - 10, y + 6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 12, y + 16); ctx.lineTo(x - 12, y + 16); ctx.closePath(); ctx.fill();
  }
  function scene(ctx, th, dist) {
    ctx.fillStyle = th.snow; ctx.fillRect(0, 0, W, H);
    if (th.aurora) {
      const cols = ['rgba(62,230,163,.22)', 'rgba(57,192,240,.18)', 'rgba(154,107,255,.16)'];
      cols.forEach((c, i) => { ctx.strokeStyle = c; ctx.lineWidth = 26; ctx.beginPath(); for (let x = -20; x <= W + 20; x += 20) { const y = 70 + i * 34 + Math.sin((x + dist * 0.15) / 60 + i) * 18; if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); });
    }
    ctx.fillStyle = th.shade;
    const span = H + 40;
    for (let i = 0; i < 44; i++) { const px = 34 + ((i * 97) % (W - 68)), py = ((((i * 151) - dist) % span) + span) % span - 20; ctx.fillRect(px, py, 12, 3); }
    const tspan = H + 90;
    for (let i = 0; i < 16; i++) { const py = ((((i * 67) - dist) % tspan) + tspan) % tspan - 40; tree(ctx, i % 2 ? 12 + ((i * 7) % 10) : W - 12 - ((i * 5) % 10), py, th.tree); }
  }
  function drawGate(ctx, gate, y, i, gap, th) {
    const col = i % 2 ? '#2f7fd1' : '#e2483d', half = gap / 2;
    ctx.globalAlpha = gate.hit === false ? 0.35 : 1;
    ctx.strokeStyle = th.night ? 'rgba(255,255,255,.28)' : 'rgba(0,0,0,.14)'; ctx.lineWidth = 2; ctx.setLineDash([5, 6]);
    ctx.beginPath(); ctx.moveTo(gate.x - half, y); ctx.lineTo(gate.x + half, y); ctx.stroke(); ctx.setLineDash([]);
    for (const s of [-1, 1]) {
      const px = gate.x + s * half;
      if (th.night) { ctx.fillStyle = 'rgba(255,240,180,.16)'; ctx.beginPath(); ctx.arc(px, y - 6, 20, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = col; ctx.fillRect(px - 2.5, y - 20, 5, 24);
      ctx.fillRect(s < 0 ? px - 15 : px + 2, y - 20, 13, 10);
    }
    if (gate.hit === true) { ctx.fillStyle = '#2fae66'; ctx.beginPath(); ctx.arc(gate.x, y - 8, 4, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  function drawSkier(ctx, x, y, vx) {
    const suit = GEAR_BY[worn('suit')].col, helmet = GEAR_BY[worn('helmet')].col;
    ctx.save(); ctx.translate(x, y); ctx.rotate(-(vx / MAXLAT) * 0.5);
    ctx.strokeStyle = themeNow().night ? '#d5deea' : '#30343f'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-5, -15); ctx.lineTo(-5, 17); ctx.moveTo(5, -15); ctx.lineTo(5, 17); ctx.stroke();
    ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-14, -8); ctx.moveTo(8, 0); ctx.lineTo(14, -8); ctx.stroke();
    ctx.fillStyle = suit; ctx.beginPath(); ctx.ellipse(0, 0, 8.5, 10.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = helmet; ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 5, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function hud(ctx, th, left, mid, right) {
    ctx.fillStyle = th.hud; ctx.fillRect(0, 0, W, 34);
    ctx.fillStyle = th.ink; ctx.font = '700 15px system-ui, -apple-system, "Segoe UI", sans-serif'; ctx.textBaseline = 'middle';
    ctx.textAlign = 'left'; ctx.fillText(left, 12, 18);
    ctx.textAlign = 'center'; ctx.fillText(mid, W / 2, 18);
    ctx.textAlign = 'right'; ctx.fillText(right, W - 12, 18);
  }
  function banner(ctx, th, big, small, tiny) {
    const face = 'px system-ui, -apple-system, "Segoe UI", sans-serif', tall = tiny ? 172 : 140, top = H / 2 - 70;
    ctx.fillStyle = th.night ? 'rgba(10,16,32,.66)' : 'rgba(255,255,255,.8)'; ctx.fillRect(0, top, W, tall);
    ctx.fillStyle = th.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let size = 54; ctx.font = `800 ${size}${face}`;
    while (size > 26 && ctx.measureText(big).width > W - 36) { size -= 2; ctx.font = `800 ${size}${face}`; }
    ctx.fillText(big, W / 2, top + 62);
    if (small) { ctx.font = `600 15${face}`; ctx.fillText(small, W / 2, top + 110); }
    if (tiny) { ctx.font = `700 14${face}`; ctx.fillText(tiny, W / 2, top + 142); }
  }
  function draw(ctx, g) {
    const th = themeNow(), c = g.c;
    scene(ctx, th, g.dist);
    const fy = SKIER_Y + (c.len - g.dist); // the finish line
    if (fy < H + 20) { for (let i = 0; i < 18; i++) { ctx.fillStyle = i % 2 ? '#22242c' : '#ffffff'; ctx.fillRect(i * 20, fy, 20, 8); ctx.fillStyle = i % 2 ? '#ffffff' : '#22242c'; ctx.fillRect(i * 20, fy + 8, 20, 8); } }
    c.gates.forEach((gate, i) => { const y = SKIER_Y + (gate.d - g.dist); if (y > -30 && y < H + 30) drawGate(ctx, gate, y, i, c.gap, th); });
    const cols = GEAR_BY[worn('trail')].cols;
    ctx.lineCap = 'round'; ctx.lineWidth = 2.5;
    for (let i = 1; i < g.trail.length; i++) {
      const a = g.trail[i - 1], b = g.trail[i];
      ctx.strokeStyle = cols[i % cols.length]; ctx.globalAlpha = (i / g.trail.length) * 0.85;
      for (const off of [-5, 5]) { ctx.beginPath(); ctx.moveTo(a.x + off, SKIER_Y + (a.d - g.dist)); ctx.lineTo(b.x + off, SKIER_Y + (b.d - g.dist)); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
    drawSkier(ctx, g.x, SKIER_Y, g.vx);
    ctx.font = '800 15px system-ui, -apple-system, "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of g.pops) { ctx.globalAlpha = Math.max(0, 1 - p.age / 0.9); ctx.fillStyle = p.good ? (th.night ? '#7dffb5' : '#17804a') : (th.night ? '#ff9a8f' : '#c2372d'); ctx.fillText(p.txt, Math.max(50, Math.min(W - 50, p.x)), Math.max(50, SKIER_Y + (p.d - g.dist) - 30 - p.age * 30)); }
    ctx.globalAlpha = 1;
    if (g.flash > 0) { ctx.fillStyle = `rgba(226,72,61,${Math.min(0.3, g.flash)})`; ctx.fillRect(0, 0, W, H); }
    hud(ctx, th, nice(g.score), `Gate ${Math.min(GATES, g.gi + (g.state === 'over' ? 0 : 1))} of ${GATES}`, g.combo > 1 ? `Combo ${g.combo}` : `Level ${g.rank}`);
    if (g.state === 'count') banner(ctx, th, String(g.count), 'Get ready');
    if (g.state === 'paused') banner(ctx, th, 'Paused', 'Tap the slope or press P to carry on');
  }
  function drawIdle() {
    const cv = document.getElementById('fun-cv'); if (!cv || !F) return;
    const ctx = cv.getContext('2d'), th = themeNow(), c = buildCourse(today(), F.rank);
    scene(ctx, th, 0);
    c.gates.forEach((gate, i) => { const y = SKIER_Y + gate.d - 200; if (y > -30 && y < H + 30) drawGate(ctx, gate, y, i, c.gap, th); });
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
