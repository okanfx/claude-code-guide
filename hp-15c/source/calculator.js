/* calculator.js — HP-15C behaviour: stack, entry, registers, display formats. No DOM in here.
 *
 *   const calc = createCalculator(Dec, KEYMAP);
 *   calc.press('3');  calc.view();  calc.state
 */
const createCalculator = (D, KEYMAP) => {
  'use strict';
  const { ZERO, mk, isZero } = D;
  const KEYS = Object.fromEntries(KEYMAP.map(k => [k.id, k]));
  const REGS = 20;                             // R0-R9 and R.0-R.9
  /* The 15C keeps its statistics in the ordinary storage registers. */
  const N = 2, SX = 3, SXX = 4, SY = 5, SYY = 6, SXY = 7;

  const s = {
    on: true,
    x: ZERO, y: ZERO, z: ZERO, t: ZERO, last: ZERO,
    lift: true,
    regs: Array(REGS).fill(ZERO),
    mode: 'FIX', places: 4, angle: 'DEG',
    shift: null,                               // 'f' | 'g' | null
    pending: null,                             // { op, arith, dot } while a prefix waits for its digit
    entry: null,                               // { m: '12.5', neg, exp: null | '05', eneg }
    seed: 0n,
    error: null, over: false, peek: null,
    caption: '', note: '',
  };

  class CalcError { constructor(code) { this.code = code; } }
  const fail = code => { throw new CalcError(code); };

  /* ---------- number formatting ---------- */
  const digitsOf = (v, count) => {             // first `count` digits of |v|, zero-padded
    const str = D.mag(v).n.toString();
    return str.padEnd(count, '0').slice(0, count);
  };
  const clipSig = (v, sig) => {
    const r = D.roundSig(v, sig);
    if (isZero(r) || D.lead(r) <= 99) return r;
    const raw = digitsOf(v, sig);               // 9.99..e99 would round past the machine's range
    return { n: BigInt(raw) * (v.n < 0n ? -1n : 1n), e: 99 - sig + 1 };
  };
  /* -> { neg, int, frac, exp, value } where value is exactly what the digits say */
  const format = (v, mode = s.mode, n = s.places) => {
    const neg = v.n < 0n;
    if (mode === 'FIX') {
      const L = isZero(v) ? 0 : D.lead(v);
      if (L <= 9) {
        const places = Math.min(n, 10 - (Math.max(L, 0) + 1));
        const value = D.roundPlaces(v, places);
        if (isZero(v) || !isZero(value)) {
          const all = D.toBig({ n: D.mag(value).n, e: value.e + places }).toString().padStart(places + 1, '0');
          const cut = all.length - places;
          return { neg, int: all.slice(0, cut), frac: all.slice(cut), exp: null, value };
        }
      }
      mode = 'SCI';                             // too big or too small for FIX: the 15C shows SCI
    }
    if (isZero(v)) return { neg, int: '0', frac: '0'.repeat(n), exp: 0, value: ZERO };
    const value = clipSig(v, n + 1), L = D.lead(value);
    const exp = mode === 'ENG' ? Math.floor(L / 3) * 3 : L;
    const ints = L - exp + 1, all = digitsOf(value, Math.max(n + 1, ints));
    return { neg, int: all.slice(0, ints), frac: all.slice(ints), exp, value };
  };
  /* every digit the machine holds, for the stack panel */
  const full = v => {
    if (isZero(v)) return '0';
    const t = D.trim(v), L = D.lead(t), str = D.mag(t).n.toString();
    const sg = t.n < 0n ? '-' : '';
    if (L > 9 || L < -5) return `${sg}${str[0]}${str.length > 1 ? '.' + str.slice(1) : ''}e${L}`;
    if (t.e >= 0) return sg + str + '0'.repeat(t.e);
    const p = str.padStart(1 - t.e, '0');
    return `${sg}${p.slice(0, t.e)}.${p.slice(t.e)}`;
  };

  /* ---------- LCD: 14 positions = sign, ten digits, exponent sign, two exponent digits ---------- */
  const lay = (neg, int, frac, dot, exp) => {
    const cells = [{ c: neg ? '-' : ' ', p: '' }];
    [...int].forEach((c, i) => {
      const left = int.length - 1 - i;
      cells.push({ c, p: left && left % 3 === 0 ? ',' : !left && dot ? '.' : '' });
    });
    [...frac].forEach(c => cells.push({ c, p: '' }));
    while (cells.length < 11) cells.push({ c: ' ', p: '' });
    cells.push({ c: exp && exp.neg ? '-' : ' ', p: '' });
    [...(exp ? exp.d : '  ')].forEach(c => cells.push({ c, p: '' }));
    return cells;
  };
  const cellsNow = () => {
    if (!s.on) return lay(false, '', '', false, null);
    if (s.error !== null) return lay(false, '', `Error ${s.error}`, false, null);
    if (s.peek) return lay(false, '', s.peek, false, null);
    if (s.entry) {
      const { m, neg, exp, eneg } = s.entry, [i, f] = m.split('.');
      return lay(neg, i, f || '', f !== undefined, exp === null ? null : { neg: eneg, d: exp.padStart(2, '0') });
    }
    const r = format(s.x);
    return lay(r.neg, r.int, r.frac, true,
      r.exp === null ? null : { neg: r.exp < 0, d: String(Math.abs(r.exp)).padStart(2, '0') });
  };
  const view = () => {
    const cells = cellsNow();
    return {
      cells,
      text: cells.map((c, i) => (i === 11 ? ' ' : '') + c.c + c.p).join('').replace(/\s+/g, ' ').trim(),
      f: s.on && s.shift === 'f', g: s.on && s.shift === 'g',
      rad: s.on && s.angle === 'RAD', grad: s.on && s.angle === 'GRD',
      blink: s.on && s.over, on: s.on, caption: s.caption, note: s.note,
    };
  };

  /* ---------- stack ---------- */
  const put = v => {                           // round a result into X
    const { v: r, over } = D.norm(v);
    if (over) s.over = true;
    return r;
  };
  const raise = () => { s.t = s.z; s.z = s.y; s.y = s.x; };
  const drop = () => { s.y = s.z; s.z = s.t; };         // T keeps its value: it replicates
  const recall = v => { if (s.lift) raise(); s.x = v; s.lift = true; };

  const unary = (label, fn) => () => {
    const a = s.x, r = put(fn(a));
    s.last = a; s.x = r; s.lift = true;
    return `${label(full(a))} = ${full(r)}. Only X changed; the old X is kept in LSTx.`;
  };
  const binary = (sym, fn) => () => {
    const { x, y } = s, r = put(fn(y, x));
    const told = isZero(s.t) ? '' : ` T copied its ${full(s.t)} down into Z and kept it.`;
    s.last = x; s.x = r; drop(); s.lift = true;
    return `Y ${sym} X: ${full(y)} ${sym} ${full(x)} = ${full(r)}. The stack dropped.${told}`;
  };
  const wrap = (a, b = '') => v => `${a}${v}${b}`;

  /* ---------- digit entry ---------- */
  const entryValue = () => {
    const { m, neg, exp, eneg } = s.entry;
    const v = D.parse(m);
    return { n: neg ? -v.n : v.n, e: v.e + (exp ? (eneg ? -1 : 1) * Number(exp) : 0) };
  };
  const sync = () => { s.x = D.norm(entryValue()).v; };
  const endEntry = () => {
    if (!s.entry) return;
    s.over = D.norm(entryValue()).over;
    s.entry = null;
  };
  const beginEntry = m => {
    const pushed = s.lift;
    if (pushed) raise();
    s.entry = { m, neg: false, exp: null, eneg: false };
    s.lift = true;
    return pushed ? 'Lift was on: the new number pushed the stack up.'
      : 'Lift was off: the new number replaces X.';
  };
  const digit = d => {
    let e = s.entry;
    if (!e) { const n = beginEntry(d); sync(); return n; }
    if (e.exp !== null) e.exp = (e.exp + d).slice(-2);
    else if (e.m === '0') e.m = d;
    else if (e.m.replace('.', '').length < 10) e.m += d;
    else return 'Ten digits is all the machine holds.';
    sync();
    return 'Keying a number into X.';
  };
  const point = () => {
    let n = 'Keying a number into X.';
    if (!s.entry) n = beginEntry('0.');
    else if (s.entry.exp === null && !s.entry.m.includes('.')) s.entry.m += '.';
    sync();
    return n;
  };
  const eex = () => {
    let n = 'Now keying the power of ten.';
    if (!s.entry) n = beginEntry('1') + ' EEX alone means 1 × 10 to the …';
    if (s.entry.exp === null) s.entry.exp = '';
    sync();
    return n;
  };
  const chs = () => {
    if (!s.entry) { s.x = D.neg(s.x); s.lift = true; return 'X changed sign.'; }
    const e = s.entry;
    if (e.exp !== null) e.eneg = !e.eneg; else e.neg = !e.neg;
    sync();
    return e.exp !== null ? 'The exponent changed sign.' : 'The number being keyed changed sign.';
  };
  const clx = () => { s.entry = null; s.x = ZERO; s.lift = false; return 'X is cleared. Lift is off: the next number replaces X.'; };
  const backspace = () => {
    const e = s.entry;
    if (!e) return clx();
    if (e.exp !== null) {
      if (e.exp) e.exp = e.exp.slice(0, -1); else { e.exp = null; e.eneg = false; }
    } else {
      e.m = e.m.slice(0, -1);
      if (!e.m || (e.m === '0')) return clx();
    }
    sync();
    return 'Rubbed out the last thing keyed.';
  };

  /* ---------- statistics ---------- */
  const R = s.regs;
  const accumulate = dir => () => {
    const { x, y } = s, step = (i, v) => { R[i] = D.norm(D.add(R[i], dir < 0 ? D.neg(v) : v)).v; };
    step(N, mk(1)); step(SX, x); step(SXX, D.mul(x, x));
    step(SY, y); step(SYY, D.mul(y, y)); step(SXY, D.mul(x, y));
    s.last = x; s.x = R[N]; s.lift = false;
    return `${dir > 0 ? 'Added' : 'Removed'} the point x = ${full(x)}, y = ${full(y)}. X now shows n = ${full(R[N])}.`;
  };
  const need = min => { if (!D.isInt(R[N]) || D.cmp(R[N], mk(min)) < 0) fail(2); };
  const spread = (sq, a, b) => D.sub(D.mul(R[N], R[sq]), D.mul(R[a], R[b]));   // n*Sum(ab) - Sum(a)Sum(b)
  const pair = (vx, vy) => { recall(put(vx)); raise(); s.x = s.y; s.y = put(vy); };
  const mean = () => {
    need(1);
    const mx = D.div(R[SX], R[N]), my = D.div(R[SY], R[N]);
    pair(mx, my);
    return `Mean of x = Σx ÷ n = ${full(R[SX])} ÷ ${full(R[N])} = ${full(s.x)}. Mean of y is in Y.`;
  };
  const sdev = () => {
    need(2);
    const d = D.mul(R[N], D.sub(R[N], mk(1)));
    const one = v => (v.n < 0n ? fail(2) : D.sqrt(D.div(v, d)));
    const sx = one(spread(SXX, SX, SX)), sy = one(spread(SYY, SY, SY));
    pair(sx, sy);
    return `Sample standard deviation of x = ${full(s.x)}; of y (in Y) = ${full(s.y)}.`;
  };
  const line = () => {
    need(2);
    const d = spread(SXX, SX, SX);
    if (isZero(d)) fail(2);
    const slope = D.div(spread(SXY, SX, SY), d);
    return { slope, at: x => D.div(D.add(R[SY], D.mul(slope, D.sub(D.mul(R[N], x), R[SX]))), R[N]) };
  };
  const regression = () => {
    const { slope, at } = line();
    pair(at(ZERO), slope);
    return `Best line y = ${full(s.y)}·x + ${full(s.x)}: intercept in X, slope in Y.`;
  };
  const estimate = () => {
    const { at } = line(), q = D.mul(spread(SXX, SX, SX), spread(SYY, SY, SY));
    if (q.n <= 0n) fail(2);
    const x = s.x, yh = put(at(x)), r = put(D.div(spread(SXY, SX, SY), D.sqrt(q)));
    s.last = x; raise(); s.x = yh; s.y = r; s.lift = true;
    return `Estimated y at x = ${full(x)} is ${full(yh)}; correlation r = ${full(r)} is in Y.`;
  };
  const choose = kind => (y, x) => {
    for (const v of [y, x]) if (v.n < 0n || !D.isInt(v) || D.lead(v) > 9) fail(0);
    const n = D.toBig(y), k0 = D.toBig(x);
    if (k0 > n) fail(0);
    const k = kind === 'C' && k0 > n - k0 ? n - k0 : k0;
    let r = 1n;
    for (let i = 1n; i <= k; i++) {
      r = kind === 'C' ? (r * (n - k + i)) / i : r * (n - i + 1n);
      if (D.len(r) > 101 && (kind === 'P' || i * 2n <= n)) return D.HUGE;
    }
    return mk(r);
  };

  /* ---------- conversions ---------- */
  const polar = () => {
    const { x, y } = s, r = put(D.sqrt(D.add(D.mul(x, x), D.mul(y, y)))), a = put(D.fromRad(D.atan2R(y, x), s.angle));
    s.last = x; s.x = r; s.y = a; s.lift = true;
    return `x = ${full(x)}, y = ${full(y)} is radius ${full(r)} (X) at angle ${full(a)} (Y).`;
  };
  const rect = () => {
    const { x, y } = s, [sn, cs] = D.sincos(y, s.angle), px = put(D.mul(x, cs)), py = put(D.mul(x, sn));
    s.last = x; s.x = px; s.y = py; s.lift = true;
    return `Radius ${full(x)} at angle ${full(y)} is x = ${full(px)} (X), y = ${full(py)} (Y).`;
  };
  const toHMS = a => {
    const h = D.mag(a), whole = isZero(h) ? 1 : Math.max(D.lead(h) + 1, 1);
    const secs = D.roundPlaces(D.mul(h, mk(3600)), Math.max(0, 10 - whole - 4));   // carry 59.99… properly
    const total = D.intPart(secs), T = D.toBig(total), fr = D.fracPart(secs);
    const r = D.add(mk((T / 3600n) * 10000n + ((T / 60n) % 60n) * 100n + (T % 60n), -4), { n: fr.n, e: fr.e - 4 });
    return a.n < 0n ? D.neg(r) : r;
  };
  const fromHMS = a => {
    const h = D.mag(a), H = D.intPart(h), f = D.mul(D.fracPart(h), mk(100));
    const M = D.intPart(f), S = D.mul(D.fracPart(f), mk(100));
    const r = D.div(D.add(D.add(D.mul(H, mk(3600)), D.mul(M, mk(60))), S), mk(3600));
    return a.n < 0n ? D.neg(r) : r;
  };

  /* ---------- function table ---------- */
  const inDomain = (ok, fn) => a => (ok(a) ? fn(a) : fail(0));
  const upTo1 = a => D.cmp(D.mag(a), D.ONE) <= 0;
  const trig = i => a => D.sincos(a, s.angle)[i];
  const tan = a => {
    const [sn, cs] = D.sincos(a, s.angle);
    return isZero(cs) ? (sn.n < 0n ? D.neg(D.HUGE) : D.HUGE) : D.div(sn, cs);
  };
  const HYP = {
    hyp: { sin: ['sinh', D.sinh], cos: ['cosh', D.cosh], tan: ['tanh', D.tanh] },
    ahyp: { sin: ['sinh⁻¹', D.asinh], cos: ['cosh⁻¹', inDomain(a => D.cmp(a, D.ONE) >= 0, D.acosh)],
      tan: ['tanh⁻¹', inDomain(a => D.cmp(D.mag(a), D.ONE) < 0, D.atanh)] },
  };
  const ARITH = {
    add: ['+', D.add], sub: ['−', D.sub], mul: ['×', D.mul],
    div: ['÷', (a, b) => (isZero(b) ? fail(0) : D.div(a, b))],
  };
  const wait = (op, note) => () => { s.pending = { op, arith: null, dot: false }; return note; };
  const angle = (m, name) => () => { s.angle = m; return `Angles are now in ${name}.`; };
  const swap = () => { [s.x, s.y] = [s.y, s.x]; s.lift = true; return 'X and Y traded places.'; };

  const OPS = {
    add: binary(...ARITH.add), sub: binary(...ARITH.sub), mul: binary(...ARITH.mul), div: binary(...ARITH.div),
    pow: binary('to the power', (y, x) => {
      if (isZero(y) && x.n <= 0n) fail(0);
      if (y.n < 0n && !D.isInt(x)) fail(0);
      return D.pow(y, x);
    }),
    perm: binary('P', choose('P')), comb: binary('C', choose('C')),
    sqrt: unary(wrap('√'), inDomain(a => a.n >= 0n, D.sqrt)),
    sq: unary(wrap('', '²'), a => D.mul(a, a)),
    exp: unary(wrap('e to the '), D.exp),
    ln: unary(wrap('ln '), inDomain(a => a.n > 0n, D.ln)),
    pow10: unary(wrap('10 to the '), D.pow10),
    log: unary(wrap('log '), inDomain(a => a.n > 0n, D.log10)),
    inv: unary(wrap('1 ÷ '), inDomain(a => !isZero(a), a => D.div(D.ONE, a))),
    abs: unary(wrap('absolute value of '), D.mag),
    int: unary(wrap('integer part of '), D.intPart),
    frac: unary(wrap('fractional part of '), D.fracPart),
    rnd: unary(wrap('as displayed, '), a => format(a).value),
    fact: unary(wrap('', '!'), inDomain(a => !(a.n < 0n && D.isInt(a)), D.fact)),
    sin: unary(wrap('sin '), trig(0)), cos: unary(wrap('cos '), trig(1)), tan: unary(wrap('tan '), tan),
    asin: unary(wrap('sin⁻¹ '), inDomain(upTo1, a => D.fromRad(D.asinR(a), s.angle))),
    acos: unary(wrap('cos⁻¹ '), inDomain(upTo1, a => D.fromRad(D.acosR(a), s.angle))),
    atan: unary(wrap('tan⁻¹ '), a => D.fromRad(D.atanR(a), s.angle)),
    torad: unary(wrap('', '° in radians'), a => D.toRad(a, 'DEG')),
    todeg: unary(wrap('', ' rad in degrees'), a => D.fromRad(a, 'DEG')),
    tohms: unary(wrap('', ' h as H.MMSS'), toHMS),
    toh: unary(wrap('', ' (H.MMSS) in hours'), fromHMS),
    pct() {
      const { x, y } = s, r = put(D.div(D.mul(y, x), mk(100)));
      s.last = x; s.x = r; s.lift = true;
      return `${full(x)}% of ${full(y)} = ${full(r)}. Y keeps the base, so + or − can follow.`;
    },
    dpct() {
      const { x, y } = s;
      if (isZero(y)) fail(0);
      const r = put(D.div(D.mul(D.sub(x, y), mk(100)), y));
      s.last = x; s.x = r; s.lift = true;
      return `From ${full(y)} to ${full(x)} is a change of ${full(r)}%. Y keeps the base.`;
    },
    enter() { raise(); s.lift = false; return `ENTER copied ${full(s.x)} into Y. Lift is off: the next number replaces X.`; },
    xy: swap,
    rdn() { [s.x, s.y, s.z, s.t] = [s.y, s.z, s.t, s.x]; s.lift = true; return 'The stack rolled down; the old X went round to T.'; },
    rup() { [s.x, s.y, s.z, s.t] = [s.t, s.x, s.y, s.z]; s.lift = true; return 'The stack rolled up; the old T came round to X.'; },
    lastx() { recall(s.last); return `LSTx brought back ${full(s.last)}, the X from before the last function.`; },
    pi() { recall(put(D.PI)); return 'π to ten digits.'; },
    clx, chs, mean, sdev, lr: regression, yhat: estimate, topolar: polar, torect: rect,
    sum: accumulate(1), summinus: accumulate(-1),
    ran() {
      s.seed = (1574352261n * s.seed + 1017980433n) % 10000000000n;
      recall(D.trim(mk(s.seed, -10)));
      return 'A pseudo-random number, computed as whole-number arithmetic on the last one.';
    },
    deg: angle('DEG', 'degrees'), rad: angle('RAD', 'radians'), grd: angle('GRD', 'grads'),
    fix: wait('FIX', 'FIX: press a digit for the number of decimal places.'),
    sci: wait('SCI', 'SCI: press a digit for the number of decimal places.'),
    eng: wait('ENG', 'ENG: press a digit; exponents will be multiples of 3.'),
    sto: wait('STO', 'STO: press a register 0–9 (or . and a digit). + − × ÷ first does arithmetic in the register.'),
    rcl: wait('RCL', 'RCL: press a register 0–9 (or . and a digit). + − × ÷ first does arithmetic on X.'),
    xreg: wait('x≷', 'x≷: press the register to exchange with X.'),
    hyp: wait('hyp', 'HYP: press SIN, COS or TAN.'),
    ahyp: wait('ahyp', 'HYP⁻¹: press SIN, COS or TAN.'),
    clrsum() {
      for (let i = N; i <= SXY; i++) R[i] = ZERO;
      s.x = s.y = s.z = s.t = ZERO; s.lift = true;
      return 'CLEAR Σ: the statistics registers R2–R7 and the stack are zero.';
    },
    clrreg() { R.fill(ZERO); return 'CLEAR REG: every storage register is zero. The stack is untouched.'; },
    prefix() { s.peek = digitsOf(s.x, 10); return 'CLEAR PREFIX: any waiting shift is cancelled, and all ten digits of X show for a moment.'; },
  };

  /* ---------- prefixes waiting for a digit ---------- */
  const STAT = { [N]: 'n', [SX]: 'Σx', [SXX]: 'Σx²', [SY]: 'Σy', [SYY]: 'Σy²', [SXY]: 'Σxy' };
  const LETTER = { sqrt: 'A', exp: 'B', pow10: 'C', pow: 'D', inv: 'E' };
  const register = d => {
    const { op, arith, dot } = s.pending, i = Number(d) + (dot ? 10 : 0), name = `R${dot ? '.' : ''}${d}`;
    const stat = STAT[i] ? ` (${name} doubles as ${STAT[i]} for statistics.)` : '';
    if (op === 'STO') {
      R[i] = put(arith ? ARITH[arith][1](R[i], s.x) : s.x);
      s.lift = true;
      return `${name} now holds ${full(R[i])}.${stat}`;
    }
    if (op === 'x≷') { [R[i], s.x] = [s.x, R[i]]; s.lift = true; return `X and ${name} traded places.${stat}`; }
    if (arith) {
      const x = s.x, r = put(ARITH[arith][1](x, R[i]));
      s.last = x; s.x = r; s.lift = true;
      return `X ${ARITH[arith][0]} ${name} = ${full(r)}. The stack did not move.`;
    }
    recall(R[i]);
    return `Recalled ${full(R[i])} from ${name}.${stat}`;
  };
  /* returns undefined when the key does not belong to the prefix: then the key acts normally */
  const finishPrefix = id => {
    const p = s.pending, isDigit = /^\d$/.test(id);
    if (p.op === 'hyp' || p.op === 'ahyp') {
      const h = HYP[p.op][id];
      return h && (() => unary(wrap(h[0] + ' '), h[1])());
    }
    /* STO f … and RCL f … only lead to RAN # and the matrix and index names */
    if (s.shift === 'f' && (isDigit || id === 'dot' || ARITH[id])) return undefined;
    if (id === 'tan') return `!${p.op} I`;
    if (p.op === 'FIX' || p.op === 'SCI' || p.op === 'ENG') {
      return isDigit ? () => { s.mode = p.op; s.places = Number(id); return `Display set to ${p.op} ${id}. The number itself keeps all its digits.`; } : undefined;
    }
    if (isDigit) return () => register(id);
    if (id === 'cos') return `!${p.op} (i)`;
    if (id === 'dot' && !p.dot) return 'dot';
    if (p.op === 'x≷' || p.arith || p.dot) return undefined;
    if (ARITH[id]) return 'arith';
    if (id === 'chs') return `!${p.op} MATRIX`;
    if (LETTER[id]) return `!${p.op} ${LETTER[id]}`;
    if (p.op === 'STO' && id === 'eex') return '!STO RESULT';
    if (p.op === 'RCL') {
      if (id === 'sin') return '!RCL DIM';
      if (id === 'eex') return '!RCL RESULT';
      if (id === 'sum') return () => { pair(R[SX], R[SY]); return `Σx = ${full(R[SX])} is in X and Σy = ${full(R[SY])} in Y.`; };
    }
    if (id === 'enter' && s.shift === 'f') {
      return () => {
        if (p.op === 'STO') { s.seed = D.toBig({ n: D.mag(D.fracPart(s.x)).n, e: D.fracPart(s.x).e + 10 }); return 'New random-number seed stored.'; }
        recall(D.trim(mk(s.seed, -10))); return 'Recalled the current random-number seed.';
      };
    }
    return undefined;
  };

  /* ---------- the one entry point ---------- */
  const UNFINISHED = new Set(['fix', 'sci', 'eng', 'sto', 'rcl', 'xreg', 'hyp', 'ahyp']);
  const announce = name => {
    s.shift = null; s.pending = null;
    s.caption = `Not in this clone: ${name}`;
    s.note = `${name} is a real HP-15C function this clone does not perform. Nothing changed.`;
  };
  const run = fn => {
    try { s.note = fn() || ''; }
    catch (err) {
      if (!(err instanceof CalcError)) throw err;
      s.error = err.code; s.over = false;
      s.note = `Error ${err.code}: ${err.code === 2 ? 'not enough statistics for that' : 'that is not defined for these numbers'}. The stack is untouched; press any key to clear the message.`;
    }
  };

  const press = id => {
    const key = KEYS[id];
    if (!key) throw new Error('no such key ' + id);
    s.caption = ''; s.peek = null;

    if (id === 'on') {
      endEntry();
      s.on = !s.on; s.shift = s.pending = s.error = null; s.over = false;
      if (!s.on) s.caption = 'Off. Press ON to continue';
      s.note = s.on ? 'On again. Continuous Memory kept everything.' : 'Off. The machine keeps its memory.';
      return;
    }
    if (!s.on) { s.caption = 'Off. Press ON to continue'; return; }
    if (s.error !== null) { s.error = null; s.note = 'Message cleared (that key did nothing else, as on the original).'; return; }
    s.over = false;

    if (id === 'f' || id === 'g') {
      const keep = id === 'f' && s.pending && (s.pending.op === 'STO' || s.pending.op === 'RCL') && !s.pending.arith && !s.pending.dot;
      if (!keep) s.pending = null;
      s.shift = id;
      s.note = id === 'f' ? 'f: the next key does its gold function.' : 'g: the next key does its blue function.';
      return;
    }

    if (s.pending) {
      const next = finishPrefix(id);
      if (typeof next === 'string' && next[0] === '!') return announce(next.slice(1));
      if (next === 'dot') { s.pending.dot = true; s.shift = null; s.note = 'Now a digit for R.0–R.9.'; return; }
      if (next === 'arith') { s.pending.arith = id; s.shift = null; s.note = 'Now the register.'; return; }
      if (next) { run(next); s.pending = null; s.shift = null; return; }
      s.pending = null;
    }

    const op = s.shift === 'f' ? key.fop : s.shift === 'g' ? key.gop : id;
    if (op[0] === '!') return announce(op.slice(1));
    if (!s.shift && ['sst', 'gto', 'rs', 'gsb'].includes(id)) return announce(key.primary);
    s.shift = null;

    if (/^\d$/.test(op)) { s.note = digit(op); return; }
    if (op === 'dot') { s.note = point(); return; }
    if (op === 'eex') { s.note = eex(); return; }
    if (op === 'chs') { s.note = chs(); return; }
    if (op === 'bsp') { s.note = backspace(); return; }
    endEntry();
    if (UNFINISHED.has(op)) { s.note = OPS[op](); return; }
    run(OPS[op]);
  };

  return { press, view, state: s, format, full, endPeek() { s.peek = null; } };
};
if (typeof module !== 'undefined') module.exports = createCalculator;
