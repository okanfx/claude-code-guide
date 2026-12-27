/* The stack machine. No DOM, no lesson text: this file is the RPL semantics and
   nothing else, so it can be run and tested on its own (tests/engine.test.js).

   Objects:  {t:'num',v}  {t:'prog',body:[nodes]}  {t:'name',n}
   Stack:    array, LAST element is level 1. Each entry is {id, from:[ids], o};
             the ids only exist so the display can draw where an object came from. */
(function (root) {
  const TOO_FEW = 'Too Few Arguments', BAD_TYPE = 'Bad Argument Type';
  const MAX_STEPS = 500;

  class RplError extends Error {
    constructor(op, msg) { super(msg); this.op = op; }
  }

  // The 48 works to 12 significant digits; round every result the same way.
  const round12 = v => Number(v.toPrecision(12));
  const num = (v, op = null) => {
    if (!Number.isFinite(v)) throw new RplError(op, 'Overflow');
    return { t: 'num', v: round12(v) || 0 };
  };

  // Standard display: 7   -6   .25   .333333333333   1.E12
  function formatNumber(v) {
    if (v === 0) return '0';
    const sign = v < 0 ? '-' : '';
    const [m, e] = Math.abs(v).toExponential(11).split('e');
    const d = m.replace('.', '').replace(/0+$/, ''), x = Number(e);
    if (x >= 12 || (x < 0 && d.length - x - 1 > 12)) return `${sign}${d[0]}.${d.slice(1)}E${x}`;
    if (x < 0) return `${sign}.${'0'.repeat(-x - 1)}${d}`;
    const whole = d.slice(0, x + 1).padEnd(x + 1, '0'), rest = d.slice(x + 1);
    return sign + whole + (rest ? '.' + rest : '');
  }

  function format(o) {
    if (o.t === 'num') return formatNumber(o.v);
    if (o.t === 'name') return o.n;
    if (o.t === 'cmd') return o.n;
    if (o.t === 'local') return `→ ${o.names.join(' ')} ${format(o.body)}`;
    return ['«', ...o.body.map(format), '»'].join(' ');
  }

  const VERBS = ['DUP', 'SWAP', 'DROP', 'EVAL', '+', '-', '×', '÷'];
  const NUMBER = /^-?(\d+\.?\d*|\.\d+)(E-?\d+)?$/;

  function parse(text) {
    const toks = text.split(/\s+/).filter(Boolean);
    let i = 0;
    const bad = () => { throw new RplError(null, 'Invalid Syntax'); };
    function program() {                       // the opening « is already read
      const body = [];
      for (;;) {
        if (i >= toks.length) bad();
        if (toks[i] === '»') { i++; return { t: 'prog', body }; }
        body.push(node());
      }
    }
    function node() {
      const k = toks[i++];
      if (k === '«') return program();
      if (k === '→') {
        const names = [];
        while (/^[a-z]$/.test(toks[i] || '')) names.push(toks[i++]);
        if (!names.length || toks[i++] !== '«') bad();
        return { t: 'local', names, body: program() };
      }
      if (VERBS.includes(k)) return { t: 'cmd', n: k };
      if (NUMBER.test(k)) return num(Number(k));
      if (/^[a-z]$/.test(k)) return { t: 'name', n: k };
      return bad();
    }
    const out = [];
    while (i < toks.length) out.push(node());
    return out;
  }

  const create = () => ({ stack: [], next: 1 });
  const entry = (vm, o, from = []) => ({ id: vm.next++, from, o });

  const ARITH = {
    '+': (x, y) => x + y,
    '-': (x, y) => x - y,                      // level 2 minus level 1
    '×': (x, y) => x * y,
    '÷': (x, y) => { if (y === 0) throw new RplError('÷', 'Infinite Result'); return x / y; },
  };

  // Every verb counts and checks its arguments BEFORE touching the stack, so a
  // refusal leaves the stack exactly as it was.
  function need(vm, n, op) { if (vm.stack.length < n) throw new RplError(op, TOO_FEW); }

  /* Runs nodes one at a time, yielding after each so a caller can watch.
     Drain it to just run: for (const _ of run(vm, nodes)); */
  function* run(vm, nodes, locals = {}, budget = { n: MAX_STEPS }) {
    for (const nd of nodes) {
      if (budget.n-- <= 0) throw new RplError(null, 'Stopped: 500 steps');
      const s = vm.stack, L = s.length;
      let op = null;
      if (nd.t === 'num' || nd.t === 'prog') {
        vm.stack = [...s, entry(vm, nd)]; op = format(nd);
      } else if (nd.t === 'name') {
        vm.stack = [...s, entry(vm, nd.n in locals ? locals[nd.n] : nd)]; op = nd.n;
      } else if (nd.t === 'local') {
        const k = nd.names.length;
        need(vm, k, '→');
        const inner = { ...locals };
        nd.names.forEach((n, j) => { inner[n] = s[L - k + j].o; });
        vm.stack = s.slice(0, L - k);
        yield { op: `→ ${nd.names.join(' ')}`, stack: vm.stack, locals: inner };
        yield* run(vm, nd.body.body, inner, budget);
        continue;
      } else {
        op = nd.n;
        if (op === 'DUP') { need(vm, 1, op); vm.stack = [...s, entry(vm, s[L - 1].o, [s[L - 1].id])]; }
        else if (op === 'DROP') { need(vm, 1, op); vm.stack = s.slice(0, -1); }
        else if (op === 'SWAP') { need(vm, 2, op); vm.stack = [...s.slice(0, -2), s[L - 1], s[L - 2]]; }
        else if (op === 'EVAL') {
          need(vm, 1, op);
          const o = s[L - 1].o;
          if (o.t === 'prog') {
            vm.stack = s.slice(0, -1);
            yield { op, stack: vm.stack, locals };
            yield* run(vm, o.body, locals, budget);
            continue;
          }                                    // anything else evaluates to itself here
        }
        else if (op === 'NEG') {
          need(vm, 1, op);
          if (s[L - 1].o.t !== 'num') throw new RplError(op, BAD_TYPE);
          vm.stack = [...s.slice(0, -1), entry(vm, num(-s[L - 1].o.v), [s[L - 1].id])];
        }
        else {
          need(vm, 2, op);
          const x = s[L - 2], y = s[L - 1];
          if (x.o.t === 'name' || y.o.t === 'name') throw new RplError(op, 'Names stay names');
          if (x.o.t !== 'num' || y.o.t !== 'num') throw new RplError(op, BAD_TYPE);
          const r = ARITH[op](x.o.v, y.o.v);
          vm.stack = [...s.slice(0, -2), entry(vm, num(r, op), [x.id, y.id])];
        }
      }
      yield { op, stack: vm.stack, locals };
    }
  }

  /* Run source text on a fresh stack; returns the formatted stack, level 1 last,
     plus every step taken. */
  function trial(inputs, source) {
    const vm = create(), steps = [];
    for (const v of inputs) vm.stack = [...vm.stack, entry(vm, num(v))];
    steps.push({ op: '', stack: vm.stack, locals: {} });
    for (const st of run(vm, parse(source))) steps.push(st);
    return { stack: vm.stack.map(e => format(e.o)), steps };
  }

  const PROGRAMS = {
    square: '« DUP × »',
    product: '« → a b « a b + a b - × » »',    // (a+b)(a−b)
    byHand: 'DUP × SWAP DUP × SWAP -',         // a² − b², the way the hand does it
  };

  const api = { RplError, create, entry, num, parse, format, formatNumber, run, trial, PROGRAMS };
  if (typeof module !== 'undefined') module.exports = api; else root.RPL = api;
})(typeof self !== 'undefined' ? self : this);
