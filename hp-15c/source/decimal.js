/* decimal.js — the clone's arithmetic. True decimal, BigInt only.
 *
 * A number is { n, e }: the BigInt n times ten to the integer e. Nothing in a value path is ever
 * a JavaScript float; Numbers are used only for exponents, digit counts and loop counters.
 * Functions work with 60+ guard digits; norm() then rounds half-up to the machine's 10 digits.
 */
const Dec = (() => {
  'use strict';
  const DIGITS = 10;          // what the machine keeps
  const P = 60;               // significant digits of an unrounded quotient or root
  const W = 70;               // fractional digits of the fixed-point series work
  const W2 = 190;             // enough of pi to reduce 9.999999999e99 radians honestly

  const abs = n => (n < 0n ? -n : n);
  const len = n => abs(n).toString().length;
  const pow10cache = [];
  const p10 = k => pow10cache[k] ?? (pow10cache[k] = 10n ** BigInt(k));
  const mk = (n, e = 0) => ({ n: BigInt(n), e });
  const ZERO = mk(0), ONE = mk(1);

  const parse = s => {
    const m = /^([+-]?)(\d*)\.?(\d*)(?:e([+-]?\d+))?$/i.exec(s);
    if (!m || !(m[2] + m[3])) throw new Error('bad number ' + s);
    const n = BigInt(m[2] + m[3]);
    return { n: m[1] === '-' ? -n : n, e: Number(m[4] || 0) - m[3].length };
  };

  const isZero = a => a.n === 0n;
  const sign = a => (a.n > 0n ? 1 : a.n < 0n ? -1 : 0);
  const neg = a => ({ n: -a.n, e: a.e });
  const mag = a => ({ n: abs(a.n), e: a.e });
  /* exponent of the leading digit: 123 -> 2, 0.05 -> -2 */
  const lead = a => len(a.n) - 1 + a.e;

  const trim = a => {
    if (a.n === 0n) return ZERO;
    let { n, e } = a;
    while (n % 10n === 0n) { n /= 10n; e++; }
    return { n, e };
  };
  /* divide a BigInt by 10^k, rounding half away from zero ("half-up" on the magnitude) */
  const shiftHalfUp = (n, k) => {
    const q = (abs(n) + 5n * p10(k - 1)) / p10(k);
    return n < 0n ? -q : q;
  };
  const roundSig = (a, sig = DIGITS) => {
    const drop = len(a.n) - sig;
    return trim(drop > 0 ? { n: shiftHalfUp(a.n, drop), e: a.e + drop } : a);
  };
  /* round to d decimal places */
  const roundPlaces = (a, d) => {
    const drop = -a.e - d;
    if (drop <= 0) return trim(a);
    if (drop > len(a.n) + 1) return ZERO;
    return trim({ n: shiftHalfUp(a.n, drop), e: -d });
  };

  const MAX = { n: 9999999999n, e: 90 };      // 9.999999999 x 10^99
  /* Fit a result into the machine: 10 digits, exponent -99..99. */
  const norm = a => {
    const r = roundSig(a);
    if (isZero(r)) return { v: ZERO, over: false };
    const l = lead(r);
    if (l > 99) return { v: r.n < 0n ? neg(MAX) : MAX, over: true };
    if (l < -99) return { v: ZERO, over: false };
    return { v: r, over: false };
  };

  const add = (a, b) => {
    if (a.n === 0n) return b;
    if (b.n === 0n) return a;
    const e = a.e < b.e ? a.e : b.e;
    return { n: a.n * p10(a.e - e) + b.n * p10(b.e - e), e };
  };
  const sub = (a, b) => add(a, neg(b));
  const mul = (a, b) => ({ n: a.n * b.n, e: a.e + b.e });
  const cut = (a, sig = P) => {               // truncate guard digits so products stay small
    const drop = len(a.n) - sig;
    return drop > 0 ? { n: a.n / p10(drop), e: a.e + drop } : a;
  };
  const div = (a, b) => {
    if (a.n === 0n) return ZERO;
    const up = P + len(b.n) - len(a.n) + 1;
    return up > 0 ? { n: (a.n * p10(up)) / b.n, e: a.e - b.e - up }
                  : { n: a.n / b.n, e: a.e - b.e };
  };
  const cmp = (a, b) => sign(sub(a, b));

  const isqrt = n => {
    if (n < 2n) return n;
    let x = p10((len(n) + 1) >> 1), y = (x + n / x) >> 1n;
    while (y < x) { x = y; y = (x + n / x) >> 1n; }
    return x;
  };
  const sqrt = a => {
    if (a.n === 0n) return ZERO;
    let up = 2 * P - len(a.n);
    if (up < 0) up = 0;
    if ((a.e - up) % 2 !== 0) up++;
    return { n: isqrt(a.n * p10(up)), e: (a.e - up) / 2 };
  };

  const isInt = a => trim(a).e >= 0;
  const intPart = a => (a.e >= 0 ? a : trim({ n: a.n / p10(-a.e), e: 0 }));
  const fracPart = a => trim(sub(a, intPart(a)));
  const toBig = a => (a.e >= 0 ? a.n * p10(a.e) : a.n / p10(-a.e));

  /* ---- fixed point (value * 10^W) for the series ---- */
  const S = p10(W);
  const fix = (a, w = W) => (a.e + w >= 0 ? a.n * p10(a.e + w) : a.n / p10(-a.e - w));
  const unfix = f => ({ n: f, e: -W });
  const fmul = (a, b) => (a * b) / S;
  const fdiv = (a, b) => (a * S) / b;
  const fsqrt = a => isqrt(a * S);

  const arccotInt = (k, unit) => {            // atan(1/k) for integer k
    let term = unit / k, sum = term, i = 1n, s = -1n;
    const k2 = k * k;
    while (term) { term /= k2; i += 2n; sum += (s * term) / i; s = -s; }
    return sum;
  };
  const unit2 = p10(W2 + 10);
  const PI2 = (4n * (4n * arccotInt(5n, unit2) - arccotInt(239n, unit2))) / p10(10); // Machin
  const PIf = PI2 / p10(W2 - W);
  const PI = { n: PIf, e: -W };

  const atanhF = t => {
    const t2 = fmul(t, t);
    let term = t, sum = t, i = 1n;
    while (term) { term = fmul(term, t2); i += 2n; sum += term / i; }
    return sum;
  };
  const lnF = m => {                          // m in roughly [1, 10)
    let k = 1n;
    for (let i = 0; i < 4; i++) { m = fsqrt(m); k *= 2n; }
    return 2n * k * atanhF(fdiv(m - S, m + S));
  };
  const LN10 = lnF(10n * S);
  const expF = r => {
    r /= 256n;
    let term = S, sum = S, i = 1n;
    while (term) { term = fmul(term, r) / i; sum += term; i++; }
    for (let j = 0; j < 8; j++) sum = fmul(sum, sum);
    return sum;
  };
  const ln = a => {                           // a > 0
    const k = lead(a);
    return unfix(lnF(fix({ n: a.n, e: a.e - k })) + BigInt(k) * LN10);
  };
  const HUGE = { n: 1n, e: 1000 };
  const exp = a => {
    if (a.n === 0n) return ONE;
    if (lead(a) > 3) return a.n > 0n ? HUGE : { n: 1n, e: -1000 };
    const x = fix(a);
    let k = x / LN10;
    if (x < 0n) k -= 1n;
    return { n: expF(x - k * LN10), e: Number(k) - W };
  };
  const log10 = a => {
    const t = trim(a);
    return t.n === 1n ? mk(t.e) : div(ln(a), unfix(LN10));
  };
  const ipow = (a, k) => {                    // exact a^k, small k >= 0
    let r = ONE, b = a;
    for (; k; k >>= 1) { if (k & 1) r = mul(r, b); b = mul(b, b); }
    return r;
  };
  /* y^x for the cases the machine allows (caller checks the domain) */
  const pow = (y, x) => {
    if (y.n === 0n) return ZERO;
    if (x.n === 0n) return ONE;
    if (isInt(x)) {
      const k = lead(x) <= 3 ? Number(toBig(x)) : NaN;
      if (Math.abs(k) <= 400) return k >= 0 ? ipow(y, k) : div(ONE, ipow(y, -k));
      const r = exp(mul(cut(ln(mag(y))), x));
      return y.n < 0n && toBig(x) % 2n !== 0n ? neg(r) : r;
    }
    return exp(mul(cut(ln(y)), x));
  };
  const pow10 = x => (isInt(x) && lead(x) <= 3 ? mk(1, Number(toBig(x))) : exp(mul(x, unfix(LN10))));

  /* ---- trigonometry ---- mode: 'DEG' | 'RAD' | 'GRD' ---- */
  const quarter = { DEG: 90n, GRD: 100n };
  const tiny = a => a.n !== 0n && lead(a) < -20;
  const toRad = (a, m) => (m === 'RAD' ? a : div(mul(a, PI), mk(2n * quarter[m])));
  const fromRad = (a, m) => (m === 'RAD' ? a : div(mul(a, mk(2n * quarter[m])), PI));

  const sinF = r => {
    const r2 = fmul(r, r);
    let term = r, sum = r, i = 1n;
    while (term) { term = -fmul(term, r2) / ((i + 1n) * (i + 2n)); sum += term; i += 2n; }
    return sum;
  };
  const cosF = r => {
    const r2 = fmul(r, r);
    let term = S, sum = S, i = 0n;
    while (term) { term = -fmul(term, r2) / ((i + 1n) * (i + 2n)); sum += term; i += 2n; }
    return sum;
  };
  /* returns [sin, cos]; degrees and grads are reduced exactly, so sin 180 is a true zero */
  const sincos = (a, m) => {
    if (tiny(a)) return [toRad(a, m), ONE];
    const x = mag(a);
    let q, r;
    if (m === 'RAD') {
      const X = fix(x, W2), h = PI2 / 2n;
      q = X / h; r = (X - q * h) / p10(W2 - W);
    } else {
      const u = x.e < 0 ? p10(-x.e) : 1n;
      const N = x.e < 0 ? x.n : x.n * p10(x.e);
      const Q = quarter[m] * u;
      q = N / Q;
      r = ((N % Q) * PIf) / (2n * Q);
    }
    let s = r === 0n ? 0n : sinF(r), c = r === 0n ? S : cosF(r);
    switch (q % 4n) {
      case 1n: [s, c] = [c, -s]; break;
      case 2n: [s, c] = [-s, -c]; break;
      case 3n: [s, c] = [-c, s]; break;
    }
    if (a.n < 0n) s = -s;
    return [unfix(s), unfix(c)];
  };
  const atanF = t => {                        // t >= 0
    if (t > S) return PIf / 2n - atanF(fdiv(S, t));
    let k = 1n;
    for (let i = 0; i < 4; i++) { t = fdiv(t, S + fsqrt(S + fmul(t, t))); k *= 2n; }
    const t2 = fmul(t, t);
    let term = t, sum = t, i = 1n;
    while (term) { term = -fmul(term, t2); i += 2n; sum += term / i; }
    return k * sum;
  };
  const oddly = f => a => (a.n < 0n ? neg(f(neg(a))) : f(a));
  const atanR = oddly(a => (tiny(a) ? a : unfix(atanF(fix(a)))));
  const asinR = oddly(a => {
    if (tiny(a)) return a;
    const x = fix(a), c = S - fmul(x, x);
    return unfix(c === 0n ? PIf / 2n : atanF(fdiv(x, fsqrt(c))));
  });
  const acosR = a => (cmp(a, ONE) === 0 ? ZERO : sub(unfix(PIf / 2n), asinR(a)));
  /* angle of the point (x, y), -half turn .. +half turn */
  const atan2R = (y, x) => {
    if (y.n === 0n) return x.n < 0n ? PI : ZERO;
    if (x.n === 0n) return unfix(y.n < 0n ? -PIf / 2n : PIf / 2n);
    const t = atanR(cut(div(y, x)));
    if (x.n > 0n) return t;
    return y.n < 0n ? sub(t, PI) : add(t, PI);
  };

  /* ---- hyperbolics ---- */
  const HALF = mk(5, -1);
  const sinh = oddly(a => {
    if (a.n === 0n || tiny(a)) return a;
    const E = exp(a);
    return mul(sub(E, div(ONE, E)), HALF);
  });
  const cosh = a => { const E = exp(mag(a)); return mul(add(E, div(ONE, E)), HALF); };
  const tanh = oddly(a => {
    if (a.n === 0n || tiny(a)) return a;
    if (lead(a) >= 3) return ONE;
    const E = exp(a), F = div(ONE, E);
    return div(sub(E, F), add(E, F));
  });
  const asinh = oddly(a => (a.n === 0n || tiny(a) ? a : ln(add(a, sqrt(add(mul(a, a), ONE))))));
  const acosh = a => ln(add(a, sqrt(sub(mul(a, a), ONE))));
  const atanh = oddly(a => (a.n === 0n || tiny(a) ? a : mul(ln(div(add(ONE, a), sub(ONE, a))), HALF)));

  /* ---- x! = Gamma(x + 1): exact for whole numbers, Stirling with guard digits otherwise ---- */
  let bern;
  const bernoulli = count => {                // B2, B4 ... as [num, den]
    if (bern) return bern;
    const B = [[1n, 1n]], g = (a, b) => (b ? g(b, a % b) : abs(a));
    for (let m = 1; m <= 2 * count; m++) {
      let num = 0n, den = 1n, c = 1n;
      for (let k = 0; k < m; k++) {
        const [bn, bd] = B[k];
        num = num * bd + c * bn * den; den *= bd;
        const d = g(num, den); num /= d; den /= d;
        c = (c * BigInt(m + 1 - k)) / BigInt(k + 1);
      }
      den *= -BigInt(m + 1);
      const d = g(num, den);
      B.push(den < 0n ? [-num / d, -den / d] : [num / d, den / d]);
    }
    return (bern = B.filter((_, i) => i && i % 2 === 0));
  };
  const fact = x => {                         // caller rejects negative whole numbers
    if (cmp(x, mk(80)) > 0) return HUGE;
    if (isInt(x)) {
      let r = 1n;
      for (let i = 2n, N = toBig(x); i <= N; i++) r *= i;
      return mk(r);
    }
    if (cmp(x, mk(-300)) < 0) return ZERO;
    let z = add(x, ONE), prod = ONE;
    while (cmp(z, mk(45)) < 0) { prod = cut(mul(prod, z)); z = add(z, ONE); }
    let L = add(sub(mul(sub(z, HALF), ln(z)), z), mul(ln(mul(mk(2), PI)), HALF));
    let zp = z;
    const z2 = mul(z, z);
    bernoulli(24).forEach(([bn, bd], i) => {
      const k = BigInt(2 * (i + 1));
      L = cut(add(L, div(mk(bn), mul(mk(bd * k * (k - 1n)), zp))), W);
      zp = cut(mul(zp, z2));
    });
    return div(exp(L), prod);
  };

  return { ZERO, ONE, PI, HUGE, DIGITS, mk, parse, isZero, sign, neg, mag, lead, trim, roundSig,
    roundPlaces, norm, add, sub, mul, div, cmp, cut, sqrt, isInt, intPart, fracPart, toBig, ln, exp,
    log10, pow, pow10, sincos, toRad, fromRad, asinR, acosR, atanR, atan2R, sinh, cosh, tanh, asinh,
    acosh, atanh, fact, len, p10 };
})();
if (typeof module !== 'undefined') module.exports = Dec;
