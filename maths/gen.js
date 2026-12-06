/* Isla's Maths: question generators.
   Each skill makes a new question from a seed (the same seed always gives the same question), with its answer,
   worked steps and the answers that common mistakes give. Every skill is checked over thousands of seeds in
   Python before it goes live: tools/check_gens.py.

   Text uses a small maths markup (no HTML): {3/4} a fraction, {2 3/4} a mixed number, {f:top|bottom} any
   fraction, **bold**, and U+2212 (−) for minus. A step is {t: text before, v: the value, a: text after}; v is the
   blank in a partly worked example. Values are plain text such as "−5", "0.45", "7/12", "2 3/4", "2:3", "2x + 7y". */
'use strict';
(function (root) {
  /* ---------- seeded random numbers ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function R(seed) {
    const f = mulberry32((seed >>> 0) + 0x9e3779b9);
    const r = {
      int: (a, b) => a + Math.floor(f() * (b - a + 1)),
      pick: (arr) => arr[Math.floor(f() * arr.length)],
      chance: (p) => f() < p,
      shuffle: (arr) => { const b = arr.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; },
    };
    r.intEx = (a, b, ex) => { let v, g = 0; do { v = r.int(a, b); } while (ex.includes(v) && g++ < 200); return v; };
    r.sample = (arr, n) => r.shuffle(arr).slice(0, n);
    return r;
  }

  /* ---------- numbers ---------- */
  const MI = '−';
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
  const lcm = (a, b) => Math.abs(a * b) / gcd(a, b);
  const isPrime = (n) => { if (n < 2) return false; for (let k = 2; k * k <= n; k++) if (n % k === 0) return false; return true; };
  function fmt(x) { // a number as text, with a proper minus sign and no floating-point noise
    let s = String(Math.round(x * 1e9) / 1e9);
    if (/e/.test(s)) s = Number(x).toFixed(12).replace(/0+$/, '').replace(/\.$/, '');
    return s[0] === '-' ? MI + s.slice(1) : s;
  }
  const br = (x) => (x < 0 ? `(${fmt(x)})` : fmt(x)); // a negative number in brackets, for substitution
  function decStr(D, e) { // the exact value D × 10^e as text (D an integer)
    const neg = D < 0; let s = String(Math.abs(D));
    if (e >= 0) s += '0'.repeat(e);
    else { const k = -e; while (s.length <= k) s = '0' + s; s = s.slice(0, s.length - k) + '.' + s.slice(s.length - k); s = s.replace(/0+$/, '').replace(/\.$/, ''); }
    return (neg ? MI : '') + s;
  }
  // fractions as [n, d] with d > 0, always in lowest terms
  const F = (n, d = 1) => { if (d < 0) { n = -n; d = -d; } const g = gcd(n, d) || 1; return [n / g, d / g]; };
  const fv = (f) => (f[1] === 1 ? fmt(f[0]) : `${f[0] < 0 ? MI : ''}${Math.abs(f[0])}/${f[1]}`); // value text
  const fm = (n, d) => `{${n}/${d}}`; // markup for a fraction n/d (n, d not negative)
  const fmF = (f) => (f[1] === 1 ? fmt(f[0]) : `${f[0] < 0 ? MI : ''}${fm(Math.abs(f[0]), f[1])}`);
  function mixedV(f) { // value text, as a mixed number when it is more than one
    const [n, d] = f;
    if (d === 1 || Math.abs(n) < d) return fv(f);
    const w = Math.trunc(Math.abs(n) / d), r = Math.abs(n) % d;
    return `${n < 0 ? MI : ''}${w} ${r}/${d}`;
  }
  const mixM = (w, n, d) => `{${w} ${n}/${d}}`;
  const sup = (n) => String(n).split('').map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c])).join(''); // 2⁵, 10⁻³

  /* algebra terms: coefficient and letter(s) shown the usual way (x, −x, 3x, −3x) */
  function term(c, v, first) {
    if (c === 0) return '';
    const a = Math.abs(c), body = v ? (a === 1 ? v : `${a}${v}`) : String(a);
    if (first) return (c < 0 ? MI : '') + body;
    return (c < 0 ? ` ${MI} ` : ' + ') + body;
  }
  function expr(terms) { // [[coef, letter], ...] to text, skipping zero terms
    let s = '';
    for (const [c, v] of terms) if (c !== 0) s += term(c, v, s === '');
    return s || '0';
  }

  const SK = {};
  const def = (id, spec) => { SK[id] = spec; };
  const NAMES = ['Aroha', 'Tama', 'Mia', 'Jack', 'Ruby', 'Nikau', 'Sophie', 'Leo', 'Hana', 'Sam', 'Ella', 'Finn'];

  /* =========================================================================================
     K01 Number facts: times tables, dividing, × and ÷ by 10, 100 and 1000, multiplying and dividing by hand
     ========================================================================================= */
  def('times-table', { title: 'Times tables', calc: false, make(r) {
    const a = r.pick([3, 4, 6, 7, 8, 9, 12, 6, 7, 8]), b = r.pick([3, 4, 6, 7, 8, 9, 11, 12, 7, 8, 9]);
    const p = b >= 11 ? 10 : b >= 6 ? 5 : 2, q = b - p;
    return { p: { a, b }, q: `Work out ${a} × ${b}.`, ans: { type: 'num', v: fmt(a * b) },
      steps: [{ t: `Split ${b} into ${p} + ${q}, so ${a} × ${b} = ${a} × ${p} + ${a} × ${q}.` },
        { t: `${a} × ${p} = `, v: fmt(a * p) }, { t: `${a} × ${q} = `, v: fmt(a * q) }, { t: `${a * p} + ${a * q} = `, v: fmt(a * b) }],
      traps: [{ v: fmt(a * (b - 1)), msg: `That is ${a} × ${b - 1}, one ${a} short.` }, { v: fmt(a * (b + 1)), msg: `That is ${a} × ${b + 1}, one ${a} too many.` },
        { v: fmt(a + b), msg: 'That is adding. The × sign means multiply.' }] };
  } });

  def('divide-fact', { title: 'Division facts', calc: false, make(r) {
    const a = r.pick([3, 4, 6, 7, 8, 9, 12]), b = r.pick([4, 6, 7, 8, 9, 12, 3]), P = a * b;
    return { p: { a, b }, q: `Work out ${P} ÷ ${a}.`, ans: { type: 'num', v: fmt(b) },
      steps: [{ t: `Dividing undoes multiplying. Ask: ${a} times what makes ${P}?` }, { t: `${a} × `, v: fmt(b), a: ` = ${P}` }, { t: `So ${P} ÷ ${a} = `, v: fmt(b) }],
      traps: [{ v: fmt(P - a), msg: 'That is subtracting. ÷ means how many lots of ' + a + ' fit into ' + P + '.' }] };
  } });

  def('times-10s', { title: 'Multiplying and dividing by 10, 100 and 1000', calc: false, make(r) {
    const dp = r.pick([0, 1, 1, 2]), D = dp === 0 ? r.pick([r.int(2, 9), r.int(11, 99), r.int(101, 999)]) : r.int(11, 999);
    const Dn = D % 10 === 0 ? D + 3 : D, k = r.pick([1, 2, 2, 3]), mul = r.chance(0.5);
    const n = decStr(Dn, -dp), e = mul ? -dp + k : -dp - k, res = decStr(Dn, e), P = 10 ** k;
    const off = (j) => decStr(Dn, mul ? -dp + j : -dp - j);
    const traps = [];
    if (k > 1) traps.push({ v: off(k - 1), msg: `That moves the digits ${k - 1} place${k - 1 === 1 ? '' : 's'}. ${P} has ${k} zeros, so they move ${k} places.` });
    traps.push({ v: off(k + 1), msg: `That moves the digits ${k + 1} places. ${P} has ${k} zero${k === 1 ? '' : 's'}, so they move ${k} place${k === 1 ? '' : 's'}.` });
    if (dp > 0 && mul) traps.push({ v: n, msg: 'Adding zeros on the end of a decimal does not change its value. The digits have to move.' });
    return { p: { D: Dn, dp, k, mul }, q: `Work out ${n} ${mul ? '×' : '÷'} ${P}.`, ans: { type: 'num', v: res },
      steps: [{ t: mul ? `× ${P} makes a number ${P} times bigger: every digit moves ${k} place${k === 1 ? '' : 's'} to the left.` : `÷ ${P} makes a number ${P} times smaller: every digit moves ${k} place${k === 1 ? '' : 's'} to the right.` },
        { t: `${n} ${mul ? '×' : '÷'} ${P} = `, v: res }], traps };
  } });

  def('mult-long', { title: 'Multiplying by hand', calc: false, make(r) {
    if (r.chance(0.4)) { // two digits by one digit
      const a = r.intEx(13, 98, [20, 30, 40, 50, 60, 70, 80, 90]), b = r.int(3, 9), T = Math.floor(a / 10) * 10, U = a % 10;
      return { p: { a, b }, q: `Work out ${a} × ${b} without a calculator.`, ans: { type: 'num', v: fmt(a * b) },
        steps: [{ t: `Split ${a} into ${T} + ${U}.` }, { t: `${T} × ${b} = `, v: fmt(T * b) }, { t: `${U} × ${b} = `, v: fmt(U * b) }, { t: `${T * b} + ${U * b} = `, v: fmt(a * b) }],
        traps: [{ v: fmt(T / 10 * b + U * b), msg: `The ${T / 10} in ${a} is worth ${T}, so it is ${T} × ${b}, not ${T / 10} × ${b}.` }] };
    }
    const a = r.intEx(12, 49, [20, 30, 40]), b = r.intEx(12, 29, [20]), bt = Math.floor(b / 10) * 10, bu = b % 10;
    return { p: { a, b }, q: `Work out ${a} × ${b} without a calculator.`, ans: { type: 'num', v: fmt(a * b) },
      steps: [{ t: `Split ${b} into ${bt} + ${bu}.` }, { t: `${a} × ${bt} = `, v: fmt(a * bt) }, { t: `${a} × ${bu} = `, v: fmt(a * bu) }, { t: `${a * bt} + ${a * bu} = `, v: fmt(a * b) }],
      traps: [{ v: fmt(a * (bt / 10) + a * bu), msg: `The ${bt / 10} in ${b} is worth ${bt}, so that part is ${a} × ${bt}, not ${a} × ${bt / 10}.` }] };
  } });

  def('div-short', { title: 'Dividing by hand', calc: false, make(r) {
    let d, q, N, g = 0;
    do { d = r.int(3, 9); q = r.int(12, 99); N = d * q; } while ((N < 100 || N > 999 || q % 10 === 0) && g++ < 100);
    const qt = Math.floor(q / 10) * 10, qu = q % 10, big = d * qt;
    return { p: { d, q }, q: `Work out ${N} ÷ ${d} without a calculator.`, ans: { type: 'num', v: fmt(q) },
      steps: [{ t: `Take away a big, easy chunk of ${d}s first: ${d} × ${qt} = `, v: fmt(big) }, { t: `What is left: ${N} ${MI} ${big} = `, v: fmt(N - big) },
        { t: `${N - big} ÷ ${d} = `, v: fmt(qu) }, { t: `Add the chunks: ${qt} + ${qu} = `, v: fmt(q) }],
      traps: [{ v: fmt(q + 10), msg: 'Check by multiplying back: your answer × ' + d + ' should give ' + N + '.' }, { v: fmt(q - 10), msg: 'Check by multiplying back: your answer × ' + d + ' should give ' + N + '.' }] };
  } });

  /* =========================================================================================
     K02 Decimals
     ========================================================================================= */
  def('dec-addsub', { title: 'Adding and subtracting decimals', calc: false, make(r) {
    const A = r.intEx(11, 99, [20, 30, 40, 50, 60, 70, 80, 90]), B = r.int(101, 899); // A tenths (1 dp), B hundredths (2 dp)
    const Bn = B % 10 === 0 ? B + 7 : B, add = r.chance(0.5);
    const a = decStr(A, -1), b = decStr(Bn, -2), a2 = decStr(A * 10, -2).includes('.') ? (decStr(A, -1) + '0') : decStr(A, -1);
    const big = A * 10 >= Bn;
    let q, res, steps, mis;
    if (add || !big) {
      if (add) {
        q = r.chance(0.5) ? `${a} + ${b}` : `${b} + ${a}`; res = decStr(A * 10 + Bn, -2);
        steps = [{ t: `Line up the decimal points. Write ${a} as ${a2} so both numbers have two decimal places.` }, { t: `${a2} + ${b} = `, v: res }];
        mis = decStr(A + Bn, -2);
      } else { // b − a with b bigger
        q = `${b} ${MI} ${a}`; res = decStr(Bn - A * 10, -2);
        steps = [{ t: `Line up the decimal points. Write ${a} as ${a2} so both numbers have two decimal places.` }, { t: `${b} ${MI} ${a2} = `, v: res }];
        mis = Bn - A > 0 ? decStr(Bn - A, -2) : null;
      }
    } else {
      q = `${a} ${MI} ${b}`; res = decStr(A * 10 - Bn, -2);
      steps = [{ t: `Line up the decimal points. Write ${a} as ${a2} so both numbers have two decimal places.` }, { t: `${a2} ${MI} ${b} = `, v: res }];
      mis = A - Bn > 0 ? decStr(A - Bn, -2) : null;
    }
    const traps = mis && mis !== res ? [{ v: mis, msg: `It looks like the digits were lined up from the right, not by the decimal point. Write ${a} as ${a2} first.` }] : [];
    return { p: { A, B: Bn, add, big }, q: `Work out ${q} without a calculator.`, ans: { type: 'num', v: res }, steps, traps };
  } });

  def('dec-mul', { title: 'Multiplying decimals', calc: false, make(r) {
    const kind = r.pick(['dd', 'di', 'dd2']);
    let X, p, Y, q;
    if (kind === 'dd') { X = r.int(2, 9); p = r.pick([1, 1, 2]); Y = r.int(2, 9); q = 1; }
    else if (kind === 'di') { X = r.intEx(12, 49, [20, 30, 40]); p = 1; Y = r.int(2, 9); q = 0; }
    else { X = r.pick([12, 15, 25, 14, 16, 35, 45]); p = 1; Y = r.int(2, 6); q = 1; }
    const x = decStr(X, -p), y = decStr(Y, -q), res = decStr(X * Y, -(p + q));
    const traps = [{ v: decStr(X * Y, -(p + q) + 1), msg: `Count the decimal places: ${x} has ${p} and ${y} has ${q}, so the answer needs ${p + q}.` },
      { v: decStr(X * Y, -(p + q) - 1), msg: `Count the decimal places: ${x} has ${p} and ${y} has ${q}, so the answer needs ${p + q}.` }].filter((t) => t.v !== res);
    return { p: { X, p, Y, q }, q: `Work out ${x} × ${y} without a calculator.`, ans: { type: 'num', v: res },
      steps: [{ t: `Ignore the decimal points: ${X} × ${Y} = `, v: fmt(X * Y) },
        q ? { t: `Count the decimal places: ${x} has ${p} and ${y} has ${q}, so the answer needs ${p} + ${q} = `, v: fmt(p + q) }
          : { t: `Count the decimal places: ${x} has ${p} and ${y} has none, so the answer needs `, v: fmt(p) },
        { t: `Put that many decimal places in the answer: ${x} × ${y} = `, v: res }], traps };
  } });

  def('dec-div', { title: 'Dividing with decimals', calc: false, make(r) {
    if (r.chance(0.55)) { // decimal ÷ whole number
      const q10 = r.intEx(11, 49, [20, 30, 40]), d = r.int(2, 9), N = q10 * d;
      const a = decStr(N, -1), res = decStr(q10, -1);
      return { p: { kind: 'dw', q10, d }, q: `Work out ${a} ÷ ${d} without a calculator.`, ans: { type: 'num', v: res },
        steps: [{ t: `Divide as if there were no decimal point: ${N} ÷ ${d} = `, v: fmt(q10) }, { t: `${a} is ${N} tenths, so the answer is ${q10} tenths: `, v: res }],
        traps: [{ v: fmt(q10), msg: `Keep the decimal point: ${a} ÷ ${d} must be smaller than ${a}.` }] };
    }
    const dd = r.pick([2, 4, 5, 2, 5]); let N = r.int(2, 24); // N ÷ 0.dd = ans, a whole number
    if (dd === 4 && N % 2) N++;
    const ans = N * 10 / dd, n = fmt(N), m = `0.${dd}`;
    return { p: { kind: 'wd', dd, ans }, q: `Work out ${n} ÷ ${m} without a calculator.`, ans: { type: 'num', v: fmt(ans) },
      steps: [{ t: `Dividing by a decimal is awkward, so multiply both numbers by 10: ${n} × 10 = `, v: fmt(N * 10) },
        { t: `and ${m} × 10 = `, v: fmt(dd) }, { t: `Now divide by a whole number: ${N * 10} ÷ ${dd} = `, v: fmt(ans) }],
      traps: [{ v: fmt(N * dd / 10), msg: 'That is multiplying. Dividing by a number less than 1 gives a BIGGER answer.' }, { v: fmt(N / dd), msg: `Multiply BOTH numbers by 10 first: ${N * 10} ÷ ${dd}.` }] };
  } });

  def('dec-order', { title: 'Ordering decimals', calc: false, make(r) {
    const w = r.pick([0, 0, 1, 2, 3]), a = r.int(3, 8), b = r.int(1, 9), c = r.int(1, 9);
    const vals = [a * 100, (a - 1) * 100 + b * 10 + c, a * 10 + b, (a - 1) * 100 + b * 10]; // thousandths after the whole number
    const uniq = [...new Set(vals)];
    if (uniq.length < 4) return SK['dec-order'].make(r);
    const largest = r.chance(0.5);
    const txt = (t) => decStr(w * 1000 + t, -3);
    const opts = r.shuffle(uniq);
    const target = largest ? Math.max(...opts) : Math.min(...opts);
    const longest = opts.reduce((m, t) => (txt(t).length > txt(m).length ? t : m), opts[0]);
    const traps = [];
    if (largest && longest !== target) traps.push({ v: opts.indexOf(longest), msg: 'More digits does not make a decimal bigger. Compare the tenths first, then the hundredths.' });
    return { p: { w, vals: opts, largest }, q: `Which of these is the ${largest ? 'largest' : 'smallest'}?`,
      ans: { type: 'choice', options: opts.map(txt), answer: opts.indexOf(target) },
      steps: [{ t: `Give them all three decimal places so they are easy to compare: ${opts.map((t) => `${w}.${String(t).padStart(3, '0')}`).join(', ')}.` },
        { t: `Compare digit by digit from the left. The ${largest ? 'largest' : 'smallest'} is `, v: txt(target) }], traps };
  } });

  /* =========================================================================================
     K03 Negative numbers
     ========================================================================================= */
  def('neg-addsub', { title: 'Adding and subtracting negative numbers', calc: false, make(r) {
    const form = r.pick(['A', 'B', 'C', 'D', 'E', 'F']);
    let a = r.int(2, 15), b = r.intEx(2, 15, [a]);
    const n = (x) => fmt(x);
    let q, res, steps, traps = [];
    if (form === 'A') { // −a + b
      q = `${MI}${a} + ${b}`; res = b - a;
      steps = [{ t: `Start at ${MI}${a} on the number line and move ${b} to the right.` },
        b > a ? { t: `${a} steps get you to 0, and ${b} ${MI} ${a} = ${b - a} more takes you to `, v: n(res) } : { t: `You stop ${a} ${MI} ${b} = ${a - b} below zero, at `, v: n(res) }];
      traps = [{ v: n(-res), msg: 'Right size, wrong sign. Picture the number line: which side of 0 do you finish on?' }, { v: n(-(a + b)), msg: `Adding ${b} moves you to the right, towards zero.` }];
    } else if (form === 'B') { // −a − b
      q = `${MI}${a} ${MI} ${b}`; res = -(a + b);
      steps = [{ t: `Start at ${MI}${a} and move ${b} further to the left.` }, { t: `You are now ${a} + ${b} below zero, at `, v: n(res) }];
      traps = [{ v: n(a + b), msg: 'Right size, wrong sign: moving left from a negative number keeps you below zero.' }, { v: n(b - a), msg: `Subtracting ${b} moves you further left, away from zero.` }];
    } else if (form === 'C') { // a − b with b > a
      if (b < a) [a, b] = [b, a];
      q = `${a} ${MI} ${b}`; res = a - b;
      steps = [{ t: `Start at ${a} and move ${b} to the left.` }, { t: `${a} steps take you to 0, then ${b} ${MI} ${a} = ${b - a} more below zero: `, v: n(res) }];
      traps = [{ v: n(b - a), msg: `${b} is bigger than ${a}, so the answer is below zero.` }];
    } else if (form === 'D') { // a − (−b)
      q = `${a} ${MI} (${MI}${b})`; res = a + b;
      steps = [{ t: `Subtracting a negative is the same as adding: ${a} ${MI} (${MI}${b}) = ${a} + ${b}.` }, { t: `${a} + ${b} = `, v: n(res) }];
      traps = [{ v: n(a - b), msg: 'Two minus signs together make a plus: take away a negative means add.' }];
    } else if (form === 'E') { // −a − (−b)
      q = `${MI}${a} ${MI} (${MI}${b})`; res = b - a;
      steps = [{ t: `Subtracting a negative is the same as adding: ${MI}${a} ${MI} (${MI}${b}) = ${MI}${a} + ${b}.` },
        res >= 0 ? { t: `Start at ${MI}${a} and move ${b} right: `, v: n(res) } : { t: `Start at ${MI}${a} and move ${b} right. You stop below zero, at `, v: n(res) }];
      traps = [{ v: n(-(a + b)), msg: 'Two minus signs together make a plus: take away a negative means add.' }, { v: n(-res), msg: 'Right size, wrong sign. Picture the number line.' }];
    } else { // −a + (−b)
      q = `${MI}${a} + (${MI}${b})`; res = -(a + b);
      steps = [{ t: `Adding a negative is the same as subtracting: ${MI}${a} + (${MI}${b}) = ${MI}${a} ${MI} ${b}.` }, { t: `Start at ${MI}${a} and move ${b} further left: `, v: n(res) }];
      traps = [{ v: n(b - a), msg: 'Adding a negative moves you left on the number line, the same as subtracting.' }, { v: n(a + b), msg: 'Right size, wrong sign: you finish below zero.' }];
    }
    return { p: { form, a, b }, q: `Work out ${q}.`, ans: { type: 'num', v: n(res) }, steps, traps: traps.filter((t) => t.v !== n(res)) };
  } });

  def('neg-muldiv', { title: 'Multiplying and dividing negative numbers', calc: false, make(r) {
    const a = r.int(2, 12), b = r.int(2, 9), sa = r.pick([-1, 1, -1]), sb = sa > 0 ? -1 : r.pick([-1, 1]);
    const mul = r.chance(0.55);
    const x = sa * (mul ? a : a * b), y = sb * b, res = mul ? x * y : x / y;
    const same = sa === sb;
    return { p: { x, y, mul }, q: `Work out ${fmt(x)} ${mul ? '×' : '÷'} ${br(y)}.`, ans: { type: 'num', v: fmt(res) },
      steps: [{ t: `Ignore the signs first: ${Math.abs(x)} ${mul ? '×' : '÷'} ${Math.abs(y)} = `, v: fmt(Math.abs(res)) },
        { t: same ? 'The signs are the same, so the answer is positive: ' : 'The signs are different, so the answer is negative: ', v: fmt(res) }],
      traps: [{ v: fmt(-res), msg: same ? 'Two negatives multiplied or divided give a positive.' : 'One negative and one positive give a negative.' }] };
  } });

  def('neg-temp', { title: 'Temperature changes', calc: false, make(r) {
    const kind = r.pick(['rise', 'fall', 'diff']);
    const place = r.pick(['the top of Coronet Peak', 'the Remarkables car park', 'Cardrona', 'Queenstown', 'a hut on the Routeburn Track', 'Mount Hutt']);
    if (kind === 'rise') {
      const s = -r.int(2, 9), c = r.int(4, 15), e = s + c;
      return { p: { kind, s, c }, q: `At 6am the temperature at ${place} was ${fmt(s)} °C. By noon it had risen by ${c} degrees. What was the temperature at noon?`,
        ans: { type: 'num', v: fmt(e), unit: '°C' },
        steps: [{ t: `Rising means adding: ${fmt(s)} + ${c}.` }, e > 0 ? { t: `${-s} degrees gets you to 0, then ${c} ${MI} ${-s} = ${c + s} more: `, v: fmt(e), a: ' °C' }
          : e === 0 ? { t: `${c} degrees takes you exactly to `, v: fmt(e), a: ' °C' } : { t: `${c} degrees is not enough to reach 0, so you stop below zero: `, v: fmt(e), a: ' °C' }],
        traps: [{ v: fmt(-e), msg: 'Right size, wrong sign. Picture a thermometer: where do you finish?' }, { v: fmt(s - c), msg: 'Rising means warmer, so move up the thermometer.' }].filter((t) => t.v !== fmt(e)) };
    }
    if (kind === 'fall') {
      const s = r.int(-4, 6), c = r.int(Math.max(5, s + 2), 14), e = s - c; // always finishes below zero
      return { p: { kind, s, c }, q: `In the evening the temperature at ${place} was ${fmt(s)} °C. Overnight it fell by ${c} degrees. What was the temperature in the morning?`,
        ans: { type: 'num', v: fmt(e), unit: '°C' },
        steps: [{ t: `Falling means subtracting: ${fmt(s)} ${MI} ${c}.` }, { t: `Count down ${c} degrees from ${fmt(s)}: `, v: fmt(e), a: ' °C' }],
        traps: [{ v: fmt(-e), msg: 'Right size, wrong sign: it finishes below zero.' }, { v: fmt(s + c), msg: 'Falling means colder, so move down the thermometer.' }].filter((t) => t.v !== fmt(e)) };
    }
    const lo = -r.int(3, 12), hi = r.int(2, 14);
    return { p: { kind, lo, hi }, q: `One winter morning it was ${fmt(lo)} °C at ${place} and ${hi} °C in Christchurch. What is the difference between the two temperatures?`,
      ans: { type: 'num', v: fmt(hi - lo), unit: '°C' },
      steps: [{ t: `From ${fmt(lo)} up to 0 is ${-lo} degrees. From 0 up to ${hi} is ${hi} more.` }, { t: `${-lo} + ${hi} = `, v: fmt(hi - lo), a: ' degrees' }],
      traps: [{ v: fmt(hi + lo), msg: `The gap crosses zero: count from ${fmt(lo)} up to 0, then on to ${hi}.` }] };
  } });

  /* =========================================================================================
     K04 Order of operations
     ========================================================================================= */
  def('bidmas', { title: 'Order of operations', calc: false, make(r) {
    const T = r.pick(['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8']);
    let q, res, steps, trap;
    if (T === 'T1') { const a = r.int(2, 15), b = r.int(2, 9), c = r.int(2, 9);
      q = `${a} + ${b} × ${c}`; res = a + b * c; trap = (a + b) * c;
      steps = [{ t: `Multiply before you add: ${b} × ${c} = `, v: fmt(b * c) }, { t: `Then ${a} + ${b * c} = `, v: fmt(res) }];
    } else if (T === 'T2') { const a = r.int(3, 9), b = r.int(4, 9), c = r.int(2, 5), d = r.int(2, 5);
      if (a * b <= c * d) return SK.bidmas.make(r);
      q = `${a} × ${b} ${MI} ${c} × ${d}`; res = a * b - c * d; trap = (a * b - c) * d;
      steps = [{ t: `Do both multiplications first: ${a} × ${b} = ${a * b} and ${c} × ${d} = `, v: fmt(c * d) }, { t: `Then ${a * b} ${MI} ${c * d} = `, v: fmt(res) }];
    } else if (T === 'T3') { const a = r.int(2, 9), b = r.int(2, 9), c = r.int(2, 8);
      q = `(${a} + ${b}) × ${c}`; res = (a + b) * c; trap = a + b * c;
      steps = [{ t: `Brackets first: ${a} + ${b} = `, v: fmt(a + b) }, { t: `Then ${a + b} × ${c} = `, v: fmt(res) }];
    } else if (T === 'T4') { const c = r.int(2, 6), k = r.int(2, 6), b = c * k, a = r.int(k + 2, 20);
      q = `${a} ${MI} ${b} ÷ ${c}`; res = a - k; trap = (a - b) / c;
      steps = [{ t: `Divide before you subtract: ${b} ÷ ${c} = `, v: fmt(k) }, { t: `Then ${a} ${MI} ${k} = `, v: fmt(res) }];
    } else if (T === 'T5') { const a = r.int(2, 12), b = r.int(2, 6);
      q = `${a} + ${b}²`; res = a + b * b; trap = (a + b) ** 2;
      steps = [{ t: `Powers come before adding: ${b}² = ${b} × ${b} = `, v: fmt(b * b) }, { t: `Then ${a} + ${b * b} = `, v: fmt(res) }];
    } else if (T === 'T6') { const a = r.int(2, 6), b = r.int(2, 8), c = r.int(2, 8), d = r.int(1, Math.min(9, a * (b + c) - 1));
      q = `${a} × (${b} + ${c}) ${MI} ${d}`; res = a * (b + c) - d; trap = a * b + c - d;
      steps = [{ t: `Brackets first: ${b} + ${c} = `, v: fmt(b + c) }, { t: `Then multiply: ${a} × ${b + c} = `, v: fmt(a * (b + c)) }, { t: `Then subtract: ${a * (b + c)} ${MI} ${d} = `, v: fmt(res) }];
    } else if (T === 'T7') { const a = r.int(12, 30), b = r.int(3, 9), c = r.int(2, 9);
      if (b + c >= a) return SK.bidmas.make(r);
      q = `${a} ${MI} ${b} + ${c}`; res = a - b + c; trap = a - (b + c);
      steps = [{ t: `Adding and subtracting have equal rank, so work from left to right: ${a} ${MI} ${b} = `, v: fmt(a - b) }, { t: `Then ${a - b} + ${c} = `, v: fmt(res) }];
    } else { const b = r.int(2, 6), c = r.int(2, 5), k = r.int(2, 9), a = b * k;
      q = `${a} ÷ ${b} × ${c}`; res = k * c; trap = a / (b * c);
      steps = [{ t: `Multiplying and dividing have equal rank, so work from left to right: ${a} ÷ ${b} = `, v: fmt(k) }, { t: `Then ${k} × ${c} = `, v: fmt(res) }];
    }
    // only a whole-number mistake is worth recognising: nobody types −0.667
    const traps = Number.isInteger(trap) && trap !== res ? [{ v: fmt(trap), msg: T === 'T3' || T === 'T6' ? 'Brackets come first.' : T === 'T7' || T === 'T8' ? 'When two operations have equal rank, work from left to right.' : T === 'T5' ? 'Powers come before adding.' : 'Multiply and divide before you add and subtract.' }] : [];
    return { p: { T, q }, q: `Work out ${q}.`, ans: { type: 'num', v: fmt(res) }, steps, traps };
  } });

  /* =========================================================================================
     K05 Fractions 1: equivalent fractions, simplest form, fraction of an amount, mixed numbers
     ========================================================================================= */
  const properPair = (r, dmin, dmax) => { let a, b, g = 0; do { b = r.int(dmin, dmax); a = r.int(1, b - 1); } while (gcd(a, b) !== 1 && g++ < 100); return [a, b]; };

  def('frac-equiv', { title: 'Equivalent fractions', calc: false, make(r) {
    const [a, b] = properPair(r, 2, 12), k = r.int(2, 9), top = r.chance(0.6);
    const q = top ? `Find the missing number: ${fm(a, b)} = {□/${b * k}}` : `Find the missing number: ${fm(a, b)} = {${a * k}/□}`;
    const ans = top ? a * k : b * k;
    const steps = top
      ? [{ t: `The bottom was multiplied: ${b} × `, v: fmt(k), a: ` = ${b * k}` }, { t: `Do the same to the top: ${a} × ${k} = `, v: fmt(a * k) }]
      : [{ t: `The top was multiplied: ${a} × `, v: fmt(k), a: ` = ${a * k}` }, { t: `Do the same to the bottom: ${b} × ${k} = `, v: fmt(b * k) }];
    const add = top ? a + (b * k - b) : b + (a * k - a);
    return { p: { a, b, k, top }, q, ans: { type: 'num', v: fmt(ans) }, steps,
      traps: add !== ans ? [{ v: fmt(add), msg: 'Fractions stay equal when you MULTIPLY the top and bottom by the same number, not when you add.' }] : [] };
  } });

  def('frac-simplify', { title: 'Simplifying fractions', calc: false, make(r) {
    const [a, b] = properPair(r, 2, 12), k = r.pick([2, 3, 4, 5, 6, 8, 9, 12].filter((x) => x * b <= 120));
    const A = a * k, B = b * k;
    return { p: { a, b, k }, q: `Write ${fm(A, B)} in its simplest form.`, ans: { type: 'num', v: `${a}/${b}`, form: 'frac', simplest: true },
      steps: [{ t: `The highest common factor of ${A} and ${B} is `, v: fmt(k) }, { t: `Divide the top by ${k}: ${A} ÷ ${k} = `, v: fmt(a) },
        { t: `Divide the bottom by ${k}: ${B} ÷ ${k} = `, v: fmt(b) }, { t: `So ${fm(A, B)} = `, v: `${a}/${b}` }], traps: [] };
  } });

  def('frac-of', { title: 'A fraction of an amount', calc: false, make(r) {
    const [a, b] = properPair(r, 2, 10), m = r.int(2, 15), N = b * m;
    const ctx = r.pick(['', '', 'money', 'people']);
    const q = ctx === 'money' ? `A ski pass costs $${N}. Students pay ${fm(a, b)} of the full price. How much do students pay?`
      : ctx === 'people' ? `${N} people entered a race and ${fm(a, b)} of them finished. How many finished?` : `Work out ${fm(a, b)} of ${N}.`;
    const traps = [];
    if (a > 1) traps.push({ v: fmt(m), msg: `That is ${fm(1, b)} of ${N}. You need ${a} of those.` });
    if (N % a === 0 && N / a !== a * m) traps.push({ v: fmt(N / a), msg: `Divide by the bottom number (${b}), then multiply by the top (${a}).` });
    return { p: { a, b, N }, q, ans: { type: 'num', v: fmt(a * m), money: ctx === 'money' },
      steps: [{ t: `Find ${fm(1, b)} first: ${N} ÷ ${b} = `, v: fmt(m) }, { t: `Then ${a} lot${a === 1 ? '' : 's'} of that: ${a} × ${m} = `, v: fmt(a * m) }], traps };
  } });

  def('frac-mixed', { title: 'Mixed numbers and improper fractions', calc: false, make(r) {
    const d = r.int(2, 9), w = r.int(1, 5); let n; do { n = r.int(1, d - 1); } while (gcd(n, d) !== 1);
    const N = w * d + n;
    if (r.chance(0.5)) {
      return { p: { w, n, d, to: 'mixed' }, q: `Write ${fm(N, d)} as a mixed number.`, ans: { type: 'num', v: `${w} ${n}/${d}`, form: 'mixed' },
        steps: [{ t: `How many whole ${d}s are in ${N}? ${N} ÷ ${d} = `, v: fmt(w), a: ` remainder ${n}` }, { t: `So ${fm(N, d)} = `, v: `${w} ${n}/${d}` }], traps: [] };
    }
    return { p: { w, n, d, to: 'improper' }, q: `Write ${mixM(w, n, d)} as an improper fraction.`, ans: { type: 'num', v: `${N}/${d}`, form: 'improper' },
      steps: [{ t: `Each whole is ${fm(d, d)}, so ${w} whole${w === 1 ? '' : 's'} = `, v: `${w * d}/${d}` }, { t: `Add the ${fm(n, d)}: ${w * d} + ${n} = `, v: fmt(N) }, { t: `So ${mixM(w, n, d)} = `, v: `${N}/${d}` }],
      traps: [{ v: `${w * n}/${d}`, msg: `Multiply the whole number by the bottom (${w} × ${d}), then add the top.` }, { v: `${w + n}/${d}`, msg: `Each whole is ${d} ${d === 2 ? 'halves' : 'parts'}, so ${w} whole${w === 1 ? ' is' : 's are'} ${w} × ${d} ${d === 2 ? 'halves' : 'parts'}.` }]
        .filter((t) => t.v !== `${N}/${d}`) };
  } });

  /* =========================================================================================
     K06 Fractions 2: adding, subtracting, multiplying, dividing
     ========================================================================================= */
  def('frac-addsub', { title: 'Adding and subtracting fractions', calc: false, make(r) {
    let a, b, c, d, L, g = 0;
    do { [a, b] = properPair(r, 2, 12); [c, d] = properPair(r, 2, 12); L = lcm(b, d); } while ((b === d || L > 60) && g++ < 200);
    let add = r.chance(0.55);
    if (!add && a * d < c * b) [a, b, c, d] = [c, d, a, b];
    if (!add && a * d === c * b) add = true;
    const A = a * L / b, C = c * L / d, top = add ? A + C : A - C, res = F(top, L);
    const op = add ? '+' : MI;
    const steps = [{ t: `The bottoms must match. The lowest common multiple of ${b} and ${d} is `, v: fmt(L) },
      { t: `${fm(a, b)} = `, v: `${A}/${L}` }, { t: `${fm(c, d)} = `, v: `${C}/${L}` }, { t: `${add ? 'Add' : 'Subtract'} the tops: ${A} ${op} ${C} = ${top}, so the answer is `, v: `${top}/${L}` }];
    if (res[1] !== L) steps.push({ t: 'Simplify: ', v: fv(res) });
    if (res[0] > res[1] && res[1] > 1) steps.push({ t: 'As a mixed number that is ', v: mixedV(res) });
    const wrong = F(add ? a + c : Math.abs(a - c), add ? b + d : Math.abs(b - d) || 1);
    return { p: { a, b, c, d, add }, q: `Work out ${fm(a, b)} ${op} ${fm(c, d)}. Give your answer in its simplest form.`,
      ans: { type: 'num', v: fv(res), form: 'frac', simplest: true }, steps,
      traps: wrong[0] * res[1] !== res[0] * wrong[1] ? [{ v: fv(wrong), msg: `You ${add ? 'added' : 'subtracted'} the tops and the bottoms. Make the bottoms the same first, then only ${add ? 'add' : 'subtract'} the tops.` }] : [] };
  } });

  def('frac-mul', { title: 'Multiplying fractions', calc: false, make(r) {
    const [a, b] = properPair(r, 2, 10), [c, d] = properPair(r, 2, 10);
    const res = F(a * c, b * d), steps = [{ t: `Multiply the tops: ${a} × ${c} = `, v: fmt(a * c) }, { t: `Multiply the bottoms: ${b} × ${d} = `, v: fmt(b * d) }];
    if (res[1] !== b * d) steps.push({ t: `${fm(a * c, b * d)} in its simplest form is `, v: fv(res) });
    else steps.push({ t: 'That is already in its simplest form: ', v: fv(res) });
    const cross = F(a * d, b * c);
    return { p: { a, b, c, d }, q: `Work out ${fm(a, b)} × ${fm(c, d)}. Give your answer in its simplest form.`, ans: { type: 'num', v: fv(res), form: 'frac', simplest: true }, steps,
      traps: cross[0] !== res[0] || cross[1] !== res[1] ? [{ v: fv(cross), msg: 'That is dividing (you flipped one fraction). To multiply, go straight across: top × top, bottom × bottom.' }] : [] };
  } });

  def('frac-div', { title: 'Dividing fractions', calc: false, make(r) {
    const [a, b] = properPair(r, 2, 10), [c, d] = properPair(r, 2, 10);
    const res = F(a * d, b * c);
    const steps = [{ t: `Keep ${fm(a, b)}, change ÷ to ×, and flip ${fm(c, d)} upside down to get `, v: `${d}/${c}` },
      { t: `Multiply the tops: ${a} × ${d} = `, v: fmt(a * d) }, { t: `Multiply the bottoms: ${b} × ${c} = `, v: fmt(b * c) }];
    if (res[1] !== b * c || res[0] !== a * d) steps.push({ t: `${fm(a * d, b * c)} in its simplest form is `, v: fv(res) });
    else steps.push({ t: 'That is already in its simplest form: ', v: fv(res) });
    if (res[0] > res[1] && res[1] > 1) steps.push({ t: 'As a mixed number that is ', v: mixedV(res) });
    const noflip = F(a * c, b * d), flipfirst = F(b * c, a * d);
    const traps = [];
    if (noflip[0] * res[1] !== res[0] * noflip[1]) traps.push({ v: fv(noflip), msg: `That is multiplying. To divide, flip the second fraction (${fm(c, d)} becomes ${fm(d, c)}) and then multiply.` });
    if (flipfirst[0] * res[1] !== res[0] * flipfirst[1]) traps.push({ v: fv(flipfirst), msg: 'Flip the SECOND fraction, not the first.' });
    return { p: { a, b, c, d }, q: `Work out ${fm(a, b)} ÷ ${fm(c, d)}. Give your answer in its simplest form.`, ans: { type: 'num', v: fv(res), form: 'frac', simplest: true }, steps, traps };
  } });

  def('frac-mixed-calc', { title: 'Calculating with mixed numbers', calc: false, make(r) {
    const mk = () => { const d = r.int(2, 6); let n; do { n = r.int(1, d - 1); } while (gcd(n, d) !== 1); return [r.int(1, 3), n, d]; };
    const mul = r.chance(0.6);
    let w1, n1, d1, w2, n2, d2, A, B, res, g = 0;
    do { // keep the answer to a denominator you could work with by hand
      [w1, n1, d1] = mk(); [w2, n2, d2] = mk(); A = w1 * d1 + n1; B = w2 * d2 + n2;
      res = mul ? F(A * B, d1 * d2) : F(A * d2, d1 * B);
    } while (res[1] > 24 && g++ < 100);
    const steps = [{ t: `Change both to improper fractions. ${mixM(w1, n1, d1)} = `, v: `${A}/${d1}` }, { t: `${mixM(w2, n2, d2)} = `, v: `${B}/${d2}` }];
    if (mul) steps.push({ t: `Multiply: tops ${A} × ${B} = ${A * B}, bottoms ${d1} × ${d2} = ${d1 * d2}, giving `, v: `${A * B}/${d1 * d2}` });
    else steps.push({ t: `Divide: flip the second and multiply, ${fm(A, d1)} × ${fm(d2, B)} = `, v: `${A * d2}/${d1 * B}` });
    if (res[1] !== (mul ? d1 * d2 : d1 * B) || res[0] !== (mul ? A * B : A * d2)) steps.push({ t: 'Simplify: ', v: fv(res) });
    if (res[0] > res[1] && res[1] > 1) steps.push({ t: 'As a mixed number: ', v: mixedV(res) });
    const traps = [];
    if (mul) { const naive = F(w1 * w2 * d1 * d2 + n1 * n2, d1 * d2); if (naive[0] * res[1] !== res[0] * naive[1]) traps.push({ v: fv(naive), msg: 'You cannot multiply the wholes and the fractions separately. Change to improper fractions first.' }); }
    return { p: { w1, n1, d1, w2, n2, d2, mul }, q: `Work out ${mixM(w1, n1, d1)} ${mul ? '×' : '÷'} ${mixM(w2, n2, d2)}. Give your answer in its simplest form.`,
      ans: { type: 'num', v: fv(res), form: 'frac', simplest: true }, steps, traps };
  } });

  /* =========================================================================================
     K07 Fractions, decimals and percentages
     ========================================================================================= */
  def('fdp-convert', { title: 'Fractions, decimals and percentages', calc: false, make(r) {
    const kind = r.pick(['d2p', 'p2d', 'f2p', 'p2f', 'f2d']);
    if (kind === 'd2p') { const P = r.pick([r.int(11, 99), r.int(1, 9), r.int(1, 9) * 10, r.int(101, 160)]);
      const d = decStr(P, -2);
      return { p: { kind, P }, q: `Write ${d} as a percentage.`, ans: { type: 'num', v: fmt(P), unit: '%' },
        steps: [{ t: `Per cent means out of 100, so multiply by 100: ${d} × 100 = `, v: fmt(P), a: '%' }],
        traps: [{ v: decStr(P, -1), msg: 'Multiply by 100: the digits move two places, not one.' }, { v: decStr(P, -3), msg: 'To turn a decimal into a percentage, multiply by 100 (do not divide).' }].filter((t) => t.v !== fmt(P)) };
    }
    if (kind === 'p2d') { const P = r.pick([r.int(11, 99), r.int(1, 9), r.int(101, 150)]);
      const d = decStr(P, -2);
      return { p: { kind, P }, q: `Write ${P}% as a decimal.`, ans: { type: 'num', v: d, form: 'dec' },
        steps: [{ t: `Per cent means out of 100, so divide by 100: ${P} ÷ 100 = `, v: d }],
        traps: [{ v: decStr(P, -1), msg: `Divide by 100: the digits move two places. ${P}% is ${P} hundredths.` }].filter((t) => t.v !== d) };
    }
    if (kind === 'f2p') { const b = r.pick([2, 4, 5, 10, 20, 25, 50]); let a; do { a = r.int(1, b - 1); } while (gcd(a, b) !== 1);
      const k = 100 / b, P = a * k;
      return { p: { kind, a, b }, q: `Write ${fm(a, b)} as a percentage.`, ans: { type: 'num', v: fmt(P), unit: '%' },
        steps: [{ t: `Make the bottom 100: ${b} × `, v: fmt(k), a: ' = 100' }, { t: `Do the same to the top: ${a} × ${k} = `, v: fmt(P) }, { t: `${fm(P, 100)} = `, v: fmt(P), a: '%' }], traps: [] };
    }
    if (kind === 'p2f') { const P = r.pick([5, 15, 35, 45, 55, 65, 85, 95, 12, 16, 24, 28, 36, 44, 48, 64, 72, 75, 25, 40, 60, 80, 8, 4]);
      const f = F(P, 100);
      return { p: { kind, P }, q: `Write ${P}% as a fraction in its simplest form.`, ans: { type: 'num', v: fv(f), form: 'frac', simplest: true },
        steps: [{ t: `${P}% means ${P} out of 100: `, v: `${P}/100` }, { t: `Divide the top and bottom by their highest common factor, ${gcd(P, 100)}: `, v: fv(f) }], traps: [] };
    }
    const b = r.pick([2, 4, 5, 8, 20, 25]); let a; do { a = r.int(1, b - 1); } while (gcd(a, b) !== 1);
    const den = b === 8 ? 1000 : 100, k = den / b, top = a * k, d = decStr(top, den === 1000 ? -3 : -2);
    return { p: { kind, a, b }, q: `Write ${fm(a, b)} as a decimal.`, ans: { type: 'num', v: d, form: 'dec' },
      steps: [{ t: `Make the bottom ${den}: ${b} × `, v: fmt(k), a: ` = ${den}` }, { t: `Do the same to the top: ${a} × ${k} = `, v: fmt(top) }, { t: `${fm(top, den)} = `, v: d }],
      traps: [{ v: `${a}.${b}`, msg: `A fraction is a division: ${fm(a, b)} means ${a} ÷ ${b}, not "${a} point ${b}".` }].filter((t) => Number(t.v) !== Number(d)) };
  } });

  function pctSteps(P, N) { // the build-up method: 10%, 5% and 1% chunks
    const tens = Math.floor(P / 10), five = P % 10 >= 5 ? 1 : 0, ones = P % 5;
    const t10 = N / 10, steps = tens || five ? [{ t: `10% of ${N} = ${N} ÷ 10 = `, v: fmt(t10) }] : [];
    const parts = [];
    if (tens) { if (tens > 1) steps.push({ t: `${tens * 10}% = ${tens} × ${fmt(t10)} = `, v: fmt(tens * t10) }); parts.push([`${tens * 10}%`, tens * t10]); }
    if (five) { steps.push({ t: `5% is half of 10%: ${fmt(t10)} ÷ 2 = `, v: fmt(t10 / 2) }); parts.push(['5%', t10 / 2]); }
    if (ones) { steps.push({ t: `1% = ${N} ÷ 100 = `, v: fmt(N / 100) }); if (ones > 1) steps.push({ t: `${ones}% = ${ones} × ${fmt(N / 100)} = `, v: fmt(ones * N / 100) }); parts.push([`${ones}%`, ones * N / 100]); }
    if (parts.length > 1) steps.push({ t: `${P}% = ${parts.map((p) => p[0]).join(' + ')} = ${parts.map((p) => fmt(p[1])).join(' + ')} = `, v: fmt(P * N / 100) });
    return steps;
  }
  const PCTS = [10, 20, 30, 40, 60, 70, 80, 90, 5, 15, 25, 35, 45, 55, 65, 75, 85, 1, 2, 3, 11, 12, 21];
  function pctN(r, P) { return P % 5 ? r.int(2, 15) * 100 : P % 10 ? r.int(2, 30) * 20 : r.int(2, 40) * 10; }

  def('pct-of', { title: 'Percentage of an amount (no calculator)', calc: false, make(r) {
    const P = r.pick(PCTS), N = pctN(r, P), res = P * N / 100;
    const traps = P > 10 ? [{ v: fmt(N / 10), msg: `That is 10%. Now build it up to ${P}%.` }] : [];
    if (P % 10 === 5) traps.push({ v: fmt((P - 5) * N / 100 + N / 10), msg: '5% is HALF of 10%, not the same as 10%.' });
    return { p: { P, N }, q: `Work out ${P}% of ${N} without a calculator.`, ans: { type: 'num', v: fmt(res) }, steps: pctSteps(P, N), traps: traps.filter((t) => t.v !== fmt(res)) };
  } });

  def('pct-change', { title: 'Percentage increase and decrease (no calculator)', calc: false, make(r) {
    const [item, lo, hi] = r.pick([['pair of ski goggles', 3, 12], ['helmet', 4, 15], ['jacket', 5, 30], ['pair of boots', 5, 25], ['backpack', 3, 15], ['pair of skis', 12, 40]]); // in $20s, each at a believable price
    const P = r.pick([10, 20, 25, 30, 15, 5, 40, 35]), N = r.int(lo, hi) * 20, x = P * N / 100, up = r.chance(0.4);
    const q = up ? `A shop buys a ${item} for $${N} and sells it for ${P}% more. What is the selling price?`
      : `A ${item} usually costs $${N}. In a sale the price is reduced by ${P}%. What is the sale price?`;
    const res = up ? N + x : N - x;
    return { p: { P, N, up }, q, ans: { type: 'num', v: fmt(res), money: true },
      steps: pctSteps(P, N).concat([{ t: up ? `Add it on: $${N} + $${fmt(x)} = $` : `Take it off: $${N} ${MI} $${fmt(x)} = $`, v: fmt(res) }]),
      traps: [{ v: fmt(x), msg: `That is the ${up ? 'increase' : 'amount taken off'}. ${up ? 'Add it to' : 'Subtract it from'} the original price.` }, { v: fmt(up ? N - x : N + x), msg: up ? 'An increase makes it bigger.' : 'A reduction makes it smaller.' }] };
  } });

  /* =========================================================================================
     K08 Ratio
     ========================================================================================= */
  def('ratio-simplify', { title: 'Simplifying ratios', calc: false, make(r) {
    const three = r.chance(0.3);
    let parts, g = 0;
    do { parts = three ? [r.int(1, 7), r.int(1, 7), r.int(1, 7)] : [r.int(1, 12), r.int(1, 12)]; } while ((parts.reduce(gcd) !== 1 || new Set(parts).size < 2) && g++ < 100);
    const k = r.pick([2, 3, 4, 5, 6, 8, 10, 12].filter((x) => Math.max(...parts) * x <= 96));
    const big = parts.map((x) => x * k), v = parts.join(':');
    const listed = big.length === 2 ? `${big[0]} and ${big[1]}` : `${big[0]}, ${big[1]} and ${big[2]}`;
    return { p: { parts, k }, q: `Write ${big.join(' : ')} in its simplest form.`, ans: { type: 'ratio', v },
      steps: [{ t: `The highest common factor of ${listed} is `, v: fmt(k) }, { t: `Divide every part by ${k}: `, v, type: 'ratio' }], traps: [] };
  } });

  def('ratio-share', { title: 'Sharing in a ratio', calc: false, make(r) {
    const [n1, n2] = r.sample(NAMES, 2), m = r.pick([2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25]);
    let a, b, g = 0; do { a = r.int(1, 7); b = r.intEx(1, 8, [a]); } while (gcd(a, b) !== 1 && g++ < 100); // a ratio is given in its simplest form
    const N = (a + b) * m, askSecond = r.chance(0.6), share = (askSecond ? b : a) * m, who = askSecond ? n2 : n1, mine = askSecond ? b : a;
    const traps = [{ v: fmt((askSecond ? a : b) * m), msg: `That is ${askSecond ? n1 : n2}'s share. Check which number in the ratio goes with ${who}.` }];
    if (N % mine === 0) traps.push({ v: fmt(N / mine), msg: `Divide by the TOTAL number of parts (${a} + ${b}) first.` });
    return { p: { a, b, m, askSecond }, q: `${n1} and ${n2} share $${N} in the ratio ${a} : ${b}. How much does ${who} get?`, ans: { type: 'num', v: fmt(share), money: true },
      steps: [{ t: `Total parts: ${a} + ${b} = `, v: fmt(a + b) }, { t: `One part: $${N} ÷ ${a + b} = $`, v: fmt(m) }, { t: `${who} gets ${mine} part${mine === 1 ? '' : 's'}: ${mine} × $${m} = $`, v: fmt(share) }],
      traps: traps.filter((t) => t.v !== fmt(share)) };
  } });

  def('ratio-part', { title: 'Using a ratio', calc: false, make(r) {
    const a = r.int(2, 7), b = r.intEx(2, 9, [a]), m = r.int(2, 12);
    const ctx = r.pick([['flour', 'sugar', 'grams of flour', 'grams of sugar', 'g'], ['red counters', 'blue counters', 'red counters', 'blue counters', ''], ['adults', 'children', 'adults', 'children', '']]);
    const known = a * m, res = b * m;
    const q = ctx[4] === 'g' ? `A recipe uses ${ctx[0]} and ${ctx[1]} in the ratio ${a} : ${b}. Mia uses ${known} g of ${ctx[0]}. How many grams of ${ctx[1]} does she need?`
      : `The ratio of ${ctx[0]} to ${ctx[1]} in a group is ${a} : ${b}. There are ${known} ${ctx[2]}. How many ${ctx[3]} are there?`;
    const add = known + (b - a);
    return { p: { a, b, m }, q, ans: { type: 'num', v: fmt(res) },
      steps: [{ t: `${a} parts is ${known}, so one part is ${known} ÷ ${a} = `, v: fmt(m) }, { t: `${b} parts: ${b} × ${m} = `, v: fmt(res) }],
      traps: add !== res ? [{ v: fmt(add), msg: 'Ratios scale by multiplying, not adding. Find one part first.' }] : [] };
  } });

  /* =========================================================================================
     K09 Algebra basics
     ========================================================================================= */
  def('alg-collect', { title: 'Collecting like terms', calc: false, make(r) {
    const [v1, v2] = r.pick([['x', 'y'], ['a', 'b'], ['p', 'q'], ['m', 'n']]);
    const nz = (lo, hi) => r.intEx(lo, hi, [0]);
    let p, q, s, t, g = 0;
    do { p = r.int(2, 9); s = nz(-6, 7); q = r.int(1, 9); t = nz(-8, 8); } while ((p + s === 0 || q + t === 0 || s === -p) && g++ < 100);
    const constant = r.chance(0.35);
    const w2 = constant ? '' : v2;
    const qtxt = constant ? `${expr([[p, v1], [q, '']])}${term(s, v1)}${term(t, '')}` : `${expr([[p, v1], [q, v2]])}${term(s, v1)}${term(t, v2)}`;
    const res = expr([[p + s, v1], [q + t, w2]]);
    const lumped = constant ? null : expr([[p + q + s + t, v1 + v2]]);
    return { p: { p, q, s, t, constant, v1, v2 }, q: `Simplify ${qtxt}.`, ans: { type: 'expr', v: res, form: 'simplified' },
      steps: [{ t: `Collect the ${v1} terms: ${expr([[p, v1]])}${term(s, v1)} = `, v: expr([[p + s, v1]]), type: 'expr', form: 'simplified' },
        { t: constant ? `Collect the numbers: ${q}${term(t, '')} = ` : `Collect the ${v2} terms: ${expr([[q, v2]])}${term(t, v2)} = `, v: expr([[q + t, w2]]), type: 'expr', form: 'simplified' },
        { t: 'Put them together: ', v: res, type: 'expr', form: 'simplified' }],
      traps: lumped && p + q + s + t !== 0 ? [{ v: lumped, msg: `${v1} terms and ${v2} terms are unlike terms, so they cannot be combined. Keep them separate.` }] : [] };
  } });

  def('alg-expand', { title: 'Expanding a bracket', calc: false, make(r) {
    const v = r.pick(['x', 'a', 'y', 'n']), a = r.int(2, 9), b = r.int(1, 7), c = r.int(1, 9), form = r.pick(['+', '-', 'rev']);
    let q, res, steps, trap;
    if (form === 'rev') { // a(c − bx)
      q = `${a}(${c} ${MI} ${expr([[b, v]])})`; res = `${a * c} ${MI} ${expr([[a * b, v]])}`;
      steps = [{ t: `Multiply the ${a} by everything inside the bracket. ${a} × ${c} = `, v: fmt(a * c) }, { t: `${a} × ${expr([[b, v]])} = `, v: expr([[a * b, v]]), type: 'expr' }, { t: 'So ', v: res, type: 'expr', form: 'expanded' }];
      trap = `${a * c} ${MI} ${expr([[b, v]])}`;
    } else {
      const s = form === '+' ? 1 : -1;
      q = `${a}(${expr([[b, v], [s * c, '']])})`; res = expr([[a * b, v], [s * a * c, '']]);
      steps = [{ t: `Multiply the ${a} by everything inside the bracket. ${a} × ${expr([[b, v]])} = `, v: expr([[a * b, v]]), type: 'expr' }, { t: `${a} × ${c} = `, v: fmt(a * c) }, { t: 'So ', v: res, type: 'expr', form: 'expanded' }];
      trap = expr([[a * b, v], [s * c, '']]);
    }
    return { p: { a, b, c, form, v }, q: `Expand ${q}.`, ans: { type: 'expr', v: res, form: 'expanded' }, steps,
      traps: [{ v: trap, msg: `The ${a} multiplies BOTH terms inside the bracket.` }] };
  } });

  def('alg-sub', { title: 'Substituting into expressions', calc: false, make(r) {
    const T = r.pick(['lin', 'lin', 'sq', 'br']);
    if (T === 'lin') { const p = r.int(2, 6), q = r.int(2, 7), a = r.intEx(-5, 6, [0, 1]), b = r.intEx(-5, 6, [0, 1]);
      const res = p * a + q * b;
      return { p: { T, p, q, a, b }, q: `Find the value of ${p}a + ${q}b when a = ${fmt(a)} and b = ${fmt(b)}.`, ans: { type: 'num', v: fmt(res) },
        steps: [{ t: `Replace each letter with its number: ${p} × ${br(a)} + ${q} × ${br(b)}` }, { t: `${p} × ${br(a)} = `, v: fmt(p * a) }, { t: `${q} × ${br(b)} = `, v: fmt(q * b) }, { t: `${br(p * a)} + ${br(q * b)} = `, v: fmt(res) }],
        traps: [{ v: fmt(p * Math.abs(a) + q * Math.abs(b)), msg: 'Watch the signs: a negative number times a positive number is negative.' }].filter((t) => t.v !== fmt(res)) };
    }
    if (T === 'sq') { const p = r.int(2, 5), x = r.intEx(-6, 6, [0, 1, -1]);
      const res = p * x * x;
      return { p: { T, p, x }, q: `Find the value of ${p}x² when x = ${fmt(x)}.`, ans: { type: 'num', v: fmt(res) },
        steps: [{ t: `Only the x is squared: ${p}x² means ${p} × x × x.` }, { t: `x² = ${br(x)} × ${br(x)} = `, v: fmt(x * x) }, { t: `${p} × ${x * x} = `, v: fmt(res) }],
        traps: [{ v: fmt(p * x * p * x), msg: `Only the x is squared, not the ${p}. Square x first, then multiply by ${p}.` }, { v: fmt(-res), msg: 'A negative number squared is positive.' }].filter((t) => t.v !== fmt(res)) };
    }
    const k = r.int(2, 6), a = r.int(-4, 9), b = r.intEx(-5, 8, [a]);
    const res = k * (a - b);
    return { p: { T, k, a, b }, q: `Find the value of ${k}(p ${MI} q) when p = ${fmt(a)} and q = ${fmt(b)}.`, ans: { type: 'num', v: fmt(res) },
      steps: [{ t: `Brackets first: p ${MI} q = ${br(a)} ${MI} ${br(b)} = `, v: fmt(a - b) }, { t: `${k} × ${br(a - b)} = `, v: fmt(res) }],
      traps: [{ v: fmt(k * a - b), msg: `The ${k} multiplies the whole bracket: work out p ${MI} q first.` }].filter((t) => t.v !== fmt(res)) };
  } });

  /* =========================================================================================
     K10 Solving equations
     ========================================================================================= */
  def('eq-one', { title: 'One-step equations', calc: false, make(r) {
    const form = r.pick(['add', 'sub', 'mul', 'div']), x = form === 'add' || form === 'sub' ? r.intEx(-6, 20, [0]) : r.int(2, 12), a = r.int(2, 12);
    let q, steps, trap;
    if (form === 'add') { q = `x + ${a} = ${fmt(x + a)}`; steps = [{ t: `Undo the + ${a} by subtracting ${a} from both sides: x = ${br(x + a)} ${MI} ${a} = `, v: fmt(x) }]; trap = x + 2 * a; }
    else if (form === 'sub') { q = `x ${MI} ${a} = ${fmt(x - a)}`; steps = [{ t: `Undo the ${MI} ${a} by adding ${a} to both sides: x = ${br(x - a)} + ${a} = `, v: fmt(x) }]; trap = x - 2 * a; }
    else if (form === 'mul') { q = `${a}x = ${a * x}`; steps = [{ t: `${a}x means ${a} × x. Undo it by dividing both sides by ${a}: x = ${a * x} ÷ ${a} = `, v: fmt(x) }]; trap = a * x - a; }
    else { q = `{f:x|${a}} = ${x}`; steps = [{ t: `{f:x|${a}} means x ÷ ${a}. Undo it by multiplying both sides by ${a}: x = ${x} × ${a} = `, v: fmt(a * x) }]; trap = x; }
    const ans = form === 'div' ? a * x : x;
    return { p: { form, x, a }, q: `Solve ${q}.`, ans: { type: 'num', v: fmt(ans), eq: 'x' }, steps,
      traps: trap !== ans ? [{ v: fmt(trap), msg: 'Do the OPPOSITE operation to both sides to get x on its own.' }] : [] };
  } });

  def('eq-two', { title: 'Two-step equations', calc: false, make(r) {
    const a = r.int(2, 9), x = r.intEx(-4, 12, [0]), b = r.int(1, 15), plus = r.chance(0.6);
    const c = plus ? a * x + b : a * x - b;
    const q = `${a}x ${plus ? '+' : MI} ${b} = ${fmt(c)}`;
    const wrong = F(plus ? c + b : c - b, a);
    return { p: { a, x, b, plus }, q: `Solve ${q}.`, ans: { type: 'num', v: fmt(x), eq: 'x' },
      steps: [{ t: plus ? `Subtract ${b} from both sides: ${a}x = ${fmt(c)} ${MI} ${b} = ` : `Add ${b} to both sides: ${a}x = ${fmt(c)} + ${b} = `, v: fmt(a * x) },
        { t: `Divide both sides by ${a}: x = ${fmt(a * x)} ÷ ${a} = `, v: fmt(x) }],
      traps: [{ v: fv(wrong), msg: plus ? `To undo + ${b}, SUBTRACT ${b} from both sides.` : `To undo ${MI} ${b}, ADD ${b} to both sides.` }] };
  } });

  def('eq-bracket', { title: 'Equations with brackets', calc: false, make(r) {
    const a = r.int(2, 6), x = r.int(1, 12), b = r.intEx(-6, 8, [0]), c = a * (x + b);
    const q = `${a}(x ${b > 0 ? '+' : MI} ${Math.abs(b)}) = ${fmt(c)}`;
    const wrong = F(c - b, a);
    return { p: { a, x, b }, q: `Solve ${q}.`, ans: { type: 'num', v: fmt(x), eq: 'x' },
      steps: [{ t: `Expand the bracket: ${a}x ${b > 0 ? '+' : MI} `, v: fmt(Math.abs(a * b)), a: ` = ${fmt(c)}` },
        { t: b > 0 ? `Subtract ${a * b} from both sides: ${a}x = ` : `Add ${-a * b} to both sides: ${a}x = `, v: fmt(a * x) },
        { t: `Divide by ${a}: x = `, v: fmt(x) }],
      traps: wrong[0] !== x * wrong[1] ? [{ v: fv(wrong), msg: `The ${a} multiplies both terms in the bracket, so the number becomes ${a} × ${br(b)} = ${fmt(a * b)}.` }] : [] };
  } });

  def('eq-both', { title: 'Unknowns on both sides', calc: false, make(r) {
    let a, c, x, b, d, g = 0;
    do { c = r.int(1, 6); a = r.int(c + 1, 9); x = r.intEx(-3, 10, [0]); b = r.intEx(-9, 12, [0]); d = (a - c) * x + b; } while ((d === 0 || Math.abs(d) > 40) && g++ < 100);
    const lhs = expr([[a, 'x'], [b, '']]), rhs = expr([[c, 'x'], [d, '']]);
    const wrong = F(d - b, a + c);
    const steps = [{ t: `Get the x terms on one side: subtract ${expr([[c, 'x']])} from both sides. ${expr([[a - c, 'x'], [b, '']])} = ${fmt(d)}` },
      { t: `${b > 0 ? `Subtract ${b} from` : `Add ${-b} to`} both sides: ${expr([[a - c, 'x']])} = `, v: fmt(d - b) }];
    if (a - c > 1) steps.push({ t: `Divide both sides by ${a - c}: x = `, v: fmt(x) });
    return { p: { a, b, c, d, x }, q: `Solve ${lhs} = ${rhs}.`, ans: { type: 'num', v: fmt(x), eq: 'x' }, steps,
      traps: wrong[0] !== x * wrong[1] ? [{ v: fv(wrong), msg: `To move ${expr([[c, 'x']])} you SUBTRACT it from both sides, so you get ${expr([[a - c, 'x']])}, not ${expr([[a + c, 'x']])}.` }] : [] };
  } });

  /* =========================================================================================
     K11 Changing the subject of a formula
     ========================================================================================= */
  def('subject', { title: 'Changing the subject', calc: false, make(r) {
    const T = r.pick(['add', 'mul', 'lin', 'lin', 'suvat', 'rect', 'circ', 'area']);
    const k = r.int(2, 9);
    let q, right, wrongs, steps, letter;
    if (T === 'add') { const L = r.pick([['y', 'x'], ['P', 'n'], ['W', 'm']]); letter = L[1];
      q = `${L[0]} = ${L[1]} + ${k}`; right = `${L[1]} = ${L[0]} ${MI} ${k}`;
      wrongs = [`${L[1]} = ${L[0]} + ${k}`, `${L[1]} = ${k} ${MI} ${L[0]}`, `${L[1]} = {f:${L[0]}|${k}}`];
      steps = [{ t: `${L[1]} has ${k} added to it. Undo that by subtracting ${k} from both sides: ${L[0]} ${MI} ${k} = ${L[1]}.` }];
    } else if (T === 'mul') { const L = r.pick([['y', 'x'], ['C', 'n'], ['D', 't']]); letter = L[1];
      q = `${L[0]} = ${k}${L[1]}`; right = `${L[1]} = {f:${L[0]}|${k}}`;
      wrongs = [`${L[1]} = ${L[0]} ${MI} ${k}`, `${L[1]} = ${k}${L[0]}`, `${L[1]} = {f:${k}|${L[0]}}`];
      steps = [{ t: `${L[1]} is multiplied by ${k}. Undo that by dividing both sides by ${k}.` }];
    } else if (T === 'lin') { const b = r.int(1, 9); letter = 'x';
      q = `y = ${k}x + ${b}`; right = `x = {f:y ${MI} ${b}|${k}}`;
      wrongs = [`x = {f:y|${k}} ${MI} ${b}`, `x = {f:y + ${b}|${k}}`, `x = ${k}(y ${MI} ${b})`];
      steps = [{ t: `Undo the operations in reverse order. Last thing done to x was + ${b}, so subtract ${b}: y ${MI} ${b} = ${k}x.` }, { t: `Then divide by ${k}: x = {f:y ${MI} ${b}|${k}}.` }];
    } else if (T === 'suvat') { letter = 't';
      q = 'v = u + at'; right = `t = {f:v ${MI} u|a}`;
      wrongs = [`t = v ${MI} u ${MI} a`, `t = a(v ${MI} u)`, `t = {f:v|a} ${MI} u`];
      steps = [{ t: `Subtract u from both sides: v ${MI} u = at.` }, { t: `Divide both sides by a: t = {f:v ${MI} u|a}.` }];
    } else if (T === 'rect') { letter = 'l';
      q = 'P = 2l + 2w'; right = `l = {f:P ${MI} 2w|2}`;
      wrongs = [`l = P ${MI} 2w ${MI} 2`, `l = {f:P|2} ${MI} 2w`, `l = {f:P + 2w|2}`];
      steps = [{ t: `Subtract 2w from both sides: P ${MI} 2w = 2l.` }, { t: `Divide both sides by 2: l = {f:P ${MI} 2w|2}.` }];
    } else if (T === 'circ') { letter = 'r';
      q = 'C = 2πr'; right = 'r = {f:C|2π}';
      wrongs = [`r = C ${MI} 2π`, 'r = 2πC', `r = {f:C|2} ${MI} π`];
      steps = [{ t: 'r is multiplied by 2π. Divide both sides by 2π: r = {f:C|2π}.' }];
    } else { letter = 'h';
      q = 'A = bh'; right = 'h = {f:A|b}';
      wrongs = [`h = A ${MI} b`, 'h = Ab', 'h = {f:b|A}'];
      steps = [{ t: 'h is multiplied by b. Divide both sides by b: h = {f:A|b}.' }];
    }
    const opts = r.shuffle([right].concat(wrongs));
    return { p: { T, k }, q: `Make ${letter} the subject of ${q}.`, ans: { type: 'choice', options: opts, answer: opts.indexOf(right) }, steps, traps: [] };
  } });

  /* =========================================================================================
     N01 to N03 Types of number, factors and multiples, powers and roots (C1.1, C1.3)
     ========================================================================================= */
  const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97];
  const LOOKS_PRIME = [9, 15, 21, 27, 33, 39, 49, 51, 57, 63, 69, 77, 81, 87, 91, 93, 1];
  const smallestFactor = (n) => { for (let k = 2; k * k <= n; k++) if (n % k === 0) return k; return n; };

  def('prime-pick', { title: 'Prime numbers', calc: false, make(r) {
    const p = r.pick(PRIMES.filter((x) => x > 10)), others = r.sample(LOOKS_PRIME, 3);
    const opts = r.shuffle([p].concat(others));
    return { p: { opts }, q: 'Which of these is a prime number?', ans: { type: 'choice', options: opts.map(fmt), answer: opts.indexOf(p) },
      steps: others.map((n) => (n === 1 ? { t: '1 is not prime: a prime has exactly two factors, and 1 has only one.' } : { t: `${n} = ${smallestFactor(n)} × ${n / smallestFactor(n)}, so it is not prime.` }))
        .concat([{ t: `${p} has only two factors, 1 and itself, so the prime is `, v: fmt(p) }]),
      traps: others.map((n) => ({ v: opts.indexOf(n), msg: n === 1 ? '1 is not a prime number: a prime has exactly two factors.' : `${n} = ${smallestFactor(n)} × ${n / smallestFactor(n)}, so it has more than two factors.` })) };
  } });

  def('sq-cube', { title: 'Squares, cubes and their roots', calc: false, make(r) {
    const kind = r.pick(['sq', 'sq', 'sqrt', 'sqrt', 'cube', 'cbrt']);
    if (kind === 'sq' || kind === 'sqrt') { const a = r.int(2, 15);
      if (kind === 'sq') return { p: { kind, a }, q: `Write down the value of ${a}².`, ans: { type: 'num', v: fmt(a * a) },
        steps: [{ t: `${a}² means ${a} × ${a} = `, v: fmt(a * a) }], traps: a === 2 ? [] : [{ v: fmt(2 * a), msg: `Squaring is not doubling: ${a}² is ${a} × ${a}, not ${a} × 2.` }] };
      return { p: { kind, a }, q: `Write down the value of √${a * a}.`, ans: { type: 'num', v: fmt(a) },
        steps: [{ t: `√${a * a} asks: which number times itself makes ${a * a}?` }, { t: `${a} × ${a} = ${a * a}, so √${a * a} = `, v: fmt(a) }],
        traps: [{ v: fmt(a * a / 2), msg: 'A square root is not half. Which number times ITSELF makes it?' }].filter((t) => t.v !== fmt(a)) };
    }
    const a = r.pick([2, 3, 4, 5, 10]);
    if (kind === 'cube') return { p: { kind, a }, q: `Write down the value of ${a}³.`, ans: { type: 'num', v: fmt(a ** 3) },
      steps: [{ t: `${a}³ means ${a} × ${a} × ${a}. ${a} × ${a} = ${a * a}, then ${a * a} × ${a} = `, v: fmt(a ** 3) }], traps: [{ v: fmt(3 * a), msg: `Cubing is not times 3: ${a}³ is ${a} × ${a} × ${a}.` }] };
    return { p: { kind, a }, q: `Write down the value of ∛${a ** 3}.`, ans: { type: 'num', v: fmt(a) },
      steps: [{ t: `∛${a ** 3} asks: which number times itself, then times itself again, makes ${a ** 3}?` }, { t: `${a} × ${a} × ${a} = ${a ** 3}, so ∛${a ** 3} = `, v: fmt(a) }],
      traps: [{ v: fmt(a ** 3 / 3), msg: 'A cube root is not dividing by 3.' }].filter((t) => Number.isInteger(a ** 3 / 3) && t.v !== fmt(a)) };
  } });

  def('num-type', { title: 'Types of number', calc: false, make(r) {
    const kind = r.pick(['square', 'cube', 'multiple', 'factor', 'irrational', 'integer']);
    let right, wrongs, q, why;
    if (kind === 'square') { const s = r.int(4, 12); right = fmt(s * s); wrongs = r.sample([s * s + 1, s * s - 1, 2 * s, s * 3, (s + 1) * s].filter((x) => !Number.isInteger(Math.sqrt(x))), 3).map(fmt); q = 'Which of these is a square number?'; why = `${s * s} = ${s} × ${s}, so the square number is `; }
    else if (kind === 'cube') { const s = r.pick([2, 3, 4, 5]); right = fmt(s ** 3); wrongs = r.sample([...new Set([s * 3, s * s, s ** 3 + 1, (s + 1) * (s + 1), 3 * s * s, s ** 3 - 2])].filter((x) => Math.round(Math.cbrt(x)) ** 3 !== x), 3).map(fmt); q = 'Which of these is a cube number?'; why = `${s ** 3} = ${s} × ${s} × ${s}, so the cube number is `; }
    else if (kind === 'multiple') { const k = r.int(6, 9), m = k * r.int(4, 11); right = fmt(m); wrongs = r.sample([m + 1, m - 2, m + k + 1, m + 4, k + 10].filter((x) => x % k !== 0), 3).map(fmt); q = `Which of these is a multiple of ${k}?`; why = `${m} = ${k} × ${m / k}, so the multiple of ${k} is `; }
    else if (kind === 'factor') { const N = r.pick([36, 48, 60, 72, 84, 90]), fs = []; for (let i = 5; i < N; i++) if (N % i === 0) fs.push(i);
      const f = r.pick(fs); right = fmt(f); const non = []; for (let i = 5; i < N; i++) if (N % i !== 0) non.push(i);
      wrongs = r.sample(non, 3).map(fmt); q = `Which of these is a factor of ${N}?`; why = `${N} ÷ ${f} = ${N / f} exactly, so the factor is `; }
    else if (kind === 'irrational') { const s = r.pick([2, 3, 5, 7, 8, 10, 11]); right = `√${s}`;
      wrongs = r.sample(['√9', '√16', '0.5', '{3/4}', '√25', '1.2', '−4', '√36'], 3); q = 'Which of these is irrational?'; why = `√${s} is not a whole number or a fraction: its decimal goes on forever without repeating. The irrational one is `; }
    else { const n = -r.int(2, 9); right = fmt(n); wrongs = r.sample(['0.5', '{1/2}', `${n}.5`.replace('-', MI), '2.3', '√2'], 3); q = 'Which of these is an integer?'; why = 'Integers are whole numbers: positive, negative or zero. The integer is '; }
    const opts = r.shuffle([right].concat(wrongs));
    return { p: { kind, right }, q, ans: { type: 'choice', options: opts, answer: opts.indexOf(right) }, steps: [{ t: why, v: right, type: 'text' }], traps: [] };
  } });

  def('reciprocal', { title: 'Reciprocals', calc: false, make(r) {
    const kind = r.pick(['int', 'frac', 'dec']);
    if (kind === 'int') { const n = r.int(2, 12);
      return { p: { kind, n }, q: `Write down the reciprocal of ${n}.`, ans: { type: 'num', v: `1/${n}`, form: 'frac' },
        steps: [{ t: `The reciprocal of a number is 1 divided by it: 1 ÷ ${n} = `, v: `1/${n}` }], traps: [{ v: fmt(-n), msg: 'The reciprocal is 1 ÷ the number, not the negative.' }] };
    }
    if (kind === 'frac') { const [a, b] = properPair(r, 3, 12);
      return { p: { kind, a, b }, q: `Write down the reciprocal of ${fm(a, b)}.`, ans: { type: 'num', v: fv(F(b, a)), form: a === 1 ? null : 'frac' },
        steps: [{ t: `The reciprocal of a fraction is the fraction turned upside down: `, v: fv(F(b, a)) }], traps: [] };
    }
    const [d, rec] = r.pick([['0.5', '2'], ['0.25', '4'], ['0.2', '5'], ['0.1', '10'], ['0.125', '8']]);
    return { p: { kind, d }, q: `Write down the reciprocal of ${d}.`, ans: { type: 'num', v: rec },
      steps: [{ t: `${d} as a fraction is ${fm(1, Number(rec))}.` }, { t: `Turn it upside down: `, v: rec }], traps: [] };
  } });

  function primeFactors(n) { const out = []; let m = n; for (let p = 2; m > 1; p++) while (m % p === 0) { out.push(p); m /= p; } return out; }
  function indexForm(fs) { const c = {}; fs.forEach((p) => { c[p] = (c[p] || 0) + 1; }); return Object.keys(c).map(Number).sort((a, b) => a - b).map((p) => (c[p] > 1 ? `${p}${sup(c[p])}` : `${p}`)).join(' × '); }

  def('prime-factors', { title: 'Products of prime factors', calc: false, make(r) {
    let N, g = 0;
    do { const fs = []; const n = r.int(3, 5); for (let i = 0; i < n; i++) fs.push(r.pick([2, 2, 2, 3, 3, 5, 7])); N = fs.reduce((a, b) => a * b, 1); } while ((N < 24 || N > 600 || new Set(primeFactors(N)).size < 2) && g++ < 100);
    const fs = primeFactors(N), steps = []; let m = N;
    for (const p of fs.slice(0, -1)) { steps.push({ t: `${m} ÷ ${p} = `, v: fmt(m / p) }); m /= p; }
    steps.push({ t: `${m} is prime, so stop. Multiply all the primes you divided by: ${N} = `, v: indexForm(fs), type: 'pf' });
    return { p: { N }, q: `Write ${N} as a product of its prime factors.`, ans: { type: 'pf', v: indexForm(fs), n: N }, steps, traps: [] };
  } });

  const factorsOf = (n) => { const f = []; for (let i = 1; i <= n; i++) if (n % i === 0) f.push(i); return f; };

  def('hcf', { title: 'Highest common factor', calc: false, make(r) {
    let k, m1, m2, g = 0;
    do { k = r.int(2, 12); m1 = r.int(2, 9); m2 = r.intEx(2, 9, [m1]); } while ((gcd(m1, m2) !== 1 || k * Math.max(m1, m2) > 96) && g++ < 100);
    const A = k * Math.min(m1, m2), B = k * Math.max(m1, m2), fa = factorsOf(A), fb = factorsOf(B);
    const common = fa.filter((x) => fb.includes(x)), smaller = common.filter((x) => x > 1 && x < k);
    const traps = [{ v: fmt(lcm(A, B)), msg: 'That is the lowest common MULTIPLE. The highest common FACTOR divides into both numbers.' }];
    if (smaller.length) traps.push({ v: fmt(smaller[smaller.length - 1]), msg: 'That is a common factor, but not the highest one.' });
    return { p: { A, B }, q: `Find the highest common factor (HCF) of ${A} and ${B}.`, ans: { type: 'num', v: fmt(k) },
      steps: [{ t: `Factors of ${A}: ${fa.join(', ')}` }, { t: `Factors of ${B}: ${fb.join(', ')}` }, { t: 'The biggest number in both lists is ', v: fmt(k) }], traps };
  } });

  def('lcm', { title: 'Lowest common multiple', calc: false, make(r) {
    let A, B, L, g = 0;
    do { A = r.int(3, 15); B = r.intEx(3, 15, [A]); L = lcm(A, B); } while ((L > 120 || L === A * B && r.chance(0.5) || L === Math.max(A, B)) && g++ < 200);
    const ma = [], mb = []; for (let i = 1; A * i <= L; i++) ma.push(A * i); for (let i = 1; B * i <= L; i++) mb.push(B * i);
    const traps = [{ v: fmt(gcd(A, B)), msg: 'That is the highest common FACTOR. A common multiple is in both times tables.' }];
    if (A * B !== L) traps.push({ v: fmt(A * B), msg: `${A * B} is a common multiple, but not the lowest. Check the times tables for a smaller one.` });
    return { p: { A, B }, q: `Find the lowest common multiple (LCM) of ${A} and ${B}.`, ans: { type: 'num', v: fmt(L) },
      steps: [{ t: `Multiples of ${A}: ${ma.join(', ')}` }, { t: `Multiples of ${B}: ${mb.join(', ')}` }, { t: 'The first number in both lists is ', v: fmt(L) }], traps: traps.filter((t) => t.v !== fmt(L)) };
  } });

  def('powers', { title: 'Powers and roots', calc: false, make(r) {
    const kind = r.pick(['pow', 'pow', 'mix']);
    if (kind === 'pow') { const [a, n] = r.pick([[2, 4], [2, 5], [2, 6], [3, 3], [3, 4], [5, 3], [10, 4], [10, 5], [4, 3], [6, 2], [2, 3]]);
      return { p: { kind, a, n }, q: `Work out ${a}${sup(n)}.`, ans: { type: 'num', v: fmt(a ** n) },
        steps: [{ t: `${a}${sup(n)} means ${['', 'one', 'two', 'three', 'four', 'five', 'six'][n]} ${a}s multiplied together: ${Array(n).fill(a).join(' × ')} = `, v: fmt(a ** n) }],
        traps: [{ v: fmt(a * n), msg: `${a}${sup(n)} is not ${a} × ${n}. The small ${n} says how many ${a}s to multiply.` }].filter((t) => t.v !== fmt(a ** n)) };
    }
    const s = r.int(2, 9), c = r.pick([2, 3, 4, 5]), plus = r.chance(0.5);
    const res = plus ? s * s + c : s * s * c;
    return { p: { kind, s, c, plus }, q: `Work out ${s}² ${plus ? '+' : '×'} ∛${c ** 3}.`, ans: { type: 'num', v: fmt(res) },
      steps: [{ t: `${s}² = `, v: fmt(s * s) }, { t: `∛${c ** 3} = `, v: fmt(c), a: ` because ${c} × ${c} × ${c} = ${c ** 3}` }, { t: `${s * s} ${plus ? '+' : '×'} ${c} = `, v: fmt(res) }], traps: [] };
  } });

  def('sqrt-est', { title: 'Estimating square roots', calc: false, make(r) {
    let N, k; do { N = r.int(5, 150); k = Math.floor(Math.sqrt(N)); } while (k * k === N);
    const pair = (a) => `${a} and ${a + 1}`;
    const half = Math.floor(N / 2);
    const cands = [pair(k), pair(k - 1), pair(k + 1), pair(half)].filter((v, i, arr) => arr.indexOf(v) === i);
    while (cands.length < 4) cands.push(pair(k + cands.length));
    const opts = r.shuffle(cands);
    return { p: { N }, q: `√${N} lies between which two whole numbers?`, ans: { type: 'choice', options: opts, answer: opts.indexOf(pair(k)) },
      steps: [{ t: `Find the square numbers either side of ${N}: ${k}² = ${k * k} and ${k + 1}² = ${(k + 1) ** 2}.` }, { t: `${k * k} < ${N} < ${(k + 1) ** 2}, so √${N} is between `, v: pair(k), type: 'text' }],
      traps: half >= 2 && pair(half) !== pair(k) ? [{ v: opts.indexOf(pair(half)), msg: `A square root is not half: ${half} × ${half} is ${half * half}, much more than ${N}.` }] : [] };
  } });

  /* =========================================================================================
     N04, N05 Fractions, decimals, percentages and ordering (C1.4, C1.5)
     ========================================================================================= */
  const NICE = [[1, 8], [1, 5], [1, 4], [3, 10], [3, 8], [2, 5], [9, 20], [1, 2], [11, 20], [3, 5], [5, 8], [13, 20], [7, 10], [3, 4], [4, 5], [7, 8], [9, 10], [1, 20], [3, 20], [7, 20]]
    .sort((x, y) => x[0] / x[1] - y[0] / y[1]); // smallest to largest, so neighbours are close in size

  def('fdp-order', { title: 'Ordering fractions, decimals and percentages', calc: false, make(r) {
    let picks, g = 0;
    do { const c = r.int(2, NICE.length - 3); picks = r.sample(NICE.slice(Math.max(0, c - 4), c + 4), 4); } while (new Set(picks.map((f) => f[0] / f[1])).size < 4 && g++ < 100);
    const shows = r.shuffle(['frac', 'pct', 'dec', 'dec']);
    const largest = r.chance(0.6);
    const txt = (f, how) => (how === 'frac' ? fm(f[0], f[1]) : how === 'pct' ? `${fmt(100 * f[0] / f[1])}%` : fmt(f[0] / f[1]));
    const opts = picks.map((f, i) => txt(f, shows[i]));
    const vals = picks.map((f) => f[0] / f[1]), target = largest ? Math.max(...vals) : Math.min(...vals);
    return { p: { picks, shows, largest }, q: `Which of these is the ${largest ? 'largest' : 'smallest'}?`, ans: { type: 'choice', options: opts, answer: vals.indexOf(target) },
      steps: [{ t: `Write them all as decimals: ${picks.map((f, i) => (shows[i] === 'dec' ? opts[i] : `${opts[i]} = ${fmt(f[0] / f[1])}`)).join(', ')}.` }, { t: `The ${largest ? 'largest' : 'smallest'} is `, v: opts[vals.indexOf(target)], type: 'text' }], traps: [] };
  } });

  def('ineq-symbol', { title: 'Inequality symbols', calc: false, make(r) {
    const kind = r.pick(['neg', 'dec', 'fd']);
    let A, B, a, b;
    if (kind === 'neg') { a = -r.int(1, 12); b = r.chance(0.5) ? -r.intEx(1, 12, [-a]) : r.int(-3, 9); A = fmt(a); B = fmt(b); }
    else if (kind === 'dec') { const h = r.int(11, 99); let t = r.int(2, 9); if (h === t * 10) t = t === 9 ? 8 : t + 1; a = h / 100; b = t / 10; A = fmt(a); B = fmt(b); }
    else { const f = r.pick(NICE), eq = r.chance(0.3); a = f[0] / f[1]; b = eq ? a : r.pick(NICE.filter((g) => g[0] / g[1] !== a)).reduce((x, y) => x / y); A = fm(f[0], f[1]); B = eq ? fmt(a) : fmt(b); }
    const sym = a < b ? '<' : a > b ? '>' : '=';
    const opts = ['<', '>', '='];
    return { p: { kind, a, b }, q: `Which symbol goes in the box? ${A} □ ${B}`, ans: { type: 'choice', options: opts, answer: opts.indexOf(sym) },
      steps: [{ t: '< means "is less than" and > means "is greater than". The open end faces the bigger number.' }, { t: `${A} is ${sym === '<' ? 'less than' : sym === '>' ? 'greater than' : 'equal to'} ${B}, so the symbol is `, v: sym, type: 'text' }],
      traps: kind === 'neg' && a < 0 && b < 0 ? [{ v: opts.indexOf(a < b ? '>' : '<'), msg: `With negative numbers, the further from zero, the SMALLER the number: ${fmt(Math.min(a, b))} is below ${fmt(Math.max(a, b))} on the number line.` }] : [] };
  } });

  /* =========================================================================================
     N07 Direct proportion, N08 One quantity as a percentage of another (C1.11, C1.13)
     ========================================================================================= */
  const uniq = (ans, traps) => { const seen = new Set([ans]); return traps.filter((t) => !seen.has(t.v) && seen.add(t.v)); };

  def('proportion', { title: 'Direct proportion', calc: false, make(r) {
    const kind = r.pick(['pass', 'rope', 'muffin', 'pancake']);
    const pickNM = (Ns, Mmax) => { let n, m, g = 0; do { n = r.pick(Ns); m = r.intEx(2, Mmax, [n]); } while ((m % n === 0 || n % m === 0) && g++ < 5); return [n, m]; };
    let N, M, u, q, one, many, unit = '';
    if (kind === 'pass') {
      [N, M] = pickNM([2, 3, 4, 5, 6], 12); u = r.int(12, 32) * 5;
      q = `A group buys ${N} day passes at a ski field for $${N * u}. How much would ${M} day passes cost?`; one = 'One day pass costs'; many = `${M} day passes cost`;
    } else if (kind === 'rope') {
      [N, M] = pickNM([3, 4, 5, 6, 8, 10, 12], 20); u = r.int(3, 9);
      q = `Climbing rope is sold by the metre, and ${N} metres cost $${N * u}. How much do ${M} metres cost?`; one = 'One metre costs'; many = `${M} metres cost`;
    } else {
      const muf = kind === 'muffin', item = muf ? 'muffins' : 'pancakes';
      const ing = muf ? r.pick([['butter', [10, 12, 15]], ['sugar', [10, 12, 15, 20]], ['flour', [20, 25, 30]]]) : ['milk', [20, 25, 30, 40, 50]];
      [N, M] = pickNM(muf ? [4, 6, 8, 10, 12] : [4, 5, 6, 8, 10, 12], 24); u = r.pick(ing[1]); unit = muf ? 'g' : 'ml';
      q = `A recipe for ${N} ${item} uses ${N * u} ${unit} of ${ing[0]}. How many ${muf ? 'grams' : 'millilitres'} of ${ing[0]} are needed for ${M} ${item}?`;
      one = `For one ${item.slice(0, -1)} you need`; many = `For ${M} ${item} you need`;
    }
    const money = !unit, $ = money ? '$' : '', U = unit ? ` ${unit}` : '', X = N * u, res = M * u;
    const traps = [{ v: fmt(u), msg: `That is the amount for one. Now multiply by ${M}.` }, { v: fmt(X * M), msg: `Divide by ${N} first, to find the amount for one.` }];
    if (X + M - N > 0) traps.push({ v: fmt(X + M - N), msg: 'Proportion works by multiplying, not by adding or taking away the difference. Find the amount for one first.' });
    return { p: { kind, N, M, u }, q, ans: money ? { type: 'num', v: fmt(res), money: true } : { type: 'num', v: fmt(res), unit },
      steps: [{ t: `${one} ${$}${X} ÷ ${N} = ${$}`, v: fmt(u), a: U }, { t: `${many} ${M} × ${$}${u} = ${$}`, v: fmt(res), a: U }], traps: uniq(fmt(res), traps) };
  } });

  def('pct-as', { title: 'One quantity as a percentage of another', calc: true, make(r) {
    const kind = r.pick(['test', 'units', 'units', 'snow', 'trip']);
    const exact = (part, whole) => (1000 * part) % whole === 0; // the percentage has at most 1 decimal place
    const pickPart = (whole, lo, hi, step = 1) => { const c = []; for (let k = Math.ceil(lo * whole / step) * step; k <= hi * whole; k += step) if (exact(k, whole)) c.push(k); return r.pick(c); };
    let part, whole, q;
    const steps = [], traps = [];
    if (kind === 'test') {
      whole = r.pick([20, 25, 40, 50, 60, 75, 80, 120, 150, 160, 200]); part = pickPart(whole, 0.3, 0.97);
      q = `${r.pick(NAMES)} scored ${part} out of ${whole} in a test. What percentage is that?`;
    } else if (kind === 'units') {
      const [u1, u2, f, step] = r.pick([['cm', 'm', 100, 1], ['g', 'kg', 1000, 10], ['m', 'km', 1000, 10], ['minutes', 'hours', 60, 1]]);
      const b = r.int(1, u2 === 'hours' ? 4 : 5), big = u2 === 'hours' && b === 1 ? 'hour' : u2;
      whole = b * f; part = pickPart(whole, 0.05, 0.95, step);
      q = `Write ${part} ${u1} as a percentage of ${b} ${big}.`;
      steps.push({ t: `Same units first. ${b} ${big} is ${b} × ${f} = `, v: fmt(whole), a: ` ${u1}` });
      if ((100 * part) % b === 0) traps.push({ v: fmt(100 * part / b), msg: `Change both to the same units first: ${b} ${big} is ${whole} ${u1}.` });
    } else if (kind === 'snow') {
      whole = r.int(16, 50) * 5; part = pickPart(whole, 1.05, 1.8);
      q = `Last season a ski field had ${whole} cm of snow. This season it had ${part} cm. Write this season's snowfall as a percentage of last season's.`;
      traps.push({ v: fmt(100 * part / whole - 100), msg: 'That is the increase. This season as a percentage of last season is more than 100%.' });
    } else {
      whole = r.pick([20, 25, 30, 40, 48, 50, 60, 75, 80]); part = pickPart(whole, 0.1, 0.9);
      q = `There are ${whole} students on a school ski trip and ${part} of them are snowboarders. What percentage of the students are snowboarders?`;
    }
    const d = part / whole, P = 100 * part / whole;
    steps.push({ t: `${part} ÷ ${whole} = `, v: fmt(d) }, { t: `${fmt(d)} × 100 = `, v: fmt(P), a: '%' });
    traps.push({ v: fmt(d), msg: 'That is the decimal. Multiply by 100 to turn it into a percentage.' });
    if ((1000 * whole) % part === 0) traps.push({ v: fmt(100 * whole / part), msg: 'Upside down. Divide the part by the whole, then multiply by 100.' });
    return { p: { kind, part, whole }, q, ans: { type: 'num', v: fmt(P), unit: '%' }, steps, traps: uniq(fmt(P), traps) };
  } });

  /* N09 Percentage increase and decrease with a calculator (C1.13.3) */
  const cash = (x) => { const c = Math.round(x * 100); return c % 100 === 0 ? fmt(c / 100) : decStr(c, -2).replace(/\.(\d)$/, '.$10'); }; // money: whole dollars, or always two decimal places

  def('pct-mult', { title: 'Percentage change with a multiplier', calc: true, make(r) {
    const up = r.chance(0.5), P = r.pick(up ? [3, 4, 5, 6, 8, 12, 15, 17, 24, 35] : [3, 4, 5, 6, 8, 12, 15, 18, 26, 35]);
    const kind = r.pick(['price', 'price', 'people', 'snow']), K = 100 + (up ? P : -P), m = K / 100;
    let N, q, money = false, unit = '';
    if (kind === 'price') {
      const [item, lo, hi] = r.pick([['ski jacket', 120, 480], ['helmet', 60, 300], ['pair of goggles', 40, 240], ['season pass', 400, 900], ['pair of skis', 250, 800], ['backpack', 40, 300]]); // each at a believable price
      N = r.int(lo, hi); money = true;
      q = up ? `A ${item} cost $${N} last year. This year the price has gone up by ${P}%. Find this year's price.` : `A ${item} costs $${N}. In a sale it is ${P}% off. Find the sale price.`;
    } else if (kind === 'people') {
      const step = 100 / gcd(K, 100); N = step * r.int(Math.ceil(800 / step), Math.floor(9000 / step));
      q = `A ski field had ${N} visitors in July last year. This July the number went ${up ? 'up' : 'down'} by ${P}%. How many visitors were there this July?`;
    } else {
      N = r.int(8, 30) * 10; unit = 'cm';
      q = up ? `The snow at the top of a ski field was ${N} cm deep. After a storm it was ${P}% deeper. How deep was the snow after the storm?`
        : `The snow at the top of a ski field was ${N} cm deep. After a warm week it was ${P}% less. How deep was the snow then?`;
    }
    const val = (k) => (money ? cash(N * k / 100) : fmt(N * k / 100)), $ = money ? '$' : '', U = unit ? ` ${unit}` : '';
    const res = val(K);
    const traps = [{ v: val(P), msg: `That is the ${up ? 'increase' : 'decrease'} on its own. Multiplying by ${fmt(m)} gives the new amount in one step.` },
      { v: val(100 + (up ? -P : P)), msg: up ? 'An increase makes the amount bigger, so the multiplier is more than 1.' : 'A decrease makes the amount smaller, so the multiplier is less than 1.' }];
    if (P < 10) traps.push({ v: val(100 + (up ? 10 * P : -10 * P)), msg: `${P}% is ${fmt(P / 100)} as a decimal, so the multiplier is ${fmt(m)}, not ${fmt(1 + (up ? P : -P) / 10)}.` });
    return { p: { kind, up, P, N }, q, ans: money ? { type: 'num', v: res, money: true } : unit ? { type: 'num', v: res, unit } : { type: 'num', v: res },
      steps: [{ t: up ? `An increase of ${P}% makes it ${K}% of the original, so the multiplier is ${K} ÷ 100 = ` : `A decrease of ${P}% leaves ${K}% of the original, so the multiplier is ${K} ÷ 100 = `, v: fmt(m) },
        { t: `${$}${N} × ${fmt(m)} = ${$}`, v: res, a: U }], traps: uniq(res, traps) };
  } });

  def('pct-diff', { title: 'Finding a percentage increase or decrease', calc: true, make(r) {
    const up = r.chance(0.5), kind = r.pick(['price', 'members', 'time']);
    const P = r.pick(kind === 'time' ? [4, 5, 6, 8, 10, 12, 15, 16, 20] : up ? [4, 5, 6, 8, 10, 12, 15, 16, 20, 25, 30, 35, 40, 60] : [4, 5, 6, 8, 10, 12, 15, 16, 20, 25, 30, 35, 40, 45]);
    const K = 100 + (up ? P : -P), mult = 100 / gcd(P, 100); // the original a multiple of this makes the change, and so the new amount, whole
    const range = kind === 'price' ? (up ? [300, 900] : [200, 800]) : kind === 'members' ? [60, 900] : [20, 240]; // price: a season pass going up, a pair of skis going down
    const lo = Math.max(1, Math.ceil(range[0] / mult)), hi = Math.max(lo, Math.floor(range[1] / mult));
    const N = mult * r.int(lo, hi), diff = N * P / 100, M = up ? N + diff : N - diff;
    let q, $ = '', U = '';
    if (kind === 'price') {
      $ = '$';
      q = up ? `The price of a season pass went up from $${N} to $${M}. Find the percentage increase.` : `A pair of skis cost $${N}. In a sale they cost $${M}. Find the percentage decrease.`;
    } else if (kind === 'members') {
      q = `A ski club had ${N} members last year and ${M} members this year. Find the percentage ${up ? 'increase' : 'decrease'}.`;
    } else {
      U = ' seconds';
      q = up ? `A gondola ride took ${N} seconds on a calm day and ${M} seconds on a windy day, when it ran more slowly. Find the percentage increase.`
        : `A ski racer's training run took ${N} seconds in June and ${M} seconds in August. Find the percentage decrease in her time.`;
    }
    const traps = [];
    if (diff !== P) traps.push({ v: fmt(diff), msg: `That is the actual ${up ? 'increase' : 'decrease'}. Now write it as a percentage of the original amount.` });
    if ((diff * 10000) % M === 0) traps.push({ v: fmt(100 * diff / M), msg: `Divide by the ORIGINAL amount (${$}${N}), not the new one.` });
    traps.push({ v: fmt(K), msg: up ? 'That is the new amount as a percentage of the original. Take away 100% to find the increase.' : 'That is the percentage that is left. Take it away from 100% to find the decrease.' });
    return { p: { kind, up, P, N }, q, ans: { type: 'num', v: fmt(P), unit: '%' },
      steps: [{ t: `The ${up ? 'increase' : 'decrease'} is ${$}${up ? M : N} ${MI} ${$}${up ? N : M} = ${$}`, v: fmt(diff), a: U },
        { t: `As a fraction of the original amount, that is ${fmt(diff)} ÷ ${N} = `, v: fmt(diff / N) }, { t: `${fmt(diff / N)} × 100 = `, v: fmt(P), a: '%' }],
      traps: uniq(fmt(P), traps) };
  } });

  /* =========================================================================================
     A03 Expanding brackets, A04 Factorising with a common factor (C2.2)
     ========================================================================================= */
  const PAIR = { x: 'y', a: 'b', p: 'q', y: 'x', n: 'm' };
  // the letters of a product in the usual order, with powers: x × x is x², b × a is ab
  const mono = (vs) => { const c = {}; vs.forEach((v) => { c[v] = (c[v] || 0) + 1; }); return Object.keys(c).sort().map((v) => v + (c[v] > 1 ? sup(c[v]) : '')).join(''); };
  const stp = (t, v, type, extra) => Object.assign(type ? { t, v, type } : { t, v }, extra || {});

  def('alg-expand-x', { title: 'Expanding with a letter outside', calc: false, make(r) {
    const v = r.pick(['x', 'a', 'y', 'p']), form = r.pick(['sq', 'sq', 'two', 'rev']);
    const k = r.pick([1, 2, 2, 3, 3, 4, 5]), b = r.int(1, 5), c = r.int(1, 9), s = r.pick([1, -1]);
    const out = term(k, v, true), u = form === 'two' ? PAIR[v] : v, traps = [];
    let inner, steps, res;
    if (form === 'rev') { // k v (c − b v)
      inner = `${c} ${MI} ${term(b, v, true)}`;
      const t1 = expr([[k * c, v]]), t2 = expr([[-k * b, mono([v, v])]]);
      res = expr([[k * c, v], [-k * b, mono([v, v])]]);
      steps = [stp(`Multiply ${out} by each term inside the bracket. ${out} × ${c} = `, t1, 'expr'), stp(`${out} × (${MI}${term(b, v, true)}) = `, t2, 'expr'), stp('So the answer is ', res, 'expr', { form: 'expsimp' })];
      traps.push({ v: expr([[k * c, v], [-b, v]]), msg: `${out} multiplies BOTH terms inside the bracket, so ${out} × (${MI}${term(b, v, true)}) = ${t2}.` });
      if (c !== b) traps.push({ v: expr([[k * c - k * b, v]]), msg: `${v} × ${v} is ${v}², not ${v}: the letters multiply as well as the numbers.` });
    } else { // k v (b u ± c)
      inner = `${term(b, u, true)}${term(s * c, '')}`;
      const t1 = expr([[k * b, mono([v, u])]]), t2 = expr([[s * k * c, v]]);
      res = expr([[k * b, mono([v, u])], [s * k * c, v]]);
      steps = [stp(`Multiply ${out} by each term inside the bracket. ${out} × ${term(b, u, true)} = `, t1, 'expr'), stp(`${out} × ${br(s * c)} = `, t2, 'expr'), stp('So the answer is ', res, 'expr', { form: 'expsimp' })];
      traps.push({ v: expr([[k * b, mono([v, u])], [s * c, '']]), msg: `${out} multiplies BOTH terms inside the bracket, so ${out} × ${br(s * c)} = ${t2}.` });
      if (form === 'sq' && b + s * c !== 0) traps.push({ v: expr([[k * b + s * k * c, v]]), msg: `${v} × ${v} is ${v}², not ${v}: the letters multiply as well as the numbers.` });
    }
    return { p: { k, b, c, s, form, v }, q: `Expand ${out}(${inner}).`, ans: { type: 'expr', v: res, form: 'expsimp' }, steps, traps };
  } });

  def('alg-expand-simp', { title: 'Expanding and simplifying', calc: false, make(r) {
    const v = r.pick(['x', 'a', 'y', 'n']);
    let a, b, c, d, e, f, sg, X, C, g = 0;
    do {
      a = r.int(2, 6); b = r.int(1, 4); c = r.intEx(-7, 9, [0]); d = r.int(2, 6); e = r.int(1, 4); f = r.intEx(-7, 9, [0]); sg = r.pick([1, -1, -1]);
      X = a * b + sg * d * e; C = a * c + sg * d * f;
    } while ((X === 0 || C === 0) && g++ < 100);
    const br1 = expr([[b, v], [c, '']]), br2 = expr([[e, v], [f, '']]), res = expr([[X, v], [C, '']]);
    const steps = [stp(`Expand the first bracket: ${a}(${br1}) = `, expr([[a * b, v], [a * c, '']]), 'expr', { form: 'expanded' }),
      stp(sg > 0 ? `Expand the second bracket: ${d}(${br2}) = ` : `Expand the second bracket, keeping the minus sign in front of it: ${MI}${d}(${br2}) = `, expr([[sg * d * e, v], [sg * d * f, '']]), 'expr', { form: 'expanded' }),
      stp(`Collect the ${v} terms: ${expr([[a * b, v]])}${term(sg * d * e, v)} = `, expr([[X, v]]), 'expr', { form: 'simplified' }),
      stp(`Collect the numbers. ${fmt(a * c)}${term(sg * d * f, '')} = `, fmt(C)), stp('So the answer is ', res, 'expr', { form: 'expsimp' })];
    const traps = [];
    if (sg < 0) traps.push({ v: expr([[X, v], [a * c + d * f, '']]), msg: `The ${MI}${d} multiplies both terms in its bracket, so ${MI}${d} × ${br(f)} = ${fmt(-d * f)}.` });
    traps.push({ v: expr([[X, v], [c + sg * f, '']]), msg: 'Each number outside a bracket multiplies BOTH terms inside it.' });
    return { p: { a, b, c, d, e, f, sg, v }, q: `Expand and simplify ${a}(${br1}) ${sg > 0 ? '+' : MI} ${d}(${br2}).`, ans: { type: 'expr', v: res, form: 'expsimp' }, steps,
      traps: traps.filter((t) => t.v !== res) };
  } });

  def('alg-factor', { title: 'Factorising', calc: false, make(r) {
    const v = r.pick(['x', 'a', 'y', 'p']), form = r.pick(['num', 'num', 'num-rev', 'x', 'hx', 'hx', 'xy']);
    let a, b, g = 0;
    do { a = r.int(1, 7); b = r.int(1, 9); } while ((gcd(a, b) !== 1 || (form === 'num-rev' && a === b)) && g++ < 100);
    const s = r.pick([1, -1]), numOnly = form === 'num' || form === 'num-rev';
    const h = form === 'x' ? 1 : r.int(2, numOnly ? 9 : 6), hT = term(h, numOnly ? '' : v, true); // the common factor: 3, x or 3x
    let T1, T2, Q1, Q2;
    if (form === 'num') { T1 = [h * a, v]; T2 = [s * h * b, '']; Q1 = [a, v]; Q2 = [s * b, '']; }
    else if (form === 'num-rev') { T1 = [h * b, '']; T2 = [-h * a, v]; Q1 = [b, '']; Q2 = [-a, v]; }
    else if (form === 'xy') { const w = PAIR[v]; T1 = [h * a, mono([v, w])]; T2 = [s * h * b, v]; Q1 = [a, w]; Q2 = [s * b, '']; }
    else { T1 = [h * a, mono([v, v])]; T2 = [s * h * b, v]; Q1 = [a, v]; Q2 = [s * b, '']; }
    const qtxt = expr([T1, T2]), res = `${hT}(${expr([Q1, Q2])})`;
    const A = (T) => expr([[Math.abs(T[0]), T[1]]]), ty = (T) => (T[1] ? 'expr' : null);
    const steps = [stp(`The highest common factor of ${A(T1)} and ${A(T2)} is `, hT, numOnly ? null : 'expr'),
      stp(`${A(T1)} ÷ ${hT} = `, A(Q1), ty(Q1)), stp(`${A(T2)} ÷ ${hT} = `, A(Q2), ty(Q2)),
      stp(`Put the common factor outside a bracket: ${qtxt} = `, res, 'expr', { form: 'factorised' })];
    const traps = [];
    if (form === 'num') traps.push({ v: `${hT}(${expr([[a, v], [s * h * b, '']])})`, msg: `Divide BOTH terms by ${hT}. The second term gives ${h * b} ÷ ${h} = ${b}.` });
    if (form === 'num' && s < 0) traps.push({ v: `${hT}(${expr([[a, v], [b, '']])})`, msg: `Keep the sign: the second term is ${MI}${h * b}, so it becomes ${MI}${b} inside the bracket.` });
    return { p: { form, a, b, h, s, v }, q: `Factorise completely ${qtxt}.`, ans: { type: 'expr', v: res, form: 'factorised' }, steps, traps };
  } });

  /* =========================================================================================
     G01 to G04 Angles (C4.1, C4.6)
     ========================================================================================= */
  def('angle-type', { title: 'Types of angle', calc: false, make(r) {
    const kind = r.pick(['acute', 'obtuse', 'reflex', 'acute', 'obtuse', 'reflex', 'right angle']);
    const a = kind === 'acute' ? r.int(5, 89) : kind === 'obtuse' ? r.int(91, 179) : kind === 'reflex' ? r.int(181, 355) : 90;
    const opts = ['acute', 'right angle', 'obtuse', 'reflex'], traps = [];
    if (kind === 'reflex') traps.push({ v: opts.indexOf('obtuse'), msg: `Obtuse angles are between 90° and 180°. ${a}° is more than 180°, so it is reflex.` });
    if (kind === 'obtuse') traps.push({ v: opts.indexOf('reflex'), msg: `Reflex angles are more than 180°. ${a}° is between 90° and 180°, so it is obtuse.` });
    if (kind === 'acute') traps.push({ v: opts.indexOf('obtuse'), msg: `Obtuse angles are more than 90°. ${a}° is less than 90°, so it is acute.` });
    return { p: { a }, q: `An angle measures ${a}°. What type of angle is it?`, ans: { type: 'choice', options: opts, answer: opts.indexOf(kind) },
      steps: [{ t: 'Acute means less than 90°, a right angle is exactly 90°, obtuse is between 90° and 180°, and reflex is more than 180°.' }, { t: `${a}° is `, v: kind, type: 'text' }], traps };
  } });

  def('angle-line', { title: 'Angles on a line and at a point', calc: false, make(r) {
    const kind = r.pick(['line2', 'line2', 'abc', 'line3', 'point', 'point', 'cross']), traps = [];
    let q, res, steps;
    if (kind === 'line2' || kind === 'abc') {
      const a = r.intEx(21, 159, [90]); res = 180 - a;
      q = kind === 'line2' ? `Two angles sit side by side on a straight line. One of them is ${a}°. Find the other angle.`
        : `ABC is a straight line and BD is a line from B. Angle ABD = ${a}°. Find angle DBC.`;
      steps = [{ t: `Angles on a straight line add up to 180°, so the angle is 180 ${MI} ${a} = `, v: fmt(res), a: '°' }];
      traps.push({ v: fmt(360 - a), msg: 'Angles on a straight line add up to 180°. 360° is for angles all the way round a point.' });
    } else if (kind === 'line3') {
      const a = r.int(25, 80), b = r.intEx(25, 80, [a]); res = 180 - a - b;
      q = `Three angles sit side by side on a straight line. Two of them are ${a}° and ${b}°. Find the third angle.`;
      steps = [{ t: `${a} + ${b} = `, v: fmt(a + b), a: '°' }, { t: `Angles on a straight line add up to 180°, so the third angle is 180 ${MI} ${a + b} = `, v: fmt(res), a: '°' }];
      traps.push({ v: fmt(360 - a - b), msg: 'Angles on a straight line add up to 180°, not 360°.' });
    } else if (kind === 'point') {
      let a, b, g = 0; do { a = r.int(60, 170); b = r.int(50, 160); } while ((360 - a - b < 35 || 360 - a - b > 200 || a === b) && g++ < 100);
      res = 360 - a - b;
      q = `Three angles meet at a point. Two of them are ${a}° and ${b}°. Find the third angle.`;
      steps = [{ t: `${a} + ${b} = `, v: fmt(a + b), a: '°' }, { t: `Angles at a point add up to 360°, so the third angle is 360 ${MI} ${a + b} = `, v: fmt(res), a: '°' }];
      if (a + b < 180) traps.push({ v: fmt(180 - a - b), msg: 'Angles at a point go all the way round, so they add up to 360°, not 180°.' });
    } else { // two straight lines crossing
      const a = r.intEx(25, 155, [90]), opp = r.chance(0.35); res = opp ? a : 180 - a;
      q = `Two straight lines cross. One of the four angles they make is ${a}°. Find the size of ${opp ? 'the angle vertically opposite it' : 'each angle next to it'}.`;
      steps = opp ? [{ t: 'Vertically opposite angles are equal, so the angle is ', v: fmt(a), a: '°' }]
        : [{ t: `An angle next to it sits on a straight line with it, so the angle is 180 ${MI} ${a} = `, v: fmt(res), a: '°' }];
      traps.push(opp ? { v: fmt(180 - a), msg: 'That is the angle next to it. The vertically opposite angle is across the crossing, and it is equal.' }
        : { v: fmt(a), msg: 'That is the vertically opposite angle. The angle next to it makes a straight line with it, so the two add up to 180°.' });
    }
    return { p: { kind }, q, ans: { type: 'num', v: fmt(res), unit: '°' }, steps, traps: uniq(fmt(res), traps) };
  } });

  def('angle-tri', { title: 'Angles in triangles and quadrilaterals', calc: false, make(r) {
    const kind = r.pick(['tri', 'pqr', 'right', 'iso-top', 'iso-base', 'quad', 'quad']), traps = [];
    let q, res, steps;
    if (kind === 'tri' || kind === 'pqr') {
      let a, b, g = 0; do { a = r.int(25, 100); b = r.int(25, 100); } while ((a + b > 155 || a === b) && g++ < 100);
      res = 180 - a - b;
      q = kind === 'tri' ? `Two angles in a triangle are ${a}° and ${b}°. Find the third angle.` : `In triangle PQR, angle PQR = ${a}° and angle QRP = ${b}°. Find angle QPR.`;
      steps = [{ t: `${a} + ${b} = `, v: fmt(a + b), a: '°' }, { t: `Angles in a triangle add up to 180°, so the third angle is 180 ${MI} ${a + b} = `, v: fmt(res), a: '°' }];
      traps.push({ v: fmt(360 - a - b), msg: 'Angles in a triangle add up to 180°. 360° is for a quadrilateral.' });
    } else if (kind === 'right') {
      const a = r.intEx(15, 75, [45]); res = 90 - a;
      q = `A right-angled triangle has an angle of ${a}° as well as its right angle. Find the third angle.`;
      steps = [{ t: `90 + ${a} = `, v: fmt(90 + a), a: '°' }, { t: `Angles in a triangle add up to 180°, so the third angle is 180 ${MI} ${90 + a} = `, v: fmt(res), a: '°' }];
      traps.push({ v: fmt(180 - a), msg: `Count the right angle too: the three angles are 90°, ${a}° and the one you want.` });
    } else if (kind === 'iso-top') {
      const t = 2 * r.intEx(10, 80, [30]); res = (180 - t) / 2;
      q = `An isosceles triangle has two equal angles. Its third angle is ${t}°. Find the size of one of the equal angles.`;
      steps = [{ t: `The two equal angles add up to 180 ${MI} ${t} = `, v: fmt(180 - t), a: '°' }, { t: `Each one is ${180 - t} ÷ 2 = `, v: fmt(res), a: '°' }];
      traps.push({ v: fmt(180 - t), msg: 'That is the two equal angles together. Halve it.' }, { v: fmt(t), msg: 'The angle you were given is the odd one out. The other two are equal to each other, not to it.' });
    } else if (kind === 'iso-base') {
      const e = r.intEx(20, 85, [60]); res = 180 - 2 * e;
      q = `In an isosceles triangle, the two equal angles are each ${e}°. Find the third angle.`;
      steps = [{ t: `${e} × 2 = `, v: fmt(2 * e), a: '°' }, { t: `Angles in a triangle add up to 180°, so the third angle is 180 ${MI} ${2 * e} = `, v: fmt(res), a: '°' }];
      traps.push({ v: fmt(180 - e), msg: `There are two angles of ${e}°, so take away ${e}° twice.` });
    } else {
      let a, b, c, g = 0; do { a = r.int(50, 140); b = r.int(50, 140); c = r.int(50, 140); } while ((360 - a - b - c < 40 || 360 - a - b - c > 170 || new Set([a, b, c]).size < 3) && g++ < 200);
      res = 360 - a - b - c;
      q = `Three angles of a quadrilateral are ${a}°, ${b}° and ${c}°. Find the fourth angle.`;
      steps = [{ t: `${a} + ${b} + ${c} = `, v: fmt(a + b + c), a: '°' }, { t: `Angles in a quadrilateral add up to 360°, so the fourth angle is 360 ${MI} ${a + b + c} = `, v: fmt(res), a: '°' }];
      traps.push({ v: fmt(360 - a - b), msg: 'Take away all three angles you know.' });
    }
    return { p: { kind }, q, ans: { type: 'num', v: fmt(res), unit: '°' }, steps, traps: uniq(fmt(res), traps) };
  } });

  // the angle facts for parallel lines: how two angles are related, and the reason in words
  const REL = {
    alt: { says: 'are alternate angles', eq: true, why: 'Alternate angles are equal' },
    corr: { says: 'are corresponding angles', eq: true, why: 'Corresponding angles are equal' },
    co: { says: 'are co-interior angles', eq: false, why: 'Co-interior angles add up to 180°' },
    vo: { says: 'are vertically opposite angles', eq: true, why: 'Vertically opposite angles are equal' },
    line: { says: 'sit side by side on a straight line', eq: false, why: 'Angles on a straight line add up to 180°' },
  };
  def('angle-parallel', { title: 'Angles and parallel lines', calc: false, make(r) {
    const two = r.chance(0.6), a = r.intEx(35, 145, [90]), traps = [];
    const start = 'Two parallel lines are crossed by a third straight line.';
    const link = (rel, known, name) => (REL[rel].eq ? { t: `${REL[rel].why}, so ${name} = `, v: fmt(known) } : { t: `${REL[rel].why}, so ${name} = 180 ${MI} ${known} = `, v: fmt(180 - known) });
    const go = (rel, x) => (REL[rel].eq ? x : 180 - x);
    let q, res, steps;
    if (!two) {
      const rel = r.pick(['alt', 'corr', 'co', 'co']);
      res = go(rel, a);
      q = `${start} Angles p and q ${REL[rel].says}. Angle p = ${a}°. Find angle q.`;
      steps = [Object.assign(link(rel, a, 'q'), { a: '°' })];
      traps.push({ v: fmt(180 - res), msg: REL[rel].eq ? `${REL[rel].why}, so q is the same as p.` : 'Co-interior angles are not equal: they add up to 180°.' });
    } else {
      const PAR = ['alt', 'corr', 'co']; // at least one step uses the parallel lines
      let r1, r2, g = 0;
      do { r1 = r.pick(['alt', 'corr', 'co', 'vo']); r2 = r.pick(['alt', 'corr', 'co', 'vo', 'line', 'line']); }
      while (((!PAR.includes(r1) && !PAR.includes(r2)) || r1 === r2) && g++ < 100);
      const x = go(r1, a); res = go(r2, x);
      const s2 = r2 === 'line' ? `Angles x and y ${REL.line.says}.` : `Angles x and y ${REL[r2].says}.`;
      q = `${start} Angle x and an angle of ${a}° ${REL[r1].says}. ${s2} Find angle y.`;
      steps = [Object.assign(link(r1, a, 'x'), { a: '°' }), Object.assign(link(r2, x, 'y'), { a: '°' })];
      if (!REL[r2].eq) traps.push({ v: fmt(x), msg: `That is angle x. ${REL[r2].why}, so y = 180° ${MI} x.` });
      else traps.push({ v: fmt(180 - x), msg: `${REL[r2].why}, so y is the same size as x.` });
      if (!REL[r1].eq) traps.push({ v: fmt(go(r2, a)), msg: `Find x first. ${REL[r1].why}, so x is not ${a}°.` });
    }
    return { p: { two, a }, q, ans: { type: 'num', v: fmt(res), unit: '°' }, steps, traps: uniq(fmt(res), traps) };
  } });

  const POLY = { 5: ['a', 'pentagon'], 6: ['a', 'hexagon'], 8: ['an', 'octagon'], 10: ['a', 'decagon'] };
  const regName = (n) => (POLY[n] ? `regular ${POLY[n][1]}` : `regular polygon with ${n} sides`);
  def('angle-polygon', { title: 'Angles in polygons', calc: false, make(r) {
    const kind = r.pick(['ext', 'int', 'int', 'sum', 'sides-ext', 'sides-int']), traps = [];
    const n = kind === 'sum' ? r.int(5, 12) : r.pick(kind === 'sides-int' ? [5, 6, 8, 9, 10, 12, 15, 18, 20] : [5, 6, 8, 9, 10, 12, 15, 18, 20, 24, 30, 36]);
    const e = 360 / n, i = 180 - e;
    let q, res, steps, unit = '°';
    if (kind === 'ext') {
      res = e; q = `Find the size of each exterior angle of a ${regName(n)}.`;
      steps = [{ t: `The exterior angles of a polygon add up to 360°, and a regular polygon has ${n} equal ones, so each is 360 ÷ ${n} = `, v: fmt(e), a: '°' }];
      traps.push({ v: fmt(i), msg: 'That is the interior angle. Each exterior angle is 360° divided by the number of sides.' });
    } else if (kind === 'int') {
      res = i; q = `Find the size of each interior angle of a ${regName(n)}.`;
      steps = [{ t: `Each exterior angle is 360 ÷ ${n} = `, v: fmt(e), a: '°' }, { t: `An interior and an exterior angle sit on a straight line, so each interior angle is 180 ${MI} ${e} = `, v: fmt(i), a: '°' }];
      traps.push({ v: fmt(e), msg: 'That is the exterior angle. Take it away from 180° to get the interior angle.' });
    } else if (kind === 'sum') {
      res = (n - 2) * 180; q = `Find the sum of the interior angles of ${POLY[n] ? `${POLY[n][0]} ${POLY[n][1]}` : `a polygon with ${n} sides`}.`;
      steps = [{ t: `Lines from one corner split a polygon with ${n} sides into ${n} ${MI} 2 = `, v: fmt(n - 2), a: ' triangles' }, { t: `${n - 2} × 180 = `, v: fmt(res), a: '°' }];
      traps.push({ v: fmt(n * 180), msg: `A polygon with ${n} sides makes ${n - 2} triangles, not ${n}: (number of sides ${MI} 2) × 180°.` });
    } else if (kind === 'sides-ext') {
      res = n; unit = ''; q = `Each exterior angle of a regular polygon is ${e}°. How many sides does it have?`;
      steps = [{ t: `The exterior angles add up to 360°, so the number of sides is 360 ÷ ${e} = `, v: fmt(n) }];
      if (180 % e === 0 && 180 / e > 2) traps.push({ v: fmt(180 / e), msg: 'The exterior angles add up to 360°, not 180°.' });
    } else {
      res = n; unit = ''; q = `Each interior angle of a regular polygon is ${i}°. How many sides does it have?`;
      steps = [{ t: `Each exterior angle is 180 ${MI} ${i} = `, v: fmt(e), a: '°' }, { t: `The exterior angles add up to 360°, so the number of sides is 360 ÷ ${e} = `, v: fmt(n) }];
      traps.push({ v: fmt(e), msg: 'That is the exterior angle. The number of sides is 360° divided by it.' });
    }
    return { p: { kind, n }, q, ans: unit ? { type: 'num', v: fmt(res), unit } : { type: 'num', v: fmt(res) }, steps, traps: uniq(fmt(res), traps) };
  } });

  /* =========================================================================================
     N10 Simple and compound interest (C1.13.4), N11 Reverse percentages (E1.13.5, Extended)
     ========================================================================================= */
  // exact P × (k ÷ 1000)ⁿ for whole P and k, as a BigInt top and bottom, so rounding is never a floating-point accident
  const growth = (P, k, n) => [BigInt(P) * BigInt(k) ** BigInt(n), 1000n ** BigInt(n)];
  const roundTo = (num, den, dp) => { // num ÷ den rounded half up to dp decimal places (num, den not negative)
    const s = 10n ** BigInt(dp), q = num * s, c = q / den + ((q % den) * 2n >= den ? 1n : 0n);
    return Number(c) / Number(s);
  };
  const calcShow = (num, den) => { // what a calculator shows: up to 6 decimal places, then ... if there are more
    const t = (num * 1000000n) / den;
    return decStr(Number(t), -6) + ((num * 1000000n) % den === 0n ? '' : '...');
  };
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  def('int-simple', { title: 'Simple interest', calc: true, make(r) {
    const kind = r.pick(['interest', 'interest', 'total', 'years', 'rate']), who = r.pick(NAMES);
    const R = kind === 'rate' ? r.pick([2, 3, 4, 5, 6, 2.5, 3.5]) : r.pick([2, 3, 4, 5, 6, 1.5, 2.5, 3.5, 4.5]);
    const P = 100 * r.int(5, 90), n = r.int(2, kind === 'years' ? 12 : 8), Rt = Math.round(10 * R);
    const Y = P * R / 100, I = n * Y; // one year's interest, and the interest for all n years
    const [gn, gd] = growth(P, 1000 + Rt, n);
    const oneYear = stp(`One year's interest is ${fmt(R)}% of $${P}, which is ${fmt(R / 100)} × $${P} = $`, cash(Y));
    let q, ans, steps, traps = [];
    if (kind === 'interest' || kind === 'total') {
      const borrow = kind === 'interest' && r.chance(0.3);
      q = borrow ? `${who} borrows $${P} at ${fmt(R)}% per year simple interest. How much interest is paid over ${n} years?`
        : kind === 'interest' ? `${who} puts $${P} in a savings account that pays ${fmt(R)}% per year simple interest. How much interest will ${who} earn in ${n} years?`
          : `${who} invests $${P} at ${fmt(R)}% per year simple interest. How much will the investment be worth after ${n} years?`;
      steps = [oneYear, stp(`Over ${n} years that is ${n} × $${cash(Y)} = $`, cash(I))];
      if (kind === 'interest') {
        ans = cash(I);
        traps = [{ v: cash(P + I), msg: `That is the total, the $${P} plus the interest. The question asks for the interest only.` },
          { v: cash(Y), msg: `That is the interest for one year. Multiply by ${n} for ${n} years.` },
          { v: cash(roundTo(gn - BigInt(P) * gd, gd, 2)), msg: 'That is compound interest. Simple interest is the same every year, because it is always worked out on the starting amount.' },
          { v: cash(P * R * n), msg: `Change ${fmt(R)}% to a decimal first, so ${fmt(R)} ÷ 100 = ${fmt(R / 100)}.` }];
      } else {
        ans = cash(P + I);
        steps.push(stp(`The total value is $${P} + $${cash(I)} = $`, cash(P + I)));
        traps = [{ v: cash(I), msg: `That is the interest. Add it to the $${P} invested at the start.` },
          { v: cash(P + Y), msg: `That is the value after one year. Interest is added every year for ${n} years.` },
          { v: cash(roundTo(gn, gd, 2)), msg: 'That is compound interest. Simple interest is the same every year, because it is always worked out on the starting amount.' }];
      }
      return { p: { kind, P, R, n }, q, ans: { type: 'num', v: ans, money: true }, steps, traps: uniq(ans, traps) };
    }
    if (kind === 'years') {
      q = `${who} invests $${P} at ${fmt(R)}% per year simple interest. How many years will it take to earn $${cash(I)} in interest?`;
      steps = [oneYear, stp(`The number of years is $${cash(I)} ÷ $${cash(Y)} = `, fmt(n), null, { a: ' years' })];
      if (Number.isInteger(I / R) && I / R !== n) traps.push({ v: fmt(I / R), msg: `Divide the interest by one year's interest in dollars ($${cash(Y)}), not by the rate.` });
      return { p: { kind, P, R, n }, q, ans: { type: 'num', v: fmt(n), unit: 'years' }, steps, traps: uniq(fmt(n), traps) };
    }
    q = `${who} invests $${P} for ${n} years at simple interest, and earns $${cash(I)} in interest. What was the rate of interest per year?`;
    steps = [stp(`The interest for one year is $${cash(I)} ÷ ${n} = $`, cash(Y)), stp(`As a percentage of $${P}, that is ${cash(Y)} ÷ ${P} × 100 = `, fmt(R), null, { a: '%' })];
    traps = [{ v: fmt(R * n), msg: `That is the percentage for all ${n} years together. Divide by ${n} for one year.` },
      { v: fmt(R / 100), msg: 'That is the rate as a decimal. Multiply by 100 to make it a percentage.' }];
    return { p: { kind, P, R, n }, q, ans: { type: 'num', v: fmt(R), unit: '%' }, steps, traps: uniq(fmt(R), traps) };
  } });

  def('int-compound', { title: 'Compound interest and depreciation', calc: true, make(r) {
    const kind = r.pick(['value', 'value', 'interest', 'dep', 'dep']), who = r.pick(NAMES), dep = kind === 'dep';
    let R, n, P, q, item;
    if (dep) {
      R = r.pick([5, 8, 10, 12, 15, 18, 20, 25]); n = r.int(2, R >= 20 ? 3 : 5);
      const it = r.pick([['car', 1000, 12, 60], ['motorbike', 500, 10, 40], ['laptop', 50, 24, 60], ['tractor', 1000, 40, 95], ['ski boat', 1000, 20, 80]]);
      item = it[0]; P = it[1] * r.int(it[2], it[3]);
      q = `A ${item} is bought for $${P}. Its value goes down by ${R}% each year. Find its value after ${n} years. Give your answer to the nearest dollar.`;
    } else {
      R = r.pick([2, 3, 4, 5, 6, 2.5, 3.5, 4.5]); n = r.int(2, 6); P = 50 * r.int(10, 400);
      q = kind === 'value' ? `${who} invests $${P} at ${fmt(R)}% per year compound interest. Find the value of the investment after ${n} years. Give your answer to the nearest cent.`
        : `${who} invests $${P} at ${fmt(R)}% per year compound interest. How much interest will ${who} have earned after ${n} years? Give your answer to the nearest cent.`;
    }
    const Rt = Math.round(10 * R), k = dep ? 1000 - Rt : 1000 + Rt, m = k / 1000, dp = dep ? 0 : 2;
    const [gn, gd] = growth(P, k, n), V = roundTo(gn, gd, dp), Iv = roundTo(gn - BigInt(P) * gd, gd, 2);
    const money = (x) => (dep ? fmt(x) : cash(x)), pow = `× ${fmt(m)}${sup(n)}`;
    const steps = [stp(dep ? `A decrease of ${R}% a year means multiplying by 1 ${MI} ${fmt(R / 100)} = ` : `An increase of ${fmt(R)}% a year means multiplying by 1 + ${fmt(R / 100)} = `, fmt(m)),
      { t: `After ${n} years the value is $${P} × ${fmt(m)}${sup(n)} = $${calcShow(gn, gd)}` },
      stp(dep ? 'To the nearest dollar, that is $' : 'To the nearest cent, that is $', money(V), null, { dp })];
    let ans = money(V);
    const traps = [];
    const simple = roundTo(BigInt(P) * BigInt(1000 + (dep ? -1 : 1) * n * Rt), 1000n, dp); // simple interest, or the same amount off every year
    if (kind === 'interest') {
      ans = cash(Iv);
      steps.push(stp(`The interest earned is $${cash(V)} ${MI} $${P} = $`, cash(Iv), null, { dp: 2 }));
      traps.push({ v: cash(V), msg: `That is the total value. Take away the $${P} invested to find the interest.` },
        { v: cash(simple - P), msg: `That is simple interest, the same amount every year. Compound interest is worked out on the new total each year, so use the power: ${pow}.` },
        { v: cash(roundTo(BigInt(P * k * n), 1000n, 2) - P), msg: `Multiplying by ${n} is not the same as ${n} years of growth. Raise the multiplier to the power ${n}: ${pow}.` });
    } else if (kind === 'value') {
      traps.push({ v: cash(Iv), msg: 'That is the interest earned. The question asks for the value of the investment.' },
        { v: cash(simple), msg: `That is simple interest, the same amount every year. Compound interest is worked out on the new total each year, so use the power: ${pow}.` },
        { v: cash(roundTo(BigInt(P * k * n), 1000n, 2)), msg: `Multiplying by ${n} is not the same as ${n} years of growth. Raise the multiplier to the power ${n}: ${pow}.` });
    } else {
      traps.push({ v: fmt(simple), msg: `That takes ${R}% of the price when new off every year. Each year the ${item} loses ${R}% of what it was worth at the start of that year, so use the power: ${pow}.` },
        { v: fmt(roundTo(...growth(P, 1000 + Rt, n), 0)), msg: `The value goes DOWN, so the multiplier is less than 1: ${fmt(m)}.` });
    }
    if (R < 10) { // the classic slip: 4% read as 0.4
      const k2 = dep ? 1000 - 100 * R : 1000 + 100 * R;
      if (k2 > 0 && Number.isInteger(k2)) {
        const W = roundTo(...growth(P, k2, n), dp);
        traps.push({ v: kind === 'interest' ? cash(W - P) : money(W), msg: `${fmt(R)}% is ${fmt(R / 100)} as a decimal, so the multiplier is ${fmt(m)}, not ${fmt(k2 / 1000)}.` });
      }
    }
    return { p: { kind, P, R, n }, q, ans: { type: 'num', v: ans, money: true, dp }, steps, traps: uniq(ans, traps) };
  } });

  def('pct-reverse', { title: 'Reverse percentages', calc: true, ext: true, make(r) {
    const kind = r.pick(['pay', 'profit', 'gst', 'crowd', 'sale', 'sale', 'value']), who = r.pick(NAMES);
    const up = kind === 'pay' || kind === 'profit' || kind === 'gst' || (kind === 'crowd' && r.chance(0.5));
    const P = kind === 'gst' ? 15 : r.pick({ pay: [2, 3, 4, 5, 6, 8, 10, 12], profit: [10, 15, 20, 25, 30, 40, 50, 60], crowd: [4, 5, 6, 8, 10, 12, 15, 20, 25],
      sale: [10, 15, 20, 25, 30, 35, 40, 50], value: [10, 12, 15, 20, 25, 30] }[kind]);
    const K = up ? 100 + P : 100 - P, m = K / 100, step = 100 / gcd(K, 100);
    const it = r.pick({ profit: [['surfboard', 300, 900], ['snowboard', 250, 800], ['guitar', 150, 900], ['tent', 100, 700], ['mountain bike', 400, 900]],
      gst: [['ski jacket', 150, 600], ['helmet', 60, 300], ['backpack', 40, 300], ['drone', 200, 900], ['tent', 100, 700]],
      sale: [['ski jacket', 120, 600], ['pair of skis', 250, 800], ['tent', 80, 700], ['sleeping bag', 60, 400], ['backpack', 40, 300], ['watch', 50, 800]] }[kind] || [[]]); // each item at a believable price
    const range = it.length ? [it[1], it[2]] : { pay: [400, 1600], crowd: [500, 9000], value: [300, 3000] }[kind];
    const O = step * r.int(Math.ceil(range[0] / step), Math.floor(range[1] / step)), N = O * K / 100; // the original, and the amount after the change
    const money = kind !== 'crowd', $ = money ? '$' : '', show = (x) => (money ? cash(x) : fmt(x));
    let q;
    if (kind === 'pay') q = `After ${P === 8 || P === 11 || P === 18 ? 'an' : 'a'} ${P}% pay rise, ${who} earns $${N} a week. How much did ${who} earn a week before the pay rise?`;
    else if (kind === 'profit') q = `A shop sells a ${it[0]} for $${N}, making a ${P}% profit on the price it paid. How much did the shop pay for the ${it[0]}?`;
    else if (kind === 'gst') q = `A ${it[0]} costs $${N}, including GST at 15%. What is its price without GST?`;
    else if (kind === 'crowd') q = `The crowd at a ${r.pick(['summer festival', 'rugby match', 'school gala', 'cricket final'])} went ${up ? 'up' : 'down'} by ${P}% this year, to ${N} people. How many people came last year?`;
    else if (kind === 'sale') q = `In a sale, everything is ${P}% off. A ${it[0]} costs $${N} in the sale. What was its price before the sale?`;
    else q = `A ${r.pick(['phone', 'laptop', 'drone', 'camera'])} lost ${P}% of its value in its first year. It is now worth $${N}. How much was it worth when it was new?`;
    const steps = [stp(up ? `An increase of ${P}% makes the new amount ${K}% of the original, so the multiplier is ${K} ÷ 100 = ` : `A decrease of ${P}% leaves ${K}% of the original, so the multiplier is ${K} ÷ 100 = `, fmt(m)),
      stp(`New amount = original × ${fmt(m)}, so the original is ${$}${N} ÷ ${fmt(m)} = ${$}`, fmt(O))];
    const traps = [{ v: show(N * (up ? 100 - P : 100 + P) / 100), msg: `The ${P}% is a percentage of the ORIGINAL amount, not of ${$}${N}. Divide by the multiplier, ${fmt(m)}.` },
      { v: show(N * m), msg: `Multiplying by ${fmt(m)} goes forwards, from the original to the new amount. To go back, divide by ${fmt(m)}.` }];
    const ans = fmt(O);
    return { p: { kind, P, O }, q, ans: money ? { type: 'num', v: ans, money: true } : { type: 'num', v: ans }, steps, traps: uniq(ans, traps) };
  } });

  /* =========================================================================================
     A05 Writing expressions and equations, A06 Linear equations, including fractions (C2.5)
     ========================================================================================= */
  def('alg-write', { title: 'Writing expressions', calc: false, make(r) {
    const kind = r.pick(['more', 'less', 'times-plus', 'plus-times', 'cost', 'perim', 'ages', 'consec']);
    const v = r.pick(['n', 'x', 'y', 'm', 'p', 'k']);
    let q, ans, form = 'simplified', steps, traps;
    const last = (t, a) => stp(t, a, 'expr', form ? { form } : {});
    if (kind === 'more') {
      const k = r.int(2, 20); q = `Write an expression for the number that is ${k} more than ${v}.`; ans = `${v} + ${k}`;
      steps = [{ t: `"More than" means add ${k} to ${v}.` }, last('So the expression is ', ans)];
      traps = [{ v: `${k}${v}`, msg: `${k}${v} means ${k} × ${v}. ${k} more than ${v} means ${v} + ${k}.` }];
    } else if (kind === 'less') {
      const k = r.int(2, 20); q = `Write an expression for the number that is ${k} less than ${v}.`; ans = `${v} ${MI} ${k}`;
      steps = [{ t: `"Less than" means take ${k} away from ${v}, so ${v} comes first.` }, last('So the expression is ', ans)];
      traps = [{ v: `${k} ${MI} ${v}`, msg: `Order matters when you take away. ${k} less than ${v} starts with ${v}, then takes ${k} away: ${v} ${MI} ${k}.` }];
    } else if (kind === 'times-plus') {
      const a = r.int(2, 9), b = r.int(1, 15); q = `Multiply ${v} by ${a}, then add ${b}. Write an expression for the result.`; ans = `${a}${v} + ${b}`;
      steps = [{ t: `Multiplying ${v} by ${a} gives ${a}${v}.` }, last(`Then add ${b}, which gives `, ans)];
      traps = [{ v: `${a}(${v} + ${b})`, msg: `The ${a} only multiplies ${v}, because you add ${b} afterwards. No bracket is needed: ${ans}.` }];
    } else if (kind === 'plus-times') {
      const a = r.int(2, 9), b = r.int(1, 12); form = null;
      q = `Add ${b} to ${v}, then multiply the result by ${a}. Write an expression for the result.`; ans = `${a}(${v} + ${b})`;
      steps = [{ t: `Adding ${b} to ${v} gives ${v} + ${b}.` }, last(`All of that is multiplied by ${a}, so it needs a bracket: `, ans)];
      traps = [{ v: `${a}${v} + ${b}`, msg: `The ${a} multiplies the whole of ${v} + ${b}, so it needs a bracket: ${a}(${v} + ${b}).` }];
    } else if (kind === 'cost') {
      const a = r.int(2, 9), b = r.intEx(2, 9, [a]), it = r.pick([['pens', 'pencils'], ['adult tickets', 'child tickets'], ['coffees', 'muffins'], ['ski passes', 'lift rides']]);
      q = `${cap(it[0])} cost $${a} each and ${it[1]} cost $${b} each. Write an expression for the cost, in dollars, of x ${it[0]} and y ${it[1]}.`; ans = `${a}x + ${b}y`;
      steps = [{ t: `x ${it[0]} at $${a} each cost ${a}x dollars, and y ${it[1]} at $${b} each cost ${b}y dollars.` }, last('Add them: ', ans)];
      traps = [{ v: `${b}x + ${a}y`, msg: `Each of the ${it[0]} costs $${a}, so x of them cost ${a}x dollars.` },
        { v: `${a + b}xy`, msg: `${a}x and ${b}y are not like terms (x and y stand for different things), so they cannot be joined: ${ans}.` }];
    } else if (kind === 'perim') {
      const w = r.int(2, 15), L = r.pick(['x', 'y', 'a']);
      q = `A rectangle is ${L} cm long and ${w} cm wide. Write an expression for its perimeter, in cm.`; ans = `2${L} + ${2 * w}`;
      steps = [{ t: `The perimeter is all four sides: ${L} + ${w} + ${L} + ${w}.` }, last('Collect the like terms: ', ans)];
      traps = [{ v: `${L} + ${w}`, msg: 'That is only two of the four sides. The perimeter goes all the way round.' },
        { v: `${w}${L}`, msg: `${w}${L} is the area (length × width). The perimeter adds up the four sides.` }];
    } else if (kind === 'ages') {
      const [A, B] = r.sample(NAMES, 2), k = r.int(2, 12);
      q = `${A} is ${v} years old. ${B} is ${k} years older than ${A}. Write an expression for the total of their ages.`; ans = `2${v} + ${k}`;
      steps = [{ t: `${B} is ${v} + ${k} years old.` }, last(`Add the two ages, ${v} + ${v} + ${k}, which gives `, ans)];
      traps = [{ v: `${v} + ${k}`, msg: `That is ${B}'s age. Add ${A}'s age, ${v}, as well.` }];
    } else {
      q = `${v} is a whole number. Write an expression for the total of ${v} and the next two whole numbers.`; ans = `3${v} + 3`;
      steps = [{ t: `The next two whole numbers are ${v} + 1 and ${v} + 2.` }, last(`Add all three, ${v} + ${v} + 1 + ${v} + 2, which gives `, ans)];
      traps = [{ v: `3${v}`, msg: `The next numbers are ${v} + 1 and ${v} + 2, so there is 1 + 2 = 3 to add as well.` },
        { v: `${v} + 3`, msg: `There are three numbers and each one includes ${v}, so that is 3${v}, plus 3.` }];
    }
    return { p: { kind, v }, q, ans: form ? { type: 'expr', v: ans, form } : { type: 'expr', v: ans }, steps, traps: uniq(ans, traps) };
  } });

  def('eq-word', { title: 'Forming and solving equations', calc: false, make(r) {
    const kind = r.pick(['think', 'think', 'tri', 'rect', 'share', 'consec', 'ages']);
    const [A, B] = r.sample(NAMES, 2);
    let q, x, ans, steps, traps = [];
    const whole = (f) => f[1] === 1;
    if (kind === 'think') {
      const a = r.int(2, 9), plus = r.chance(0.6), b = r.int(1, 30); x = r.int(2, 20);
      const B2 = plus ? b : Math.min(b, a * x - 1), c = plus ? a * x + B2 : a * x - B2;
      q = `I think of a number. I multiply it by ${a}, then ${plus ? 'add' : 'subtract'} ${B2}. The answer is ${c}. What was my number?`;
      steps = [{ t: `Call the number n. The equation is: ${a}n ${plus ? '+' : MI} ${B2} = ${c}` },
        stp(`${plus ? `Subtract ${B2} from` : `Add ${B2} to`} both sides: ${a}n = `, fmt(a * x)), stp(`Divide both sides by ${a}: n = `, fmt(x))];
      ans = { type: 'num', v: fmt(x), eq: 'n' };
      const f1 = F(plus ? c - a * B2 : c + a * B2, a), f2 = F(plus ? c + B2 : c - B2, a); // divided first; or undid the + or − the wrong way
      if (whole(f1)) traps.push({ v: fv(f1), msg: `Undo the steps in reverse order: ${plus ? 'subtract' : 'add'} ${B2} first, then divide by ${a}.` });
      traps.push({ v: fv(f2), msg: `To undo ${plus ? 'adding' : 'subtracting'} ${B2}, ${plus ? 'subtract' : 'add'} ${B2}.` });
    } else if (kind === 'tri') {
      const b = r.int(2, 4); x = r.int(Math.ceil(120 / (b + 2)), Math.floor(175 / (b + 2)));
      const a = 180 - (b + 2) * x;
      q = `The angles of a triangle are x°, (x + ${a})° and ${b}x°. Find the value of x.`;
      steps = [{ t: `The angles in a triangle add up to 180°, so: x + x + ${a} + ${b}x = 180` }, { t: `Collect like terms: ${b + 2}x + ${a} = 180` },
        stp(`Subtract ${a} from both sides: ${b + 2}x = `, fmt(180 - a)), stp(`Divide both sides by ${b + 2}: x = `, fmt(x))];
      ans = { type: 'num', v: fmt(x), eq: 'x' };
      const f1 = F(360 - a, b + 2), f2 = F(180 - a, b + 1);
      if (whole(f1)) traps.push({ v: fv(f1), msg: 'The angles in a triangle add up to 180°, not 360°.' });
      if (whole(f2)) traps.push({ v: fv(f2), msg: `The second angle is x + ${a}, so it has an x in it too. Altogether there are ${b + 2} lots of x.` });
    } else if (kind === 'rect') {
      const a = r.int(1, 12); x = r.int(2, 20);
      const P = 4 * x + 2 * a;
      q = `A rectangle is (x + ${a}) cm long and x cm wide. Its perimeter is ${P} cm. Find the value of x.`;
      steps = [{ t: `The perimeter is two lengths and two widths, so: 2(x + ${a}) + 2x = ${P}` }, { t: `Expand and collect like terms: 4x + ${2 * a} = ${P}` },
        stp(`Subtract ${2 * a} from both sides: 4x = `, fmt(4 * x)), stp('Divide both sides by 4: x = ', fmt(x))];
      ans = { type: 'num', v: fmt(x), eq: 'x' };
      const f1 = F(P - a, 2), f2 = F(P - a, 4);
      if (whole(f1)) traps.push({ v: fv(f1), msg: 'The perimeter goes all the way round: two lengths and two widths.' });
      if (whole(f2)) traps.push({ v: fv(f2), msg: `Multiply both terms in the bracket by 2: 2(x + ${a}) = 2x + ${2 * a}.` });
    } else if (kind === 'share') {
      const k = r.int(2, 30); x = r.int(5, 60);
      const T = 2 * x + k;
      q = `${A} and ${B} share $${T}. ${B} gets $${k} more than ${A}. How much does ${A} get?`;
      steps = [{ t: `Call ${A}'s share x dollars. ${B} gets x + ${k}, so: x + x + ${k} = ${T}` },
        stp(`Collect like terms and subtract ${k} from both sides: 2x = `, fmt(2 * x)), stp('Divide both sides by 2: x = ', fmt(x))];
      ans = { type: 'num', v: fmt(x), money: true };
      if (T % 2 === 0) traps.push({ v: fmt(T / 2), msg: `Halving gives equal shares, but ${B} gets $${k} more. Take the $${k} off first.` });
      traps.push({ v: fmt(T - k), msg: `$${T - k} is what the two equal parts make together. Halve it to find ${A}'s share.` },
        { v: fmt(x + k), msg: `That is ${B}'s share. The question asks for ${A}'s.` });
    } else if (kind === 'consec') {
      x = r.int(5, 80);
      const S = 3 * x + 3;
      q = `Three consecutive whole numbers add up to ${S}. Find the smallest of the three numbers.`;
      steps = [{ t: `Call the smallest number n. The next two are n + 1 and n + 2, so: n + n + 1 + n + 2 = ${S}` }, { t: `Collect like terms: 3n + 3 = ${S}` },
        stp('Subtract 3 from both sides: 3n = ', fmt(3 * x)), stp('Divide both sides by 3: n = ', fmt(x))];
      ans = { type: 'num', v: fmt(x), eq: 'n' };
      traps.push({ v: fmt(x + 1), msg: 'That is the middle number. The smallest is one less.' }, { v: fmt(x + 2), msg: 'That is the largest number. The question asks for the smallest.' });
    } else {
      const k = r.int(2, 5); x = r.int(3, 20);
      const d = (k - 1) * x;
      q = `${A} is ${k === 2 ? 'twice' : `${k} times`} as old as ${B}. ${A} is ${d} years older than ${B}. How old is ${B}?`;
      steps = [{ t: `Call ${B}'s age x. Then ${A} is ${k}x, and also x + ${d}, so: ${k}x = x + ${d}` }];
      if (k === 2) steps.push(stp('Subtract x from both sides: x = ', fmt(x)));
      else steps.push(stp(`Subtract x from both sides: ${k - 1}x = `, fmt(d)), stp(`Divide both sides by ${k - 1}: x = `, fmt(x)));
      ans = { type: 'num', v: fmt(x), unit: 'years' };
      if (k !== 2) traps.push({ v: fmt(d), msg: `${d} years is the difference between their ages, not ${B}'s age.` });
      traps.push({ v: fmt(k * x), msg: `That is ${A}'s age. The question asks for ${B}'s.` });
      const f1 = F(d, k);
      if (whole(f1)) traps.push({ v: fv(f1), msg: `${A} is ${k}x and ${B} is x, so the difference is ${expr([[k - 1, 'x']])}, not ${k}x.` });
    }
    return { p: { kind, x }, q, ans, steps, traps: uniq(ans.v, traps) };
  } });

  def('eq-hard', { title: 'Harder linear equations', calc: false, make(r) {
    const kind = r.pick(['negx', 'brackets2', 'negboth', 'minusbr', 'frac']);
    const xb = (b) => expr([[1, 'x'], [b, '']]), add = (n, both = 'both sides') => (n > 0 ? `Subtract ${n} from ${both}` : `Add ${-n} to ${both}`);
    let q, x, steps, traps = [], g = 0, fracAns = null;
    if (kind === 'negx') {
      let a, b, c;
      do { b = r.int(2, 7); x = r.intEx(-5, 10, [0]); a = r.int(5, 40); c = a - b * x; } while ((c === 0 || Math.abs(c) > 40) && g++ < 100);
      q = `Solve ${a} ${MI} ${b}x = ${fmt(c)}.`;
      steps = [{ t: `Add ${b}x to both sides, so the x term is positive: ${a} = ${expr([[c, ''], [b, 'x']])}` },
        stp(`${add(c)}: `, fmt(a - c), null, { a: ` = ${b}x` }), stp(`Divide both sides by ${b}: x = `, fmt(x))];
      traps.push({ v: fmt(-x), msg: `Watch the sign: ${a} ${MI} ${b}x means ${b}x is taken away. Adding ${b}x to both sides keeps it simple.` });
    } else if (kind === 'brackets2') {
      let a, b, c, d;
      do { c = r.int(2, 5); a = r.int(c + 1, 8); x = r.intEx(-4, 10, [0]); b = r.intEx(-6, 8, [0]); d = ((a - c) * x + a * b) / c; }
      while ((!Number.isInteger(d) || d === 0 || d === b || Math.abs(d) > 12) && g++ < 400);
      q = `Solve ${a}(${xb(b)}) = ${c}(${xb(d)}).`;
      steps = [{ t: `Expand both brackets: ${expr([[a, 'x'], [a * b, '']])} = ${expr([[c, 'x'], [c * d, '']])}` },
        { t: `Subtract ${c}x from both sides: ${expr([[a - c, 'x'], [a * b, '']])} = ${fmt(c * d)}` },
        stp(`${add(a * b)}: ${expr([[a - c, 'x']])} = `, fmt(c * d - a * b))];
      if (a - c > 1) steps.push(stp(`Divide both sides by ${a - c}: x = `, fmt(x)));
      const f = F(d - b, a - c);
      if (f[0] !== x * f[1]) traps.push({ v: fv(f), msg: `Multiply every term inside each bracket: ${a}(${xb(b)}) = ${expr([[a, 'x'], [a * b, '']])}.` });
    } else if (kind === 'negboth') {
      let a, b, c, d;
      do { b = r.int(2, 6); c = r.int(2, 6); x = r.intEx(-4, 9, [0]); d = r.intEx(-6, 8, [0]); a = (b + c) * x + c * d; } while ((a <= 0 || a > 60 || a === c * d) && g++ < 400);
      q = `Solve ${a} ${MI} ${b}x = ${c}(${xb(d)}).`;
      steps = [{ t: `Expand the bracket: ${a} ${MI} ${b}x = ${expr([[c, 'x'], [c * d, '']])}` }, { t: `Add ${b}x to both sides: ${a} = ${expr([[b + c, 'x'], [c * d, '']])}` },
        stp(`${add(c * d)}: `, fmt(a - c * d), null, { a: ` = ${b + c}x` }), stp(`Divide both sides by ${b + c}: x = `, fmt(x))];
      if (b !== c) { const f = F(a - c * d, c - b); if (f[0] !== x * f[1]) traps.push({ v: fv(f), msg: `To move ${MI}${b}x to the other side, ADD ${b}x to both sides.` }); }
    } else if (kind === 'frac') { // the answer is a fraction, as in the syllabus example 5 − 2x = 3(x + 7)
      const fr = (n, d) => fv(F(n, d)), small = (n, d) => [2, 3, 4, 5].includes(F(n, d)[1]) && Math.abs(n / d) <= 12;
      let a, b, c, d, num, den;
      if (r.chance(0.5)) { // a − bx = c(x + d)
        do { b = r.int(2, 5); c = r.int(2, 6); d = r.intEx(-6, 9, [0]); a = r.int(2, 30); num = a - c * d; den = b + c; } while (!small(num, den) && g++ < 400);
        q = `Solve ${a} ${MI} ${b}x = ${c}(${xb(d)}).`;
        steps = [{ t: `Expand the bracket: ${a} ${MI} ${b}x = ${expr([[c, 'x'], [c * d, '']])}` }, { t: `Add ${b}x to both sides: ${a} = ${expr([[den, 'x'], [c * d, '']])}` },
          stp(`${add(c * d)}: `, fmt(num), null, { a: ` = ${den}x` })];
        traps.push({ v: fr(a - d, den), msg: `The ${c} multiplies both terms in the bracket: ${c}(${xb(d)}) = ${expr([[c, 'x'], [c * d, '']])}.` });
        if (c !== b) traps.push({ v: fr(num, c - b), msg: `${MI}${b}x is taken away, so ADD ${b}x to both sides to move it.` });
      } else { // ax + b = cx + d
        do { c = r.int(2, 6); a = r.int(c + 2, 11); b = r.intEx(-9, 12, [0]); d = r.intEx(-9, 15, [0]); num = d - b; den = a - c; } while ((!small(num, den) || b === d) && g++ < 400);
        q = `Solve ${expr([[a, 'x'], [b, '']])} = ${expr([[c, 'x'], [d, '']])}.`;
        steps = [{ t: `Subtract ${c}x from both sides: ${expr([[den, 'x'], [b, '']])} = ${fmt(d)}` }, stp(`${add(b)}: ${den}x = `, fmt(num))];
        traps.push({ v: fr(d + b, den), msg: `To undo ${b > 0 ? `+ ${b}` : `${MI} ${-b}`}, ${b > 0 ? 'subtract' : 'add'} ${Math.abs(b)} on both sides.` },
          { v: fr(num, a + c), msg: `To move ${c}x to the left, SUBTRACT ${c}x from both sides: ${a}x ${MI} ${c}x = ${den}x.` });
      }
      traps.push({ v: fr(den, num), msg: `${den}x = ${fmt(num)}, so x = ${fmt(num)} ÷ ${den}: the number goes on top, not the other way round.` });
      const xf = F(num, den), dec = xf[0] / xf[1], sf3 = xf[1] === 3;
      x = fv(xf); fracAns = { simplest: true, sf3 };
      steps.push(stp(`Divide both sides by ${den}: x = `, x, null, fracAns),
        { t: sf3 ? `That decimal never ends (${dec < 0 ? MI : ''}${(Math.trunc(Math.abs(dec) * 1000) / 1000).toFixed(3)}...), so give the fraction, or the decimal to 3 significant figures: ${fmt(Number(dec.toPrecision(3)))}.`
          : `As a decimal, that is ${fmt(dec)}. Either is right.` });
    } else {
      let a, c, d, e;
      do { c = r.int(2, 6); a = r.int(c + 1, 9); x = r.intEx(-4, 12, [0]); d = r.int(1, 9); e = (a - c) * x + c * d; } while ((e === 0 || Math.abs(e) > 60) && g++ < 400);
      q = `Solve ${a}x ${MI} ${c}(x ${MI} ${d}) = ${fmt(e)}.`;
      steps = [{ t: `Expand the bracket. ${MI}${c} times ${MI}${d} is +${c * d}, so: ${a}x ${MI} ${c}x + ${c * d} = ${fmt(e)}` },
        { t: `Collect like terms: ${expr([[a - c, 'x'], [c * d, '']])} = ${fmt(e)}` }, stp(`Subtract ${c * d} from both sides: ${expr([[a - c, 'x']])} = `, fmt(e - c * d))];
      if (a - c > 1) steps.push(stp(`Divide both sides by ${a - c}: x = `, fmt(x)));
      const f1 = F(e + c * d, a - c), f2 = F(e + d, a - c);
      if (f1[0] !== x * f1[1]) traps.push({ v: fv(f1), msg: `A negative times a negative is positive, so ${MI}${c} × (${MI}${d}) = +${c * d}.` });
      if (f2[0] !== x * f2[1]) traps.push({ v: fv(f2), msg: `The ${MI}${c} multiplies both terms in the bracket, the x and the ${MI}${d}.` });
    }
    const xv = fracAns ? x : fmt(x);
    return { p: { kind, x: xv }, q, ans: { type: 'num', v: xv, eq: 'x', ...(fracAns || {}) }, steps, traps: uniq(xv, traps) };
  } });

  def('eq-frac', { title: 'Equations with a fraction', calc: false, make(r) {
    const kind = r.pick(['xa', 'xa', 'top', 'top2', 'coef']);
    const add = (n) => (n > 0 ? `Subtract ${n} from` : `Add ${-n} to`);
    let q, x, steps, traps = [], g = 0;
    if (kind === 'xa') {
      let a, y, b, plus, c; // c is never 0: with 0 on the right, the two mistakes below give the same number
      do { a = r.int(2, 9); y = r.intEx(-4, 12, [0]); b = r.int(1, 15); plus = r.chance(0.6); c = plus ? y + b : y - b; } while (c === 0 && g++ < 50);
      x = a * y;
      q = `Solve {f:x|${a}} ${plus ? '+' : MI} ${b} = ${fmt(c)}.`;
      steps = [stp(`${plus ? `Subtract ${b} from` : `Add ${b} to`} both sides: {f:x|${a}} = `, fmt(y)), stp(`Multiply both sides by ${a}: x = `, fmt(x))];
      traps.push({ v: fmt(plus ? a * c - b : a * c + b), msg: `Get {f:x|${a}} on its own first, then multiply by ${a}. (Or multiply every term by ${a}, the ${b} as well.)` },
        { v: fmt(y), msg: `That is the value of {f:x|${a}}. Multiply by ${a} to find x.` });
    } else if (kind === 'top') {
      let a, c, b;
      do { a = r.int(2, 9); c = r.intEx(-3, 12, [0]); b = r.intEx(-9, 12, [0]); x = a * c - b; } while (x === 0 && g++ < 100);
      q = `Solve {f:${expr([[1, 'x'], [b, '']])}|${a}} = ${fmt(c)}.`;
      steps = [stp(`Multiply both sides by ${a}: ${expr([[1, 'x'], [b, '']])} = `, fmt(a * c)), stp(`${add(b)} both sides: x = `, fmt(x))];
      traps.push({ v: fmt(c - b), msg: `Multiply both sides by ${a} first, to clear the fraction.` },
        { v: fmt(a * c + b), msg: `To undo ${b > 0 ? `+ ${b}` : `${MI} ${-b}`}, ${b > 0 ? 'subtract' : 'add'} ${Math.abs(b)}.` });
    } else if (kind === 'top2') {
      let a, p, b;
      do { a = r.int(2, 6); p = r.int(2, 5); x = r.intEx(-3, 10, [0]); b = r.intEx(-9, 9, [0]); } while (((p * x + b) % a !== 0 || p * x + b === 0) && g++ < 400);
      const c = (p * x + b) / a;
      q = `Solve {f:${expr([[p, 'x'], [b, '']])}|${a}} = ${fmt(c)}.`;
      steps = [stp(`Multiply both sides by ${a}: ${expr([[p, 'x'], [b, '']])} = `, fmt(a * c)), stp(`${add(b)} both sides: ${p}x = `, fmt(p * x)), stp(`Divide both sides by ${p}: x = `, fmt(x))];
      const f1 = F(c - b, p), f2 = F(a * c + b, p);
      if (f1[0] !== x * f1[1]) traps.push({ v: fv(f1), msg: `Multiply both sides by ${a} first, to clear the fraction.` });
      if (f2[0] !== x * f2[1]) traps.push({ v: fv(f2), msg: `To undo ${b > 0 ? `+ ${b}` : `${MI} ${-b}`}, ${b > 0 ? 'subtract' : 'add'} ${Math.abs(b)}.` });
    } else {
      const a = r.int(2, 9), p = r.intEx(2, 9, [a]), t = a / gcd(a, p);
      x = t * r.int(1, Math.max(1, Math.floor(60 / t)));
      const c = p * x / a;
      q = `Solve {f:${p}x|${a}} = ${fmt(c)}.`;
      steps = [stp(`Multiply both sides by ${a}: ${p}x = `, fmt(a * c)), stp(`Divide both sides by ${p}: x = `, fmt(x))];
      const f = F(c * p, a);
      if (f[0] !== x * f[1]) traps.push({ v: fv(f), msg: `Multiply by the number on the bottom (${a}), then divide by the number on top (${p}).` });
    }
    return { p: { kind, x }, q, ans: { type: 'num', v: fmt(x), eq: 'x' }, steps, traps: uniq(fmt(x), traps) };
  } });

  def('eq-frac2', { title: 'Several fractions, or x on the bottom', calc: false, ext: true, make(r) { // E2.5.3: Extended only
    const kind = r.pick(['two', 'twobr', 'twobr', 'xden', 'xtop']);
    const lcm = (a, b) => a * b / gcd(a, b), xb = (b) => expr([[1, 'x'], [b, '']]), add = (n) => (n > 0 ? `Subtract ${n} from both sides` : `Add ${-n} to both sides`);
    const lcmLine = (a, b, L) => `The lowest common multiple of ${a} and ${b} is ${L}.`;
    let q, x, steps, traps = [], g = 0;
    if (kind === 'two') { // x/a ± x/b = c
      let a, b, L, plus, c;
      do {
        [a, b] = r.sample([2, 3, 4, 5, 6], 2); plus = r.chance(0.7); if (!plus && a > b) [a, b] = [b, a];
        L = lcm(a, b); x = L * r.intEx(-3, 4, [0]); c = plus ? x / a + x / b : x / a - x / b;
      } while ((c === 0 || L > 15 || Math.abs(c) > 16) && g++ < 100);
      const A = L / a, B = L / b, k = plus ? A + B : A - B;
      q = `Solve {f:x|${a}} ${plus ? '+' : MI} {f:x|${b}} = ${fmt(c)}.`;
      steps = [{ t: `${lcmLine(a, b, L)} Multiply every term by ${L}: ${expr([[A, 'x']])} ${plus ? '+' : MI} ${expr([[B, 'x']])} = ${fmt(L * c)}` },
        stp(`Collect like terms: ${expr([[k, 'x']])} = `, fmt(L * c))];
      if (k > 1) steps.push(stp(`Divide both sides by ${k}: x = `, fmt(x)));
      traps.push({ v: fv(F(c, k)), msg: `Multiply EVERY term by ${L}, the ${fmt(c)} on the right as well.` });
      if (plus) traps.push({ v: fmt(c * (a + b)), msg: `{f:x|${a}} + {f:x|${b}} is not {f:x|${a + b}}: you cannot add fractions by adding the bottoms. Multiply every term by ${L} instead.` });
    } else if (kind === 'twobr') { // (x + p)/a ± (x + s)/b = c
      let a, b, L, plus, p, s, c, A, B, cst;
      do {
        [a, b] = r.sample([2, 3, 4, 5, 6], 2); plus = r.chance(0.4); if (!plus && a > b) [a, b] = [b, a];
        L = lcm(a, b); A = L / a; B = L / b; p = r.intEx(-6, 9, [0]); s = r.intEx(-6, 9, [0]); x = r.intEx(-5, 15, [0, -p, -s]);
        c = plus ? (x + p) / a + (x + s) / b : (x + p) / a - (x + s) / b; cst = A * p + (plus ? B * s : -B * s);
      } while ((!Number.isInteger(c) || c === 0 || L > 20 || cst === 0) && g++ < 400);
      const sg = plus ? 1 : -1, k = A + sg * B, br = (m, e) => (m === 1 ? `(${e})` : `${m}(${e})`);
      q = `Solve {f:${xb(p)}|${a}} ${plus ? '+' : MI} {f:${xb(s)}|${b}} = ${fmt(c)}.`;
      steps = [{ t: `${lcmLine(a, b, L)} Multiply every term by ${L}, keeping each top in a bracket: ${br(A, xb(p))} ${plus ? '+' : MI} ${br(B, xb(s))} = ${fmt(L * c)}` },
        { t: `Expand the brackets: ${expr([[A, 'x'], [A * p, ''], [sg * B, 'x'], [sg * B * s, '']])} = ${fmt(L * c)}` },
        { t: `Collect like terms: ${expr([[k, 'x'], [cst, '']])} = ${fmt(L * c)}` },
        stp(`${add(cst)}: ${expr([[k, 'x']])} = `, fmt(L * c - cst))];
      if (k > 1) steps.push(stp(`Divide both sides by ${k}: x = `, fmt(x)));
      if (!plus) traps.push({ v: fv(F(L * c - (A * p + B * s), k)), msg: `The minus sign multiplies both terms in the second bracket: ${MI}${br(B, xb(s))} = ${expr([[-B, 'x'], [-B * s, '']])}.` });
      traps.push({ v: fv(F(c - cst, k)), msg: `Multiply EVERY term by ${L}, the ${fmt(c)} on the right as well.` },
        { v: fv(F(L * c - (p + sg * s), k)), msg: `Multiply every term inside each bracket, the numbers as well as the x.` });
    } else if (kind === 'xden') { // k/x = m, or k/(x + p) = m
      const m = r.int(2, 9), y = r.int(1, 12), p = r.chance(0.6) ? r.intEx(-6, 9, [0, y]) : 0, k = m * y;
      x = y - p;
      if (p === 0) {
        q = `Solve {f:${k}|x} = ${m}.`;
        steps = [{ t: `Multiply both sides by x: ${k} = ${m}x` }, stp(`Divide both sides by ${m}: x = `, fmt(x))];
      } else {
        q = `Solve {f:${k}|${xb(p)}} = ${m}.`;
        steps = [{ t: `Multiply both sides by (${xb(p)}), keeping it in a bracket: ${k} = ${m}(${xb(p)})` }, { t: `Expand the bracket: ${k} = ${expr([[m, 'x'], [m * p, '']])}` },
          stp(`${add(m * p)}: `, fmt(k - m * p), null, { a: ` = ${m}x` }), stp(`Divide both sides by ${m}: x = `, fmt(x))];
        traps.push({ v: fv(F(k - p, m)), msg: `The whole of ${xb(p)} is multiplied by ${m}, so keep it in a bracket: ${m}(${xb(p)}).` });
      }
      traps.push({ v: fmt(k * m - p), msg: `x is on the bottom, so multiply both sides by ${p === 0 ? 'x' : `(${xb(p)})`} first, then divide by ${m}.` });
    } else { // (x + p)/x = m
      const m = r.int(2, 6);
      let p; do { x = r.intEx(-6, 9, [0]); p = (m - 1) * x; } while (Math.abs(p) > 30 && g++ < 50);
      q = `Solve {f:${xb(p)}|x} = ${m}.`;
      steps = [{ t: `Multiply both sides by x: ${xb(p)} = ${m}x` }];
      if (m === 2) steps.push(stp('Subtract x from both sides: x = ', fmt(x), null, { a: '' }));
      else steps.push(stp('Subtract x from both sides: ', fmt(p), null, { a: ` = ${m - 1}x` }), stp(`Divide both sides by ${m - 1}: x = `, fmt(x)));
      traps.push({ v: fmt(m - p), msg: `Multiply BOTH sides by x: the ${m} on the right becomes ${m}x.` });
      if (m > 2) traps.push({ v: fv(F(p, m)), msg: `Subtract x from both sides first: ${m}x ${MI} x = ${m - 1}x, so divide by ${m - 1}.` });
    }
    return { p: { kind, x }, q, ans: { type: 'num', v: fmt(x), eq: 'x' }, steps, traps: uniq(fmt(x), traps) };
  } });

  /* =========================================================================================
     N12 Inverse proportion (C1.11), A07 Simultaneous equations, A08 Changing the subject (C2.5), A09 Inequalities (C2.6)
     ========================================================================================= */
  def('prop-inverse', { title: 'Inverse proportion', calc: false, make(r) {
    const kind = r.pick(['groom', 'paint', 'food', 'prize', 'hose', 'drive', 'needed', 'needed']);
    if (kind === 'needed') { // working backwards: the people needed to finish in time, always rounded UP
      const [task, unit] = r.pick([['paint the fences around a sports ground', 'hours'], ['clear the snow from a car park', 'hours'], ['plant the trees in a new reserve', 'days'],
        ['pick all the apples in an orchard', 'days'], ['build a new walking track', 'days']]);
      let N, T, H, g = 0;
      do { N = r.int(2, 8); T = r.int(5, 20); H = r.int(2, T - 1); } while (((N * T) % H === 0 || (N * T * 100) % H !== 0 || Math.ceil(N * T / H) > 30) && g++ < 400);
      const NT = N * T, need = NT / H, up = Math.ceil(need), down = Math.floor(need);
      const q = `It takes ${N} people ${T} ${unit} to ${task}. The job must be finished within ${H} ${unit}. How many people are needed, all working at the same rate?`;
      const steps = [stp(`The job is ${N} × ${T} = `, fmt(NT), null, { a: ` ${unit} of work` }),
        stp(`In ${H} ${unit} that needs ${NT} ÷ ${H} = `, fmt(need), null, { a: ' people' }),
        { t: `You cannot have part of a person, and ${down} people would only do ${down} × ${H} = ${down * H} ${unit} of work, less than ${NT}. So round up.` },
        stp('The number of people needed is ', fmt(up))];
      const traps = [{ v: fmt(need), msg: `You cannot have part of a person. Round ${fmt(need)} up to the next whole number.` },
        { v: fmt(down), msg: `${down} people would only do ${down} × ${H} = ${down * H} ${unit} of work, less than the ${NT} needed. Round up, however small the decimal part.` },
        { v: fmt(NT), msg: `That is the total work. Now divide by the ${H} ${unit} allowed, then round up.` }];
      return { p: { kind, N, T, H }, q, ans: { type: 'num', v: fmt(up), unit: 'people' }, steps, traps: uniq(fmt(up), traps) };
    }
    const C = {
      groom: { N: [2, 3, 4, 5, 6, 8], T: [3, 4, 5, 6, 8, 9, 10, 12], M: [2, 3, 4, 5, 6, 8, 10], unit: 'hours',
        q: (N, T, M) => `It takes ${N} snow groomers ${T} hours to groom all the runs at a ski field. How long would it take ${M} groomers, working at the same rate?`,
        one: (N, T) => `One groomer would take ${N} × ${T} = `, many: (M, NT) => `${M} groomers take ${NT} ÷ ${M} = `, ways: ['more groomers means less time', 'fewer groomers means more time'] },
      paint: { N: [2, 3, 4, 5, 6], T: [2, 3, 4, 5, 6, 8, 9, 10, 12], M: [2, 3, 4, 5, 6, 8], unit: 'days',
        q: (N, T, M) => `It takes ${N} people ${T} days to paint a house. How many days would it take ${M} people, working at the same rate?`,
        one: (N, T) => `One person would take ${N} × ${T} = `, many: (M, NT) => `${M} people take ${NT} ÷ ${M} = `, ways: ['more people means less time', 'fewer people means more time'] },
      food: { N: [3, 4, 5, 6, 8, 9, 10], T: [4, 5, 6, 8, 9, 10, 12, 15], M: [2, 3, 4, 5, 6, 8, 10, 12], unit: 'days',
        q: (N, T, M) => `A tramping group has enough food to last ${N} people for ${T} days. How many days would the same food last ${M} people?`,
        one: (N, T) => `For one person the food would last ${N} × ${T} = `, many: (M, NT) => `For ${M} people it lasts ${NT} ÷ ${M} = `, ways: ['more people means the food lasts fewer days', 'fewer people means the food lasts longer'] },
      prize: { N: [3, 4, 5, 6, 8, 9, 10], T: [20, 24, 30, 36, 40, 45, 50, 60, 72, 90, 120, 150], M: [2, 3, 4, 5, 6, 8, 9, 10, 12], unit: '$',
        q: (N, T, M) => `A prize is shared equally between ${N} people, and each gets $${T}. How much would each person get if the same prize were shared equally between ${M} people?`,
        one: (N, T) => `The whole prize is ${N} × $${T} = $`, many: (M, NT) => `Shared between ${M} people, that is $${NT} ÷ ${M} = $`, ways: ['more people means less each', 'fewer people means more each'] },
      hose: { N: [2, 3, 4, 5, 6], T: [10, 12, 15, 18, 20, 24, 30, 36, 40, 45, 60], M: [2, 3, 4, 5, 6, 8], unit: 'minutes',
        q: (N, T, M) => `Using ${N} hoses, a tank fills in ${T} minutes. How long would it take to fill using ${M} hoses of the same kind?`,
        one: (N, T) => `With one hose it would take ${N} × ${T} = `, many: (M, NT) => `With ${M} hoses it takes ${NT} ÷ ${M} = `, ways: ['more hoses means less time', 'fewer hoses means more time'] },
      drive: { N: [40, 50, 60, 70, 80, 90, 100], T: [2, 3, 4, 5, 6], M: [40, 50, 60, 70, 80, 90, 100], unit: 'hours',
        q: (N, T, M) => `A drive takes ${T} hours at an average speed of ${N} km/h. How long would it take at ${M} km/h?`,
        one: (N, T) => `The distance is ${N} × ${T} = `, many: (M, NT) => `At ${M} km/h it takes ${NT} ÷ ${M} = `, ways: ['going faster means less time', 'going slower means more time'] },
    }[kind];
    let N, T, M, g = 0;
    do { N = r.pick(C.N); T = r.pick(C.T); M = r.pick(C.M); } while ((M === N || (N * T) % M !== 0 || N * T < 2 * M) && g++ < 400); // an answer of at least 2: never "1 hours"
    const NT = N * T, res = NT / M, money = C.unit === '$', U = money ? '' : ` ${C.unit}`;
    const steps = [stp(C.one(N, T), fmt(NT), null, { a: kind === 'drive' ? ' km' : U }), stp(C.many(M, NT), fmt(res), null, { a: U })];
    const traps = [{ v: fmt(NT), msg: `That is the ${kind === 'prize' ? 'whole prize' : kind === 'drive' ? 'distance in km' : 'amount for one'}. Now divide by ${M}.` }];
    if ((T * M) % N === 0) traps.push({ v: fmt(T * M / N), msg: `That is direct proportion. Here the amounts go opposite ways (${C.ways[M > N ? 0 : 1]}), so multiply first, then divide.` });
    if (T + N - M > 0) traps.push({ v: fmt(T + N - M), msg: 'Proportion works by multiplying and dividing, not by adding or taking away the difference.' });
    const ans = money ? { type: 'num', v: fmt(res), money: true } : { type: 'num', v: fmt(res), unit: C.unit };
    return { p: { kind, N, T, M }, q: C.q(N, T, M), ans, steps, traps: uniq(fmt(res), traps) };
  } });

  def('sim-eq', { title: 'Simultaneous equations', calc: false, make(r) {
    const kind = r.pick(['add', 'sub', 'scale', 'scale', 'subst', 'both']);
    const E = (a, b, c) => expr([[a, 'x'], [b, 'y'], [c || 0, '']]), add = (n) => (n > 0 ? `Subtract ${n} from` : `Add ${-n} to`);
    const div = (k, v, letter) => (k > 1 ? [stp(`Divide both sides by ${k}: ${letter} = `, fmt(v))] : []);
    let x, y, e1, e2, steps, g = 0;
    if (kind === 'add') {
      const a1 = r.int(1, 5), a2 = r.int(1, 5), b = r.int(1, 5); x = r.intEx(-4, 9, [0]); y = r.intEx(-4, 9, [0]);
      const c1 = a1 * x + b * y, c2 = a2 * x - b * y;
      e1 = `${E(a1, b)} = ${fmt(c1)}`; e2 = `${E(a2, -b)} = ${fmt(c2)}`;
      steps = [stp(`Add the two equations, so the y terms cancel: ${E(a1 + a2, 0)} = ${fmt(c1)} + ${br(c2)} = `, fmt(c1 + c2)), ...div(a1 + a2, x, 'x'),
        stp(`Put x = ${fmt(x)} into ${e1}: ${E(0, b)} = ${fmt(c1)} ${MI} ${br(a1 * x)} = `, fmt(b * y)), ...div(b, y, 'y')];
    } else if (kind === 'sub') {
      const a = r.int(1, 5), b1 = r.int(2, 6), b2 = r.intEx(-3, b1 - 1, [0]); x = r.intEx(-4, 9, [0]); y = r.intEx(-4, 9, [0]);
      const c1 = a * x + b1 * y, c2 = a * x + b2 * y;
      e1 = `${E(a, b1)} = ${fmt(c1)}`; e2 = `${E(a, b2)} = ${fmt(c2)}`;
      steps = [stp(`Subtract the second equation from the first, so the x terms cancel: ${E(0, b1 - b2)} = ${fmt(c1)} ${MI} ${br(c2)} = `, fmt(c1 - c2)), ...div(b1 - b2, y, 'y'),
        stp(`Put y = ${fmt(y)} into ${e2}: ${E(a, 0)} = ${fmt(c2)} ${MI} ${br(b2 * y)} = `, fmt(a * x)), ...div(a, x, 'x')];
    } else if (kind === 'scale') {
      let a1, k, b1, b2, d;
      do { a1 = r.int(1, 3); k = r.int(2, 4); b1 = r.intEx(-3, 4, [0]); b2 = r.intEx(-4, 5, [0]); d = k * b1 - b2; x = r.intEx(-4, 9, [0]); y = r.intEx(-4, 9, [0]); }
      while ((d === 0 || Math.abs(d) > 9 || k * a1 > 9) && g++ < 400);
      const c1 = a1 * x + b1 * y, c2 = k * a1 * x + b2 * y;
      e1 = `${E(a1, b1)} = ${fmt(c1)}`; e2 = `${E(k * a1, b2)} = ${fmt(c2)}`;
      steps = [{ t: `Multiply the first equation by ${k}, so both have ${E(k * a1, 0)}: ${E(k * a1, k * b1)} = ${fmt(k * c1)}` },
        stp(d > 0 ? `Subtract the second equation from this one: ${E(0, d)} = ${fmt(k * c1)} ${MI} ${br(c2)} = ` : `Subtract this from the second equation: ${E(0, -d)} = ${fmt(c2)} ${MI} ${br(k * c1)} = `, fmt(Math.abs(d) * y)),
        ...div(Math.abs(d), y, 'y'),
        stp(`Put y = ${fmt(y)} into ${e1}: ${E(a1, 0)} = ${fmt(c1)} ${MI} ${br(b1 * y)} = `, fmt(a1 * x)), ...div(a1, x, 'x')];
    } else if (kind === 'both') { // multiply BOTH equations: no whole-number multiple of one equation matches the x or the y terms
      const nd = (p, q) => p % q !== 0 && q % p !== 0, lcm = (p, q) => p * q / gcd(p, q);
      let a1, a2, b1, b2, L, k1, k2;
      do {
        a1 = r.int(2, 5); a2 = r.int(2, 5); b1 = r.int(2, 5); b2 = r.int(2, 5) * (r.chance(0.5) ? 1 : -1); x = r.intEx(-4, 7, [0]); y = r.intEx(-4, 7, [0]);
        L = lcm(b1, Math.abs(b2)); k1 = L / b1; k2 = L / Math.abs(b2);
      } while ((!nd(a1, a2) || !nd(b1, Math.abs(b2)) || a1 * b2 === a2 * b1 || L > 20 || Math.abs(k1 * (a1 * x + b1 * y)) > 150 || Math.abs(k2 * (a2 * x + b2 * y)) > 150
        || gcd(gcd(a1, b1), a1 * x + b1 * y) !== 1 || gcd(gcd(a2, b2), a2 * x + b2 * y) !== 1) && g++ < 400); // and neither equation can simply be divided down first
      const c1 = a1 * x + b1 * y, c2 = a2 * x + b2 * y, opp = b2 < 0, A = opp ? k1 * a1 + k2 * a2 : k1 * a1 - k2 * a2;
      e1 = `${E(a1, b1)} = ${fmt(c1)}`; e2 = `${E(a2, b2)} = ${fmt(c2)}`;
      steps = [{ t: `Multiplying one equation by a whole number cannot make the x terms or the y terms match, so multiply both. Multiply the first equation by ${k1}: ${E(k1 * a1, k1 * b1)} = ${fmt(k1 * c1)}` },
        { t: `Multiply the second equation by ${k2}: ${E(k2 * a2, k2 * b2)} = ${fmt(k2 * c2)}` },
        stp(opp ? `Add the two new equations, so the y terms cancel: ${E(A, 0)} = ${fmt(k1 * c1)} + ${br(k2 * c2)} = `
          : A > 0 ? `Subtract the second new equation from the first, so the y terms cancel: ${E(A, 0)} = ${fmt(k1 * c1)} ${MI} ${br(k2 * c2)} = `
            : `Subtract the first new equation from the second, so the y terms cancel: ${E(-A, 0)} = ${fmt(k2 * c2)} ${MI} ${br(k1 * c1)} = `, fmt(Math.abs(A) * x)),
        ...div(Math.abs(A), x, 'x'),
        stp(`Put x = ${fmt(x)} into ${e1}: ${E(0, b1)} = ${fmt(c1)} ${MI} ${br(a1 * x)} = `, fmt(b1 * y)), ...div(b1, y, 'y')];
    } else {
      let m, c, a, b, d;
      do { m = r.int(1, 4); c = r.intEx(-6, 8, [0]); a = r.int(1, 5); b = r.int(1, 3); x = r.intEx(-4, 8, [0]); y = m * x + c; d = a * x + b * y; } while ((y === 0 || Math.abs(y) > 30) && g++ < 400);
      e1 = `y = ${expr([[m, 'x'], [c, '']])}`; e2 = `${E(a, b)} = ${fmt(d)}`;
      steps = [{ t: `Replace y in the second equation with ${expr([[m, 'x'], [c, '']])}: ${E(a, 0)} + ${b === 1 ? '' : b}(${expr([[m, 'x'], [c, '']])}) = ${fmt(d)}` },
        { t: `Expand and collect like terms: ${expr([[a + b * m, 'x'], [b * c, '']])} = ${fmt(d)}` },
        stp(`${add(b * c)} both sides: ${E(a + b * m, 0)} = `, fmt(d - b * c)), ...div(a + b * m, x, 'x'),
        stp(`Put x = ${fmt(x)} into ${e1}: y = ${m === 1 ? fmt(x) : `${m} × ${br(x)}`} ${c > 0 ? '+' : MI} ${Math.abs(c)} = `, fmt(y))];
    }
    steps.push(stp('So the solution is ', `${fmt(x)}, ${fmt(y)}`, 'pair'));
    return { p: { kind, x, y }, q: `Solve the simultaneous equations **${e1}** and **${e2}**.`, ans: { type: 'pair', v: `${fmt(x)}, ${fmt(y)}` }, steps, traps: [] };
  } });

  // Core rearranging (C2.5.4): the subject appears once and is not squared or under a root
  const SUBJ = [
    { f: 'y = mx + c', s: 'x', right: 'x = {f:y − c|m}', wrongs: [['x = {f:y + c|m}', 'To undo + c, SUBTRACT c from both sides.'], ['x = {f:y|m} − c', 'Undo in reverse order: + c was done last, so take c off first, then divide by m.'], ['x = m(y − c)', 'x is multiplied by m, so undo it by DIVIDING by m.']],
      steps: ['Subtract c from both sides: y − c = mx.', 'Divide both sides by m: x = {f:y − c|m}.'] },
    { f: 'A = {f:bh|2}', s: 'h', right: 'h = {f:2A|b}', wrongs: [['h = {f:A|2b}', 'The 2 is dividing, so undo it by MULTIPLYING both sides by 2.'], ['h = 2Ab', 'h is multiplied by b, so undo it by dividing by b.'], ['h = {f:b|2A}', 'That is upside down. 2A = bh, so h = 2A ÷ b.']],
      steps: ['Multiply both sides by 2: 2A = bh.', 'Divide both sides by b: h = {f:2A|b}.'] },
    { f: 'P = 2(a + b)', s: 'b', right: 'b = {f:P|2} − a', wrongs: [['b = {f:P − a|2}', 'P = 2a + 2b, so the a is doubled too. Divide by 2 first to get {f:P|2} = a + b, or take away 2a, not a: P − 2a = 2b.'], ['b = {f:P|2} + a', 'a is added to b, so undo it by SUBTRACTING a.'], ['b = 2P − a', 'The bracket is multiplied by 2, so undo it by dividing P by 2.']],
      steps: ['Divide both sides by 2: {f:P|2} = a + b.', 'Subtract a from both sides: b = {f:P|2} − a.', 'If you expanded the bracket first, you got b = {f:P − 2a|2}. That is the same formula, because the fraction line divides every term on top.'],
      alt: { right: 'b = {f:P − 2a|2}', steps: ['Expand the bracket: P = 2a + 2b.', 'Subtract 2a from both sides: P − 2a = 2b.', 'Divide both sides by 2: b = {f:P − 2a|2}.', 'If you divided by 2 first, you got b = {f:P|2} − a. That is the same formula, because the fraction line divides every term on top.'] } },
    { f: 'F = {f:9C|5} + 32', s: 'C', right: 'C = {f:5(F − 32)|9}', wrongs: [['C = {f:5F|9} − 32', 'Undo in reverse order: + 32 was done last, so subtract 32 FIRST.'], ['C = {f:9(F − 32)|5}', 'C is multiplied by 9 and divided by 5, so undo that by multiplying by 5 and dividing by 9.'], ['C = {f:5(F + 32)|9}', 'To undo + 32, SUBTRACT 32.']],
      steps: ['Subtract 32 from both sides: F − 32 = {f:9C|5}.', 'Multiply both sides by 5: 5(F − 32) = 9C.', 'Divide both sides by 9: C = {f:5(F − 32)|9}.'] },
    { f: 'A = {f:(a + b)h|2}', s: 'h', right: 'h = {f:2A|a + b}', wrongs: [['h = {f:2A|a} + b', 'h is multiplied by the whole bracket (a + b), so divide by all of it.'], ['h = {f:A|2(a + b)}', 'The 2 is dividing, so undo it by MULTIPLYING both sides by 2.'], ['h = 2A − (a + b)', 'h is multiplied by (a + b), so undo it by DIVIDING, not subtracting.']],
      steps: ['Multiply both sides by 2: 2A = (a + b)h.', 'Divide both sides by (a + b): h = {f:2A|a + b}.'] },
    { f: 'V = πr²h', s: 'h', right: 'h = {f:V|πr²}', wrongs: [['h = V − πr²', 'h is multiplied by πr², so undo it by DIVIDING, not subtracting.'], ['h = Vπr²', 'h is multiplied by πr², so divide by it.'], ['h = {f:πr²|V}', 'That is upside down. V = πr²h, so h = V ÷ πr².']],
      steps: ['h is multiplied by πr². Divide both sides by πr²: h = {f:V|πr²}.'] },
    { f: 'E = {f:mv²|2}', s: 'm', right: 'm = {f:2E|v²}', wrongs: [['m = {f:E|2v²}', 'The 2 is dividing, so undo it by MULTIPLYING both sides by 2.'], ['m = 2Ev²', 'm is multiplied by v², so undo it by dividing by v².'], ['m = {f:2E|v}', 'm is multiplied by v², not v, so divide by v².']],
      steps: ['Multiply both sides by 2: 2E = mv².', 'Divide both sides by v²: m = {f:2E|v²}.'] },
    { f: 's = {f:d|t}', s: 't', right: 't = {f:d|s}', wrongs: [['t = ds', 'Multiply both sides by t first (st = d), then divide by s.'], ['t = {f:s|d}', 'That is upside down. st = d, so t = d ÷ s.'], ['t = d − s', 'd is divided by t, so undo it by multiplying, then dividing.']],
      steps: ['Multiply both sides by t: st = d.', 'Divide both sides by s: t = {f:d|s}.'] },
    { f: 'v = u + at', s: 'a', right: 'a = {f:v − u|t}', wrongs: [['a = {f:v + u|t}', 'To undo + u, SUBTRACT u from both sides.'], ['a = {f:v|t} − u', 'Undo in reverse order: subtract u first, then divide by t.'], ['a = t(v − u)', 'a is multiplied by t, so undo it by DIVIDING by t.']],
      steps: ['Subtract u from both sides: v − u = at.', 'Divide both sides by t: a = {f:v − u|t}.'] },
  ];
  def('subject2', { title: 'Rearranging formulas', calc: false, make(r) {
    let S = r.pick(SUBJ.concat(['k']));
    if (S === 'k') { // k = n(m − p) with a number n
      const n = r.int(2, 9);
      S = { f: `k = ${n}(m ${MI} p)`, s: 'm', right: `m = {f:k|${n}} + p`, wrongs: [[`m = {f:k|${n}} ${MI} p`, 'p is subtracted from m, so undo it by ADDING p.'], [`m = {f:k + p|${n}}`, `k = ${n}m ${MI} ${n}p, so the p is multiplied by ${n} too. Divide by ${n} first to get {f:k|${n}} = m ${MI} p, or add ${n}p, not p: k + ${n}p = ${n}m.`], [`m = ${n}k + p`, `The bracket is multiplied by ${n}, so undo it by dividing by ${n}.`]],
        steps: [`Divide both sides by ${n}: {f:k|${n}} = m ${MI} p.`, `Add p to both sides: m = {f:k|${n}} + p.`, `If you expanded the bracket first, you got m = {f:k + ${n}p|${n}}. That is the same formula, because the fraction line divides every term on top.`],
        alt: { right: `m = {f:k + ${n}p|${n}}`, steps: [`Expand the bracket: k = ${n}m ${MI} ${n}p.`, `Add ${n}p to both sides: k + ${n}p = ${n}m.`, `Divide both sides by ${n}: m = {f:k + ${n}p|${n}}.`, `If you divided by ${n} first, you got m = {f:k|${n}} + p. That is the same formula, because the fraction line divides every term on top.`] } };
    }
    if (S.alt && r.chance(0.5)) S = { ...S, right: S.alt.right, steps: S.alt.steps }; // both ways round are right, so half the time the right option is the expand-first form
    const opts = r.shuffle([S.right].concat(S.wrongs.map((w) => w[0])));
    return { p: { f: S.f }, q: `Make ${S.s} the subject of ${S.f}.`, ans: { type: 'choice', options: opts, answer: opts.indexOf(S.right) },
      steps: S.steps.map((t) => ({ t })), traps: S.wrongs.map((w) => ({ v: opts.indexOf(w[0]), msg: w[1] })) };
  } });

  def('subject-use', { title: 'Rearranging, then substituting', calc: false, make(r) {
    const kind = r.pick(['mxc', 'tri', 'perim', 'temp', 'speed', 'suvat', 'energy']);
    let f, s, given, steps, res, g = 0;
    if (kind === 'mxc') {
      let m, c, x; do { m = r.int(2, 9); c = r.intEx(-9, 15, [0]); x = r.intEx(-5, 12, [0]); } while (m * x + c === 0 && g++ < 50);
      const y = m * x + c; res = x; f = 'y = mx + c'; s = 'x'; given = `y = ${fmt(y)}, m = ${m} and c = ${fmt(c)}`;
      steps = [{ t: 'Subtract c from both sides: y − c = mx.' }, { t: 'Divide both sides by m: x = {f:y − c|m}.' }, stp(`So x = (${fmt(y)} ${MI} ${br(c)}) ÷ ${m} = `, fmt(x))];
    } else if (kind === 'tri') {
      const b = r.int(2, 15), h = r.int(2, 20); res = h; f = 'A = {f:bh|2}'; s = 'h'; given = `A = ${fmt(b * h / 2)} and b = ${b}`;
      steps = [{ t: 'Multiply both sides by 2: 2A = bh.' }, { t: 'Divide both sides by b: h = {f:2A|b}.' }, stp(`So h = 2 × ${fmt(b * h / 2)} ÷ ${b} = `, fmt(h))];
    } else if (kind === 'perim') {
      const a = r.int(2, 20), b = r.int(2, 20); res = b; f = 'P = 2(a + b)'; s = 'b'; given = `P = ${2 * (a + b)} and a = ${a}`;
      steps = [{ t: 'Divide both sides by 2: {f:P|2} = a + b.' }, { t: 'Subtract a from both sides: b = {f:P|2} − a.' }, stp(`So b = ${2 * (a + b)} ÷ 2 ${MI} ${a} = `, fmt(b))];
    } else if (kind === 'temp') {
      const C0 = 5 * r.int(-4, 20); res = C0; f = 'F = {f:9C|5} + 32'; s = 'C'; const F0 = 9 * C0 / 5 + 32; given = `F = ${fmt(F0)}`;
      steps = [{ t: 'Subtract 32 from both sides: F − 32 = {f:9C|5}.' }, { t: 'Multiply both sides by 5: 5(F − 32) = 9C.' }, { t: 'Divide both sides by 9: C = {f:5(F − 32)|9}.' }, stp(`So C = 5 × (${fmt(F0)} ${MI} 32) ÷ 9 = `, fmt(C0))];
    } else if (kind === 'speed') {
      const sp = r.pick([4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80]), t = r.int(2, 9); res = t; f = 's = {f:d|t}'; s = 't'; given = `d = ${sp * t} and s = ${sp}`;
      steps = [{ t: 'Multiply both sides by t: st = d.' }, { t: 'Divide both sides by s: t = {f:d|s}.' }, stp(`So t = ${sp * t} ÷ ${sp} = `, fmt(t))];
    } else if (kind === 'suvat') {
      let u, a, t; do { u = r.int(0, 20); a = r.intEx(-5, 9, [0]); t = r.int(2, 10); } while ((u + a * t < 0) && g++ < 50);
      const v = u + a * t; res = a; f = 'v = u + at'; s = 'a'; given = `v = ${fmt(v)}, u = ${u} and t = ${t}`;
      steps = [{ t: 'Subtract u from both sides: v − u = at.' }, { t: 'Divide both sides by t: a = {f:v − u|t}.' }, stp(`So a = (${fmt(v)} ${MI} ${u}) ÷ ${t} = `, fmt(a))];
    } else {
      const m = r.int(2, 12), v = r.int(2, 10); res = m; f = 'E = {f:mv²|2}'; s = 'm'; const E0 = m * v * v / 2; given = `E = ${fmt(E0)} and v = ${v}`;
      steps = [{ t: 'Multiply both sides by 2: 2E = mv².' }, { t: 'Divide both sides by v²: m = {f:2E|v²}.' }, stp(`So m = 2 × ${fmt(E0)} ÷ ${v}² = `, fmt(m))];
    }
    return { p: { kind }, q: `Make ${s} the subject of ${f}. Then find ${s} when ${given}.`, ans: { type: 'num', v: fmt(res) }, steps, traps: [] };
  } });

  const LE = '≤', GE = '≥';
  const nlEnd = (v, closed) => `${fmt(v)}${closed ? 'c' : 'o'}`;
  def('ineq-list', { title: 'Integers in an inequality', calc: false, make(r) {
    const a = r.int(-8, 5), b = a + r.int(2, 6), ca = r.chance(0.5), cb = r.chance(0.5), line = r.chance(0.4);
    const sym = (c) => (c ? LE : '<'), list = (lo, hi) => { const o = []; for (let k = lo; k <= hi; k++) o.push(fmt(k)); return o.join(', '); };
    const lo = ca ? a : a + 1, hi = cb ? b : b - 1;
    const q = line ? `List the integers in the inequality shown on the number line. {nl:${fmt(a - 2)},${fmt(b + 2)}|${nlEnd(a, ca)}|${nlEnd(b, cb)}}`
      : `List the integers that satisfy ${fmt(a)} ${sym(ca)} x ${sym(cb)} ${fmt(b)}.`;
    const say = (v, closed, left) => (line ? `The ${closed ? 'closed' : 'open'} circle at ${fmt(v)} means ${fmt(v)} ${closed ? 'is' : 'is not'} included.`
      : closed ? `${left ? `${fmt(v)} ${LE} x` : `x ${LE} ${fmt(v)}`} means x can equal ${fmt(v)}, so ${fmt(v)} is included.`
        : `${left ? `${fmt(v)} < x` : `x < ${fmt(v)}`} means x cannot equal ${fmt(v)}, so ${fmt(v)} is not included.`);
    const steps = [{ t: say(a, ca, true) }, { t: say(b, cb, false) }, stp('So the integers are ', list(lo, hi), 'list')];
    const traps = [];
    const why = (v, closed) => (line ? (closed ? `A closed circle means the number IS included, so ${fmt(v)} belongs in the list.` : `An open circle means the number is NOT included, so leave ${fmt(v)} out.`)
      : closed ? `${LE} means "less than or equal to", so ${fmt(v)} itself is included.` : `< means "less than", not equal to, so ${fmt(v)} itself is not included.`);
    traps.push({ v: list(ca ? a + 1 : a, hi), msg: why(a, ca) }, { v: list(lo, cb ? b - 1 : b), msg: why(b, cb) });
    return { p: { a, b, ca, cb, line }, q, ans: { type: 'list', v: list(lo, hi) }, steps, traps: traps.filter((t) => t.v && t.v !== list(lo, hi)) };
  } });

  def('ineq-write', { title: 'Writing inequalities', calc: false, make(r) {
    const kind = r.pick(['one', 'one', 'two', 'words']);
    let q, right, opts, traps = [], steps;
    if (kind === 'one') {
      const k = r.int(-6, 8), up = r.chance(0.5), closed = r.chance(0.5);
      const mk = (u, c) => `x ${u ? (c ? GE : '>') : (c ? LE : '<')} ${fmt(k)}`;
      right = mk(up, closed); opts = r.shuffle([mk(true, true), mk(true, false), mk(false, true), mk(false, false)]);
      q = `Which inequality is shown on the number line? {nl:${fmt(k - 4)},${fmt(k + 4)}|${up ? nlEnd(k, closed) : '*'}|${up ? '*' : nlEnd(k, closed)}}`;
      traps = [{ v: opts.indexOf(mk(up, !closed)), msg: closed ? 'A closed (filled) circle means the number IS included, so use ≤ or ≥.' : 'An open circle means the number is NOT included, so use < or >.' },
        { v: opts.indexOf(mk(!up, closed)), msg: `The arrow points ${up ? 'right, towards bigger numbers, so x is greater than' : 'left, towards smaller numbers, so x is less than'} ${fmt(k)}.` },
        { v: opts.indexOf(mk(!up, !closed)), msg: `Check the direction (the arrow points ${up ? 'right' : 'left'}) and the circle (${closed ? 'closed, so included' : 'open, so not included'}).` }];
      steps = [{ t: `The arrow points ${up ? 'right, so x is greater than' : 'left, so x is less than'} ${fmt(k)}.` }, { t: `The circle is ${closed ? 'closed, so ' + fmt(k) + ' is included' : 'open, so ' + fmt(k) + ' is not included'}.` }, stp('So the inequality is ', right, 'text')];
    } else if (kind === 'two') {
      const a = r.int(-6, 4), b = a + r.int(2, 6), ca = r.chance(0.5), cb = r.chance(0.5);
      const mk = (x1, x2) => `${fmt(a)} ${x1 ? LE : '<'} x ${x2 ? LE : '<'} ${fmt(b)}`;
      right = mk(ca, cb); opts = r.shuffle([mk(true, true), mk(true, false), mk(false, true), mk(false, false)]);
      q = `Which inequality is shown on the number line? {nl:${fmt(a - 2)},${fmt(b + 2)}|${nlEnd(a, ca)}|${nlEnd(b, cb)}}`;
      const msg = `Check each circle: open means not included (<), closed means included (${LE}). Here ${fmt(a)} is ${ca ? '' : 'not '}included and ${fmt(b)} is ${cb ? '' : 'not '}included.`;
      traps = opts.map((o, i) => ({ v: i, msg })).filter((t) => opts[t.v] !== right);
      steps = [{ t: `The circle at ${fmt(a)} is ${ca ? 'closed, so x can equal ' + fmt(a) : 'open, so x cannot equal ' + fmt(a)}.` }, { t: `The circle at ${fmt(b)} is ${cb ? 'closed, so x can equal ' + fmt(b) : 'open, so x cannot equal ' + fmt(b)}.` }, stp('So the inequality is ', right, 'text')];
    } else {
      const W = r.pick([
        ['A ride is only for people at least K cm tall. Which inequality describes the height, h cm, of a person allowed on the ride?', 'h', true, true, '"At least K" means K or more, so K is included.', () => 10 * r.int(10, 14)],
        ['A lift can carry at most K kg. Which inequality describes a load of m kg that the lift can carry?', 'm', false, true, '"At most K" means K or less, so K is included.', () => 50 * r.int(6, 20)],
        ['A bag must weigh less than K kg to go in the cabin of a plane. Which inequality describes the mass, m kg, of a bag allowed in the cabin?', 'm', false, false, '"Less than K" does not include K itself.', () => r.int(7, 12)],
        ['A school trip needs more than K students to go ahead. Which inequality describes the number of students, n, when the trip goes ahead?', 'n', true, false, '"More than K" does not include K itself.', () => r.int(10, 30)],
        ['A phone plan gives you no more than K GB of data a month. Which inequality describes the data, d GB, you can use in a month?', 'd', false, true, '"No more than K" means K or less, so K is included.', () => r.pick([2, 5, 8, 10, 20, 40, 50])],
        ['To enter a race you must be no younger than K. Which inequality describes the age, a years, of someone who can enter?', 'a', true, true, '"No younger than K" means K or older, so K is included.', () => r.int(12, 18)],
      ]);
      const [txt, L, up, closed, why, kf] = W, K = fmt(kf());
      const mk = (u, c) => `${L} ${u ? (c ? GE : '>') : (c ? LE : '<')} ${K}`;
      right = mk(up, closed); opts = r.shuffle([mk(true, true), mk(true, false), mk(false, true), mk(false, false)]);
      q = txt.replace(/K/g, K);
      traps = [{ v: opts.indexOf(mk(up, !closed)), msg: why.replace(/K/g, K) }, { v: opts.indexOf(mk(!up, closed)), msg: `That points the wrong way: ${L} has to be ${up ? 'bigger' : 'smaller'} than ${K}, or equal to it if ${K} is allowed.` }];
      steps = [{ t: why.replace(/K/g, K) }, stp('So the inequality is ', right, 'text')];
    }
    return { p: { kind }, q, ans: { type: 'choice', options: opts, answer: opts.indexOf(right) }, steps, traps: traps.filter((t) => t.v >= 0 && t.v !== opts.indexOf(right)) };
  } });

  /* ---------- A10 (Extended): solving inequalities, the integers in them, and points in a region ---------- */
  const FLIP = { '<': '>', '>': '<', [LE]: GE, [GE]: LE }; // what a sign becomes when both sides are divided by a negative number
  const SWAP = { '<': LE, [LE]: '<', '>': GE, [GE]: '>' }; // strict and inclusive mixed up
  const IWORD = { '<': 'less than', [LE]: 'less than or equal to', '>': 'greater than', [GE]: 'greater than or equal to' };
  const strictS = (s) => s === '<' || s === '>';
  const undo = (b, what) => (b > 0 ? `Subtract ${b} from ${what}` : `Add ${-b} to ${what}`);
  const undoMsg = (b) => (b > 0 ? `To undo + ${b}, subtract ${b} from both sides.` : `To undo ${MI} ${-b}, add ${-b} to both sides.`);
  const holds = (a, s, b) => (s === '<' ? a < b : s === LE ? a <= b : s === '>' ? a > b : a >= b);
  function pickIneq(r, right, cands) { // the right answer and up to three wrong ones, each from a named mistake
    const seen = new Set([right]), wrong = cands.filter((c) => c && !seen.has(c.o) && seen.add(c.o)).slice(0, 3);
    const opts = r.shuffle([right, ...wrong.map((c) => c.o)]);
    return { ans: { type: 'choice', options: opts, answer: opts.indexOf(right) }, traps: wrong.map((c) => ({ v: opts.indexOf(c.o), msg: c.msg })) };
  }
  def('ineq-solve', { title: 'Solving inequalities', calc: false, ext: true, make(r) {
    const kind = r.pick(['one', 'one', 'neg', 'both', 'both', 'double']);
    const SY = ['<', LE, '>', GE];
    let q, right, steps, cands, g = 0;
    if (kind === 'one') {
      const a = r.int(2, 9), k = r.int(-6, 12), b = r.intEx(-15, 15, [0]), S = r.pick(SY), c = a * k + b;
      q = `Solve ${expr([[a, 'x'], [b, '']])} ${S} ${fmt(c)}.`;
      right = `x ${S} ${fmt(k)}`;
      steps = [stp(`${undo(b, 'both sides')}: ${a}x ${S} `, fmt(c - b)), { t: `Divide both sides by ${a}. ${a} is positive, so the sign stays as it is.` }, stp('So ', right, 'text')];
      cands = [
        { o: `x ${FLIP[S]} ${fmt(k)}`, msg: `Dividing by a positive number (${a}) keeps the sign as it is. Only multiplying or dividing by a negative number reverses it.` },
        { o: `x ${S} ${fmt(c - b)}`, msg: `${a}x ${S} ${fmt(c - b)} is right so far. Now divide both sides by ${a}.` },
        (c + b) % a === 0 && { o: `x ${S} ${fmt((c + b) / a)}`, msg: undoMsg(b) },
        { o: `x ${SWAP[S]} ${fmt(k)}`, msg: `Keep the sign from the question. ${S} ${strictS(S) ? 'does not include the number itself, so the answer does not either' : 'includes the number itself, so the answer does too'}.` },
      ];
    } else if (kind === 'neg') {
      const a = r.int(2, 6), k = r.intEx(-8, 8, [0]), b = r.int(1, 20), S = r.pick(SY), c = b - a * k;
      q = `Solve ${b} ${MI} ${a}x ${S} ${fmt(c)}.`;
      right = `x ${FLIP[S]} ${fmt(k)}`;
      steps = [stp(`Subtract ${b} from both sides: ${MI}${a}x ${S} `, fmt(c - b)), { t: `Divide both sides by ${MI}${a}. Dividing by a negative number reverses the sign, so ${S} becomes ${FLIP[S]}.` }, stp('So ', right, 'text')];
      cands = [
        { o: `x ${S} ${fmt(k)}`, msg: `You divided by ${MI}${a}, a negative number, so the sign must reverse: ${S} becomes ${FLIP[S]}.` },
        { o: `x ${FLIP[S]} ${fmt(-k)}`, msg: `Check the sign of the number. ${fmt(c - b)} ÷ (${MI}${a}) = ${fmt(k)}.` },
        { o: `x ${SWAP[FLIP[S]]} ${fmt(k)}`, msg: `Reversing turns ${S} into ${FLIP[S]}. ${strictS(S) ? 'It is still strict, so the number itself is still not included.' : 'It still includes the number itself.'}` },
      ];
    } else if (kind === 'both') {
      const left = r.chance(0.6), S = r.pick(SY);
      let a, b, c, d, k;
      do {
        k = r.int(-6, 10); b = r.intEx(-12, 12, [0]);
        if (left) { a = r.int(4, 9); c = r.int(1, a - 2); d = (a - c) * k + b; } else { a = r.int(1, 5); c = a + r.int(2, 5); d = b - (c - a) * k; }
      } while ((d === 0 || Math.abs(d) > 60) && g++ < 100);
      q = `Solve ${expr([[a, 'x'], [b, '']])} ${S} ${expr([[c, 'x'], [d, '']])}.`;
      if (left) {
        const m = a - c;
        right = `x ${S} ${fmt(k)}`;
        steps = [{ t: `Subtract ${term(c, 'x', true)} from both sides: ${expr([[m, 'x'], [b, '']])} ${S} ${fmt(d)}.` }, stp(`${undo(b, 'both sides')}: ${m}x ${S} `, fmt(d - b)),
          { t: `Divide both sides by ${m}. ${m} is positive, so the sign stays as it is.` }, stp('So ', right, 'text')];
        cands = [
          { o: `x ${FLIP[S]} ${fmt(k)}`, msg: `Dividing by a positive number (${m}) keeps the sign as it is. Only multiplying or dividing by a negative number reverses it.` },
          (d - b) % (a + c) === 0 && { o: `x ${S} ${fmt((d - b) / (a + c))}`, msg: `Subtracting ${term(c, 'x', true)} from both sides leaves ${m}x on the left, not ${a + c}x.` },
          (d + b) % m === 0 && { o: `x ${S} ${fmt((d + b) / m)}`, msg: undoMsg(b) },
          { o: `x ${SWAP[S]} ${fmt(k)}`, msg: `Keep the sign from the question. ${S} ${strictS(S) ? 'does not include the number itself, so the answer does not either' : 'includes the number itself, so the answer does too'}.` },
        ];
      } else {
        const m = c - a;
        right = `x ${FLIP[S]} ${fmt(k)}`;
        steps = [{ t: `Subtract ${term(a, 'x', true)} from both sides, so that the x term stays positive: ${fmt(b)} ${S} ${expr([[m, 'x'], [d, '']])}.` },
          stp(`${undo(d, 'both sides')}: `, fmt(b - d), '', { a: ` ${S} ${m}x.` }), { t: `Divide both sides by ${m}: ${fmt(k)} ${S} x.` },
          stp(`${fmt(k)} ${S} x says the same as `, right, 'text')];
        cands = [
          { o: `x ${S} ${fmt(k)}`, msg: `${fmt(k)} ${S} x means x is ${IWORD[FLIP[S]]} ${fmt(k)}. Written with x first, that is x ${FLIP[S]} ${fmt(k)}.` },
          (b + d) % m === 0 && { o: `x ${FLIP[S]} ${fmt((b + d) / m)}`, msg: undoMsg(d) },
          { o: `x ${SWAP[FLIP[S]]} ${fmt(k)}`, msg: `Keep the sign from the question. ${S} ${strictS(S) ? 'does not include the number itself, so the answer does not either' : 'includes the number itself, so the answer does too'}.` },
        ];
      }
    } else {
      const a = r.int(2, 5), L = r.int(-6, 3), R = L + r.int(2, 6), b = r.intEx(-9, 9, [0]), S1 = r.pick(['<', LE]), S2 = r.pick(['<', LE]);
      const p = a * L + b, qq = a * R + b;
      q = `Solve ${fmt(p)} ${S1} ${expr([[a, 'x'], [b, '']])} ${S2} ${fmt(qq)}.`;
      right = `${fmt(L)} ${S1} x ${S2} ${fmt(R)}`;
      steps = [stp(`${undo(b, 'all three parts')}: ${fmt(p - b)} ${S1} ${a}x ${S2} `, fmt(qq - b)), { t: `Divide all three parts by ${a}. ${a} is positive, so both signs stay as they are.` }, stp('So ', right, 'text')];
      cands = [
        { o: `${fmt(p - b)} ${S1} x ${S2} ${fmt(R)}`, msg: `Divide all three parts by ${a}, including the left end. ${fmt(p - b)} ÷ ${a} = ${fmt(L)}.` },
        { o: `${fmt(L)} ${S1} x ${S2} ${fmt(qq - b)}`, msg: `Divide all three parts by ${a}, including the right end. ${fmt(qq - b)} ÷ ${a} = ${fmt(R)}.` },
        { o: `${fmt(L)} ${SWAP[S1]} x ${SWAP[S2]} ${fmt(R)}`, msg: `Keep each sign from the question: ${S1} on the left and ${S2} on the right.` },
      ];
    }
    const { ans, traps } = pickIneq(r, right, cands);
    return { p: { kind }, q, ans, steps, traps };
  } });

  const endTxt = (n, d) => { // the end n/d of a solved inequality: a whole number, a short decimal, or a mixed number
    const f = F(n, d);
    if (f[1] === 1) return fmt(f[0]);
    if ([2, 4, 5].includes(f[1])) return fmt(f[0] / f[1]);
    const A = Math.abs(f[0]), w = Math.floor(A / f[1]), rem = A % f[1];
    return (f[0] < 0 ? MI : '') + (w ? mixM(w, rem, f[1]) : fm(rem, f[1]));
  };
  def('ineq-int', { title: 'Integers that satisfy an inequality', calc: false, ext: true, make(r) {
    const kind = r.pick(['double', 'double', 'pos']);
    const list = (lo, hi) => { const o = []; for (let k = lo; k <= hi; k++) o.push(fmt(k)); return o.join(', '); };
    let q, steps, lo, hi, traps = [], g = 0;
    const loWhy = (S, n, d) => (S === '<' ? `must be greater than ${endTxt(n, d)}` : (n % d === 0 ? `can equal ${endTxt(n, d)}` : `must be at least ${endTxt(n, d)}`));
    const hiWhy = (S, n, d) => (S === '<' ? `must be less than ${endTxt(n, d)}` : (n % d === 0 ? `can equal ${endTxt(n, d)}` : `can be at most ${endTxt(n, d)}`));
    const endTraps = (v, S, n, d, isLo) => { // the mistakes at one end: an integer end wrongly in or out, or a decimal end rounded the wrong way
      const out = [];
      if (n % d === 0) {
        const E = n / d;
        if (S === '<') out.push({ v: isLo ? list(E, hi) : list(lo, E), msg: `${v} must be ${isLo ? 'greater' : 'less'} than ${fmt(E)}, so ${fmt(E)} itself is not included.` });
        else out.push({ v: isLo ? list(E + 1, hi) : list(lo, E - 1), msg: `${LE} means ${v} can equal ${fmt(E)}, so ${fmt(E)} is included.` });
      } else if (isLo) out.push({ v: list(lo - 1, hi), msg: `${fmt(lo - 1)} is less than ${endTxt(n, d)}, so it is outside the inequality.` });
      else out.push({ v: list(lo, hi + 1), msg: `${fmt(hi + 1)} is more than ${endTxt(n, d)}, so it is outside the inequality.` });
      return out;
    };
    if (kind === 'double') {
      let a, b, p, qq, S1, S2;
      do {
        a = r.int(2, 5); b = r.intEx(-9, 9, [0]); S1 = r.pick(['<', LE]); S2 = r.pick(['<', LE]);
        p = r.int(-20, 10); qq = p + r.int(2 * a, 7 * a);
        lo = Math.ceil((p - b) / a); if (S1 === '<' && (p - b) % a === 0) lo++;
        hi = Math.floor((qq - b) / a); if (S2 === '<' && (qq - b) % a === 0) hi--;
      } while ((hi - lo < 1 || hi - lo > 6 || ((p - b) % a === 0 && (qq - b) % a === 0 && r.chance(0.6))) && g++ < 200);
      q = `List the integers n that satisfy ${fmt(p)} ${S1} ${expr([[a, 'n'], [b, '']])} ${S2} ${fmt(qq)}.`;
      steps = [stp(`${undo(b, 'all three parts')}: ${fmt(p - b)} ${S1} ${a}n ${S2} `, fmt(qq - b)),
        { t: `Divide all three parts by ${a}: ${endTxt(p - b, a)} ${S1} n ${S2} ${endTxt(qq - b, a)}.` },
        stp('The smallest integer n can be is ', fmt(lo), '', { a: `, because n ${loWhy(S1, p - b, a)}.` }),
        stp('The largest integer n can be is ', fmt(hi), '', { a: `, because n ${hiWhy(S2, qq - b, a)}.` }),
        stp('So the integers are ', list(lo, hi), 'list')];
      const lo0 = S1 === '<' ? p - b + 1 : p - b, hi0 = S2 === '<' ? qq - b - 1 : qq - b;
      traps = [{ v: list(lo0, hi0), msg: `Those are the integers for ${a}n. Divide all three parts by ${a} first, then list the values of n.` },
        ...endTraps('n', S1, p - b, a, true), ...endTraps('n', S2, qq - b, a, false)];
    } else {
      let a, b, c, S;
      do {
        a = r.int(2, 6); b = r.intEx(-12, 12, [0]); S = r.pick(['<', LE]); c = b + r.int(2 * a, 8 * a);
        hi = Math.floor((c - b) / a); if (S === '<' && (c - b) % a === 0) hi--;
      } while ((hi < 2 || hi > 7) && g++ < 200);
      lo = 1;
      q = `List the positive integers x that satisfy ${expr([[a, 'x'], [b, '']])} ${S} ${fmt(c)}.`;
      steps = [stp(`${undo(b, 'both sides')}: ${a}x ${S} `, fmt(c - b)), { t: `Divide both sides by ${a}: x ${S} ${endTxt(c - b, a)}.` },
        stp('The largest integer x can be is ', fmt(hi), '', { a: `, because x ${hiWhy(S, c - b, a)}.` }),
        stp('Positive integers start at 1, so the integers are ', list(1, hi), 'list')];
      traps = [{ v: list(0, hi), msg: '0 is not positive (it is neither positive nor negative), so leave it out.' }, ...endTraps('x', S, c - b, a, false)];
    }
    const right = list(lo, hi);
    return { p: { kind }, q, ans: { type: 'list', v: right }, steps, traps: traps.filter((t) => t.v && t.v !== right) };
  } });

  def('ineq-region', { title: 'Points in a region', calc: false, ext: true, make(r) {
    const two = r.chance(0.4), SY = ['<', LE, '>', GE];
    let m, c, S, A, P, W, used, g = 0;
    const fx = (x) => m * x + c;
    const inB = (x, y) => holds(y, S, fx(x)), inA = (x, y) => !A || holds(A.v === 'x' ? x : y, A.S, A.k);
    const pt = (x, y) => `(${fmt(x)}, ${fmt(y)})`;
    const find = (test) => { for (let k = 0; k < 400; k++) { const x = r.int(-3, 4), y = r.int(-6, 9); if (!used.has(pt(x, y)) && test(x, y)) { used.add(pt(x, y)); return [x, y]; } } return null; };
    const onLine = (x, y) => y === fx(x);
    do {
      m = r.intEx(-3, 3, [0]); c = r.int(-4, 5); S = r.pick(SY); A = two ? { v: r.pick(['x', 'y']), S: r.pick(SY), k: r.int(-2, 3) } : null; used = new Set();
      const wantOn = !strictS(S) && r.chance(0.5);
      P = find((x, y) => inA(x, y) && inB(x, y) && onLine(x, y) === wantOn);
      W = two
        ? [find((x, y) => !inA(x, y) && inB(x, y)), find((x, y) => inA(x, y) && !inB(x, y)), find((x, y) => !(inA(x, y) && inB(x, y)))]
        : [find((x, y) => (strictS(S) ? onLine(x, y) : !inB(x, y))), find((x, y) => !inB(x, y) && !onLine(x, y)), find((x, y) => !inB(x, y))];
    } while ((!P || W.some((w) => !w)) && g++ < 50);
    const line = expr([[m, 'x'], [c, '']]);
    const pts = [P, ...W];
    const sub = (x) => { // the line's expression with x put in, worked out with ×
      const mx = m === 1 ? br(x) : m === -1 ? (x < 0 ? `${MI}(${fmt(x)})` : x === 0 ? '0' : `${MI}${fmt(x)}`) : `${fmt(m)} × ${br(x)}`;
      return mx + (c > 0 ? ` + ${c}` : c < 0 ? ` ${MI} ${-c}` : '');
    };
    const test = ([x, y]) => {
      const okB = inB(x, y), okA = inA(x, y);
      let t = `For ${pt(x, y)}, ${line} = ${sub(x)} = ${fmt(fx(x))}, and ${fmt(y)} ${S} ${fmt(fx(x))} is ${okB ? 'true' : 'false'}.`;
      if (onLine(x, y)) t += ` The point is on the line, and ${S} ${strictS(S) ? 'does not include' : 'includes'} the line itself.`;
      if (A) { const v = A.v === 'x' ? x : y; t += ` Also ${A.v} = ${fmt(v)}, and ${fmt(v)} ${A.S} ${fmt(A.k)} is ${okA ? 'true' : 'false'}.`; }
      return t;
    };
    const why = ([x, y]) => {
      if (A && !inA(x, y)) { const v = A.v === 'x' ? x : y; return `Check ${A.v} ${A.S} ${fmt(A.k)}: this point has ${A.v} = ${fmt(v)}, and ${fmt(v)} ${A.S} ${fmt(A.k)} is false.`; }
      if (onLine(x, y)) return `That point is on the line y = ${line}. With ${S}, the line itself is not included (it is drawn as a broken line).`;
      return `At x = ${fmt(x)} the line gives ${sub(x)} = ${fmt(fx(x))}, and ${fmt(y)} ${S} ${fmt(fx(x))} is false.`;
    };
    const right = pt(...P), opts = r.shuffle(pts.map((p) => pt(...p)));
    const q = A ? `Which point is in the region where ${A.v} ${A.S} ${fmt(A.k)} and y ${S} ${line}?` : `Which point is in the region y ${S} ${line}?`;
    const steps = [...opts.map((o) => ({ t: test(pts.find((p) => pt(...p) === o)) })), stp('So the point in the region is ', right, 'text')];
    const traps = pts.slice(1).map((p) => ({ v: opts.indexOf(pt(...p)), msg: why(p) }));
    return { p: { two, m, c }, q, ans: { type: 'choice', options: opts, answer: opts.indexOf(right) }, steps, traps };
  } });

  /* ---------- M01: units of measure ---------- */
  const dTxt = (v) => decStr(v[0], v[1]); // v = [D, e] is the exact value D × 10^e
  const UNIT1 = [ // [big unit, small unit, power of ten, big unit for 1 of it, plural words]
    ['km', 'm', 3, 'km', 'kilometres', 'metres'], ['m', 'cm', 2, 'm', 'metres', 'centimetres'], ['cm', 'mm', 1, 'cm', 'centimetres', 'millimetres'],
    ['m', 'mm', 3, 'm', 'metres', 'millimetres'], ['kg', 'g', 3, 'kg', 'kilograms', 'grams'], ['litres', 'ml', 3, 'litre', 'litres', 'millilitres']];
  const UNIT1_CTX = { // [big to small, small to big]: the question with X for the number, and the range of X it suits
    km: [['A tramping track is X km long. How long is it in metres?', 1, 30], ['A ski run is X m long. How long is it in kilometres?', 200, 9999]],
    'm-cm': [['A plank of wood is X m long. How long is it in centimetres?', 0.5, 6], ['A climbing rope is X cm long. How long is it in metres?', 50, 999]],
    'cm-mm': [['A pencil is X cm long. How long is it in millimetres?', 5, 20], ['A screw is X mm long. How long is it in centimetres?', 5, 99]],
    'm-mm': [['A shelf is X m long. How long is it in millimetres?', 0.3, 3], ['A table is X mm wide. How wide is it in metres?', 500, 3000]],
    kg: [['A bag of flour has a mass of X kg. How many grams is that?', 0.25, 25], ['A parcel has a mass of X g. What is its mass in kilograms?', 50, 9999]],
    litres: [['A jug holds X litres. How many millilitres is that?', 0.25, 3], ['A drink bottle holds X ml. How many litres is that?', 100, 2000]],
  };
  const ctxQ = (r, ctx, X, plain) => (ctx && ctx[1] <= Number(X) && Number(X) <= ctx[2] && r.chance(0.6) ? ctx[0].replace('X', X) : plain);
  def('unit-conv', { title: 'Converting units', calc: false, make(r) {
    const [big, small, p, one, bigW, smallW] = r.pick(UNIT1), f = 10 ** p, mul = r.chance(0.5);
    let v;
    if (mul) { const e = p === 1 ? r.pick([0, -1]) : r.pick([0, -1, -2]); v = e === 0 ? [r.int(2, 30), 0] : e === -1 ? [r.intEx(11, 99, [20, 30, 40, 50, 60, 70, 80, 90]), -1] : [r.intEx(1, 99, [10, 20, 30, 40, 50, 60, 70, 80, 90]), -2]; }
    else v = [p === 3 ? r.int(50, 9999) : p === 2 ? r.int(5, 999) : r.int(3, 99), 0];
    const res = [v[0], v[1] + (mul ? p : -p)];
    const key = big === 'm' ? `m-${small}` : big === 'cm' ? 'cm-mm' : big;
    const X = dTxt(v), from = mul ? big : small, to = mul ? smallW : bigW;
    const q = ctxQ(r, UNIT1_CTX[key][mul ? 0 : 1], X, `Convert ${X} ${from} to ${to}.`);
    const steps = [{ t: `1 ${one} = ${f} ${small}.` },
      { t: mul ? `You are changing to a smaller unit, so you need more of them: multiply by ${f}.` : `You are changing to a bigger unit, so you need fewer of them: divide by ${f}.` },
      stp(`${X} ${mul ? '×' : '÷'} ${f} = `, dTxt(res))];
    const wp = p === 3 ? 2 : p === 2 ? 3 : 2, cap = (s) => s[0].toUpperCase() + s.slice(1);
    const traps = [{ v: dTxt([v[0], v[1] + (mul ? -p : p)]), msg: mul ? `${cap(smallW)} are smaller than ${bigW}, so the number should get bigger. Multiply by ${f}.` : `${cap(bigW)} are bigger than ${smallW}, so the number should get smaller. Divide by ${f}.` },
      { v: dTxt([v[0], v[1] + (mul ? wp : -wp)]), msg: `Check the conversion: 1 ${one} = ${f} ${small}, not ${10 ** wp}.` }];
    return { p: { big, small, mul }, q, ans: { type: 'num', v: dTxt(res), unit: mul ? small : big }, steps, traps: uniq(dTxt(res), traps) };
  } });

  const UNIT2 = [ // area and volume units, and capacity: [big, small, length power, dimensions, big length unit, small length unit]
    ['cm²', 'mm²', 1, 2, 'cm', 'mm'], ['m²', 'cm²', 2, 2, 'm', 'cm'], ['cm³', 'mm³', 1, 3, 'cm', 'mm'], ['m³', 'cm³', 2, 3, 'm', 'cm'],
    ['m³', 'litres', 3, 1, '', ''], ['litres', 'cm³', 3, 1, '', '']];
  const UNIT2_CTX = {
    'm²': [['A tablecloth has an area of X m². What is its area in cm²?', 0.5, 6], ['A rug has an area of X cm². What is its area in m²?', 5000, 99990]],
    'cm²': [['A phone screen has an area of X cm². What is its area in mm²?', 30, 99], ['A label has an area of X mm². What is its area in cm²?', 100, 5000]],
    'm³': [['A box has a volume of X m³. What is its volume in cm³?', 0.01, 0.099], ['A chilly bin has a volume of X cm³. What is its volume in m³?', 10000, 99000]],
    'm³-l': [['A water tank holds X m³. How many litres is that?', 1, 99], ['A tank holds X litres. What is its volume in m³?', 100, 99999]],
    'l-cm³': [['A fish tank holds X litres. What is its volume in cm³?', 10, 99], ['A container holds X cm³. How many litres is that?', 100, 99999]],
  };
  def('unit-area', { title: 'Converting area and volume units', calc: false, make(r) {
    const U = r.pick(UNIT2), [big, small, p, n, lb, ls] = U, P = p * n, f = 10 ** P, mul = r.chance(0.5);
    let v;
    if (mul) {
      if (P === 6) v = r.chance(0.5) ? [r.int(1, 9), -2] : [r.intEx(1, 99, [10, 20, 30, 40, 50, 60, 70, 80, 90]), -3];
      else if (P === 4) v = r.pick([[r.int(1, 9), 0], [r.intEx(1, 99, [10, 20, 30, 40, 50, 60, 70, 80, 90]), -1], [r.intEx(1, 99, [10, 20, 30, 40, 50, 60, 70, 80, 90]), -2]]);
      else v = r.pick([[r.int(2, 99), 0], [r.intEx(11, 99, [20, 30, 40, 50, 60, 70, 80, 90]), -1], [r.intEx(1, 99, [10, 20, 30, 40, 50, 60, 70, 80, 90]), -2]]);
    } else if (P === 6) v = [r.int(1, 99), 3];
    else if (P === 4) v = [r.int(5, 9999), 1];
    else if (P === 2) v = [r.int(5, 9999), 0];
    else v = [r.int(50, 99999), 0];
    const res = [v[0], v[1] + (mul ? P : -P)];
    const X = dTxt(v), from = mul ? big : small, to = mul ? small : big;
    const key = n === 1 ? (big === 'm³' ? 'm³-l' : 'l-cm³') : big;
    const q = ctxQ(r, UNIT2_CTX[key] && UNIT2_CTX[key][mul ? 0 : 1], X, `Convert ${X} ${from} to ${to}.`);
    const lf = 10 ** p;
    const first = n === 1 ? (big === 'm³' ? { t: '1 m³ = 1000 litres.' } : { t: '1 litre = 1000 cm³ (and 1 ml = 1 cm³).' })
      : { t: `1 ${lb} = ${lf} ${ls}, so 1 ${big} = ${Array(n).fill(lf).join(' × ')} = ${f} ${small}.` };
    const steps = [first, stp(`${X} ${mul ? '×' : '÷'} ${f} = `, dTxt(res))];
    const traps = [{ v: dTxt([v[0], v[1] + (mul ? -P : P)]), msg: mul ? `You are changing to a smaller unit, so the number should get bigger. Multiply by ${f}.` : `You are changing to a bigger unit, so the number should get smaller. Divide by ${f}.` }];
    if (n > 1) {
      for (let k = 1; k < n; k++) traps.push({ v: dTxt([v[0], v[1] + (mul ? p * k : -p * k)]), msg: `For ${n === 2 ? 'area' : 'volume'} the length conversion is used ${n === 2 ? 'twice' : 'three times'}: 1 ${big} = ${f} ${small}, not ${10 ** (p * k)}.` });
    } else if (big === 'm³') traps.push({ v: dTxt([v[0], v[1] + (mul ? 6 : -6)]), msg: '1 m³ is 1000000 cm³, but a litre is 1000 cm³, so 1 m³ = 1000 litres.' });
    return { p: { big, small, mul }, q, ans: { type: 'num', v: dTxt(res), unit: to }, steps, traps: uniq(dTxt(res), traps) };
  } });

  /* ---------- M02 and M03: perimeter and area ---------- */
  def('area-shape', { title: 'Perimeter and area', calc: false, make(r) {
    const kind = r.pick(['rect', 'tri', 'tri', 'para', 'trap', 'trap', 'perim']), u = r.pick(['cm', 'cm', 'm', 'mm']), u2 = `${u}²`;
    let q, res, unit = u2, steps, traps;
    if (kind === 'rect' && u === 'cm' && r.chance(0.4)) { // mixed units: change the metres to centimetres first
      const Lm = r.pick([1.2, 1.5, 1.6, 1.8, 2.4, 2.5, 3.2, 3.5, 4.5]), Lc = Math.round(Lm * 100), W = 5 * r.int(4, 19);
      res = Lc * W; q = `A rectangle is ${fmt(Lm)} m long and ${W} cm wide. Find its area in cm².`;
      steps = [stp(`The length in centimetres is ${fmt(Lm)} × 100 = `, fmt(Lc)), stp(`Area = length × width = ${Lc} × ${W} = `, fmt(res))];
      traps = [{ v: fmt(Lc * W / 100), msg: `Change both lengths to the same unit first: ${fmt(Lm)} m is ${Lc} cm.` }, { v: fmt(2 * (Lc + W)), msg: 'That is the perimeter, the distance round the edge. Area is length × width.' }];
    } else if (kind === 'rect') {
      const L = r.chance(0.3) ? r.int(3, 15) + 0.5 : r.int(4, 20), W = r.int(2, Math.floor(L) - 1);
      res = L * W; q = `A rectangle is ${fmt(L)} ${u} long and ${W} ${u} wide. Find its area.`;
      steps = [stp(`Area = length × width = ${fmt(L)} × ${W} = `, fmt(res))];
      traps = [{ v: fmt(2 * (L + W)), msg: 'That is the perimeter, the distance round the edge. Area is length × width.' }, { v: fmt(L + W), msg: 'Area is length × width: multiply, do not add.' }];
    } else if (kind === 'tri') {
      const b = r.int(4, 20), h = r.int(3, 15), slant = r.chance(0.5), s = h + r.int(1, 4);
      res = b * h / 2; q = `A triangle has a base of ${b} ${u} and a perpendicular height of ${h} ${u}.${slant ? ` Its sloping side is ${s} ${u} long.` : ''} Find its area.`;
      steps = [...(slant ? [{ t: `Use the perpendicular height, ${h} ${u}, not the sloping side.` }] : []), stp(`Area = {1/2} × base × height. Base × height is ${b} × ${h} = `, fmt(b * h)), stp(`Halve it, so the area is ${b * h} ÷ 2 = `, fmt(res))];
      traps = [{ v: fmt(b * h), msg: 'A triangle is half of a rectangle, so halve base × height.' }];
      if (slant) traps.push({ v: fmt(b * s / 2), msg: `The height must be perpendicular (at right angles) to the base. Use ${h} ${u}, not the sloping side.` });
    } else if (kind === 'para') {
      const b = r.int(4, 20), h = r.int(3, 12), s = h + r.int(1, 5);
      res = b * h; q = `A parallelogram has a base of ${b} ${u} and a perpendicular height of ${h} ${u}. Its sloping sides are ${s} ${u} long. Find its area.`;
      steps = [{ t: 'Area of a parallelogram = base × perpendicular height. The sloping sides are not used.' }, stp(`Area = ${b} × ${h} = `, fmt(res))];
      traps = [{ v: fmt(b * s), msg: `Use the perpendicular height, ${h} ${u}, not the sloping side. The height must be at right angles to the base.` }, { v: fmt(b * h / 2), msg: 'Only a triangle is halved. A parallelogram is base × perpendicular height.' }];
    } else if (kind === 'trap') {
      const a = r.int(3, 14), c = a + r.int(2, 10), h = r.int(2, 12);
      res = (a + c) * h / 2; q = `A trapezium has parallel sides of ${a} ${u} and ${c} ${u}. The perpendicular distance between them is ${h} ${u}. Find its area.`;
      steps = [stp(`The parallel sides add up to ${a} + ${c} = `, fmt(a + c)), stp(`Area = {1/2} × ${a + c} × ${h} = `, fmt(res))];
      traps = [{ v: fmt((a + c) * h), msg: 'Remember the half: area = half of (the sum of the parallel sides) × height.' }, { v: fmt(c * h), msg: 'Use both parallel sides: add them, halve the total, then multiply by the height.' }];
    } else {
      unit = u;
      if (r.chance(0.5)) {
        const L = r.int(5, 90), W = r.int(3, L - 1);
        res = 2 * (L + W); q = `A rectangular ${u === 'm' ? 'paddock' : 'photo frame'} is ${L} ${u} long and ${W} ${u} wide. Find its perimeter.`;
        steps = [stp(`One length and one width add up to ${L} + ${W} = `, fmt(L + W)), stp(`There are two of each, so the perimeter is 2 × ${L + W} = `, fmt(res))];
        traps = [{ v: fmt(L * W), msg: 'That is the area. Perimeter is the distance round the edge: add all four sides.' }, { v: fmt(L + W), msg: 'That is only two of the four sides. Add all four.' }];
      } else {
        const b = r.int(4, 20), h = r.int(3, 12), s = h + r.int(1, 5);
        res = 2 * (b + s); q = `A parallelogram has a base of ${b} ${u}, sloping sides of ${s} ${u} and a perpendicular height of ${h} ${u}. Find its perimeter.`;
        steps = [{ t: 'The perimeter is the distance round the edge, so add the four sides. The height is not a side.' }, stp(`The base and one sloping side add up to ${b} + ${s} = `, fmt(b + s)), stp(`There are two of each, so the perimeter is 2 × ${b + s} = `, fmt(res))];
        traps = [{ v: fmt(2 * (b + h)), msg: 'The perpendicular height is not one of the sides. Use the sloping sides.' }, { v: fmt(b * h), msg: 'That is the area. Perimeter is the distance round the edge.' }];
      }
    }
    return { p: { kind, u }, q, ans: { type: 'num', v: fmt(res), unit }, steps, traps: uniq(fmt(res), traps) };
  } });

  def('area-reverse', { title: 'Finding a length from an area', calc: false, make(r) {
    const kind = r.pick(['rect', 'tri', 'para', 'trap', 'square', 'perim']), u = r.pick(['cm', 'cm', 'm']), u2 = `${u}²`;
    let q, res, unit = u, steps, traps = [], g = 0;
    if (kind === 'rect') {
      const L = r.int(4, 20), W = r.int(2, L - 1), A = L * W; res = W;
      q = `A rectangle has an area of ${A} ${u2} and a length of ${L} ${u}. Find its width.`;
      steps = [{ t: 'Area = length × width, so width = area ÷ length.' }, stp(`Width = ${A} ÷ ${L} = `, fmt(W))];
      traps = [{ v: fmt(A - L), msg: 'Area is length × width, so undo the multiplication: divide, do not subtract.' }];
    } else if (kind === 'tri') {
      let b, h; do { b = r.int(3, 20); h = r.int(2, 16); } while ((b * h) % 2 && g++ < 50);
      const A = b * h / 2; res = h;
      q = `A triangle has an area of ${A} ${u2} and a base of ${b} ${u}. Find its perpendicular height.`;
      steps = [{ t: `Area = {1/2} × base × height, so ${A} = {1/2} × ${b} × height.` }, stp(`Double both sides: base × height = 2 × ${A} = `, fmt(2 * A)), stp(`Height = ${2 * A} ÷ ${b} = `, fmt(h))];
      traps = [{ v: fmt(A / b), msg: 'Remember the triangle is half of base × height: double the area first, then divide by the base.' }];
    } else if (kind === 'para') {
      const b = r.int(3, 20), h = r.int(2, 15), A = b * h; res = h;
      q = `A parallelogram has an area of ${A} ${u2} and a base of ${b} ${u}. Find its perpendicular height.`;
      steps = [{ t: 'Area = base × height, so height = area ÷ base.' }, stp(`Height = ${A} ÷ ${b} = `, fmt(h))];
      traps = [{ v: fmt(2 * A / b), msg: 'Only a triangle needs the area doubled. For a parallelogram, height = area ÷ base.' }];
    } else if (kind === 'trap') {
      let a, c, h; do { a = r.int(2, 14); c = a + r.int(2, 10); h = r.int(2, 12); } while (((a + c) * h) % 2 && g++ < 50);
      const A = (a + c) * h / 2; res = h;
      q = `A trapezium has parallel sides of ${a} ${u} and ${c} ${u}, and an area of ${A} ${u2}. Find the perpendicular distance between the parallel sides.`;
      steps = [{ t: `Area = {1/2} × (${a} + ${c}) × height.` }, stp(`{1/2} × (${a} + ${c}) = `, fmt((a + c) / 2)), stp(`Height = ${A} ÷ ${fmt((a + c) / 2)} = `, fmt(h))];
      traps = [{ v: fmt(A / (a + c)), msg: 'Remember the half: divide the area by half of the sum of the parallel sides.' }];
    } else if (kind === 'square') {
      const s = r.int(3, 15), A = s * s; res = 4 * s;
      q = `A square has an area of ${A} ${u2}. Find its perimeter.`;
      steps = [stp(`Each side is √${A} = `, fmt(s)), stp(`Perimeter = 4 × ${s} = `, fmt(res))];
      traps = [{ v: fmt(s), msg: 'That is the length of one side. The perimeter is all four sides added together.' }, { v: fmt(A / 4), msg: 'The area is side × side, so a side is the square root of the area, not a quarter of it.' }];
    } else {
      const L = r.int(5, 20), W = r.int(2, L - 1), P = 2 * (L + W); res = L * W; unit = u2;
      q = `A rectangle has a perimeter of ${P} ${u} and a length of ${L} ${u}. Find its area.`;
      steps = [stp(`Length + width = ${P} ÷ 2 = `, fmt(L + W)), stp(`Width = ${L + W} ${MI} ${L} = `, fmt(W)), stp(`Area = ${L} × ${W} = `, fmt(res))];
      traps = [{ v: fmt(W), msg: 'That is the width. The question asks for the area: length × width.' }, { v: fmt(L * (P - L)), msg: 'The perimeter includes both lengths and both widths, so the width is (perimeter − 2 × length) ÷ 2.' }];
    }
    return { p: { kind, u }, q, ans: { type: 'num', v: fmt(res), unit }, steps, traps: uniq(fmt(res), traps) };
  } });

  const aAn = (n) => (/^(8|1[18](?![0-9]))/.test(fmt(n)) ? 'an' : 'a'); // an 8 m, an 11 m, an 18 m
  const rectW = (x, y) => (x === y ? 'square' : 'rectangle');
  def('area-compound', { title: 'Compound shapes', calc: false, make(r) {
    const kind = r.pick(['Larea', 'Ljoin', 'Lperim', 'house', 'path', 'hole']);
    let q, res, unit = 'm²', steps, traps = [];
    if (kind === 'Larea' || kind === 'Lperim') {
      const A = r.int(6, 20), B = r.int(5, 16), c = r.int(2, A - 3), d = r.int(2, B - 3);
      const what = r.pick(['deck', 'garden', 'lawn', 'room']);
      q = `An L-shaped ${what} is ${aAn(A)} ${A} m by ${B} m ${rectW(A, B)} with ${aAn(c)} ${c} m by ${d} m ${rectW(c, d)} cut out of one corner. Find the ${kind === 'Larea' ? 'area' : 'perimeter'} of the ${what}.`;
      if (kind === 'Larea') {
        res = A * B - c * d;
        steps = [stp(`The whole ${rectW(A, B)} is ${A} × ${B} = `, fmt(A * B)), stp(`The cut-out corner is ${c} × ${d} = `, fmt(c * d)), stp(`So the area is ${A * B} ${MI} ${c * d} = `, fmt(res))];
        traps = [{ v: fmt(A * B), msg: 'Take away the corner that has been cut out.' }, { v: fmt(A * B + c * d), msg: 'The corner is cut out, so subtract its area instead of adding it.' }];
      } else {
        unit = 'm'; res = 2 * (A + B);
        steps = [{ t: `Go round the edge. The six sides are ${A}, ${B - d}, ${c}, ${d}, ${A - c} and ${B} m (the two outside sides next to the cut are ${B} ${MI} ${d} and ${A} ${MI} ${c} long).` },
          stp(`Perimeter = ${A} + ${B - d} + ${c} + ${d} + ${A - c} + ${B} = `, fmt(res)),
          { t: `That is the same as the whole rectangle's perimeter, because the two new edges of the cut are as long as the two pieces of edge that were cut away.` }];
        traps = [{ v: fmt(2 * (A + B) - c - d), msg: 'You left out the two edges of the cut. Count every side as you go round.' }, { v: fmt(2 * (A + B) - 2 * (c + d)), msg: 'Cutting out the corner removes some edge but adds new edges of the same lengths. Go round all six sides.' }, { v: fmt(A * B - c * d), msg: 'That is the area. The perimeter is the distance round the edge.' }];
      }
    } else if (kind === 'Ljoin') {
      const a = r.int(6, 15), b = r.int(2, 5), c = r.int(2, 6), d = r.int(3, 9);
      res = a * b + c * d;
      q = `A patio is made of two rectangles joined together: one is ${a} m by ${b} m and the other is ${c} m by ${d} m. Find the total area of the patio.`;
      steps = [stp(`The first rectangle is ${a} × ${b} = `, fmt(a * b)), stp(`The second rectangle is ${c} × ${d} = `, fmt(c * d)), stp(`Total area = ${a * b} + ${c * d} = `, fmt(res))];
      traps = [{ v: fmt((a + c) * (b + d)), msg: 'Find the area of each rectangle on its own, then add the two areas.' }];
    } else if (kind === 'house') {
      let w, h1, h2, g = 0; do { w = r.int(3, 10); h1 = r.int(2, 4); h2 = r.int(1, 4); } while ((w * h2) % 2 && g++ < 50);
      res = w * h1 + w * h2 / 2;
      q = `The end wall of a hut is a rectangle ${w} m wide and ${h1} m high, with a triangle on top. The triangle's base is the full ${w} m and its perpendicular height is ${h2} m. Find the area of the end wall.`;
      steps = [stp(`The rectangle is ${w} × ${h1} = `, fmt(w * h1)), stp(`The triangle is {1/2} × ${w} × ${h2} = `, fmt(w * h2 / 2)), stp(`Total = ${w * h1} + ${fmt(w * h2 / 2)} = `, fmt(res))];
      traps = [{ v: fmt(w * (h1 + h2)), msg: 'The top is a triangle, so its area is half of base × height.' }];
    } else if (kind === 'path') {
      const L = r.int(6, 20), W = r.int(4, L - 1), p = r.int(1, 3);
      res = (L + 2 * p) * (W + 2 * p) - L * W;
      q = `A rectangular lawn ${L} m by ${W} m has a path ${p} m wide all the way round the outside of it. Find the area of the path.`;
      steps = [stp(`The lawn and path together are ${L + 2 * p} × ${W + 2 * p} = `, fmt((L + 2 * p) * (W + 2 * p))), stp(`The lawn on its own is ${L} × ${W} = `, fmt(L * W)), stp(`So the path is ${(L + 2 * p) * (W + 2 * p)} ${MI} ${L * W} = `, fmt(res))];
      traps = [{ v: fmt((L + p) * (W + p) - L * W), msg: `The path is on both sides, so the outside rectangle is ${2 * p} m longer and ${2 * p} m wider than the lawn.` },
        { v: fmt(2 * p * (L + W)), msg: 'Four strips along the sides miss the four corner squares. Work out the big rectangle minus the lawn.' }];
    } else {
      unit = 'cm²';
      const A = r.int(15, 40), B = r.int(10, A - 2), tri = r.chance(0.4);
      let c, d, g = 0; do { c = r.int(3, Math.floor(A / 2)); d = r.int(2, Math.floor(B / 2)); } while (tri && (c * d) % 2 && g++ < 50);
      const hole = tri ? c * d / 2 : c * d; res = A * B - hole;
      q = tri ? `A rectangular piece of card ${A} cm by ${B} cm has a triangular hole cut out of it. The triangle has a base of ${c} cm and a perpendicular height of ${d} cm. Find the area of card that is left.`
        : `A rectangular piece of card ${A} cm by ${B} cm has a rectangular hole ${c} cm by ${d} cm cut out of it. Find the area of card that is left.`;
      steps = [stp(`The whole card is ${A} × ${B} = `, fmt(A * B)), stp(tri ? `The hole is {1/2} × ${c} × ${d} = ` : `The hole is ${c} × ${d} = `, fmt(hole)), stp(`So the card left is ${A * B} ${MI} ${fmt(hole)} = `, fmt(res))];
      traps = [{ v: fmt(A * B), msg: 'Take away the area of the hole.' }];
      if (tri) traps.push({ v: fmt(A * B - c * d), msg: 'The hole is a triangle, so its area is half of base × height.' });
    }
    return { p: { kind }, q, ans: { type: 'num', v: fmt(res), unit }, steps, traps: uniq(fmt(res), traps) };
  } });

  /* ---------- D01 to D05: statistics ---------- */
  const TWOWAY = [ // what the table shows, row and column names, and the question about one cell
    { what: 'how the students in two year groups travel to school', rows: ['Year 9', 'Year 10'], cols: ['Walk', 'Cycle', 'Car'],
      ask: (rw, c) => `How many ${rw} students ${{ Walk: 'walk', Cycle: 'cycle', Car: 'come by car' }[c]}?` },
    { what: 'the members of a snow sports club', rows: ['Adults', 'Juniors'], cols: ['Ski', 'Snowboard'],
      ask: (rw, c) => `How many ${rw.toLowerCase()} ${c === 'Ski' ? 'ski' : 'snowboard'}?` },
    { what: 'the fruit a market stall sold over one weekend', rows: ['Saturday', 'Sunday'], cols: ['Apples', 'Pears'],
      ask: (rw, c) => `How many ${c.toLowerCase()} were sold on ${rw}?` },
    { what: 'the meals a café served on Saturday', rows: ['Lunch', 'Dinner'], cols: ['Fish', 'Lamb', 'Pasta'], // short headings, so the table fits a phone
      ask: (rw, c) => `How many ${c.toLowerCase()} meals were served at ${rw.toLowerCase()}?` },
    { what: 'the activities chosen by the students on a school camp', rows: ['Year 9', 'Year 10'], cols: ['Kayaking', 'Climbing'],
      ask: (rw, c) => `How many ${rw} students chose ${c.toLowerCase()}?` },
  ];
  def('two-way', { title: 'Two-way tables', calc: false, make(r) {
    const T = r.pick(TWOWAY), R = T.rows.length, C = r.chance(0.5) ? T.cols.length : 2, cols = T.cols.slice(0, C);
    const G = []; // G[i][j]: data cells, with the totals in row R and column C
    for (let i = 0; i < R; i++) { G.push([]); for (let j = 0; j < C; j++) G[i].push(r.int(3, 40)); }
    for (let i = 0; i < R; i++) G[i].push(G[i].reduce((s, x) => s + x, 0));
    G.push([]); for (let j = 0; j <= C; j++) G[R].push(G.slice(0, R).reduce((s, row) => s + row[j], 0));
    const lines = []; // every row and column of the table, with its total last
    for (let i = 0; i <= R; i++) lines.push({ name: i < R ? `${T.rows[i]} row` : 'Total row', cells: [...Array(C + 1).keys()].map((j) => [i, j]) });
    for (let j = 0; j <= C; j++) lines.push({ name: j < C ? `${cols[j]} column` : 'Total column', cells: [...Array(R + 1).keys()].map((i) => [i, j]) });
    const key = (c) => c.join(','), all = [];
    for (let i = 0; i <= R; i++) for (let j = 0; j <= C; j++) all.push([i, j]);
    let ti, tj, known, plan, g = 0;
    do { // hide cells until the asked-for one needs two or three steps to find, and every hidden cell can be found
      ti = r.int(0, R - 1); tj = r.int(0, C - 1);
      known = new Set(r.shuffle(all.filter((c) => !(c[0] === ti && c[1] === tj))).slice(0, R * C + r.int(0, 1)).map(key));
      const k = new Set(known), how = {};
      for (let progress = true; progress;) { // run to the end: the whole table must be completable, as in the exam
        progress = false;
        for (const L of lines) {
          const miss = L.cells.filter((c) => !k.has(key(c)));
          if (miss.length === 1) { how[key(miss[0])] = { L, cell: miss[0] }; k.add(key(miss[0])); progress = true; }
        }
      }
      plan = null;
      if (k.size === all.length) { // only the steps the answer needs, in an order that works
        const need = [], seen = new Set();
        const visit = (c) => { const h = how[key(c)]; if (!h || seen.has(key(c))) return; seen.add(key(c)); h.L.cells.forEach((d) => { if (key(d) !== key(c)) visit(d); }); need.push(h); };
        visit([ti, tj]); plan = need;
      }
    } while ((!plan || plan.length < 2 || plan.length > 3) && g++ < 300);
    const v = (c) => G[c[0]][c[1]];
    const steps = plan.map(({ L, cell }) => {
      const others = L.cells.filter((d) => key(d) !== key(cell)), last = L.cells[L.cells.length - 1];
      const s = key(cell) === key(last) ? stp(`The ${L.name} total is ${others.map((d) => v(d)).join(' + ')} = `, fmt(v(cell)))
        : stp(`The ${L.name} adds up to ${v(last)}, so the missing number is ${[last, ...others.filter((d) => key(d) !== key(last))].map((d) => v(d)).join(` ${MI} `)} = `, fmt(v(cell)));
      return s;
    });
    const cellTxt = (i, j) => (known.has(`${i},${j}`) ? String(G[i][j]) : '?');
    const head = [' ', ...cols, 'Total'].join('|'), body = G.map((row, i) => [i < R ? T.rows[i] : 'Total', ...row.map((x, j) => cellTxt(i, j))].join('|')).join(';');
    const q = `The two-way table shows ${T.what}. Some of the numbers are missing. {tb:${head};${body}} ${T.ask(T.rows[ti], cols[tj])}`;
    const traps = [];
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) if (i !== ti || j !== tj) traps.push({ v: fmt(G[i][j]), msg: `That is the number for ${T.rows[i]} and ${cols[j]}. The question asks about ${T.rows[ti]} and ${cols[tj]}.` });
    return { p: { R, C }, q, ans: { type: 'num', v: fmt(G[ti][tj]) }, steps, traps: uniq(fmt(G[ti][tj]), traps) };
  } });

  const DATA_TYPES = { c: 'Categorical', d: 'Discrete', n: 'Continuous' };
  const DATA_ITEMS = [
    ['the colour of each car in a car park', 'c'], ['the favourite fruit of each student in a class', 'c'], ['the type of each tree in a park', 'c'],
    ['the brand of each phone in a classroom', 'c'], ['the sport each student plays', 'c'], ['the country each visitor to Queenstown comes from', 'c'],
    ['the eye colour of each student', 'c'], ['the month each student was born in', 'c'], ['the way each student travels to school', 'c'], ['the ice cream flavour each person chooses', 'c'],
    ['the number of goals scored in each netball game', 'd'], ['the number of people living in each house', 'd'], ['the number of texts each student sends in a day', 'd'],
    ['the number of pages in each book', 'd'], ['the number of cars passing the school each hour', 'd'], ['the number of pets each student has', 'd'],
    ['the number of brothers and sisters each student has', 'd'], ['the number of correct answers each student gets in a quiz', 'd'], ['the number of tickets sold each day', 'd'], ['the number of chairs in each classroom', 'd'],
    ['the height of each student', 'n'], ['the time each runner takes to run 100 m', 'n'], ['the mass of each apple in a bag', 'n'], ['the temperature at noon each day', 'n'],
    ['the length of each fish caught', 'n'], ['the amount of rain that falls each day', 'n'], ['the volume of water in each bottle', 'n'], ['the distance each student lives from school', 'n'],
    ['the time each student spends on homework each night', 'n'], ['the speed of each car passing the school', 'n']];
  const TYPE_WHY = {
    c: 'It is described in words (a category), not counted or measured.',
    d: 'It is counted, so it can only take separate values: you cannot have 2.5 of them.',
    n: 'It is measured, so it can take any value in a range, such as 1.62 or 1.625.' };
  const TYPE_MSG = { // [the right type][the option picked]
    c: { d: 'It is not a number at all: it is a category, described in words.', n: 'It is not a number at all: it is a category, described in words.' },
    d: { c: 'It is a number (a count), so it is numerical, not categorical.', n: 'It is counted, not measured, so it cannot take in-between values like 2.5.' },
    n: { c: 'It is a number (a measurement), so it is numerical, not categorical.', d: 'It is measured, not counted, so it can take any value, such as 1.62 or 1.625.' } };
  def('data-type', { title: 'Types of data', calc: false, make(r) {
    const [item, t] = r.pick(DATA_ITEMS), right = DATA_TYPES[t], opts = r.shuffle(Object.values(DATA_TYPES));
    const traps = Object.keys(DATA_TYPES).filter((k) => k !== t).map((k) => ({ v: opts.indexOf(DATA_TYPES[k]), msg: TYPE_MSG[t][k] }));
    return { p: { item }, q: `What type of data is ${item}?`, ans: { type: 'choice', options: opts, answer: opts.indexOf(right) },
      steps: [{ t: TYPE_WHY[t] }, stp('So the data is ', right, 'text')], traps };
  } });

  const AVG_CTX = [ // [question start, unit, lowest, highest]
    ['The numbers of goals a netball team scored in its last N games were', '', 8, 40], ['The numbers of people on N guided walks were', '', 4, 16],
    ['The times, in minutes, that N students took to walk to school were', '', 5, 30], ['The lowest temperatures, in °C, in Queenstown on N winter nights were', '', -6, 5],
    ['The marks out of 20 that N students scored in a quiz were', '', 6, 20], ['The numbers of chairlift rides that N skiers took in one day were', '', 3, 18]];
  const median = (xs) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  const sumTxt = (xs) => xs.map((x, i) => (i ? br(x) : fmt(x))).join(' + ');
  const modeOf = (xs) => { const c = {}; xs.forEach((x) => { c[x] = (c[x] || 0) + 1; }); const top = Math.max(...Object.values(c)), ms = Object.keys(c).filter((k) => c[k] === top).map(Number); return ms.length === 1 && top > 1 ? [ms[0], top] : null; };
  def('avg-list', { title: 'Mean, median, mode and range', calc: false, make(r) {
    const kind = r.pick(['mean', 'mean', 'median', 'median', 'mode', 'range']), [start, , lo, hi] = r.pick(AVG_CTX);
    let xs, n, g = 0;
    do { n = r.int(6, 11); xs = []; for (let k = 0; k < n; k++) xs.push(r.int(lo, hi)); }
    while (((kind === 'mean' && (xs.reduce((s, x) => s + x, 0) * 100) % n !== 0) || (kind === 'mode' && !modeOf(xs))) && g++ < 400);
    const sorted = [...xs].sort((a, b) => a - b), S = xs.reduce((s, x) => s + x, 0), med = median(xs);
    const q = `${start.replace('N', n)} ${xs.map(fmt).join(', ')}. Find the ${kind}.`;
    let res, steps, traps = [];
    if (kind === 'mean') {
      res = S / n;
      steps = [stp(`Add them up: the total is ${sumTxt(xs)} = `, fmt(S)), stp(`There are ${n} values, so the mean is ${fmt(S)} ÷ ${n} = `, fmt(res))];
      traps = [{ v: fmt(S), msg: 'That is the total. Divide it by how many values there are.' }, { v: fmt(med), msg: 'That is the median (the middle value). The mean is the total divided by how many values there are.' }]
        .filter((t) => Math.abs(Number(String(t.v).replace(MI, '-')) - res) >= 0.1); // one this close could be her rounding of the right answer, so it would misread her
    } else if (kind === 'median') {
      res = med;
      steps = [{ t: `In order: ${sorted.map(fmt).join(', ')}.` }];
      if (n % 2) steps.push(stp(`There are ${n} values, so the median is value number (${n} + 1) ÷ 2 = `, fmt((n + 1) / 2)), stp('Counting along the ordered list, the median is ', fmt(res)));
      else steps.push({ t: `There are ${n} values, so the median is halfway between value number ${n / 2} and value number ${n / 2 + 1}.` }, stp(`They are ${fmt(sorted[n / 2 - 1])} and ${fmt(sorted[n / 2])}, so the median is (${fmt(sorted[n / 2 - 1])} + ${br(sorted[n / 2])}) ÷ 2 = `, fmt(res)));
      const mid = n % 2 ? xs[(n - 1) / 2] : (xs[n / 2 - 1] + xs[n / 2]) / 2;
      traps = [{ v: fmt(mid), msg: 'Put the values in order first, then find the middle one.' }, { v: fmt((n + 1) / 2), msg: 'That is the position of the median in the ordered list, not its value.' }];
    } else if (kind === 'mode') {
      const [m, cnt] = modeOf(xs); res = m;
      steps = [{ t: `In order: ${sorted.map(fmt).join(', ')}.` }, stp('The value that appears most often is ', fmt(m), '', { a: ` (${cnt} times).` })];
      traps = [{ v: fmt(cnt), msg: `${fmt(m)} appears ${cnt} times. The mode is the value itself, ${fmt(m)}, not how many times it appears.` }, { v: fmt(med), msg: 'That is the median. The mode is the value that appears most often.' }];
    } else {
      const mx = sorted[n - 1], mn = sorted[0]; res = mx - mn;
      steps = [{ t: `The largest value is ${fmt(mx)} and the smallest is ${fmt(mn)}.` }, stp(`Range = largest ${MI} smallest = ${fmt(mx)} ${MI} ${br(mn)} = `, fmt(res))];
      traps = [{ v: fmt(mx), msg: 'The range is the largest value minus the smallest.' }];
      if (mn < 0) traps.push({ v: fmt(mx + mn), msg: `Subtracting a negative number adds it: ${fmt(mx)} ${MI} (${fmt(mn)}) = ${fmt(mx)} + ${fmt(-mn)}.` });
    }
    return { p: { kind, n }, q, ans: { type: 'num', v: fmt(res), ...(kind === 'mean' ? { allDigits: true } : {}) }, steps, traps: uniq(fmt(res), traps) };
  } });

  def('mean-missing', { title: 'Working backwards from a mean', calc: false, make(r) {
    const kind = r.pick(['one', 'one', 'new']);
    let q, res, steps, traps = [], unit, g = 0;
    if (kind === 'one') {
      let n, m, xs, x; do { n = r.int(4, 7); m = r.int(5, 30); xs = []; for (let k = 0; k < n - 1; k++) xs.push(r.int(Math.max(1, m - 10), m + 10)); x = m * n - xs.reduce((s, y) => s + y, 0); } while ((x < 1 || x > m + 25) && g++ < 300);
      const who = r.pick(NAMES), S = m * n - x; res = x;
      q = `${who} played ${n} rounds of a game. The mean score was ${m}. The scores for the first ${n - 1} rounds were ${xs.join(', ')}. What was the score in the last round?`;
      steps = [stp(`The total of all ${n} scores is ${m} × ${n} = `, fmt(m * n)), stp(`The first ${n - 1} scores add up to ${xs.join(' + ')} = `, fmt(S)), stp(`So the last score is ${m * n} ${MI} ${S} = `, fmt(x))];
      traps = [{ v: fmt(m), msg: 'That is the mean of all the scores. Work out the total first: mean × number of rounds.' }, { v: fmt(m * (n - 1) - S), msg: `There are ${n} rounds, so the total is ${m} × ${n}.` }].filter((t) => Number(t.v) > 0); // nobody gives a score of 0 or less
    } else {
      let n, m1, m2, x; do { n = r.int(3, 9); m1 = r.int(2, 12) + r.pick([0, 0.5]); m2 = m1 + r.pick([-1, -0.5, 0.5, 1, 1.5, 2]); x = (n + 1) * m2 - n * m1; } while ((x <= 0 || x > 40 || m2 <= 0) && g++ < 300);
      unit = 'kg'; res = x;
      q = `The mean mass of ${n} parcels is ${fmt(m1)} kg. One more parcel is added, and the mean mass of all ${n + 1} parcels is now ${fmt(m2)} kg. Find the mass of the extra parcel.`;
      steps = [stp(`The total for the first ${n} parcels is ${fmt(m1)} × ${n} = `, fmt(n * m1)), stp(`The total for all ${n + 1} parcels is ${fmt(m2)} × ${n + 1} = `, fmt((n + 1) * m2)), stp(`So the extra parcel is ${fmt((n + 1) * m2)} ${MI} ${fmt(n * m1)} = `, fmt(x))];
      traps = [{ v: fmt(m2), msg: 'That is the new mean. Work out both totals, then find the difference.' }, { v: fmt(n * (m2 - m1)), msg: `The new total is for ${n + 1} parcels, so it is ${fmt(m2)} × ${n + 1}.` }].filter((t) => Number(t.v) > 0); // nor a mass of 0 or less
    }
    return { p: { kind }, q, ans: { type: 'num', v: fmt(res), ...(unit ? { unit } : {}) }, steps, traps: uniq(fmt(res), traps) };
  } });

  def('avg-iqr', { title: 'Quartiles and interquartile range', calc: false, ext: true, make(r) {
    const kind = r.pick(['lower quartile', 'upper quartile', 'interquartile range', 'interquartile range']), n = r.pick([7, 11, 11, 15]), [start, , lo, hi] = r.pick(AVG_CTX);
    const xs = []; for (let k = 0; k < n; k++) xs.push(r.int(lo, hi));
    const s = [...xs].sort((a, b) => a - b), p1 = (n + 1) / 4, p3 = 3 * (n + 1) / 4, Q1 = s[p1 - 1], Q3 = s[p3 - 1];
    const ordered = n > 7;
    const q = `${start.replace('N', n)} ${(ordered ? s : xs).map(fmt).join(', ')}${ordered ? ' (in order)' : ''}. Find the ${kind}.`;
    const steps = [...(ordered ? [] : [{ t: `In order: ${s.map(fmt).join(', ')}.` }]),
      stp(`The lower quartile is value number (${n} + 1) ÷ 4 = `, fmt(p1)), stp('so the lower quartile is ', fmt(Q1))];
    let res;
    if (kind === 'lower quartile') res = Q1;
    else {
      steps.push(stp(`The upper quartile is value number 3 × (${n} + 1) ÷ 4 = `, fmt(p3)), stp('so the upper quartile is ', fmt(Q3)));
      if (kind === 'upper quartile') { res = Q3; steps.splice(ordered ? 0 : 1, 2); } else { res = Q3 - Q1; steps.push(stp(`Interquartile range = ${fmt(Q3)} ${MI} ${br(Q1)} = `, fmt(res))); }
    }
    const traps = kind === 'interquartile range' ? [{ v: fmt(s[n - 1] - s[0]), msg: 'That is the range (largest minus smallest). The interquartile range is upper quartile minus lower quartile.' }, { v: fmt(Q3 - s[(n - 1) / 2]), msg: 'Subtract the lower quartile from the upper quartile, not the median.' }]
      : [{ v: fmt(kind === 'lower quartile' ? p1 : p3), msg: 'That is the position in the ordered list, not the value there.' }, { v: fmt(kind === 'lower quartile' ? Q3 : Q1), msg: `That is the ${kind === 'lower quartile' ? 'upper' : 'lower'} quartile.` }];
    return { p: { kind, n }, q, ans: { type: 'num', v: fmt(res) }, steps, traps: uniq(fmt(res), traps) };
  } });

  const FREQ_CTX = [ // [what the table shows, column heading, smallest value]
    ['the number of goals a football team scored in each of its N games', 'Goals', 0], ['the number of people in each of N cars at a checkpoint', 'People', 1],
    ['the shoe sizes of N students', 'Shoe size', 5], ['the number of pets owned by each of N students', 'Pets', 0], ['the scores when a dice was rolled N times', 'Score', 1]];
  def('freq-avg', { title: 'Averages from a frequency table', calc: true, make(r) {
    const kind = r.pick(['mean', 'mean', 'mean', 'median', 'mode', 'range']), [what, head, x0] = r.pick(FREQ_CTX);
    const k = head === 'Score' ? 6 : r.int(4, 6), xs = [...Array(k).keys()].map((i) => x0 + i);
    let N, fs, g = 0;
    do { N = r.pick([10, 20, 20, 25, 40, 50]); const cuts = [...Array(k - 1)].map(() => r.int(1, N - 1)).sort((a, b) => a - b); fs = [...cuts, N].map((c, i) => c - (i ? cuts[i - 1] : 0)); }
    while ((fs.some((f) => f < 1) || (kind === 'mode' && fs.filter((f) => f === Math.max(...fs)).length > 1)) && g++ < 400);
    const Sfx = xs.reduce((s, x, i) => s + x * fs[i], 0), data = []; xs.forEach((x, i) => { for (let j = 0; j < fs[i]; j++) data.push(x); });
    const q = `The frequency table shows ${what.replace('N', N)}. {tb:${head}|${xs.join('|')};Frequency|${fs.join('|')}} Find the ${kind}.`;
    let res, steps, traps = [];
    if (kind === 'mean') {
      res = Sfx / N;
      steps = [stp(`Multiply each value by its frequency and add, which gives ${xs.map((x, i) => `${x} × ${fs[i]}`).join(' + ')} = `, fmt(Sfx)), stp(`The total frequency is ${fs.join(' + ')} = `, fmt(N)), stp(`Mean = ${Sfx} ÷ ${N} = `, fmt(res))];
      // Sfx ÷ k can recur (k = 6), and she would type it rounded, so the trap matches the usual roundings
      const byCols = (Sfx * 1000) % k === 0 ? [Sfx / k] : [...new Set([Number((Sfx / k).toPrecision(3)), Math.round(Sfx / k * 100) / 100, Math.round(Sfx / k * 10) / 10])];
      traps = [...byCols.map((v) => ({ v: fmt(v), msg: `Divide by the total frequency (${N}), not by the number of columns (${k}).` })), { v: fmt(xs.reduce((s, x) => s + x, 0) / k), msg: 'That is the mean of the values in the top row. Each value counts as many times as its frequency.' }, { v: fmt(Sfx), msg: 'That is the total. Divide it by the total frequency.' }]
        .filter((t) => Math.abs(Number(String(t.v).replace(MI, '-')) - res) >= 0.1); // one this close could be her rounding of the right answer (2.0 for 1.975), so it would misread her
    } else if (kind === 'median') {
      res = median(data); const cum = []; fs.forEach((f, i) => cum.push((cum[i - 1] || 0) + f));
      steps = [{ t: `Running totals of the frequencies: ${cum.join(', ')}.` }];
      if (N % 2) steps.push(stp(`There are ${N} values, so the median is value number (${N} + 1) ÷ 2 = `, fmt((N + 1) / 2)), stp('The running totals show that value is ', fmt(res)));
      else steps.push({ t: `There are ${N} values, so the median is halfway between value number ${N / 2} and value number ${N / 2 + 1}.` }, stp(`The running totals show they are ${data[N / 2 - 1]} and ${data[N / 2]}, so the median is `, fmt(res)));
      traps = [{ v: fmt(median(xs)), msg: 'That is the middle of the top row. Find the middle of all the values, using the frequencies.' }, { v: fmt(N % 2 ? (N + 1) / 2 : N / 2), msg: 'That is the position of the median, not its value. Use the running totals to find which value is there.' }];
    } else if (kind === 'mode') {
      const top = Math.max(...fs); res = xs[fs.indexOf(top)];
      steps = [stp('The highest frequency is ', fmt(top)), stp('so the mode is the value with that frequency, ', fmt(res))];
      traps = [{ v: fmt(top), msg: `${top} is the highest frequency. The mode is the value that has it, ${res}.` }];
    } else {
      res = xs[k - 1] - xs[0];
      steps = [stp(`Range = largest value ${MI} smallest value = ${xs[k - 1]} ${MI} ${xs[0]} = `, fmt(res))];
      traps = [{ v: fmt(Math.max(...fs) - Math.min(...fs)), msg: 'The range is worked out from the values in the top row, not the frequencies.' }];
    }
    return { p: { kind, N }, q, ans: { type: 'num', v: fmt(res), ...(kind === 'mean' ? { allDigits: true } : {}) }, steps, traps: uniq(fmt(res), traps) };
  } });

  const PIE_CTX = [['students', 'their favourite sport', 'netball'], ['visitors to Queenstown', 'their main activity', 'jet boating'], ['people', 'how they get to work', 'cycling'], ['students', 'their favourite subject', 'maths']];
  def('pie-angle', { title: 'Pie charts', calc: false, make(r) {
    const kind = r.pick(['angle', 'angle', 'reverse', 'missing']), [who, what, cat] = r.pick(PIE_CTX);
    let q, res, steps, traps = [], unit = '°';
    if (kind === 'missing') {
      let as, g = 0; const k = r.int(3, 4);
      do { as = [...Array(k)].map(() => 5 * r.int(6, 30)); } while ((360 - as.reduce((s, a) => s + a, 0) < 20) && g++ < 200);
      res = 360 - as.reduce((s, a) => s + a, 0);
      q = `A pie chart has ${k + 1} sectors. ${k === 3 ? 'Three' : 'Four'} of them have angles of ${as.slice(0, -1).map((a) => `${a}°`).join(', ')} and ${as[k - 1]}°. Find the angle of the last sector.`;
      steps = [stp(`The angles round the centre add up to 360°, so the last angle is 360 ${MI} ${as.join(` ${MI} `)} = `, fmt(res))];
      traps = [{ v: fmt(as.reduce((s, a) => s + a, 0)), msg: 'That is the total of the angles you were given. Take it away from 360°.' }];
      if (res > 180) traps.push({ v: fmt(res - 180), msg: 'The angles round the centre of a circle add up to 360°, not 180°.' });
    } else {
      const N = r.pick([12, 18, 20, 24, 30, 36, 40, 45, 60, 72, 90, 120, 180]), per = 360 / N, c = r.int(1, N - 1), A = c * per;
      if (kind === 'angle') {
        res = A;
        q = `In a survey, ${N} ${who} were asked ${what}. ${c} chose ${cat}. What angle should the ${cat} sector have in a pie chart?`;
        steps = [stp(`The whole circle is 360°, shared between ${N} ${who}, so each one gets 360 ÷ ${N} = `, fmt(per), '', { a: '°.' }), stp(`${c} ${who} get ${c} × ${fmt(per)} = `, fmt(A), '', { a: '°.' })];
        traps = [{ v: fmt(per), msg: `That is the angle for one of them. Multiply by the ${c} who chose ${cat}.` }];
        if ((c * 100) % N === 0) traps.push({ v: fmt(c * 100 / N), msg: 'That is the percentage. A pie chart shares out 360°, not 100.' });
      } else {
        res = c; unit = '';
        q = `A pie chart shows the answers of ${N} ${who} asked ${what}. The ${cat} sector has an angle of ${fmt(A)}°. How many of them chose ${cat}?`;
        steps = [stp(`Each one of the ${N} gets 360 ÷ ${N} = `, fmt(per), '', { a: '°.' }), stp(`So the number who chose ${cat} is ${fmt(A)} ÷ ${fmt(per)} = `, fmt(c))];
        traps = [{ v: fmt(A), msg: 'That is the angle. Divide it by the angle for one person to find how many people it stands for.' }];
      }
    }
    return { p: { kind }, q, ans: { type: 'num', v: fmt(res), ...(unit ? { unit } : {}) }, steps, traps: uniq(fmt(res), traps) };
  } });

  def('picto', { title: 'Pictograms', calc: false, make(r) {
    const key = r.pick([2, 4, 4, 6, 8, 10, 20]), w = r.int(2, 9), part = key % 4 === 0 ? r.pick([2, 4]) : 2, kind = r.pick(['read', 'read', 'draw']);
    const frac = part === 2 ? 'half a symbol' : 'a quarter of a symbol', bit = key / part, total = w * key + bit;
    const [intro, noun, day] = r.pick([['A pictogram shows the number of cars that used a car park each day.', 'cars', 'Monday'], ['A pictogram shows the number of people who visited a museum each day.', 'people', 'Saturday'],
      ['A pictogram shows the number of ice creams a shop sold each day.', 'ice creams', 'Sunday'], ['A pictogram shows the number of books borrowed from a library each day.', 'books', 'Friday']]);
    let q, res, steps, traps;
    if (kind === 'read') {
      res = total;
      q = `${intro} One whole symbol stands for ${key} ${noun}. The row for ${day} shows ${w} whole symbols and ${frac}. How many ${noun} does it show?`;
      steps = [stp(`The whole symbols show ${w} × ${key} = `, fmt(w * key)), stp(`${frac[0] === 'h' ? 'Half a symbol' : 'A quarter of a symbol'} shows ${key} ÷ ${part} = `, fmt(bit)), stp(`Total = ${w * key} + ${fmt(bit)} = `, fmt(total))];
      traps = [{ v: fmt(w + 1 / part), msg: `That is the number of symbols. Each whole symbol stands for ${key}.` }, { v: fmt(w * key), msg: `Count the part symbol too: ${frac} stands for ${key} ÷ ${part}.` }];
    } else {
      res = w + 1 / part;
      q = `${intro} One whole symbol stands for ${key} ${noun}. How many symbols are needed to show ${total} ${noun}?`;
      steps = [stp(`Symbols needed = ${total} ÷ ${key} = `, fmt(res)), { t: `That is ${w} whole symbols and ${frac}.` }];
      traps = [{ v: fmt(total * key), msg: `Divide by ${key}: each symbol stands for ${key} ${noun}, so you need fewer symbols than ${noun}.` }];
    }
    return { p: { kind, key }, q, ans: { type: 'num', v: fmt(res) }, steps, traps: uniq(fmt(res), traps) };
  } });

  const SL_CTX = [['the ages, in years, of the members of a tramping club', 'years'], ['the marks out of 80 that a class scored in a test', 'marks'], ['the times, in seconds, that students took to solve a puzzle', 'seconds'], ['the heights, in cm, of some tomato plants', 'cm']]; // values run from 10 to 69, so every one is possible
  def('stem-leaf', { title: 'Stem-and-leaf diagrams', calc: false, make(r) {
    const kind = r.pick(['median', 'median', 'range', 'mode', 'count']), [what, unit] = r.pick(SL_CTX);
    let xs, n, g = 0;
    do { n = r.int(11, 17); const lo = r.int(1, 3) * 10; xs = [...Array(n)].map(() => r.int(lo, lo + r.int(25, 39))).sort((a, b) => a - b); }
    while ((kind === 'mode' && !modeOf(xs)) && g++ < 400);
    const stems = []; for (let st = Math.floor(xs[0] / 10); st <= Math.floor(xs[n - 1] / 10); st++) stems.push(st);
    const sl = stems.map((st) => `${st}|${xs.filter((x) => Math.floor(x / 10) === st).map((x) => x % 10).join(' ')}`).join(';');
    const ks = stems[1] || stems[0], kl = r.int(0, 9);
    let X, h = 0; do { X = r.int(xs[1], xs[n - 2]); } while (xs.filter((x) => x > X).length < 2 && h++ < 50);
    const ask = kind === 'count' ? `How many values are more than ${X}?` : `Find the ${kind}.`;
    const q = `The stem-and-leaf diagram shows ${what}. {sl:${sl}} Key: ${ks} | ${kl} means ${ks * 10 + kl} ${unit}. ${ask}`;
    let res, steps, traps = [];
    if (kind === 'median') {
      const pos = (n + 1) / 2; res = median(xs);
      steps = [{ t: `There are ${n} values, and the diagram already has them in order.` }];
      if (n % 2) steps.push(stp(`The median is value number (${n} + 1) ÷ 2 = `, fmt(pos)), stp('Counting along the leaves, that value is ', fmt(res)));
      else steps.push({ t: `The median is halfway between value number ${n / 2} and value number ${n / 2 + 1}.` }, stp(`Counting along the leaves, they are ${xs[n / 2 - 1]} and ${xs[n / 2]}, so the median is (${xs[n / 2 - 1]} + ${xs[n / 2]}) ÷ 2 = `, fmt(res)));
      traps = [{ v: fmt(n % 2 ? pos : n / 2), msg: 'That is the position of the median. Count along the leaves to find the value there.' }];
    } else if (kind === 'range') {
      res = xs[n - 1] - xs[0];
      steps = [{ t: `The smallest value is ${xs[0]} (the first leaf) and the largest is ${xs[n - 1]} (the last leaf).` }, stp(`Range = ${xs[n - 1]} ${MI} ${xs[0]} = `, fmt(res))];
      traps = [{ v: fmt((xs[n - 1] % 10) - (xs[0] % 10)), msg: 'Use the whole values, stem and leaf together (the key shows how), not just the leaves.' }];
    } else if (kind === 'mode') {
      const [m, cnt] = modeOf(xs); res = m;
      steps = [{ t: 'Look for the leaf that appears most often in one row.' }, stp('The value that appears most often is ', fmt(m), '', { a: ` (${cnt} times).` })];
      traps = [{ v: fmt(m % 10), msg: `That is just the leaf. Put the stem with it: the key shows how, so the value is ${m}.` }, { v: fmt(cnt), msg: `${m} appears ${cnt} times. The mode is the value, not how many times it appears.` }];
    } else {
      const big = xs.filter((x) => x > X); res = big.length;
      steps = [{ t: big.length ? `The values more than ${X} are ${big.join(', ')}.` : `No value is more than ${X}.` }, stp('So the number of values more than ' + X + ' is ', fmt(res))];
      if (xs.includes(X)) traps.push({ v: fmt(xs.filter((x) => x >= X).length), msg: `"More than ${X}" does not include ${X} itself.` });
      traps.push({ v: fmt(n - res), msg: `That is how many are ${X} or less.` });
    }
    return { p: { kind, n }, q, ans: { type: 'num', v: fmt(res) }, steps, traps: uniq(fmt(res), traps) };
  } });

  const CMP_CTX = [ // [what is measured, the two groups, what a higher average means, the averages it can have, the ranges it can have]
    ['the goals two netball teams scored in their games this season', ['the Hawks', 'the Kea'], 'scored more goals on average', [20, 50], [4, 20]],
    ['the marks out of 100 that two classes got in the same test', ['Class 10R', 'Class 10K'], 'got higher marks on average', [45, 80], [15, 45]],
    ['the numbers of fish two people caught each day on a fishing trip', ['Aroha', 'Tama'], 'caught more fish on average', [2, 9], [2, 8]],
    ['the times, in minutes, two groups of trampers took to walk the same track', ['Group A', 'Group B'], 'took longer on average', [40, 90], [5, 30]]];
  const poss = (s) => (/s$/.test(s) ? `${s}'` : `${s}'s`); // the Hawks' results, Tama's results
  def('compare-avg', { title: 'Comparing data sets', calc: false, make(r) {
    const [what, [A, B], more, [aLo, aHi], [sLo, sHi]] = r.pick(CMP_CTX), av = r.pick(['median', 'mean']);
    const a1 = r.int(aLo, aHi), a2 = r.intEx(aLo, aHi, [a1]), s1 = r.int(sLo, sHi), s2 = r.intEx(sLo, sHi, [s1]);
    const hiAv = a1 > a2 ? A : B, steady = s1 < s2 ? A : B, cap = (s) => s[0].toUpperCase() + s.slice(1);
    const st = (x, y) => `${cap(x)} ${more}, and ${poss(y)} results were more consistent.`;
    const right = st(hiAv, steady), lo = hiAv === A ? B : A, wobbly = steady === A ? B : A;
    const opts = r.shuffle([st(A, A), st(A, B), st(B, A), st(B, B)]);
    const q = `The table compares ${what}. {tb: |${cap(av)}|Range;${cap(A)}|${a1}|${s1};${cap(B)}|${a2}|${s2}} Which statement is correct?`;
    const steps = [{ t: `Compare the averages: ${a1 > a2 ? a1 : a2} is bigger than ${a1 > a2 ? a2 : a1}, so ${hiAv} ${more}.` },
      { t: `Compare the ranges: ${Math.min(s1, s2)} is smaller than ${Math.max(s1, s2)}, so ${poss(steady)} results were less spread out, which means more consistent.` },
      stp('So the correct statement is: ', right, 'text')];
    const traps = [{ v: opts.indexOf(st(hiAv, wobbly)), msg: 'A bigger range means the results are more spread out, so less consistent. The smaller range is the more consistent one.' },
      { v: opts.indexOf(st(lo, steady)), msg: `Compare the ${av}s: the bigger ${av} belongs to ${hiAv}.` },
      { v: opts.indexOf(st(lo, wobbly)), msg: `Check both: the bigger ${av} belongs to ${hiAv}, and the smaller range (more consistent) to ${steady}.` }];
    return { p: { av }, q, ans: { type: 'choice', options: opts, answer: opts.indexOf(right) }, steps, traps };
  } });

  /* =========================================================================================
     N13 to N15 Indices (C1.7, C2.4; fractional powers E1.7, E2.4)
     ========================================================================================= */
  const pw = (b, e) => `${b}${sup(e)}`; // 2⁻³, x⁵
  const powVal = (a, e) => (e >= 0 ? fmt(a ** e) : `1/${a ** -e}`); // the exact value of a to the power e, as value text
  const numVal = (v) => { const p = parseNum(v); return p ? p.f[0] / p.f[1] : NaN; };
  const dropSame = (ans, traps) => uniq(ans, traps).filter((t) => Math.abs(numVal(t.v) - numVal(ans)) > 1e-12); // no common mistake that is worth the right answer
  const NEG_POW = [[2, 1], [2, 2], [2, 3], [2, 4], [2, 5], [2, 6], [3, 1], [3, 2], [3, 3], [3, 4], [4, 1], [4, 2], [4, 3], [5, 1], [5, 2], [5, 3], [6, 2], [7, 2], [8, 2], [9, 2], [10, 1], [10, 2], [10, 3]];

  def('idx-value', { title: 'Zero and negative powers', calc: false, make(r) {
    const kind = r.pick(['zero', 'neg', 'neg', 'neg', 'frac', 'frac', 'ten']), ask = r.pick(['Work out', 'Find the value of']);
    if (kind === 'zero') {
      const b = r.pick([2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 100]), k = r.pick([1, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      const first = { t: `Any number except 0 to the power 0 is 1, so ${pw(b, 0)} = `, v: '1' };
      if (k === 1) {
        return { p: { kind, b, k }, q: `${ask} ${pw(b, 0)}.`, ans: { type: 'num', v: '1' }, steps: [first],
          traps: [{ v: '0', msg: 'A power of 0 does not make the answer 0. Any number except 0 to the power 0 is 1.' }, { v: fmt(b), msg: `That is ${pw(b, 1)}, which is ${b}. A power of 0 gives 1.` }] };
      }
      return { p: { kind, b, k }, q: `${ask} ${k} × ${pw(b, 0)}.`, ans: { type: 'num', v: fmt(k) }, steps: [first, { t: `${k} × 1 = `, v: fmt(k) }],
        traps: [{ v: '0', msg: `${pw(b, 0)} is 1, not 0, so the answer is ${k} × 1.` }, { v: fmt(k * b), msg: `${pw(b, 0)} is 1, not ${b}. Any number except 0 to the power 0 is 1.` }, { v: '1', msg: `${pw(b, 0)} = 1, but it is multiplied by ${k}.` }] };
    }
    if (kind === 'neg') {
      const [a, n] = r.pick(NEG_POW), P = a ** n;
      const steps = [{ t: `A negative power means 1 divided by the positive power: ${pw(a, -n)} = {f:1|${pw(a, n)}}` }];
      if (n > 1) steps.push({ t: `${pw(a, n)} = ${Array(n).fill(a).join(' × ')} = `, v: fmt(P) });
      steps.push({ t: `So ${pw(a, -n)} = `, v: `1/${P}` });
      const traps = [{ v: fmt(-P), msg: `A negative power does not make the answer negative. ${pw(a, -n)} is 1 divided by ${pw(a, n)}.` },
        { v: fmt(P), msg: `That is ${pw(a, n)}. The minus sign in the power means 1 divided by it.` }];
      if (a * n !== P) traps.push({ v: fmt(-a * n), msg: `The power does not multiply the number: ${pw(a, -n)} is 1 divided by ${pw(a, n)}.` }, { v: `1/${a * n}`, msg: `${pw(a, n)} is ${Array(n).fill(a).join(' × ')}, not ${a} × ${n}.` });
      return { p: { kind, a, n }, q: `${ask} ${pw(a, -n)}.`, ans: { type: 'num', v: `1/${P}` }, steps, traps: dropSame(`1/${P}`, traps) };
    }
    if (kind === 'frac') {
      let p, q, n, g = 0;
      do { q = r.int(2, 6); p = r.int(1, q + 2); n = r.pick([1, 2, 2, 2, 3]); } while ((p === q || gcd(p, q) !== 1 || p ** n > 125 || q ** n > 216) && g++ < 200);
      const base = `({${p}/${q}})`, flip = p === 1 ? `${q}` : `({${q}/${p}})`, res = fv(F(q ** n, p ** n));
      const steps = n === 1 ? [{ t: `A power of ${MI}1 turns the fraction upside down: ${base}${sup(-1)} = `, v: res }]
        : [{ t: `A negative power turns the fraction upside down: ${base}${sup(-n)} = ${flip}${sup(n)}` },
          { t: p === 1 ? `${q}${sup(n)} = ` : `${flip}${sup(n)} = {f:${q}${sup(n)}|${p}${sup(n)}} = `, v: res }];
      const traps = [{ v: fv(F(p ** n, q ** n)), msg: `The minus sign in the power turns the fraction upside down first, so work with ${p === 1 ? q : `{${q}/${p}}`}.` },
        { v: fv(F(-(q ** n), p ** n)), msg: 'A negative power does not make the answer negative. It turns the fraction upside down.' }];
      if (n > 1) traps.push({ v: fv(F(q, p)), msg: `Upside down is right, but the power ${n} still applies to the top and the bottom.` });
      return { p: { kind, p, q, n }, q: `${ask} ${base}${sup(-n)}.`, ans: { type: 'num', v: res }, steps, traps: dropSame(res, traps) };
    }
    const n = r.int(1, 4), res = decStr(1, -n), T = 10 ** n;
    return { p: { kind, n }, q: `Write ${pw(10, -n)} as a decimal.`, ans: { type: 'num', v: res, form: 'dec' },
      steps: [{ t: `${pw(10, -n)} = {f:1|${pw(10, n)}} = {1/${T}}` }, { t: `As a decimal, {1/${T}} = `, v: res }],
      traps: [{ v: decStr(1, -n - 1), msg: `{1/${T}} = ${res}: the 1 is ${n === 1 ? 'in the first place' : `${n} places`} after the decimal point.` },
        { v: fmt(-T), msg: 'A negative power does not make the number negative. It makes it small: 1 divided by a power of 10.' }] };
  } });

  const POS_POW = { 2: 9, 3: 6, 4: 4, 5: 4, 6: 3, 7: 3, 8: 3, 9: 3 }; // the highest power of each number kept at 1000 or less
  def('idx-find', { title: 'Finding an unknown power', calc: false, make(r) {
    const kind = r.pick(['pos', 'pos', 'neg', 'neg', 'neg', 'zero', 'ten']);
    let a, k, N, steps, traps = [];
    if (kind === 'ten') {
      a = 10; k = r.pick([-4, -3, -2, -1, 2, 3, 4, 5, 6]); N = decStr(1, k);
      if (k > 0) {
        steps = [{ t: `${N} is 1 followed by ${k} zeros, so ${N} = ${pw(10, k)}` }, { t: 'So n = ', v: fmt(k) }];
        traps.push({ v: fmt(k + 1), msg: `Count the zeros, not the digits: ${N} has ${k} zeros, so it is ${pw(10, k)}.` }, { v: fmt(-k), msg: 'A number bigger than 1 is a positive power of 10.' });
      } else {
        steps = [{ t: `${N} = {1/${10 ** -k}} = {f:1|${pw(10, -k)}} = ${pw(10, k)}` }, { t: 'So n = ', v: fmt(k) }];
        traps.push({ v: fmt(-k), msg: 'A number less than 1 is a negative power of 10.' });
        if (k < -1) traps.push({ v: fmt(k + 1), msg: `Count the places to the 1, not the zeros: ${N} = {1/${10 ** -k}} = ${pw(10, k)}.` });
      }
    } else {
      a = r.pick([2, 2, 3, 3, 4, 5, 6, 7, 8, 9]);
      if (kind === 'zero') {
        k = 0; N = '1';
        steps = [{ t: `Any number except 0 to the power 0 is 1: ${pw(a, 0)} = 1` }, { t: 'So n = ', v: '0' }];
        traps.push({ v: '1', msg: `${pw(a, 1)} = ${a}, not 1. The power that gives 1 is 0.` });
      } else if (kind === 'pos') {
        k = r.int(2, POS_POW[a]); N = fmt(a ** k);
        steps = [{ t: `${Array(k).fill(a).join(' × ')} = ${N}, so ${N} = ${pw(a, k)}` }, { t: `${a}^n = ${pw(a, k)}, so n = `, v: fmt(k) }];
        if ((a ** k / a) !== k) traps.push({ v: fmt(a ** k / a), msg: `${a}^n means ${a} multiplied by itself n times, not ${a} × n. Count how many ${a}s multiply to make ${N}.` });
      } else {
        k = -r.int(1, POS_POW[a]); const P = a ** -k; N = `{1/${P}}`;
        steps = [{ t: `${P} = ${pw(a, -k)}, so ${N} = {f:1|${pw(a, -k)}}` }, { t: `1 divided by a power is a negative power: {f:1|${pw(a, -k)}} = ${pw(a, k)}` }, { t: 'So n = ', v: fmt(k) }];
        traps.push({ v: fmt(-k), msg: `${N} is 1 divided by ${pw(a, -k)}, and that is a negative power: ${pw(a, k)}.` });
      }
    }
    return { p: { kind, a, k }, q: `Find the value of n when ${a}^n = ${N}.`, ans: { type: 'num', v: fmt(k) }, steps, traps: dropSame(fmt(k), traps) };
  } });

  const LAW_LIM = { 2: [-4, 6], 3: [-3, 4], 5: [-3, 3], 10: [-3, 4] }; // the powers whose values stay easy to work out
  def('idx-law', { title: 'The rules of indices with numbers', calc: false, make(r) {
    const kind = r.pick(['mul', 'mul', 'div', 'div', 'pow', 'findm', 'findd', 'findp']), ask = r.pick(['Work out', 'Find the value of']);
    const a = r.pick([2, 2, 2, 3, 3, 5, 10]), [lo, hi] = LAW_LIM[a], inLim = (e) => e >= lo && e <= hi, nz = (x, y) => r.intEx(x, y, [0, 1]); // no power of 1 in a question: 3¹ is written 3
    const ok = (e) => Math.abs(e) <= (a === 2 ? 12 : a === 3 ? 8 : 6); // a common-mistake value that is still a believable number
    let p, q, s, g = 0, q2, steps, traps = [], v;
    if (kind === 'mul' || kind === 'findm') {
      do { p = nz(-5, 8); q = nz(-5, 8); s = p + q; } while ((!inLim(s) || (kind === 'findm' && q === 1)) && g++ < 300);
      if (kind === 'mul') {
        q2 = `${ask} ${pw(a, p)} × ${pw(a, q)}.`; v = powVal(a, s);
        steps = [{ t: `Same number, so add the powers: ${fmt(p)} + ${br(q)} = `, v: fmt(s) }, { t: `${pw(a, s)} = `, v }];
        if (ok(p * q)) traps.push({ v: powVal(a, p * q), msg: `When you multiply powers of the same number, add the powers: ${fmt(p)} + ${br(q)} = ${fmt(s)}.` });
        if (s !== 0) traps.push({ v: powVal(a, -s), msg: `Check the signs: ${fmt(p)} + ${br(q)} = ${fmt(s)}, so the answer is ${pw(a, s)}.` });
        if (ok(2 * s) && s !== 0) traps.push({ v: powVal(a, 2 * s), msg: `Only the powers change: the number stays ${a}. ${pw(a, p)} × ${pw(a, q)} = ${pw(a, s)}.` });
      } else {
        q2 = `Find the value of n when ${pw(a, p)} × ${a}^n = ${pw(a, s)}.`; v = fmt(q);
        steps = [{ t: `Same number, so the powers add: ${fmt(p)} + n = ${fmt(s)}` }, { t: `n = ${fmt(s)} ${MI} ${br(p)} = `, v }];
        traps.push({ v: fmt(s + p), msg: `Take ${fmt(p)} away from ${fmt(s)}: n = ${fmt(s)} ${MI} ${br(p)}.` }, { v: fmt(-q), msg: `Check the signs: n = ${fmt(s)} ${MI} ${br(p)}.` });
      }
    } else if (kind === 'div' || kind === 'findd') {
      do { p = nz(-4, 8); q = nz(-4, 8); s = p - q; } while ((!inLim(s) || p === q) && g++ < 300);
      if (kind === 'div') {
        q2 = `${ask} ${pw(a, p)} ÷ ${pw(a, q)}.`; v = powVal(a, s);
        steps = [{ t: `Same number, so subtract the powers: ${fmt(p)} ${MI} ${br(q)} = `, v: fmt(s) }, { t: `${pw(a, s)} = `, v }];
        if (ok(p + q)) traps.push({ v: powVal(a, p + q), msg: `When you divide powers of the same number, subtract the powers: ${fmt(p)} ${MI} ${br(q)} = ${fmt(s)}.` });
        traps.push({ v: powVal(a, -s), msg: `Subtract the second power from the first: ${fmt(p)} ${MI} ${br(q)} = ${fmt(s)}.` });
        if (p % q === 0 && ok(p / q)) traps.push({ v: powVal(a, p / q), msg: 'When you divide, subtract the powers. Do not divide them.' });
      } else {
        q2 = `Find the value of n when ${pw(a, p)} ÷ ${a}^n = ${pw(a, s)}.`; v = fmt(q);
        steps = [{ t: `Same number, so the powers subtract: ${fmt(p)} ${MI} n = ${fmt(s)}` }, { t: `n = ${fmt(p)} ${MI} ${br(s)} = `, v }];
        traps.push({ v: fmt(-q), msg: `Check the order: ${fmt(p)} ${MI} n = ${fmt(s)}, so n = ${fmt(p)} ${MI} ${br(s)}.` }, { v: fmt(p + s), msg: `${fmt(p)} ${MI} n = ${fmt(s)}, so n = ${fmt(p)} ${MI} ${br(s)}.` });
      }
    } else {
      do { p = nz(-3, 4); q = nz(-3, 4); s = p * q; } while ((!inLim(s) || p === 1 || q === 1 || p === -1 && q === -1) && g++ < 300);
      if (kind === 'pow') {
        q2 = `${ask} (${pw(a, p)})${sup(q)}.`; v = powVal(a, s);
        steps = [{ t: `A power of a power: multiply the powers: ${fmt(p)} × ${br(q)} = `, v: fmt(s) }, { t: `${pw(a, s)} = `, v }];
        if (ok(p + q)) traps.push({ v: powVal(a, p + q), msg: `For a power of a power, multiply the powers: ${fmt(p)} × ${br(q)} = ${fmt(s)}.` });
        if (s !== 0) traps.push({ v: powVal(a, -s), msg: `Check the signs: ${fmt(p)} × ${br(q)} = ${fmt(s)}.` });
      } else {
        q2 = `Find the value of n when (${pw(a, p)})^n = ${pw(a, s)}.`; v = fmt(q);
        steps = [{ t: `A power of a power, so the powers multiply: ${fmt(p)} × n = ${fmt(s)}` }, { t: `n = ${fmt(s)} ÷ ${br(p)} = `, v }];
        traps.push({ v: fmt(s - p), msg: `For a power of a power the powers multiply, they do not add: ${fmt(p)} × n = ${fmt(s)}.` });
      }
    }
    return { p: { kind, a, p, q, s }, q: q2, ans: { type: 'num', v }, steps, traps: dropSame(v, traps) };
  } });

  const mon = (c, ps) => { // one algebra term: the number, then each letter (in order) with its power: 12x⁷y², x, 5
    const lets = ps.filter(([, e]) => e !== 0).sort((A, B) => (A[0] < B[0] ? -1 : 1)).map(([l, e]) => l + (e === 1 ? '' : sup(e))).join('');
    if (!lets) return fmt(c);
    return (c === 1 ? '' : c === -1 ? MI : fmt(c)) + lets;
  };
  def('idx-simp', { title: 'Simplifying with the rules of indices', calc: false, make(r) {
    const kind = r.pick(['pure', 'pure', 'mul', 'mul', 'two', 'div', 'div', 'pow', 'pow']), v = r.pick(['x', 'a', 'y', 'p', 'm', 't']);
    const fin = (res) => stp('So the answer is ', res, 'expr', { form: 'mono' });
    let q, res, steps, traps = [], g = 0;
    if (kind === 'pure') {
      const op = r.pick(['×', '÷', '^']);
      let p, n, s;
      if (op === '×') { p = r.int(2, 9); n = r.int(2, 8); s = p + n; } else if (op === '÷') { p = r.int(5, 12); n = r.int(2, p - 1); s = p - n; } else { p = r.int(2, 5); n = r.int(2, 4); s = p * n; }
      res = pw(v, s);
      if (op === '×') { q = `${pw(v, p)} × ${pw(v, n)}`; steps = [stp(`Multiplying: add the powers. ${p} + ${n} = `, fmt(s)), fin(res)]; if (p * n !== s) traps.push({ v: pw(v, p * n), msg: `When you multiply, add the powers: ${p} + ${n} = ${s}.` }); }
      else if (op === '÷') { q = `${pw(v, p)} ÷ ${pw(v, n)}`; steps = [stp(`Dividing: subtract the powers. ${p} ${MI} ${n} = `, fmt(s)), fin(res)]; traps.push({ v: pw(v, p + n), msg: `When you divide, subtract the powers: ${p} ${MI} ${n} = ${s}.` }); if (p % n === 0 && p / n !== s) traps.push({ v: mon(1, [[v, p / n]]), msg: 'When you divide, subtract the powers. Do not divide them.' }); }
      else { q = `(${pw(v, p)})${sup(n)}`; steps = [stp(`A power of a power: multiply the powers. ${p} × ${n} = `, fmt(s)), fin(res)]; if (p + n !== s) traps.push({ v: pw(v, p + n), msg: `For a power of a power, multiply the powers: ${p} × ${n} = ${s}.` }); }
    } else if (kind === 'mul') {
      let c1, c2, p, n, s;
      do { c1 = r.int(2, 9); c2 = r.int(2, 9); p = r.intEx(-4, 9, [0, 1]); n = r.intEx(-4, 9, [0]); s = p + n; } while ((s < 1 || s > 12 || (p < 0 && n < 0)) && g++ < 300);
      res = mon(c1 * c2, [[v, s]]); q = `${mon(c1, [[v, p]])} × ${mon(c2, [[v, n]])}`;
      steps = [stp(`Multiply the numbers: ${c1} × ${c2} = `, fmt(c1 * c2)), stp(`Add the powers of ${v}: ${fmt(p)} + ${br(n)} = `, fmt(s)), fin(res)];
      if (c1 + c2 !== c1 * c2) traps.push({ v: mon(c1 + c2, [[v, s]]), msg: `Multiply the numbers in front: ${c1} × ${c2} = ${c1 * c2}, not ${c1} + ${c2}.` });
      if (p * n >= 1 && p * n !== s) traps.push({ v: mon(c1 * c2, [[v, p * n]]), msg: `When you multiply, add the powers of ${v}: ${fmt(p)} + ${br(n)} = ${s}.` });
    } else if (kind === 'two') {
      let c1, c2, p, p2, n, n2;
      do { c1 = r.int(2, 9); c2 = r.int(2, 9); p = r.int(2, 8); p2 = r.intEx(-5, 5, [0]); n = r.int(1, 5); n2 = r.intEx(-2, 4, [0]); } while ((p + p2 < 1 || n + n2 < 1 || (p2 > 0 && n2 > 0)) && g++ < 300);
      res = mon(c1 * c2, [['x', p + p2], ['y', n + n2]]); q = `${mon(c1, [['x', p], ['y', n]])} × ${mon(c2, [['x', p2], ['y', n2]])}`;
      steps = [stp(`Multiply the numbers: ${c1} × ${c2} = `, fmt(c1 * c2)), stp(`Add the powers of x: ${fmt(p)} + ${br(p2)} = `, fmt(p + p2)), stp(`Add the powers of y: ${fmt(n)} + ${br(n2)} = `, fmt(n + n2)), fin(res)];
      if (c1 + c2 !== c1 * c2) traps.push({ v: mon(c1 + c2, [['x', p + p2], ['y', n + n2]]), msg: `Multiply the numbers in front: ${c1} × ${c2} = ${c1 * c2}, not ${c1} + ${c2}.` });
    } else if (kind === 'div') {
      let c2, k, p, n, s;
      do { c2 = r.int(2, 6); k = r.int(2, 6); p = r.int(3, 10); n = r.intEx(-3, p - 1, [0]); s = p - n; } while ((s < 1 || s > 12) && g++ < 300);
      res = mon(k, [[v, s]]); q = `${mon(c2 * k, [[v, p]])} ÷ ${mon(c2, [[v, n]])}`;
      steps = [stp(`Divide the numbers: ${c2 * k} ÷ ${c2} = `, fmt(k)), stp(`Subtract the powers of ${v}: ${fmt(p)} ${MI} ${br(n)} = `, fmt(s)), fin(res)];
      if (p + n >= 1) traps.push({ v: mon(k, [[v, p + n]]), msg: n < 0 ? `Taking away a negative power adds: ${fmt(p)} ${MI} ${br(n)} = ${s}.` : `When you divide, subtract the powers: ${fmt(p)} ${MI} ${br(n)} = ${s}.` });
      if (n > 1 && p % n === 0 && p / n !== s) traps.push({ v: mon(k, [[v, p / n]]), msg: 'When you divide, subtract the powers. Do not divide them.' });
      if (c2 * k - c2 !== k) traps.push({ v: mon(c2 * k - c2, [[v, s]]), msg: `Divide the numbers in front: ${c2 * k} ÷ ${c2} = ${k}.` });
    } else {
      let c, n, p, w = 0;
      do { c = r.int(1, 5); n = r.int(2, 4); p = r.int(1, 6); w = r.chance(0.35) ? r.int(1, 3) : 0; } while ((c ** n > 256 || p * n > 12 || w * n > 12 || (p === 1 && c === 1 && w === 0) || (c === 1 && w === 0 && r.chance(0.6))) && g++ < 300);
      const u = v === 'y' ? 'x' : 'y', ps = [[v, p * n], [u, w * n]];
      res = mon(c ** n, ps); q = `(${mon(c, [[v, p], [u, w]])})${sup(n)}`;
      steps = [];
      if (c > 1) steps.push(stp(`Everything inside the bracket is raised to the power ${n}. ${pw(c, n)} = `, fmt(c ** n)));
      [[v, p], [u, w]].filter(([, e]) => e).sort((A, B) => (A[0] < B[0] ? -1 : 1)).forEach(([l, e], i) =>
        steps.push(stp(i ? `And the powers of ${l}: ${e} × ${n} = ` : `A power of a power: multiply the powers of ${l}. ${e} × ${n} = `, fmt(e * n))));
      steps.push(fin(res));
      if (c > 1) traps.push({ v: mon(c, ps), msg: `The number in the bracket is raised to the power too: ${pw(c, n)} = ${c ** n}.` });
      if (c > 1 && c * n !== c ** n) traps.push({ v: mon(c * n, ps), msg: `${pw(c, n)} means ${Array(n).fill(c).join(' × ')}, not ${c} × ${n}.` });
      if (p + n !== p * n) traps.push({ v: mon(c ** n, [[v, p + n], [u, w ? w + n : 0]]), msg: `For a power of a power, multiply the powers: ${p} × ${n} = ${p * n}.` });
    }
    return { p: { kind, v }, q: `Simplify ${q}.`, ans: { type: 'expr', v: res, form: 'mono' }, steps, traps: uniq(res, traps) };
  } });

  const ROOTS = [[2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [9, 2], [10, 2], [12, 2], [2, 3], [3, 3], [4, 3], [5, 3], [10, 3], [2, 4], [3, 4], [2, 5], [2, 6]]; // [b, n]: b is the nth root of b to the power n
  const rootName = (n) => (n === 2 ? 'square root' : n === 3 ? 'cube root' : `${['fourth', 'fifth', 'sixth'][n - 4] || `${n}th`} root`);
  const rootSign = (a, n) => (n === 2 ? `√${a}` : `∛${a}`); // square and cube roots only
  def('idx-frac', { title: 'Fractional indices', calc: false, ext: true, make(r) {
    const kind = r.pick(['root', 'root', 'pow', 'pow', 'pow', 'neg', 'neg', 'frac']), ask = r.pick(['Work out', 'Find the value of']);
    let b, n, m, g = 0;
    if (kind === 'root') {
      [b, n] = r.pick(ROOTS); const a = b ** n;
      const traps = a % n === 0 && a / n !== b ? [{ v: fmt(a / n), msg: `A power of {1/${n}} does not mean divide by ${n}: it means the ${rootName(n)}.` }] : [];
      return { p: { kind, b, n }, q: `${ask} ${a}^{1/${n}}.`, ans: { type: 'num', v: fmt(b) },
        steps: [{ t: `A power of {1/${n}} means the ${rootName(n)}${n > 3 ? `: the number that gives ${a} when it is raised to the power ${n}` : ''}.` },
          { t: `So ${a}^{1/${n}} = ${n > 3 ? '' : `${rootSign(a, n)} = `}`, v: fmt(b) }], traps };
    }
    if (kind === 'frac') {
      let b1, b2, neg;
      do { n = r.pick([2, 2, 3]); b1 = r.int(2, n === 2 ? 5 : 4); b2 = r.int(2, n === 2 ? 5 : 4); m = n === 2 ? r.pick([1, 1, 3]) : r.pick([1, 2, 2]); neg = r.chance(0.4); } while ((b1 === b2 || gcd(b1, b2) !== 1 || (m === 3 && (b1 > 3 || b2 > 3))) && g++ < 300);
      const A = b1 ** n, B = b2 ** n, x = b1 ** m, y = b2 ** m, pf = `${neg ? MI : ''}${m}/${n}`;
      const res = neg ? fv(F(y, x)) : fv(F(x, y)), steps = [];
      if (neg) steps.push({ t: `The minus sign turns the fraction upside down: ({${A}/${B}})^{${pf}} = ({${B}/${A}})^{${m}/${n}}` });
      const [T, U, tv, uv] = neg ? [B, A, y, x] : [A, B, x, y];
      const part = (w, Z) => `${w}, ${Z}^{${m}/${n}} = ${m === 1 ? rootSign(Z, n) : `(${rootSign(Z, n)})${sup(m)}`} = `;
      steps.push({ t: part('Work on the top and the bottom separately. For the top', T), v: fmt(tv) }, { t: part('For the bottom', U), v: fmt(uv) }, { t: 'So the answer is ', v: res });
      const traps = neg ? [{ v: fv(F(-tv, uv)), msg: 'A negative power never makes the answer negative.' }] : [];
      if (neg) traps.push({ v: fv(F(x, y)), msg: 'The minus sign in the power turns the fraction upside down first.' });
      if (m > 1) traps.push({ v: neg ? fv(F(b2, b1)) : fv(F(b1, b2)), msg: `That is only the ${rootName(n)}. The top of the power, ${m}, still applies.` });
      return { p: { kind, b1, b2, n, m, neg }, q: `${ask} ({${A}/${B}})^{${pf}}.`, ans: { type: 'num', v: res }, steps, traps: dropSame(res, traps) };
    }
    do { [b, n] = r.pick(ROOTS); m = kind === 'neg' ? r.pick([1, 1, 2, 3]) : r.pick([2, 3, 4, 5]); } while ((gcd(m, n) !== 1 || b ** m > 1000 || (kind === 'pow' && m === 1)) && g++ < 300);
    const a = b ** n, v = b ** m, neg = kind === 'neg', pf = `${neg ? MI : ''}${m}/${n}`;
    const steps = [{ t: `The bottom of the power, ${n}, means the ${rootName(n)}: ${n > 3 ? `which number to the power ${n} is ${a}? ` : `${rootSign(a, n)} = `}`, v: fmt(b) }];
    if (m > 1) steps.push({ t: `The top, ${m}, is a power: ${pw(b, m)} = `, v: fmt(v) });
    if (neg) steps.push({ t: `The minus sign means 1 divided by it: ${a}^{${pf}} = `, v: `1/${v}` });
    const res = neg ? `1/${v}` : fmt(v), traps = [];
    if (m > 1) traps.push({ v: neg ? `1/${b}` : fmt(b), msg: `That is only the ${rootName(n)}. The top of the power, ${m}, still applies: ${pw(b, m)}.` });
    if ((a * m) % n === 0) traps.push({ v: fmt((neg ? -1 : 1) * a * m / n), msg: 'A fractional power is not a multiplication: the bottom of the power is a root and the top is a power.' });
    if (neg) traps.push({ v: fmt(v), msg: 'The minus sign in the power means 1 divided by the answer.' }, { v: fmt(-v), msg: 'A negative power never makes the answer negative. It means 1 divided by the answer.' });
    return { p: { kind, b, n, m }, q: `${ask} ${a}^{${pf}}.`, ans: { type: 'num', v: res }, steps, traps: dropSame(res, traps) };
  } });

  const EQ_TOP = { 2: 6, 3: 4, 5: 3, 10: 3 };
  def('idx-eqn', { title: 'Equations with powers', calc: false, ext: true, make(r) {
    const kind = r.pick(['simple', 'simple', 'simple', 'lin1', 'lin2', 'lin2']), c = r.pick([2, 2, 2, 3, 3, 5, 10]), top = EQ_TOP[c];
    const asPow = (j) => (j > 0 ? fmt(c ** j) : j === 0 ? '1' : `{1/${c ** -j}}`); // c to the power j, written as a number
    let g = 0, q, x, steps, traps = [];
    if (kind === 'simple') {
      let i, j;
      do { i = r.int(2, top); j = r.intEx(-top, top, [0]); } while ((j === i || j % i === 0 && r.chance(0.6)) && g++ < 300);
      x = fv(F(j, i)); q = `Solve ${c ** i}^x = ${asPow(j)}.`;
      steps = [{ t: `Write both sides as powers of ${c}: ${c ** i} = ${pw(c, i)} and ${asPow(j)} = ${pw(c, j)}` },
        { t: `So ${c}^{${i}x} = ${pw(c, j)}, and the powers must be equal: ${i}x = ${fmt(j)}` }, { t: 'x = ', v: x }];
      traps.push({ v: fv(F(i, j)), msg: `${i}x = ${fmt(j)}, so divide ${fmt(j)} by ${i}, not ${i} by ${fmt(j)}.` }, { v: fmt(j), msg: `${i}x = ${fmt(j)}: divide by ${i} to find x.` });
      if (j > 0 && (c ** j) % (c ** i) === 0) traps.push({ v: fmt(c ** j / c ** i), msg: `Dividing the numbers does not solve it. Write both sides as powers of ${c}.` });
      if (j > 0 && j < i) traps.push({ v: fmt(c ** (i - j)), msg: `Dividing the numbers does not solve it. Write both sides as powers of ${c}.` }); // 32^x = 2 answered 16
    } else if (kind === 'lin1') {
      let p, k, m;
      do { p = r.pick([1, 2, 2, 3]); k = r.intEx(-4, 4, [0]); m = r.int(-2, top); } while ((((m - k) % p !== 0 && !(p === 2 && r.chance(0.3))) || m - k === 0) && g++ < 300);
      const ex = expr([[p, 'x'], [k, '']]); x = fv(F(m - k, p));
      q = `Solve ${c}^{${ex}} = ${asPow(m)}.`;
      steps = [{ t: `Write ${asPow(m)} as a power of ${c}: ${asPow(m)} = ${pw(c, m)}` }, { t: `Same number, so the powers are equal: ${ex} = ${fmt(m)}` }];
      if (p === 1) steps.push({ t: `x = ${fmt(m)} ${k > 0 ? MI : '+'} ${Math.abs(k)} = `, v: x });
      else steps.push({ t: `${p}x = ${fmt(m)} ${k > 0 ? MI : '+'} ${Math.abs(k)} = ${fmt(m - k)}` }, { t: 'x = ', v: x });
      traps.push({ v: fv(F(m + k, p)), msg: `To move the ${k > 0 ? `+ ${k}` : `${MI} ${-k}`}, do the opposite to both sides: ${k > 0 ? `subtract ${k}` : `add ${-k}`}.` });
      if (p > 1) traps.push({ v: fmt(m - k), msg: `${p}x = ${fmt(m - k)}: divide by ${p} to find x.` });
    } else {
      let i, j, k;
      do { i = r.int(1, top - 1); j = r.int(i + 1, top); k = r.int(1, 4); } while ((F(i * k, j - i)[1] > 2 || i * k / (j - i) > 12) && g++ < 300);
      const a = c ** i, b = c ** j, swap = r.chance(0.5);
      const L = `${a}^{x + ${k}}`, Rr = `${b}^x`;
      x = fv(F(i * k, j - i)); q = `Solve ${swap ? `${Rr} = ${L}` : `${L} = ${Rr}`}.`;
      const lhs = i === 1 ? `x + ${k}` : `${i}(x + ${k})`, jx = `${j}x`, eq = (A, B) => (swap ? `${B} = ${A}` : `${A} = ${B}`);
      steps = [{ t: i === 1 ? `Write ${b} as a power of ${a}: ${b} = ${pw(a, j)}` : `Write both numbers as powers of ${c}: ${a} = ${pw(c, i)} and ${b} = ${pw(c, j)}` },
        { t: `Same number, so the powers are equal: ${eq(lhs, jx)}` }];
      if (i > 1) steps.push({ t: `Multiply out the bracket: ${eq(`${i}x + ${i * k}`, jx)}` });
      steps.push({ t: `Take ${i === 1 ? 'x' : `${i}x`} from both sides: ${eq(String(i * k), j - i === 1 ? 'x' : `${j - i}x`)}` });
      if (j - i > 1) steps.push({ t: 'x = ', v: x }); else steps[steps.length - 1] = { t: `Take ${i === 1 ? 'x' : `${i}x`} from both sides: x = `, v: x };
      if (i > 1) traps.push({ v: fv(F(k, j - i)), msg: `Multiply out the bracket first: ${i}(x + ${k}) = ${i}x + ${i * k}.` });
      traps.push({ v: fv(F(i * k, j + i)), msg: `Take ${i === 1 ? 'x' : `${i}x`} away from both sides, so the x terms subtract: ${j}x ${MI} ${i === 1 ? 'x' : `${i}x`}.` });
    }
    return { p: { kind, c }, q, ans: { type: 'num', v: x }, steps, traps: dropSame(x, traps) };
  } });

  /* =========================================================================================
     N16, N17 Standard form (C1.8, E1.8)
     ========================================================================================= */
  const sfTxt = (m, e) => `${m} × 10${sup(e)}`;
  function sfOf(D, k) { // the number D × 10 to the power k (D a whole number above 0) in standard form: { m, e }, m as text
    let ds = String(D);
    while (ds.length > 1 && ds.endsWith('0')) { ds = ds.slice(0, -1); k++; }
    return { m: ds.length === 1 ? ds : `${ds[0]}.${ds.slice(1)}`, e: k + ds.length - 1 };
  }
  const sfV = (D, k) => { const s = sfOf(D, k); return sfTxt(s.m, s.e); };
  const SF_FACTS = [ // [a true fact, rounded; #N stands for the number], with the number as D × 10 to the power k
    ['The Sun is about #N km from the Earth.', 15, 7], ['The Moon is about #N km from the Earth.', 384, 3],
    ['Light travels about #N km in one second.', 3, 5], ['About #N people live in New Zealand.', 53, 5],
    ['The distance round the Earth at the equator is about #N km.', 4, 4], ['Aoraki Mount Cook is #N m high.', 3724, 0],
    ['A human hair is about #N m wide.', 8, -5], ['A red blood cell is about #N m across.', 8, -6],
    ['A sheet of paper is about #N m thick.', 1, -4], ['A grain of salt has a mass of about #N g.', 6, -5]];
  const nzDigits = (r, len) => { let D; do { D = r.int(10 ** (len - 1), 10 ** len - 1); } while (D % 10 === 0); return D; }; // len digits, not ending in 0

  def('sf-write', { title: 'Writing numbers in standard form', calc: false, make(r) {
    const kind = r.pick(['big', 'big', 'small', 'small', 'fact', 'fix', 'fix']);
    if (kind === 'fix') { // a number written as a × 10 to a power, but with a not from 1 to 10
      const D = nzDigits(r, r.pick([1, 2, 2, 3])), len = String(D).length, up = r.chance(0.5);
      const jj = up ? (len === 1 ? -1 : r.int(0, len - 2)) : len + r.int(0, 1); // the number in front is D × 10^−jj: 10 or more when up, below 1 when not
      const m0 = decStr(D, -jj), st = sfOf(D, -jj), s = st.e, e0 = r.intEx(-6, 8, [0, 1, -s]), e = s + e0;
      const ans = sfTxt(st.m, e), traps = [{ v: sfTxt(st.m, e0 - s), msg: `${m0} = ${sfTxt(st.m, s)}, so the power ${s > 0 ? 'goes up' : 'goes down'} by ${Math.abs(s)}: ${fmt(e0)} + ${br(s)} = ${fmt(e)}.` },
        { v: sfTxt(st.m, e0), msg: `Changing ${m0} to ${st.m} changes its size, so the power of 10 must change too.` }];
      return { p: { kind, D, jj, e0 }, q: `Write ${sfTxt(m0, e0)} in standard form.`, ans: { type: 'sf', v: ans },
        steps: [{ t: `${m0} is ${s > 0 ? '10 or more' : 'less than 1'}, so it is not standard form yet: ${m0} = ${sfTxt(st.m, s)}` },
          { t: `So the number is ${st.m} × 10${sup(s)} × 10${sup(e0)}. Add the powers: ${fmt(s)} + ${br(e0)} = `, v: fmt(e) }, stp('So the answer is ', ans, 'sf')],
        traps: uniq(ans, traps) };
    }
    let D, k, ctx = null;
    if (kind === 'fact') [ctx, D, k] = r.pick(SF_FACTS);
    else { D = nzDigits(r, r.pick([1, 2, 2, 3])); const len = String(D).length; k = kind === 'big' ? r.int(Math.max(1, 4 - len), 9 - len) : -r.int(len, len + 5); }
    const N = decStr(D, k), { m, e } = sfOf(D, k), ans = sfTxt(m, e), traps = [];
    const q = ctx ? `${ctx.replace('#N', N)} Write this number in standard form.` : `Write ${N} in standard form.`;
    const steps = [{ t: `The number in front must be at least 1 and less than 10, so it is ${m}.` },
      { t: e > 0 ? `From ${m} to ${N}, the decimal point moves to the right. Count the places: the power of 10 is ` : `From ${m} to ${N}, the decimal point moves to the left, so the power is negative. Count the places: the power of 10 is `, v: fmt(e) },
      stp(`So ${N} = `, ans, 'sf')];
    if (e > 0) {
      const z = (N.match(/0+$/) || [''])[0].length;
      if (z && z !== e) traps.push({ v: sfTxt(m, z), msg: `Counting the zeros is not enough: the point moves past the other digits too. From ${m} to ${N} it moves ${e} places.` });
      traps.push({ v: sfTxt(m, e + 1), msg: `Count the places the point moves, not the digits: ${N} has ${e + 1} digits before the point, and the point moves ${e} places.` },
        { v: sfTxt(m, -e), msg: 'A number of 10 or more has a positive power of 10. Negative powers are for numbers less than 1.' });
    } else {
      if (e < -1) traps.push({ v: sfTxt(m, e + 1), msg: `Count every place the point moves, up to and including the first digit that is not 0: from ${N} to ${m} it moves ${-e} places.` });
      traps.push({ v: sfTxt(m, -e), msg: 'A number less than 1 has a negative power of 10.' });
    }
    return { p: { kind, D, k }, q, ans: { type: 'sf', v: ans }, steps, traps: uniq(ans, traps) };
  } });

  def('sf-read', { title: 'Reading and comparing standard form', calc: false, make(r) {
    const kind = r.pick(['big', 'big', 'small', 'small', 'order', 'order']);
    if (kind === 'order') {
      const big = r.chance(0.55), E = big ? r.int(2, 7) : r.int(-7, -2), s = big ? 1 : -1;
      // the answer has the most extreme power; a decoy has a bigger (or smaller) number in front but the next power
      let mA, mB, mC, mD, g = 0;
      do { mA = r.int(11, 89); mB = r.int(11, 99); mC = r.int(11, 99); mD = r.int(11, 99); }
      while (((big ? mB <= mA + 5 : mB >= mA - 5) || [mA, mB, mC, mD].some((x) => x % 10 === 0) || mC === mB || (big ? mC >= mB : mC <= mB)) && g++ < 300);
      const opt = (x, e) => sfTxt(decStr(x, -1), e);
      const right = opt(mA, E), decoy = opt(mB, E - s), opts = r.shuffle([right, decoy, opt(mC, E - s), opt(mD, E - 2 * s)]);
      return { p: { kind, big, E }, q: `Which of these numbers is the ${big ? 'largest' : 'smallest'}?`, ans: { type: 'choice', options: opts, answer: opts.indexOf(right) },
        steps: [{ t: `Compare the powers of 10 first. The ${big ? 'biggest' : 'smallest'} power is ${pw(10, E)}, and only one number has it.` }, { t: `So the ${big ? 'largest' : 'smallest'} number is `, v: right, type: 'text' }],
        traps: [{ v: opts.indexOf(decoy), msg: big ? `Compare the powers of 10 first: ${pw(10, E)} is bigger than ${pw(10, E - 1)}, whatever the number in front.` : `Compare the powers of 10 first: ${pw(10, E)} is smaller than ${pw(10, E + 1)}, because ${fmt(E)} is less than ${fmt(E + 1)}.` }] };
    }
    const D = nzDigits(r, r.pick([1, 2, 2, 3])), len = String(D).length, e = kind === 'big' ? r.int(2, 8) : -r.int(1, 6), { m } = sfOf(D, 1 - len);
    const k = e - (len - 1), N = decStr(D, k), sf = sfTxt(m, e), traps = [];
    const places = (n) => `${n} place${n === 1 ? '' : 's'}`, moved = (dk) => Math.abs(e) + (e > 0 ? dk : -dk); // how far the point moved in a slip of dk places
    for (const dk of [1, -1]) if (moved(dk) >= 1) traps.push({ v: decStr(D, k + dk), msg: `That moves the point ${places(moved(dk))}. ${pw(10, e)} moves it exactly ${places(Math.abs(e))}.` });
    traps.push({ v: decStr(D, -e - (len - 1)), msg: e > 0 ? 'A positive power of 10 makes the number bigger: the point moves to the right.' : 'A negative power of 10 makes the number smaller: the point moves to the left.' });
    if (e > 0 && len > 1) traps.push({ v: decStr(D, e), msg: `Moving the point ${e} places is not the same as writing ${e} zeros: ${m} already has ${len - 1} digit${len === 2 ? '' : 's'} after the point.` });
    return { p: { kind, D, e }, q: `Write ${sf} as an ordinary number.`, ans: { type: 'num', v: N },
      steps: [{ t: `${pw(10, e)} means the decimal point moves ${Math.abs(e)} place${Math.abs(e) === 1 ? '' : 's'} to the ${e > 0 ? 'right' : 'left'}.` }, { t: `So ${sf} = `, v: N }],
      traps: dropSame(N, traps) };
  } });

  def('sf-calc', { title: 'Calculating in standard form without a calculator', calc: false, ext: true, make(r) {
    const kind = r.pick(['mul', 'mul', 'div', 'div', 'add', 'sub']);
    let q, ans, steps, traps = [], g = 0;
    if (kind === 'mul') {
      const A10 = r.pick([12, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 35, 45]), b = r.int(2, 9), a = decStr(A10, -1), P10 = A10 * b;
      let p, qq;
      do { p = r.intEx(-8, 9, [0]); qq = r.intEx(-8, 9, [0]); } while ((p + qq < -9 || p + qq > 12 || p + qq === 0 || sfOf(P10, p + qq - 1).e === 0) && g++ < 100);
      const s = p + qq, P = decStr(P10, -1);
      ans = sfV(P10, s - 1); q = `Work out (${sfTxt(a, p)}) × (${sfTxt(b, qq)}). Give your answer in standard form.`;
      steps = [{ t: `Multiply the numbers: ${a} × ${b} = `, v: P }, { t: `Add the powers of 10: ${fmt(p)} + ${br(qq)} = `, v: fmt(s) }];
      if (P10 >= 100) {
        steps.push({ t: `${P} × 10${sup(s)} is not standard form yet, because ${P} is 10 or more. ${P} = ${decStr(P10, -2)} × 10, so the power goes up by 1.` });
        traps.push({ v: sfTxt(decStr(P10, -2), s), msg: `When ${P} becomes ${decStr(P10, -2)}, the power of 10 goes up by 1.` });
      }
      if (p * qq !== s && Math.abs(p * qq) <= 20) traps.push({ v: sfV(P10, p * qq - 1), msg: `When you multiply, add the powers of 10: ${fmt(p)} + ${br(qq)} = ${fmt(s)}.` });
      steps.push(stp('So the answer is ', ans, 'sf'));
    } else if (kind === 'div') {
      let a, b;
      do { a = r.int(1, 9); b = r.int(2, 9); } while ((a === b || !endsOk(F(a, b), 3)) && g++ < 100);
      const Qf = F(a, b); let dq = 0; while (10 ** dq % Qf[1] !== 0) dq++;
      const Qn = Qf[0] * 10 ** dq / Qf[1], Qt = decStr(Qn, -dq);
      let p, qq;
      do { p = r.intEx(-6, 9, [0]); qq = r.intEx(-6, 8, [0]); } while ((p - qq < -8 || p - qq > 12 || p === qq || sfOf(Qn, p - qq - dq).e === 0) && g++ < 200);
      const s = p - qq;
      ans = sfV(Qn, s - dq); q = `Work out (${sfTxt(a, p)}) ÷ (${sfTxt(b, qq)}). Give your answer in standard form.`;
      steps = [{ t: `Divide the numbers: ${a} ÷ ${b} = `, v: Qt }, { t: `Subtract the powers of 10: ${fmt(p)} ${MI} ${br(qq)} = `, v: fmt(s) }];
      if (Qn < 10 ** dq) { // the quotient is below 1
        const st = sfOf(Qn, -dq);
        steps.push({ t: `${Qt} × 10${sup(s)} is not standard form yet, because ${Qt} is less than 1. ${Qt} = ${sfTxt(st.m, -1)}, so the power goes down by 1.` });
        traps.push({ v: sfTxt(st.m, s + 1), msg: `When ${Qt} becomes ${st.m}, the power of 10 goes down by 1, not up.` }, { v: sfTxt(st.m, s), msg: `When ${Qt} becomes ${st.m}, the power of 10 goes down by 1.` });
      }
      if (Math.abs(p + qq) <= 20) traps.push({ v: sfV(Qn, p + qq - dq), msg: `When you divide, subtract the powers of 10: ${fmt(p)} ${MI} ${br(qq)} = ${fmt(s)}.` });
      steps.push(stp('So the answer is ', ans, 'sf'));
    } else {
      const add = kind === 'add';
      let p, qq, a, b, Sint;
      do { p = r.int(-5, 7); qq = p - r.pick([1, 1, 2]); a = r.int(add ? 1 : 2, 9); b = r.int(1, 9); Sint = a * 10 ** (p - qq) + (add ? b : -b); }
      while ((p === 0 || qq === 0 || sfOf(Sint, qq).e === 0) && g++ < 100);
      const N1 = decStr(a, p), N2 = decStr(b, qq), S = decStr(Sint, qq);
      ans = sfV(Sint, qq); q = `Work out (${sfTxt(a, p)}) ${add ? '+' : MI} (${sfTxt(b, qq)}). Give your answer in standard form.`;
      steps = [{ t: `The powers of 10 are different, so write both as ordinary numbers: ${sfTxt(a, p)} = ${N1} and ${sfTxt(b, qq)} = ${N2}` },
        { t: `${N1} ${add ? '+' : MI} ${N2} = `, v: S }, stp(`In standard form, ${S} = `, ans, 'sf')];
      const ab = add ? a + b : a - b;
      if (ab >= 1) traps.push({ v: sfV(ab, p), msg: `The powers are different (${pw(10, p)} and ${pw(10, qq)}), so the numbers in front cannot just be ${add ? 'added' : 'subtracted'}. Write both as ordinary numbers first.` });
      if (ab >= 1 && Math.abs(p + qq) <= 20) traps.push({ v: sfV(ab, p + qq), msg: `When you ${add ? 'add' : 'subtract'}, the powers of 10 are not added. Write both as ordinary numbers first.` });
    }
    return { p: { kind }, q, ans: { type: 'sf', v: ans }, steps, traps: uniq(ans, traps) };
  } });

  def('sf-calc-c', { title: 'Calculating in standard form with a calculator', calc: true, make(r) {
    const kind = r.pick(['mul', 'mul', 'div', 'div', 'sand', 'cells']), two = () => decStr(nzDigits(r, 2), -1); // a number like 4.2
    let q, ans, steps, traps = [], g = 0, unit;
    if (kind === 'mul' || kind === 'sand') {
      let a, b, p, qq, s, P100;
      do {
        a = two(); b = two(); P100 = Math.round(Number(a) * Number(b) * 100);
        if (kind === 'sand') { p = r.int(-5, -3); qq = r.int(4, 7); } else { p = r.intEx(-8, 8, [0]); qq = r.intEx(-8, 8, [0]); }
        s = sfOf(P100, p + qq - 2).e;
      } while ((s < -6 || s > 9 || s === 0) && g++ < 300);
      const val = decStr(P100, p + qq - 2);
      ans = sfV(P100, p + qq - 2);
      if (kind === 'sand') { unit = 'g'; q = `A grain of sand has a mass of ${sfTxt(a, p)} g. Use your calculator to work out the mass of ${sfTxt(b, qq)} grains of sand. Give your answer in standard form.`; }
      else q = `Use your calculator to work out (${sfTxt(a, p)}) × (${sfTxt(b, qq)}). Give your answer in standard form.`;
      steps = [{ t: `Type each number with the ×10^x key, or in brackets: (${sfTxt(a, p)}) × (${sfTxt(b, qq)}) = ${val}` }, stp(`In standard form, ${val} = `, ans, 'sf')];
    } else { // a ÷ b with an exact answer: a = b × c
      let b, c, A100, p, qq, s;
      do { b = two(); c = two(); A100 = Math.round(Number(b) * Number(c) * 100); } while ((A100 >= 1000 || A100 < 100) && g++ < 300);
      const a = decStr(A100, -2);
      do {
        if (kind === 'cells') { qq = r.int(-6, -5); p = r.int(-3, -1); } else { p = r.intEx(-8, 9, [0]); qq = r.intEx(-8, 8, [0]); }
        s = sfOf(Math.round(Number(c) * 10), p - qq - 1).e;
      } while ((s < -6 || s > 9 || s === 0 || p === qq) && g++ < 600);
      const C10 = Math.round(Number(c) * 10), val = decStr(C10, p - qq - 1);
      ans = sfV(C10, p - qq - 1);
      if (kind === 'cells') q = `A cell is ${sfTxt(b, qq)} m long. Use your calculator to work out how many of these cells, end to end, make a line ${sfTxt(a, p)} m long. Give your answer in standard form.`;
      else q = `Use your calculator to work out (${sfTxt(a, p)}) ÷ (${sfTxt(b, qq)}). Give your answer in standard form.`;
      steps = [{ t: `Type each number with the ×10^x key, or in brackets: (${sfTxt(a, p)}) ÷ (${sfTxt(b, qq)}) = ${val}` }, stp(`In standard form, ${val} = `, ans, 'sf')];
      if (qq !== 0) traps.push({ v: sfV(C10, p + qq - 1), msg: `Put brackets round each number, or use the ×10^x key. Without them, the calculator divides by ${b} and then multiplies by ${pw(10, qq)}.` });
    }
    return { p: { kind }, q, ans: Object.assign({ type: 'sf', v: ans }, unit ? { unit } : {}), steps, traps: uniq(ans, traps) };
  } });

  /* =========================================================================================
     N18, N19 Rounding and estimating (C1.9, E1.9)
     ========================================================================================= */
  const fixedStr = (R, d) => { // the whole number R counted in units of 10 to the power −d, with exactly d decimal places: fixedStr(240, 2) is 2.40
    let s = String(Math.abs(R));
    if (d > 0) { while (s.length <= d) s = '0' + s; s = `${s.slice(0, s.length - d)}.${s.slice(s.length - d)}`; }
    return (R < 0 ? MI : '') + s;
  };
  const halfUp = (X, k) => (k <= 0 ? X : Math.floor((X + 5 * 10 ** (k - 1)) / 10 ** k)); // X (whole, not negative) to the nearest 10^k, counted in 10^k
  const cutAt = (X, L, k) => `${fixedStr(Math.floor(X / 10 ** k), Math.max(0, L - k))}|${String(X % 10 ** k).padStart(k, '0')}`; // 2.39|6: the digits kept, then the rest
  function roundSF(X, L, n) { // the number X × 10^−L rounded to n significant figures: { text, R, k, nd }
    const T = String(X).length;
    let k = T - n, R = halfUp(X, k);
    const nd = Math.floor(X / 10 ** (k - 1)) % 10;
    if (String(R).length > n) { R /= 10; k += 1; }
    return { text: k - L >= 0 ? String(R * 10 ** (k - L)) : fixedStr(R, L - k), R, k, nd };
  }
  const placeName = (k) => ['whole number', '10', '100', '1000'][k];
  const dpW = (d) => `${d} decimal place${d === 1 ? '' : 's'}`, sfW = (n) => `${n} significant figure${n === 1 ? '' : 's'}`;

  def('round-dp', { title: 'Rounding to decimal places, and to the nearest 10, 100 or 1000', calc: false, make(r) {
    const kind = r.pick(['dp', 'dp', 'dp', 'carry', 'whole', 'near', 'near']), say = r.pick(['Round X to', 'Write X correct to']);
    if (kind === 'near' || kind === 'whole') {
      let X, L, k, g = 0;
      if (kind === 'whole') { L = r.pick([1, 1, 2]); k = L; do { X = r.int(2, 99) * 10 ** L + r.int(1, 10 ** L - 1); } while (X % 10 === 0 && g++ < 50); }
      else { k = r.pick([1, 2, 2, 3, 3]); L = 0; do { X = r.int(10 ** k + 1, 10 ** (k + 2) - 1); } while (X % 10 ** k === 0 && g++ < 50); }
      const x = fixedStr(X, L), R = halfUp(X, k), res = String(R * 10 ** (k - L)), lo = Math.floor(X / 10 ** k), mid = lo * 10 ** k + 5 * 10 ** (k - 1), half = fixedStr(mid, L).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
      const unit = 10 ** (k - L), to = kind === 'whole' ? 'the nearest whole number' : `the nearest ${unit}`;
      const traps = [];
      if (kind === 'near') traps.push({ v: String(R), msg: `Keep the place value: ${x} is about ${res}, not ${R}. The zeros hold the places.` });
      traps.push(R > lo ? { v: String(lo * unit), msg: `Halfway is ${half}, and ${x} is at or above it, so round up.` } : { v: String((lo + 1) * unit), msg: `Halfway is ${half}, and ${x} is below it, so round down.` });
      if (kind === 'near' && k > 1) traps.push({ v: String(halfUp(X, k - 1) * 10 ** (k - 1)), msg: `That is to the nearest ${10 ** (k - 1)}. The question asks for the nearest ${unit}.` });
      return { p: { kind, X, k, L }, q: `${say.replace('X', x)} ${to}.`, ans: { type: 'num', v: res, form: 'digits' },
        steps: [{ t: `${x} is between ${lo * unit} and ${(lo + 1) * unit}, and halfway between them is ${half}.` }, { t: `${x} is ${R > lo ? 'at or above halfway, so it rounds up to ' : 'below halfway, so it rounds down to '}`, v: res, form: 'digits' }],
        traps: dropSame(res, traps) };
    }
    let d, L, X, g = 0;
    if (kind === 'carry') { // 2.396 to 2 dp is 2.40: rounding up carries into the digit before
      d = r.pick([1, 2, 2]); L = d + 1;
      const W = r.pick([r.int(0, 9), r.int(10, 99), 9, 0]), keep = r.int(0, 10 ** (d - 1) - 1) * 10 + 9;
      X = (W * 10 ** d + keep) * 10 + r.int(5, 9);
    } else {
      d = r.pick([1, 1, 2, 2, 3]); L = d + r.pick([1, 1, 2]);
      do { X = r.pick([r.int(0, 9), r.int(10, 99)]) * 10 ** L + r.int(1, 10 ** L - 1); } while ((X % 10 ** (L - d) === 0 || X % 10 === 0) && g++ < 50);
    }
    const k = L - d, R = halfUp(X, k), res = fixedStr(R, d), cut = Math.floor(X / 10 ** k), nd = Math.floor(X / 10 ** (k - 1)) % 10, x = fixedStr(X, L), traps = [];
    if (R > cut) {
      traps.push({ v: fixedStr(cut, d), msg: `The next digit is ${nd}, which is 5 or more, so round up.` });
      if (cut % 10 === 9) traps.push({ v: `${fixedStr(cut, d).slice(0, -1)}10`, msg: `Rounding up the 9 makes it 10: write 0 and carry 1 into the digit before, so ${fixedStr(cut, d)} rounds up to ${res}.` });
    } else traps.push({ v: fixedStr(cut + 1, d), msg: `The next digit is ${nd}, which is less than 5, so the digits you keep stay the same.` });
    if (d > 1) traps.push({ v: fixedStr(halfUp(X, k + 1), d - 1), msg: `That has ${dpW(d - 1)}. Count ${d} digits after the decimal point.` });
    return { p: { kind, X, L, d }, q: `${say.replace('X', x)} ${dpW(d)}.`, ans: { type: 'num', v: res, form: 'digits' },
      steps: [{ t: `Keep ${dpW(d)}, and look at the next digit: ${cutAt(X, L, k)}. The next digit is ${nd}.` },
        { t: R > cut ? (cut % 10 === 9 ? `${nd} is 5 or more, so round up. The 9 becomes 10: write 0 and carry 1 into the digit before: ` : `${nd} is 5 or more, so round up: `) : `${nd} is less than 5, so the digits you keep stay the same: `, v: res, form: 'digits' }],
      traps: dropSame(res, traps).filter((t) => numVal(t.v) >= 0) };
  } });

  def('round-sf', { title: 'Rounding to significant figures', calc: false, make(r) {
    const kind = r.pick(['big', 'big', 'small', 'small', 'mid', 'mid']), say = r.pick(['Round X to', 'Write X correct to']);
    let X, L, n, g = 0, rs;
    do {
      n = r.pick([1, 2, 2, 3, 3]);
      if (kind === 'big') { L = 0; X = r.int(1001, 999999); }
      else if (kind === 'small') { const z = r.int(1, 3), T = n + r.int(1, 2); L = z + T; X = r.int(10 ** (T - 1), 10 ** T - 1); }
      else { L = r.int(1, 3); X = r.int(10 ** L + 1, 100 * 10 ** L - 1); }
      rs = roundSF(X, L, n);
    } while ((String(X).length <= n || X % 10 ** (String(X).length - n) === 0 || (L > 0 && X % 10 === 0)) && g++ < 300);
    const x = fixedStr(X, L), first = String(X)[0], res = rs.text, k = String(X).length - n, traps = [];
    const at = (nn) => roundSF(X, L, nn).text;
    if (kind === 'big') {
      const bare = String(Math.round(Number(res) / 10 ** (rs.k - L)));
      if (bare !== res) traps.push({ v: bare, msg: `Keep the place value: ${x} is about ${res}, not ${bare}. Fill the other places with zeros.` });
    }
    if (kind === 'small') {
      const asDp = fixedStr(halfUp(X, L - n), n);
      traps.push({ v: asDp, msg: `Zeros at the start are not significant. Start counting at the first digit that is not 0, the ${first}.` });
    }
    if (kind === 'mid' && L > n) traps.push({ v: fixedStr(halfUp(X, L - n), n), msg: `That is ${dpW(n)}. Significant figures count from the first digit that is not 0, including the digits before the point.` });
    const cutV = Math.floor(X / 10 ** k), cutTxt = k - L >= 0 ? String(cutV * 10 ** (k - L)) : fixedStr(cutV, L - k);
    if (rs.nd >= 5 && cutTxt !== res) traps.push({ v: cutTxt, msg: `The next digit is ${rs.nd}, which is 5 or more, so round up.` });
    if (n > 1) traps.push({ v: at(n - 1), msg: `That has ${sfW(n - 1)}. Count ${n} from the first digit that is not 0.` });
    let seen = 0, cutShow = ''; // the number as written, with | after the nth significant figure
    for (const ch of x) { cutShow += ch; if (/\d/.test(ch) && (seen || ch !== '0') && ++seen === n) cutShow += '|'; }
    return { p: { kind, X, L, n }, q: `${say.replace('X', x)} ${sfW(n)}.`, ans: { type: 'num', v: res, form: 'digits' },
      steps: [{ t: `The first significant figure is the first digit that is not 0: the ${first}.` },
        { t: `Keep ${sfW(n)} from there, and look at the next digit: ${cutShow}. The next digit is ${rs.nd}.` },
        { t: `${rs.nd >= 5 ? `${rs.nd} is 5 or more, so round up` : `${rs.nd} is less than 5, so the digits you keep stay the same`}${k - L > 0 ? ', and fill the places up to the point with zeros' : ''}: `, v: res, form: 'digits' }],
      traps: dropSame(res, traps) };
  } });

  function messy(r, f, k) { // a number with 3 significant figures that rounds to f × 10^k at 1 significant figure, but is not exactly that
    let j, m, g = 0;
    do { j = r.int(-4, 4); m = r.int(0, 9); } while (j === 0 && m === 0 && g++ < 50);
    return { X: (f * 10 + j) * 10 + m, k: k - 2 };
  }
  const v1 = ([f, k]) => F(f * 10 ** Math.max(k, 0), 10 ** Math.max(-k, 0)); // f × 10^k as a fraction
  const endsOk = (fr, dp) => { let d = fr[1], n = 0; while (d % 10 === 0) { d /= 10; n++; } while (d % 2 === 0) { d /= 2; n++; } while (d % 5 === 0) { d /= 5; n++; } return d === 1 && n <= dp; }; // a decimal that ends within dp places
  const fdec = (fr) => { let d = 0; while ((fr[0] * 10 ** d) % fr[1] !== 0) d++; return decStr(fr[0] * 10 ** d / fr[1], -d); };
  def('estimate', { title: 'Estimating by rounding to 1 significant figure', calc: false, make(r) {
    const kind = r.pick(['frac', 'frac', 'frac', 'sum', 'sq']);
    let A, B, C, E, top, g = 0;
    const pickR = (ks) => [r.int(2, 9), r.pick(ks)];
    do {
      E = null; top = null;
      A = pickR([-1, 0, 0, 1, 1, 2]); B = pickR([0, 0, 1, 1, 2]); C = pickR([-2, -1, -1, 0, 1]);
      const a = v1(A), b = v1(B), c = v1(C);
      if (kind === 'frac') { top = F(a[0] * b[0], a[1] * b[1]); E = F(top[0] * c[1], top[1] * c[0]); }
      else if (kind === 'sum') { if (A[1] !== B[1]) continue; top = F(a[0] * b[1] + b[0] * a[1], a[1] * b[1]); E = F(top[0] * c[1], top[1] * c[0]); }
      else { top = F(a[0] * a[0], a[1] * a[1]); E = F(top[0] * b[0], top[1] * b[1]); }
    } while ((!E || !top || !endsOk(E, 2) || E[0] / E[1] > 100000 || E[0] / E[1] < 0.01 || !endsOk(top, 3)) && g++ < 500);
    const show = (R) => fdec(v1(R)), ra = show(A), rb = show(B), rc = show(C), ma = messy(r, ...A), mb = messy(r, ...B), mc = messy(r, ...C);
    const tA = decStr(ma.X, ma.k), tB = decStr(mb.X, mb.k), tC = decStr(mc.X, mc.k), Et = fdec(E), Tt = fdec(top), traps = [];
    let q, steps;
    if (kind === 'sq') {
      q = `By rounding each number to 1 significant figure, estimate the value of ${tA}² × ${tB}.`;
      steps = [{ t: `Round each number to 1 significant figure: ${tA} ≈ ${ra} and ${tB} ≈ ${rb}.` }, { t: `${ra}² = `, v: Tt }, { t: `${Tt} × ${rb} = `, v: Et }];
      const dbl = F(2 * v1(A)[0] * v1(B)[0], v1(A)[1] * v1(B)[1]);
      traps.push({ v: fv(dbl), msg: `${ra}² means ${ra} × ${ra}, not ${ra} × 2.` });
    } else {
      const sum = kind === 'sum', qe = sum ? `{f:${tA} + ${tB}|${tC}}` : `{f:${tA} × ${tB}|${tC}}`;
      q = `By rounding each number to 1 significant figure, estimate the value of ${qe}.`;
      steps = [{ t: `Round each number to 1 significant figure: ${tA} ≈ ${ra}, ${tB} ≈ ${rb} and ${tC} ≈ ${rc}.` }, { t: `${ra} ${sum ? '+' : '×'} ${rb} = `, v: Tt }, { t: `${Tt} ÷ ${rc} = `, v: Et }];
      const c = v1(C);
      if (c[0] < c[1]) traps.push({ v: fv(F(top[0] * c[0], top[1] * c[1])), msg: `Divide by ${rc}, do not multiply. Dividing by a number less than 1 makes the answer bigger.` });
      if (sum) { const a = v1(A), b = v1(B), bc = F(b[0] * c[1], b[1] * c[0]); traps.push({ v: fv(F(a[0] * bc[1] + bc[0] * a[1], a[1] * bc[1])), msg: 'The fraction line works like brackets: add the top first, then divide.' }); }
    }
    // a number that should round up, rounded down instead
    const list = kind === 'sq' ? [[ma, A, 'a'], [mb, B, 'b']] : [[ma, A, 'a'], [mb, B, 'b'], [mc, C, 'c']];
    for (const [mm, R] of list) {
      const second = Math.floor(mm.X / 10) % 10;
      if (second >= 5) { // rounded down to (f − 1)
        const Rd = [R[0] - 1, R[1]], v = (X) => v1(X === R ? Rd : X);
        let wrong;
        if (kind === 'sq') { const a = v(A); wrong = F(a[0] * a[0] * v(B)[0], a[1] * a[1] * v(B)[1]); }
        else { const a = v(A), b = v(B), c = v(C), t = kind === 'sum' ? F(a[0] * b[1] + b[0] * a[1], a[1] * b[1]) : F(a[0] * b[0], a[1] * b[1]); wrong = F(t[0] * c[1], t[1] * c[0]); }
        traps.push({ v: fv(wrong), msg: `${decStr(mm.X, mm.k)} rounds to ${show(R)}: its second figure is ${second}, which is 5 or more, so round up.` });
        break;
      }
    }
    return { p: { kind, A, B, C }, q, ans: { type: 'num', v: Et }, steps, traps: dropSame(Et, traps).filter((t) => endsOk(parseNum(t.v).f, 3)) };
  } });

  const CTX_UP = [ // [question with #S and #T, what is counted, S from, S to, T from, T to]: a part-full one is still needed, so round up
    ['Each tin of paint covers #S m². How many tins do you need to paint #T m² of fence?', 'tins', 8, 15, 40, 160],
    ['A gondola cabin holds #S people. How many cabins are needed to take #T people up the hill?', 'cabins', 6, 10, 20, 100, [6, 8, 10]],
    ['A chairlift chair seats #S skiers. How many chairs are needed for #T skiers to go up at the same time?', 'chairs', 4, 6, 18, 60, [4, 6]],
    ['Biscuits come in packets of #S. How many packets do you need for #T biscuits?', 'packets', 10, 24, 50, 200],
    ['Each car can take #S students. How many cars are needed for #T students?', 'cars', 3, 4, 10, 40]];
  const CTX_DOWN = [ // only full ones count, so round down
    ['Egg boxes hold #S eggs. How many boxes can be filled from #T eggs?', 'boxes', 6, 12, 40, 150, [6, 10, 12]], // real boxes, never 7 or 11 (N18/N19 writer, 7 Dec 2026)
    ['Tickets cost $#S each. How many tickets can you buy with $#T?', 'tickets', 6, 15, 40, 150],
    ['A rope #T m long is cut into pieces #S m long. How many whole pieces can be cut?', 'pieces', 3, 7, 20, 80],
    ['A netball team needs #S players. How many full teams can be made from #T students?', 'teams', 7, 7, 20, 80]];
  def('round-context', { title: 'Rounding up or down to fit the problem', calc: false, make(r) {
    const up = r.chance(0.5), [tpl, what, s1, s2, t1, t2, sizes] = r.pick(up ? CTX_UP : CTX_DOWN);
    let S, T, g = 0;
    do { S = sizes ? r.pick(sizes) : r.int(s1, s2); T = r.int(Math.max(t1, 2 * S + 1), t2); } while (T % S === 0 && g++ < 100);
    const Q = Math.floor(T / S), rem = T % S, res = up ? Q + 1 : Q, traps = [];
    const steps = [{ t: `${T} ÷ ${S} = ${Q} remainder ${rem}` },
      up ? { t: `${Q} ${what} are not enough, because ${Q} × ${S} = ${Q * S}, which is less than ${T}. So you need one more: `, v: fmt(res) }
        : { t: `Only full ones count: ${Q + 1} ${what} would need ${(Q + 1) * S}, which is more than ${T}. So the answer is `, v: fmt(res) }];
    traps.push(up ? { v: fmt(Q), msg: `${Q} × ${S} = ${Q * S}, which is less than ${T}, so ${Q} ${what} are not enough. Round up.` }
      : { v: fmt(Q + 1), msg: `${Q + 1} × ${S} = ${(Q + 1) * S}, which is more than ${T}, so there are not enough for ${Q + 1} ${what}. Round down.` });
    if (endsOk(F(T, S), 3)) traps.push({ v: fdec(F(T, S)), msg: `That is ${T} ÷ ${S} exactly, but the answer must be a whole number of ${what}.` });
    return { p: { up, what, S, T }, q: tpl.replace('#S', S).replace('#T', T), ans: { type: 'num', v: fmt(res), unit: what }, steps, traps };
  } });

  /* =========================================================================================
     N20, N21 Upper and lower bounds (C1.10, E1.10)
     ========================================================================================= */
  const BOUND_ITEMS = [ // [the thing, its noun, unit, letter]
    ['The length of a ski', 'the length', 'm', 'L'], ['The mass of a bag of apples', 'the mass', 'kg', 'M'], ['The time for a 100 m sprint', 'the time', 's', 'T'],
    ['The height of a tomato plant', 'the height', 'cm', 'H'], ['The volume of water in a jug', 'the volume', 'litres', 'V']];
  const BOUND_RANGE = { m: [1.5, 2.1], kg: [1.2, 4.8], s: [11.5, 16], cm: [10, 60], litres: [0.5, 2] };
  const BOUND_BIG = [ // [the thing, its noun, unit, letter, values from, to, rounded to the nearest]
    ['The height of a hill', 'the height', 'm', 'H', 400, 2500, 10], ['The distance from Queenstown to a ski field', 'the distance', 'km', 'D', 15, 60, 1],
    ['The mass of a car', 'the mass', 'kg', 'M', 1000, 2400, 100], ['The length of a tramping track', 'the length', 'km', 'L', 5, 90, 5],
    ['The area of a sports field', 'the area', 'm²', 'A', 5000, 9000, 100]];
  def('bounds', { title: 'Upper and lower bounds', calc: false, make(r) {
    const kind = r.pick(['dp', 'dp', 'near', 'near', 'sf', 'interval', 'interval']), upper = r.chance(0.5);
    let thing, noun, unit, letter, X, d, accTxt, uTxt; // the value is X × 10^−d; it was rounded to the nearest 10^(−d) × U
    let U = 1;
    if (kind === 'near' || (kind === 'interval' && r.chance(0.4))) {
      let lo, hi;
      [thing, noun, unit, letter, lo, hi, U] = r.pick(BOUND_BIG); d = 0;
      X = U * r.int(Math.ceil(lo / U), Math.floor(hi / U));
      accTxt = U === 1 ? `the nearest ${unit === 'km' ? 'kilometre' : 'whole number'}` : `the nearest ${U} ${unit}`;
      uTxt = U === 1 ? '1' : `${U}`;
    } else if (kind === 'sf') {
      d = 0; const n = 2;
      [thing, noun, unit, letter] = r.pick([['The volume of water in a tank', 'the volume', 'litres', 'V'], ['The mass of sand in a truck', 'the mass', 'kg', 'M']]);
      const kk = unit === 'kg' ? 2 : r.pick([2, 3]); // a truck carries thousands of kilograms, a farm tank tens of thousands of litres
      U = 10 ** kk; X = nzDigits(r, n) * U; accTxt = sfW(n); uTxt = `${U}`;
    } else {
      [thing, noun, unit, letter] = r.pick(BOUND_ITEMS); d = unit === 'cm' ? 1 : r.pick([1, 1, 2]); // nobody measures a plant to 0.01 cm
      const [lo, hi] = BOUND_RANGE[unit];
      X = r.int(Math.round(lo * 10 ** d), Math.round(hi * 10 ** d)); accTxt = dpW(d); uTxt = fixedStr(1, d);
    }
    // work in tenths of the last place: bounds are X ± U/2
    const D2 = d + 1, X2 = X * 10, H2 = 5 * U, lo2 = X2 - H2, hi2 = X2 + H2;
    const t = (v2) => { const s = fixedStr(v2, D2); return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s; };
    const x = fixedStr(X, d), lo = t(lo2), hi = t(hi2), h = t(H2), next = t(X2 + 10 * U);
    const stmt = `${thing} is ${x} ${unit}, correct to ${accTxt}.`;
    if (kind === 'interval') {
      const right = `${lo} ≤ ${letter} < ${hi}`, wrongs = [`${lo} < ${letter} ≤ ${hi}`, `${t(X2 - 10 * U)} ≤ ${letter} < ${t(X2 + 10 * U)}`, `${x} ≤ ${letter} < ${hi}`];
      const opts = r.shuffle([right, ...wrongs]);
      return { p: { kind, X, d, U }, q: `${stmt} ${cap(noun)} is ${letter} ${unit}. Which of these shows the possible values of ${letter}?`, ans: { type: 'choice', options: opts, answer: opts.indexOf(right) },
        steps: [{ t: `Half of ${uTxt} is ${h}, so ${noun} is between ${lo} and ${hi}.` }, { t: `${lo} rounds up to ${x}, so it is included (≤). ${hi} would round up to ${next}, so it is left out (<).` }, { t: 'So the answer is ', v: right, type: 'text' }],
        traps: [{ v: opts.indexOf(wrongs[0]), msg: `The signs are the wrong way round: ${lo} rounds up to ${x}, so it belongs (≤), but ${hi} rounds to ${next}, so it does not (<).` },
          { v: opts.indexOf(wrongs[1]), msg: `Use half of ${uTxt}, not all of it: the bounds are ${h} either side of ${x}.` },
          { v: opts.indexOf(wrongs[2]), msg: `${noun[0].toUpperCase() + noun.slice(1)} could be below ${x} too: anything from ${lo} rounds up to ${x}.` }] };
    }
    const res = upper ? hi : lo, traps = [{ v: upper ? t(X2 + 10 * U) : t(X2 - 10 * U), msg: `Use half of ${uTxt}, not all of it: the bounds are ${h} either side of ${x}.` }];
    if (upper) traps.push({ v: t(hi2 - (d === 0 ? 10 : 1)), msg: `The upper bound is ${hi} exactly. Every value just below it rounds to ${x}, so ${hi} is where the rounding changes.` });
    if (kind === 'sf') traps.push({ v: upper ? t(X2 + 5) : t(X2 - 5), msg: `${x} to ${accTxt} is rounded to the nearest ${U}, not the nearest whole number, so the bounds are ${h} either side.` });
    return { p: { kind, X, d, U, upper }, q: `${stmt} Write down the ${upper ? 'upper' : 'lower'} bound of ${noun}.`, ans: { type: 'num', v: res, unit },
      steps: [{ t: `${kind === 'near' ? `Rounded to ${accTxt}` : `Correct to ${accTxt} means rounded to the nearest ${uTxt}${kind === 'dp' ? '' : ` ${unit}`}`}, so ${noun} could be up to half of ${uTxt} either side of ${x}. Half of ${uTxt} is ${h}.` },
        { t: upper ? `So the upper bound is ${x} + ${h} = ` : `So the lower bound is ${x} ${MI} ${h} = `, v: res }],
      traps: dropSame(res, traps) };
  } });

  def('bounds-calc', { title: 'Bounds in calculations', calc: true, ext: true, make(r) {
    const kind = r.pick(['perim', 'area', 'area', 'speed', 'speed', 'diff']), upper = r.chance(0.5), big = upper ? 'upper' : 'lower';
    const T2 = (v2, dd) => { const s = fixedStr(v2, dd); return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s; };
    if (kind === 'perim' || kind === 'area') {
      const dp1 = r.chance(0.4), d = dp1 ? 1 : 0, a1 = dp1 ? r.int(21, 150) : r.int(5, 40), b1 = dp1 ? r.intEx(21, 150, [a1]) : r.intEx(4, 40, [a1]), a = Math.max(a1, b1), b = Math.min(a1, b1);
      const acc = dp1 ? 'correct to 1 decimal place' : 'correct to the nearest centimetre', s = upper ? 1 : -1;
      const A2 = a * 10 + s * 5, B2 = b * 10 + s * 5; // in tenths of the last place
      const at = fixedStr(a, d), bt = fixedStr(b, d), ab = T2(A2, d + 1), bb = T2(B2, d + 1);
      if (kind === 'perim') {
        const P2 = 2 * (A2 + B2), res = T2(P2, d + 1), plain = fixedStr(2 * (a + b), d);
        return { p: { kind, a, b, d, upper }, q: `A rectangle is ${at} cm long and ${bt} cm wide, both ${acc}. Work out the ${big} bound of its perimeter.`, ans: { type: 'num', v: res, unit: 'cm' },
          steps: [{ t: `The ${big} bounds of the sides are ${ab} cm and ${bb} cm.` }, { t: `So the ${big} bound of the perimeter is 2 × (${ab} + ${bb}) = `, v: res }],
          traps: dropSame(res, [{ v: plain, msg: `Use the ${big} bounds of the sides, not the measured lengths.` }, { v: T2(A2 + B2, d + 1), msg: 'The perimeter goes all the way round: two lengths and two widths.' }]) };
      }
      const area = (x2, y2) => fixedStr(x2 * y2, 2 * (d + 1)).replace(/0+$/, '').replace(/\.$/, '');
      const res = area(A2, B2), mixed = area(a * 10 + 5 * s, b * 10 - 5 * s);
      return { p: { kind, a, b, d, upper }, q: `A rectangle is ${at} cm long and ${bt} cm wide, both ${acc}. Work out the ${big} bound of its area.`, ans: { type: 'num', v: res, unit: 'cm²', allDigits: true },
        steps: [{ t: `The ${big} bounds of the sides are ${ab} cm and ${bb} cm.` }, { t: `So the ${big} bound of the area is ${ab} × ${bb} = `, v: res, allDigits: true }],
        traps: dropSame(res, [{ v: area(a * 10, b * 10), msg: `Use the ${big} bounds of the sides, not the measured lengths.` }, { v: mixed, msg: `For the ${big} bound of the area, use the ${big} bound of BOTH sides.` }]) };
    }
    if (kind === 'diff' && r.chance(0.5)) { // two different accuracies, so upper with upper is neither bound and has a value of its own (N21)
      const rope = r.chance(0.5), s = upper ? 1 : -1, dd = rope ? 2 : 1; // rope in hundredths of a metre, tank in tenths of a litre
      let A, b, g = 0;
      do { A = rope ? r.int(20, 60) : 10 * r.int(15, 40); b = rope ? r.int(31, 159) : r.int(21, 99); } while (b % 10 === 0 && g++ < 50);
      const A1 = A * (rope ? 100 : 10), B1 = b * 10, h1 = 50, h2 = 5; // half of 1 m or 10 litres, half of 0.1 m or 1 litre
      const X = A1 + s * h1, Y = B1 - s * h2, res = T2(X - Y, dd), Xt = T2(X, dd), Yt = T2(Y, dd), unit = rope ? 'm' : 'litres', most = upper ? 'most' : 'least';
      const q = rope ? `A rope is ${A} m long, correct to the nearest metre. A piece ${fixedStr(b, 1)} m long, correct to 1 decimal place, is cut off it. Work out the ${big} bound of the length of rope left.`
        : `A water tank has ${A} litres of water in it, correct to the nearest 10 litres. You use ${b} litres of it, correct to the nearest litre. Work out the ${big} bound of the amount of water left in the tank.`;
      const t1 = rope ? `For the ${most} rope left, start with the ${upper ? 'longest' : 'shortest'} rope and cut off the ${upper ? 'shortest' : 'longest'} piece: ${Xt} m and ${Yt} m.`
        : `For the ${most} water left, start with the ${most} water and use the ${upper ? 'least' : 'most'}: ${Xt} litres and ${Yt} litres.`;
      return { p: { kind, rope, A, b, upper }, q, ans: { type: 'num', v: res, unit },
        steps: [{ t: t1 }, { t: `${Xt} ${MI} ${Yt} = `, v: res }],
        traps: dropSame(res, [{ v: T2(A1 - B1, dd), msg: `Use the bounds, not the measured ${rope ? 'lengths' : 'amounts'}.` },
          { v: T2(A1 + s * h1 - (B1 + s * h2), dd), msg: `${upper ? 'Upper' : 'Lower'} with ${upper ? 'upper' : 'lower'} gives neither bound when you take away. To leave the ${most}, ${rope ? `cut off the ${upper ? 'shortest' : 'longest'} piece` : `use the ${upper ? 'least' : 'most'} water`}.` },
          { v: T2(A1 - s * h1 - (B1 + s * h2), dd), msg: `That is the ${upper ? 'lower' : 'upper'} bound, the ${upper ? 'least' : 'most'} that could be left.` }]) };
    }
    if (kind === 'diff') {
      const [what, unit] = r.pick([['heights of two students', 'cm'], ['masses of two dogs', 'kg'], ['lengths of two skis', 'cm']]);
      const a = unit === 'kg' ? r.int(20, 45) : r.int(150, 185), b = r.int(unit === 'kg' ? 8 : 120, a - 3);
      const s = upper ? 1 : -1, res = T2((a * 10 + 5 * s) - (b * 10 - 5 * s), 1), plain = fmt(a - b);
      const word = unit === 'kg' ? 'kilogram' : 'centimetre';
      return { p: { kind, a, b, upper }, q: `The ${what} are ${a} ${unit} and ${b} ${unit}, both correct to the nearest ${word}. Work out the ${big} bound of the difference between them.`, ans: { type: 'num', v: res, unit },
        steps: [{ t: `For the ${upper ? 'biggest' : 'smallest'} difference, take the ${upper ? 'biggest' : 'smallest'} first value and the ${upper ? 'smallest' : 'biggest'} second value: ${T2(a * 10 + 5 * s, 1)} and ${T2(b * 10 - 5 * s, 1)}.` },
          { t: `${T2(a * 10 + 5 * s, 1)} ${MI} ${T2(b * 10 - 5 * s, 1)} = `, v: res }],
        traps: dropSame(res, [{ v: plain, msg: `Use the bounds, not the measured values: the ${upper ? 'upper' : 'lower'} bound of the first value and the ${upper ? 'lower' : 'upper'} bound of the second.` },
          { v: T2((a * 10 - 5 * s) - (b * 10 + 5 * s), 1), msg: `That is the ${upper ? 'smallest' : 'biggest'} difference. For the ${upper ? 'biggest' : 'smallest'}, take the ${upper ? 'upper' : 'lower'} bound of the first value and the ${upper ? 'lower' : 'upper'} bound of the second.` }]) };
    }
    // speed = distance ÷ time; the distance to the nearest 10 m, the time to the nearest second or tenth of a second
    const Dm = r.int(10, 60) * 10, tdp = r.chance(0.5) ? 1 : 0, Tt = tdp ? r.int(Math.round(Dm * 10 / 9), Math.round(Dm * 10 / 4)) : r.int(Math.round(Dm / 9), Math.round(Dm / 4)); // 4 to 9 m/s
    const T10 = tdp ? Tt : Tt * 10, half = tdp ? 1 : 10; // the time in tenths of a second; half its accuracy in twentieths
    const D2 = Dm * 2 + (upper ? 10 : -10), t20 = T10 * 2 + (upper ? -half : half); // the distance in half metres, the time in twentieths of a second
    const num = BigInt(D2) * 10n, den = BigInt(t20); // speed = (D2 / 2) ÷ (t20 / 20) = 10 × D2 ÷ t20
    const res = fixedStr(Math.round(roundTo(num, den, 2) * 100), 2), tTxt = tdp ? fixedStr(Tt, 1) : fmt(Tt);
    const dB = T2(D2 * 5, 1), tB = T2(t20 * 5, 2);
    const wrongNum = BigInt(D2) * 10n, wrongDen = BigInt(T10 * 2 + (upper ? half : -half)); // the other end of the time
    return { p: { kind, Dm, Tt, tdp, upper }, q: `A runner goes ${Dm} m, correct to the nearest 10 m, in ${tTxt} seconds, correct to the nearest ${tdp ? 'tenth of a second' : 'second'}. Work out the ${big} bound of the runner's average speed. Give your answer in metres per second, correct to 2 decimal places.`,
      ans: { type: 'num', v: res, dp: 2, unit: 'm/s' },
      steps: [{ t: `For the ${upper ? 'fastest' : 'slowest'} speed, divide the ${upper ? 'longest' : 'shortest'} distance by the ${upper ? 'shortest' : 'longest'} time: ${dB} m and ${tB} s.` },
        { t: `${dB} ÷ ${tB} = ${calcShow(num, den)}` }, { t: 'Correct to 2 decimal places: ', v: res, dp: 2 }],
      traps: dropSame(res, [{ v: fixedStr(Math.round(roundTo(wrongNum, wrongDen, 2) * 100), 2), msg: `For the ${upper ? 'fastest' : 'slowest'} speed, use the ${upper ? 'SHORTEST' : 'LONGEST'} time: ${upper ? 'less' : 'more'} time means ${upper ? 'faster' : 'slower'}.` },
        { v: fixedStr(Math.round(roundTo(BigInt(Dm) * 10n, BigInt(T10), 2) * 100), 2), msg: 'Use the bounds, not the measured values.' }]) };
  } });

  /* =========================================================================================
     Answer checking
     ========================================================================================= */
  const norm = (s) => String(s == null ? '' : s).replace(/[−–—]/g, '-').replace(/\s+/g, ' ').trim();
  function parseNum(raw, opts = {}) { // typed text to a fraction [n, d], or null; also says how it was written
    let s = norm(raw).replace(/^[a-z]\s*=\s*/i, '').replace(/^\$\s*/, '').replace(/\s*(°c|°|degrees|%|mm²|cm²|m²|km²|mm³|cm³|m³|mm|cm|km|m|kg|g|ml|litres?|l|years?|hours?|days?|minutes?|seconds?|people)\s*$/i, '').replace(/,(?=\d{3}\b)/g, '');
    if (!s.includes('/')) s = s.replace(/(\d) (?=\d{3}(?!\d))/g, '$1'); // 4 700 000, grouped in threes
    let neg = false;
    if (/^-/.test(s)) { neg = true; s = s.slice(1).trim(); }
    let m, f, how;
    if ((m = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/))) { if (+m[3] === 0 || +m[2] >= +m[3]) return null; f = F(+m[1] * +m[3] + +m[2], +m[3]); how = { kind: 'mixed', n: +m[2], d: +m[3] }; }
    else if ((m = s.match(/^(\d+)\s*\/\s*(\d+)$/))) { if (+m[2] === 0) return null; f = F(+m[1], +m[2]); how = { kind: 'frac', n: +m[1], d: +m[2] }; }
    else if ((m = s.match(/^(\d*)\.(\d+)$/)) || (m = s.match(/^(\d+)\.?$/))) {
      const whole = m[1] || '0', dec = m[2] || '';
      f = F(Number(whole + dec), 10 ** dec.length); how = { kind: dec ? 'dec' : 'int', dp: dec.length };
    } else return null;
    if (neg) f = [-f[0], f[1]];
    return { f, how };
  }
  const feq = (a, b) => a[0] * b[1] === b[0] * a[1];

  /* polynomial expressions: a map from monomial ("x^2*y") to a fraction coefficient */
  function parseExpr(raw) {
    const s = norm(raw).replace(/[×·*]/g, '*').replace(/÷/g, '/').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => '^' + m.split('').map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join(''));
    const toks = s.match(/\d+(?:\.\d+)?|[a-zA-Zπ]|[-+*/^()]/g);
    if (!toks || toks.join('') !== s.replace(/\s+/g, '')) return null;
    let i = 0;
    const peek = () => toks[i], next = () => toks[i++];
    const P = (o) => o; // polynomial: { key: [n, d] }
    const add = (a, b, sg = 1) => { const o = Object.assign({}, a); for (const k in b) { const c = o[k] || [0, 1]; const v = F(c[0] * b[k][1] + sg * b[k][0] * c[1], c[1] * b[k][1]); if (v[0] === 0) delete o[k]; else o[k] = v; } return o; };
    const mulM = (k1, k2) => { const e = {}; [k1, k2].forEach((k) => k && k.split('*').forEach((t) => { const [v, p] = t.split('^'); e[v] = (e[v] || 0) + (p ? +p : 1); })); return Object.keys(e).sort().map((v) => (e[v] === 1 ? v : `${v}^${e[v]}`)).join('*'); };
    const mul = (a, b) => { let o = {}; for (const k1 in a) for (const k2 in b) { const c = F(a[k1][0] * b[k2][0], a[k1][1] * b[k2][1]); o = add(o, { [mulM(k1, k2)]: c }); } return o; };
    const isConst = (a) => Object.keys(a).every((k) => k === '');
    function expr() { let v = termP(); while (peek() === '+' || peek() === '-') { const op = next(); const t = termP(); if (!t) return null; v = add(v, t, op === '+' ? 1 : -1); } return v; }
    function termP() {
      let v = unary(); if (!v) return null;
      for (;;) {
        const t = peek();
        if (t === '*' || t === '/') { next(); const w = unary(); if (!w) return null; if (t === '*') v = mul(v, w); else { if (!isConst(w) || !w['']) return null; v = mul(v, { '': F(w[''][1], w[''][0]) }); } }
        else if (t && (/^[a-zA-Zπ(]$/.test(t) || /^\d/.test(t))) { const w = power(); if (!w) return null; v = mul(v, w); }
        else return v;
      }
    }
    function unary() { if (peek() === '-') { next(); const v = unary(); return v && mul(v, { '': [-1, 1] }); } if (peek() === '+') { next(); return unary(); } return power(); }
    function power() {
      let b = atom(); if (!b) return null;
      if (peek() === '^') { next(); const e = next(); if (!/^\d+$/.test(e || '')) return null; let o = { '': [1, 1] }; for (let k = 0; k < +e; k++) o = mul(o, b); b = o; }
      return b;
    }
    function atom() {
      const t = next();
      if (t === undefined) return null;
      if (t === '(') { const v = expr(); if (next() !== ')') return null; return v; }
      if (/^\d/.test(t)) { const [w, d = ''] = t.split('.'); return { '': F(Number(w + d), 10 ** d.length) }; }
      if (/^[a-zA-Zπ]$/.test(t)) return { [t]: [1, 1] };
      return null;
    }
    const v = expr();
    if (!v || i !== toks.length) return null;
    return P(v);
  }
  const polyEq = (a, b) => { const ks = new Set(Object.keys(a).concat(Object.keys(b))); for (const k of ks) { const x = a[k] || [0, 1], y = b[k] || [0, 1]; if (!feq(x, y)) return false; } return true; };
  const topTerms = (raw) => { const s = norm(raw).replace(/\s+/g, ''); let depth = 0, n = 1; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '(') depth++; else if (c === ')') depth--; else if ((c === '+' || c === '-') && depth === 0 && i > 0 && !'*/^('.includes(s[i - 1])) n++; } return n; };

  function parsePf(raw) { // "2^3 × 3^2", "2 x 2 x 2 x 3 x 3", "2³×3²"
    const s = norm(raw).replace(/[×·*x]/gi, '*').replace(/\s+/g, '');
    const parts = s.split('*').filter(Boolean);
    if (!parts.length) return null;
    const fs = [];
    for (const p of parts) {
      const m = p.match(/^(\d+)(?:\^(\d+)|([⁰¹²³⁴⁵⁶⁷⁸⁹]+))?$/);
      if (!m) return null;
      const e = m[2] ? +m[2] : m[3] ? +m[3].split('').map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('') : 1;
      for (let k = 0; k < e; k++) fs.push(+m[1]);
    }
    return fs;
  }

  /* standard form: "3.2 × 10^−4", "3.2×10⁻⁴", "3.2 x 10^-4", or an ordinary number. The value is D × 10^k (D the digits,
     with no zeros at either end), so two ways of writing the same number compare equal exactly, however big or small */
  function parseSF(raw) {
    const s = norm(raw).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => '^' + m.split('').map((c) => (c === '⁻' ? '-' : '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c))).join('')).replace(/\s+/g, '');
    let m, mant, e = 0, plain = false;
    if ((m = s.match(/^(-?\d*\.?\d+)[×x*]10(?:\^\(?(-?\d+)\)?)?$/i))) { mant = m[1]; e = m[2] === undefined ? 1 : +m[2]; }
    else if ((m = s.match(/^(-?\d*\.?\d+)$/))) { mant = m[1]; plain = true; }
    else return null;
    const neg = mant[0] === '-';
    if (neg) mant = mant.slice(1);
    const [w, f = ''] = mant.split('.');
    let D = (w + f).replace(/^0+/, ''), k = e - f.length;
    if (!D) return { neg: false, D: '0', k: 0, std: false, plain };
    while (D.endsWith('0')) { D = D.slice(0, -1); k++; }
    const mv = Number(mant);
    return { neg, D, k, std: !plain && mv >= 1 && mv < 10, plain };
  }
  const sameSF = (a, b) => a.neg === b.neg && a.D === b.D && a.k === b.k;

  function check(ans, raw, traps) {
    const t = norm(raw);
    if (!t) return { ok: false, empty: true };
    const trapFor = (test) => (traps || []).find((tr) => test(tr.v));
    if (ans.type === 'sf') { // standard form: the right value, then the right form
      const want = parseSF(ans.v), got = parseSF(raw);
      if (!got) return { ok: false, msg: 'Type it like 3.2 × 10⁻⁴: the number, then the × 10ⁿ key, then the power.' };
      if (!sameSF(want, got)) {
        const tr = trapFor((v) => { const p = parseSF(v); return p && sameSF(p, got); });
        if (tr) return { ok: false, msg: tr.msg };
        // an exact answer of 4 or more figures (2.646 × 10⁵) typed rounded or cut short (2.65 × 10⁵): nearly, as N17 says to write an exact answer in full (and D03's allDigits)
        const val = (x) => (x.neg ? -1 : 1) * Number(x.D) * 10 ** x.k;
        if (want.D.length > 3 && got.D.length < want.D.length && got.neg === want.neg && Math.abs(val(got) - val(want)) < 10 ** (want.k + want.D.length - 3)) return { ok: false, nearly: true, msg: 'So close. This answer is exact, so write every digit instead of rounding it.' };
        if (got.D === want.D && got.neg === want.neg) return { ok: false, msg: 'The digits are right, but the power of 10 is not. Count how many places the decimal point moves.' };
        return { ok: false, msg: '' };
      }
      if (got.plain) return { ok: false, nearly: true, msg: 'Right value. Now write it in standard form: a number at least 1 and less than 10, times a power of 10.' };
      if (!got.std) return { ok: false, nearly: true, msg: 'Equal, but not standard form: the number in front must be at least 1 and less than 10.' };
      return { ok: true };
    }
    if (ans.type === 'choice') {
      const k = Number(raw), ok = k === ans.answer;
      const tr = ok ? null : (traps || []).find((x) => x.v === k);
      return { ok, msg: tr ? tr.msg : '' };
    }
    if (ans.type === 'text') return { ok: t.toLowerCase() === norm(ans.v).toLowerCase() };
    if (ans.type === 'list') { // whole numbers in any order: "−1, 0, 1"
      const nums = (s) => { const out = []; for (const p of norm(s).split(/\s*[,;]\s*|\s+and\s+|\s+/).filter(Boolean)) { const n = parseNum(p); if (!n) return null; out.push(n.f); } return out; };
      const key = (f) => `${f[0]}/${f[1]}`, set = (fs) => new Set(fs.map(key)), same = (A, B) => A.size === B.size && [...A].every((k) => B.has(k));
      const want = set(nums(ans.v)), gotL = nums(raw);
      if (!gotL || !gotL.length) return { ok: false, msg: 'Type the numbers with commas between them, like −1, 0, 1.' };
      const got = set(gotL);
      if (same(want, got)) return { ok: true };
      const tr = (traps || []).find((x) => { const n = nums(x.v); return n && same(set(n), got); });
      if (tr) return { ok: false, msg: tr.msg };
      const missing = [...want].filter((k) => !got.has(k)).length, extra = [...got].filter((k) => !want.has(k)).length;
      return { ok: false, msg: missing && !extra ? `Nearly all there, but ${missing === 1 ? 'one number is' : `${missing} numbers are`} missing.` : extra && !missing ? `${extra === 1 ? 'One number does' : `${extra} numbers do`} not belong in the list.` : '' };
    }
    if (ans.type === 'pair') { // x then y: "3, −2", or "x = 3, y = −2" in either order
      const names = ['x', 'y'];
      const read = (s) => {
        const u = norm(s), named = {}, re = /([a-z])\s*=\s*([^,;=a-z]+)/gi; let m, any = false;
        while ((m = re.exec(u))) { const n = parseNum(m[2].trim()); if (!n) return null; named[m[1].toLowerCase()] = n.f; any = true; }
        if (any) return names.every((k) => named[k]) ? names.map((k) => named[k]) : null;
        const ps = u.split(/\s*[,;]\s*|\s+and\s+/).filter(Boolean);
        if (ps.length !== 2) return null;
        const fs = ps.map((x) => parseNum(x));
        return fs.every(Boolean) ? fs.map((n) => n.f) : null;
      };
      const want = read(ans.v), got = read(raw);
      if (!got) return { ok: false, msg: 'Type x, then a comma, then y: like 3, −2.' };
      if (feq(got[0], want[0]) && feq(got[1], want[1])) return { ok: true };
      if (feq(got[0], want[1]) && feq(got[1], want[0])) return { ok: false, nearly: true, msg: 'Right numbers, wrong way round: give x first, then y.' };
      if (feq(got[0], want[0]) || feq(got[1], want[1])) { const k = feq(got[0], want[0]) ? 0 : 1; return { ok: false, msg: `${names[k]} is right, but ${names[1 - k]} is not. Put your ${names[k]} back into one of the equations to find ${names[1 - k]} again.` }; }
      return { ok: false, msg: '' };
    }
    if (ans.type === 'ratio') {
      const want = ans.v.split(':').map(Number), got = t.replace(/\s+/g, '').split(':').map((x) => (/^\d+$/.test(x) ? Number(x) : NaN));
      if (got.some(isNaN) || got.length !== want.length) return { ok: false, msg: want.length === 2 ? 'Write it like 2 : 3, with a colon between the parts.' : 'Write all the parts, with colons between them.' };
      if (got.every((x, i) => x === want[i])) return { ok: true };
      if (got.every((x, i) => x * want[0] === want[i] * got[0])) return { ok: false, nearly: true, msg: 'Right proportions, but it can be simplified further. Divide every part by a common factor.' };
      if (want.length === 2 && got[0] === want[1] && got[1] === want[0]) return { ok: false, msg: 'Those are the right numbers but the wrong way round. The order of a ratio matters.' };
      return { ok: false };
    }
    if (ans.type === 'pf') {
      const fs = parsePf(raw);
      if (!fs) return { ok: false, msg: 'Write it as primes multiplied together, like 2 × 2 × 3 or 2² × 3.' };
      const prod = fs.reduce((a, b) => a * b, 1);
      if (prod !== ans.n) return { ok: false, msg: `Those multiply to ${prod}, not ${ans.n}.` };
      const bad = fs.find((x) => !isPrime(x));
      if (bad) return { ok: false, nearly: true, msg: `Nearly: ${bad} is not prime, so it splits further.` };
      return { ok: true };
    }
    if (ans.type === 'expr') {
      const want = parseExpr(ans.v), got = parseExpr(raw);
      if (!got) return { ok: false, msg: 'That could not be read as an expression. Check the brackets and signs.' };
      const tr = trapFor((v) => { const p = parseExpr(v); return p && polyEq(p, got); });
      if (!polyEq(want, got)) return { ok: false, msg: tr ? tr.msg : '' };
      if ((ans.form === 'expanded' || ans.form === 'expsimp') && /[()]/.test(t)) return { ok: false, nearly: true, msg: 'That is equal, but the bracket is still there. Multiply it out.' };
      if ((ans.form === 'simplified' || ans.form === 'expsimp') && topTerms(raw) > topTerms(ans.v)) return { ok: false, nearly: true, msg: 'Equal, but not fully simplified. Collect the like terms.' };
      if (ans.form === 'mono') { // one term: a number, then each letter once with its power (12x⁷y²)
        const u = t.replace(/\s+/g, ''), ls = u.match(/[a-zA-Z]/g) || [];
        if (/[()×*·÷/+]/.test(u) || /.-/.test(u) || new Set(ls).size !== ls.length) return { ok: false, nearly: true, msg: 'That is equal, but simplify it to one term: a number, then each letter once with its power.' };
      }
      if (ans.form === 'factorised') { // a common factor, then one bracket, with nothing left in common inside the bracket
        const m = t.replace(/\s+/g, '').match(/^(-?\d*(?:[a-zA-Z](?:\^\d+|[²³])?)*)\((.+)\)$/);
        const inner = m && m[1] !== '' && m[1] !== '-' ? parseExpr(m[2]) : null;
        if (!inner || Object.keys(inner).length < 2) return { ok: false, nearly: true, msg: 'That is equal, but it is not factorised. Write the common factor, then a bracket, like 3(2x + 5).' };
        const keys = Object.keys(inner), vars = (k) => (k ? k.split('*').map((x) => x.split('^')[0]) : []);
        let g = 0;
        for (const k of keys) { if (inner[k][1] !== 1) { g = 1; break; } g = gcd(g, inner[k][0]); }
        if (g > 1 || vars(keys[0]).some((x) => keys.every((k) => vars(k).includes(x)))) return { ok: false, nearly: true, msg: 'Equal, but not fully factorised: the terms inside the bracket still have a common factor.' };
      }
      return { ok: true };
    }
    // numbers
    const want = parseNum(ans.v), got = parseNum(raw);
    if (!got) return { ok: false, msg: /[a-z]/i.test(t) ? 'Type just the number.' : 'That could not be read as a number. Fractions are typed like 3/4, mixed numbers like 2 3/4.' };
    if (!feq(want.f, got.f)) {
      const tr = trapFor((v) => { const p = parseNum(v); return p && feq(p.f, got.f); });
      if (tr) return { ok: false, msg: tr.msg };
      // an exact decimal answer (ans.allDigits): the division ends, so a decimal rounded or cut short from it is nearly right (found 6 Dec 2026)
      if (ans.allDigits && got.how.kind === 'dec' && got.how.dp < want.how.dp && Math.abs(got.f[0] / got.f[1] - want.f[0] / want.f[1]) < 10 ** -got.how.dp + 1e-9) {
        return { ok: false, nearly: true, msg: 'So close. This division ends, so write every digit of the answer instead of rounding it.' };
      }
      // a rounded answer (ans.dp decimal places): within one unit of the last place is the right working, not rounded (or rounded the wrong way)
      if (ans.dp != null && Math.abs(got.f[0] / got.f[1] - want.f[0] / want.f[1]) <= 10 ** -ans.dp + 1e-9) {
        const to = ans.money ? (ans.dp === 2 ? 'the nearest cent (2 decimal places)' : ans.dp === 0 ? 'the nearest dollar' : `${ans.dp} decimal places`)
          : ans.dp === 0 ? 'the nearest whole number' : `${ans.dp} decimal place${ans.dp === 1 ? '' : 's'}`;
        return { ok: false, nearly: true, msg: `So close. Round to ${to}: look at the next digit, and round up if it is 5 or more.` };
      }
      // an exact answer whose decimal never ends (ans.sf3): a decimal is right to 3 significant figures or more, as in the exam
      if (ans.sf3 && got.how.kind === 'dec') {
        const w = want.f[0] / want.f[1], gv = got.f[0] / got.f[1], sf = t.replace(/[^0-9]/g, '').replace(/^0+/, '').length;
        if (sf >= 3 && Number(gv.toPrecision(3)) === Number(w.toPrecision(3))) return { ok: true };
        const unit3 = 10 ** (Math.floor(Math.log10(Math.abs(w))) - 2); // one unit in the third significant figure: 4.66 for 4.666... is cut short, not rounded
        if (sf === 3 && Math.abs(gv - Number(w.toPrecision(3))) <= unit3 * 1.000001) return { ok: false, nearly: true, msg: 'So close. Round to 3 significant figures: look at the next digit, and round up if it is 5 or more.' };
        if (sf < 3 && Math.abs(gv - w) <= Math.abs(w) * 0.05) return { ok: false, nearly: true, msg: 'That decimal never ends, so give the exact fraction, or round to 3 significant figures.' };
      }
      return { ok: false, msg: '' };
    }
    const h = got.how;
    // a rounded answer written to its accuracy (form 'digits'): 2.40 to 2 decimal places, 3.00 to 3 significant figures
    if (ans.form === 'digits' && (h.kind === 'dec' || h.kind === 'int') && (h.dp || 0) !== (want.how.dp || 0)) {
      return { ok: false, nearly: true, msg: (h.dp || 0) < (want.how.dp || 0) ? 'Right value, but write the zeros at the end too: they show how accurate the answer is.' : 'Right value, but give it to exactly the accuracy the question asks for.' };
    }
    if (ans.simplest && (h.kind === 'frac' || h.kind === 'mixed') && gcd(h.n, h.d) !== 1) return { ok: false, nearly: true, msg: 'Right value, but not in its simplest form. Divide the top and bottom by a common factor.' };
    if (ans.form === 'mixed' && h.kind !== 'mixed') return { ok: false, nearly: true, msg: 'Right value. Now write it as a mixed number, like 2 3/4.' };
    if (ans.form === 'improper' && h.kind === 'mixed') return { ok: false, nearly: true, msg: 'Right value. Now write it as an improper fraction, like 11/4.' };
    if (ans.form === 'dec' && (h.kind === 'frac' || h.kind === 'mixed')) return { ok: false, nearly: true, msg: 'Right value. The question wants a decimal.' };
    if (ans.form === 'frac' && h.kind === 'dec') return { ok: false, nearly: true, msg: 'Right value. The question wants a fraction.' };
    return { ok: true };
  }

  /* what kind of keypad a question needs */
  function keypad(ans) {
    if (ans.type === 'choice') return null;
    if (ans.type === 'expr') { // a ^ key for any power but a lone ² (x⁸, 25x⁶y²)
      const letters = [...new Set((ans.v.match(/[a-zπ]/gi) || []))], sups = ans.v.match(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g) || [];
      return { kind: 'expr', letters, sq: /[²^]/.test(ans.v), pow: /\^/.test(ans.v) || sups.some((x) => x !== '²') };
    }
    if (ans.type === 'sf') return { kind: 'sf' };
    if (ans.type === 'ratio') return { kind: 'ratio' };
    if (ans.type === 'pf') return { kind: 'pf' };
    if (ans.type === 'list' || ans.type === 'pair') return { kind: ans.type };
    return { kind: 'num' };
  }

  /* ---------- markup to HTML ---------- */
  const escH = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function nlSVG(body) { // {nl:lo,hi|left|right}: a number line; each end is a number then o (open) or c (closed), or * for an arrow
    const [range, L, Rr] = body.split('|'), num = (x) => Number(String(x).replace(/−/g, '-'));
    const [lo, hi] = range.split(',').map(num), X = (v) => 22 + (v - lo) * 296 / (hi - lo), y = 26;
    let g = `<line class="ln-thin" x1="8" y1="${y}" x2="332" y2="${y}"/>`;
    for (let v = lo; v <= hi; v++) g += `<line class="ln-thin" x1="${X(v)}" y1="${y - 6}" x2="${X(v)}" y2="${y + 6}"/><text class="lbl-s" x="${X(v)}" y="${y + 24}" text-anchor="middle">${v < 0 ? '−' + -v : v}</text>`;
    const end = (e) => (!e || e === '*' ? null : { v: num(e.slice(0, -1)), closed: e.slice(-1) === 'c' });
    const a = end(L), b = end(Rr), xa = a ? X(a.v) : 10, xb = b ? X(b.v) : 330;
    g += `<line class="acc" x1="${xa}" y1="${y}" x2="${xb}" y2="${y}"/>`;
    if (!a) g += `<path class="ah" d="M2 ${y} l11 -6 v12 z"/>`;
    if (!b) g += `<path class="ah" d="M338 ${y} l-11 -6 v12 z"/>`;
    [a, b].forEach((e) => { if (e) g += `<circle class="${e.closed ? 'dot' : 'hole'}" cx="${X(e.v)}" cy="${y}" r="6"/>`; });
    const say = (e, side) => (e ? `${e.closed ? 'closed' : 'open'} circle at ${e.v < 0 ? 'minus ' + -e.v : e.v}` : `arrow to the ${side}`);
    return `<span class="dg nlq"><svg viewBox="0 0 340 58" role="img" aria-label="Number line: ${say(a, 'left')}, ${say(b, 'right')}">${g}</svg></span>`;
  }
  function tbHTML(body, sl) { // {tb:a|b|c;d|e|f}: a small table, first row and first column as headings; {sl:...}: a stem-and-leaf diagram (stems, then leaves)
    const rows = body.replace(/&(#?\w+);/g, '&$1\u0000').split(';').map((row) => row.split('|').map((c) => c.replace(/\u0000/g, ';').trim())); // the ; of an escaped < or & is not a new row
    const cell = (c, i, j) => { const head = sl ? j === 0 : i === 0 || j === 0; return `<span class="${head ? 'th' : 'td'}" role="${head ? (i === 0 && !sl ? 'columnheader' : 'rowheader') : 'cell'}">${c}</span>`; };
    return `<span class="tb${sl ? ' sl' : ''}" role="table">${rows.map((row, i) => `<span class="tr" role="row">${row.map((c, j) => cell(c, i, j)).join('')}</span>`).join('')}</span>`;
  }

  const FR_H = '<span class="fr"><span>[^<]*</span><span>[^<]*</span></span>'; // a fraction once marked up (its parts hold no tags yet)
  const EQ_FRAC = new RegExp(` = ((?:<span class="mx">[^<]*${FR_H}</span>)|${FR_H})`, 'g');
  const FR_ANY = `(?:<span class="mx">[^<]*${FR_H}</span>|${FR_H})`; // a fraction or a mixed number, once marked up
  const FR_PUNCT_EQ = new RegExp(`(<span class="eqf">= ${FR_ANY}</span>)([.,;:?!])`, 'g'); // "= fraction" with its full stop
  const FR_PUNCT = new RegExp(`(${FR_ANY})([.,;:?!])`, 'g'); // a fraction with its full stop, comma or question mark
  const BR_FRAC = new RegExp(`\\((−?${FR_H})\\)((?:<sup>[^<]*</sup>|[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)?)`, 'g'); // a fraction in brackets, with its power: ({2/5})⁻²
  const UNIT_NB = /([0-9]) (mm|cm|km|m|kg|g|ml|litres|litre|°C)(?![A-Za-z0-9_])/g; // a number never ends a line with its unit on the next (as maths_markup)
  const PT_NB = /\((\u2212?[0-9]+(?:\.[0-9]+)?), (\u2212?[0-9]+(?:\.[0-9]+)?)\)/g; // nor a point split after its comma
  const RATIO_NB = /([0-9]) : (?=[0-9A-Za-z])|([A-Za-z]) : (?=[0-9])/g; // nor a ratio split at its colon, 2 : 3 (as maths_markup)
  const SF_NB = /([0-9⁰¹²³⁴⁵⁶⁷⁸⁹)}]) × (10(?:\^|[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]))/g; // nor standard form split before its × 10⁴ (as maths_markup)
  // a whole number of 5 or more digits in groups of three, 150 000 000, as Cambridge prints it (not inside markup such as {1/10000}, nor a number
  // cut with | in a rounding step, 9|66024; as maths_markup)
  const grpN = (s) => s.split(/(\{[^{}]*\})/).map((p, i) => (i % 2 ? p : p.replace(/(^|[^\d.|])(\d{5,})(?![\d|])/g, (m, pre, d) => pre + d.replace(/\B(?=(\d{3})+$)/g, '\u00a0')))).join('');
  function mtx(s) {
    let h = escH(s);
    h = h.replace(UNIT_NB, '$1\u00a0$2').replace(PT_NB, '($1,\u00a0$2)').replace(SF_NB, '$1\u00a0×\u00a0$2').replace(RATIO_NB, (m, a, b) => `${a || b}\u00a0:\u00a0`); // before any markup turns into HTML
    h = grpN(h);
    h = h.replace(/\{nl:([^{}]+)\}/g, (m, body) => nlSVG(body));
    h = h.replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>'); // a power such as 8^{2/3} or 5^{x + 1}, before the fractions read {2/3}
    h = h.replace(/\{f:([^|{}]+)\|([^{}]+)\}/g, '<span class="fr"><span>$1</span><span>$2</span></span>');
    h = h.replace(/\{(\d+) (\d+|□)\/(\d+|□)\}/g, '<span class="mx">$1<span class="fr"><span>$2</span><span>$3</span></span></span>');
    h = h.replace(/\{(\d+|□|\?)\/(\d+|□|\?)\}/g, '<span class="fr"><span>$1</span><span>$2</span></span>');
    h = h.replace(/\{(tb|sl):([^{}]+)\}/g, (m, k, body) => tbHTML(body, k === 'sl')); // after the fractions, so a cell can hold one
    h = h.replace(EQ_FRAC, ' <span class="eqf">= $1</span>'); // "C =" never ends a line with its fraction on the next (as maths_markup in build_app.py)
    h = h.replace(FR_PUNCT_EQ, '<span class="nw">$1$2</span>').replace(FR_PUNCT, '<span class="nw">$1$2</span>'); // nor a fraction with its full stop on the next line (as maths_markup)
    h = h.replace(/ (=|≈|&lt;|&gt;|≤|≥) /g, ' $1 '); // nor "x" with "> −2" on the next line: no-break spaces round a sign
    h = h.replace(/\^(−?\d+|[a-zA-Z])/g, '<sup>$1</sup>'); // 2^n, x^12 (as maths_markup)
    h = h.replace(BR_FRAC, '<span class="nw">($1)$2</span>'); // never ")⁻²" alone at the start of a line (as maths_markup)
    h = h.replace(/([0-9A-Za-z])<sup>−/g, '$1\u2060<sup>−'); // nor a negative power cut from its number, 10 | ⁻⁴: a word joiner (as maths_markup)
    h = h.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    return h;
  }
  function showVal(v, type) { // a value (answer or blank) as markup for display
    let s = String(v);
    if (type === 'sf') return s; // already shown as 3.2 × 10⁻⁴
    if (type === 'text' || type === 'expr' || type === 'pf' || type === 'ratio') return s.replace(/-/g, MI).replace(/:/g, ' : ');
    if (type === 'list') return s.split(/\s*,\s*/).map((x) => showVal(x, 'num')).join(', ');
    if (type === 'pair') { const [a, b] = s.split(/\s*,\s*/); return `x = ${showVal(a, 'num')}, y = ${showVal(b, 'num')}`; }
    s = s.replace(/^-/, MI);
    let m;
    if ((m = s.match(/^(−?)(\d+) (\d+)\/(\d+)$/))) return `${m[1]}{${m[2]} ${m[3]}/${m[4]}}`;
    if ((m = s.match(/^(−?)(\d+)\/(\d+)$/))) return `${m[1]}{${m[2]}/${m[3]}}`;
    return s;
  }

  function make(id, seed) {
    const s = SK[id];
    if (!s) throw new Error('no generator ' + id);
    const q = s.make(R(seed));
    q.skill = id; q.seed = seed; q.calc = !!s.calc; q.ext = !!s.ext; q.title = s.title;
    q.traps = q.traps || [];
    return q;
  }

  const G = { SK, make, check, keypad, mtx, showVal, parseNum, parseExpr, polyEq, parsePf, parseSF, MI };
  if (typeof module !== 'undefined' && module.exports) module.exports = G; else root.G = G;
})(typeof window !== 'undefined' ? window : globalThis);
