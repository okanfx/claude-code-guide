{
const R = self.RPL, $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wait = ms => new Promise(r => setTimeout(r, ms));
const pretty = s => String(s).replace(/(^|\s)-(?=[\d.]|\s)/g, '$1−');          // − in prose, - on the glass
const fmt = v => pretty(R.formatNumber(v));

/* ---------- editing the command line: pure, so hints can replay it ---------- */
const DIGIT = { dot: '.', ...Object.fromEntries([...'0123456789'].map(d => ['d' + d, d])) };
const VERB = { dup: 'DUP', swap: 'SWAP', drop: 'DROP', eval: 'EVAL', add: '+', sub: '-', mul: '×', div: '÷' };
const count = (s, c) => s.split(c).length - 1;
const writing = l => { const b = l.cmd.slice(0, l.cur); return count(b, '«') > count(b, '»'); };
function edit(l, act) {
  const b = l.cmd.slice(0, l.cur), a = l.cmd.slice(l.cur);
  const put = (left, right = a) => ({ cmd: left + right, cur: left.length });
  const word = t => put(b + (b && !b.endsWith(' ') ? ' ' : '') + t + ' ');
  if (act in DIGIT) return act === 'dot' && /\.\d*$/.test(b) ? l : put(b + DIGIT[act]);
  if (act === 'spc') return !b || b.endsWith(' ') ? l : put(b + ' ');
  if (act === 'eex') return /[\d.]$/.test(b) && !/E-?\d*$/.test(b) ? put(b + 'E') : b ? l : put('1E');
  if (act === 'neg') {
    const m = b.match(/^(.*?)(-?)([\d.]*)(E?)(-?)(\d*)$/s);
    if (m[4]) return put(m[1] + m[2] + m[3] + 'E' + (m[5] ? '' : '-') + m[6]);
    return m[3] ? put(m[1] + (m[2] ? '' : '-') + m[3]) : l;
  }
  if (act === 'prog') { const w = word('«'); return { cmd: w.cmd.slice(0, w.cur) + '»' + (a ? ' ' + a : ''), cur: w.cur }; }
  if (act === 'arrow') return word('→');
  if (act === 'a' || act === 'b') return word(act);
  if (act in VERB) return word(VERB[act]);
  if (act === 'del') return a.startsWith('»') ? l : put(b, a.slice(1));
  if (act === 'bksp') {
    if (/« $/.test(b) && a.startsWith('»')) return put(b.slice(0, -2), a.slice(1).trimStart());
    if (/[^\d.E-] $/.test(b) || /(^| )- $/.test(b)) return put(b.replace(/\S+ $/, ''));   // a word goes in one stroke
    return put(b.slice(0, -1));
  }
  return l;
}
const EMPTY = { cmd: '', cur: 0 };

/* ---------- state ---------- */
const vm = R.create();
let hist = [];
const S = { line: EMPTY, shift: '', msg: [], hold: null, busy: false, fast: false, trace: false, sweep: 0,
  drill: 0, phase: 'ask', say: '', verdict: '', guide: false, note: null, keysUsed: 0, free: false };
let save = { drill: 0, called: 0, asked: 0, refused: 0, sound: false, out: false };
try { save = { ...save, ...JSON.parse(localStorage.getItem('no-equals') || '{}') }; } catch {}
const keep = () => { try { localStorage.setItem('no-equals', JSON.stringify(save)); } catch {} };

const vals = (n = 9) => vm.stack.slice(-n).map(e => R.format(e.o));
const is = (...v) => { const s = vals(99); return s.length === v.length && v.every((x, i) => String(x) === s[i]); };
const endsWith = (...v) => { const s = vals(v.length); return s.length === v.length && v.every((x, i) => String(x) === s[i]); };
const mark = op => { hist.push({ op, stack: vm.stack }); if (hist.length > 60) hist.shift(); };
function load(list) {
  vm.stack = []; hist = []; S.line = EMPTY; S.shift = ''; S.msg = []; S.hold = null; S.keysUsed = 0;
  mark('');
  for (const v of list) { vm.stack = [...vm.stack, R.entry(vm, typeof v === 'number' ? R.num(v) : R.parse(v)[0])]; mark(''); }
}

/* ---------- sound ---------- */
let ac;
function tone(f, t = .05, g = .05, type = 'sine') {
  if (!save.sound) return;
  try {
    ac ||= new (self.AudioContext || self.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const o = ac.createOscillator(), v = ac.createGain(), n = ac.currentTime;
    o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, n); v.gain.exponentialRampToValueAtTime(.0001, n + t);
    o.connect(v).connect(ac.destination); o.start(n); o.stop(n + t);
  } catch {}
}
const SCALE = [196, 220, 261.6, 293.7, 329.6, 392, 440];                        // each depth has its own pitch
const chime = () => tone(SCALE[Math.min(vm.stack.length, 6)], .5, .07);
const beep = () => tone(1400, .09, .03, 'square');

/* ---------- the glass: 131 × 64 ---------- */
const lcd = new self.LCD($('lcd'), 131, 64);
const MENU = ['DUP', 'SWAP', 'DROP', 'EVAL', 'a', 'b'];
let blink = true;
const wrap = (s, n) => {
  const out = [''];
  for (const w of s.split(' ')) { const l = out.at(-1), j = l ? l + ' ' + w : w; if (j.length <= n) out[out.length - 1] = j; else out.push(w); }
  return out;
};
function compose() {
  lcd.clear();
  const wr = writing(S.line);
  lcd.text(0, 0, (S.msg[0] ?? '{ HOME }').slice(0, 22)); lcd.text(0, 8, (S.msg[1] ?? '').slice(0, 22));
  if (!S.msg[0]) { if (wr) lcd.text(113, 0, 'PRG'); if (S.shift) lcd.text(98, 0, S.shift === 'or' ? '«' : '→'); }
  lcd.rect(0, 16, 131, 1);

  let y = 46;                                                                  // four rows, filled from the bottom
  const row = () => { const r = y; y -= 9; return r; };
  if (S.hold?.type === 'key') {
    const r = row(); lcd.rect(0, r - 1, 131, 9);
    lcd.text(1, r, 'YOU SAY:', 0);
    const t = S.hold.buf + (blink ? '▌' : ' '); lcd.text(131 - t.length * 6, r, t, 0);
  } else if (S.line.cmd) {
    const { cmd, cur } = S.line, rows = [];
    let from = 0;                                                              // wrap at 21 characters, breaking on spaces
    while (cmd.length - from > 21) { let c = cmd.lastIndexOf(' ', from + 21); if (c <= from) c = from + 20; rows.push([from, c + 1]); from = c + 1; }
    rows.push([from, cmd.length]);
    for (const [f, t] of rows.reverse()) {
      if (y < 19) break;
      const r = row(); lcd.text(0, r, cmd.slice(f, t));
      if (cur >= f && (cur < t || t === cmd.length) && blink) { const x = (cur - f) * 6; lcd.rect(Math.max(0, x - 1), r - 1, x ? 2 : 1, 9); }
    }
  }
  const at = [0], texts = [];
  for (let L = 1; y >= 19; L++) {
    const e = vm.stack[vm.stack.length - L];
    let lines = [''];
    if (e) {
      const t = R.format(e.o);
      lines = L === 1 ? wrap(t, 18) : [t.length > 18 ? t.slice(0, 17) + '…' : t];
      while ((y - 19) / 9 + 1 < lines.length) lines.pop();
    }
    const mid = y - (lines.length - 1) * 9;
    [...lines].reverse().forEach(t => texts.push([row(), t]));
    at[L] = mid + 3; texts.push([mid, '', L + ':']);
  }
  if (S.trace) drawTrace(at);
  for (const [r, t, label] of texts) {
    if (label) { lcd.text(0, r, label); continue; }
    if (t) { const w = t.length * 6; lcd.rect(131 - w - 2, r - 1, w + 2, 9, 0); lcd.text(131 - w, r, t); }
  }
  MENU.forEach((m, i) => {
    lcd.rect(i * 22, 57, 21, 7);
    if (i < 4 || S.free || DRILLS[S.drill].names) lcd.smallText(i * 22 + Math.ceil((21 - self.LCD.smallWidth(m)) / 2), 58, m, 0);
  });
  if (S.sweep) for (let j = 0; j < 64; j++) for (let i = 0; i < 131; i++) {      // two chevrons opening from the middle
    const d = Math.abs(i - 65) + Math.abs(j - 32) * .7 - S.sweep, p = j * 131 + i;
    if (d < 0 && d > -34) lcd.fb[p] = lcd.fb[p] === 1 ? 0 : 1;
  }
}
// The history runs leftwards out of the stack: now is on the right, the past on the left.
function drawTrace(at) {
  const COL = 12, FLAT = 4, right = 104, n = Math.min(hist.length, 8);
  for (let i = 0; i < n; i++) {
    const h = hist[hist.length - 1 - i], prev = hist[hist.length - 2 - i], x1 = right - i * COL;
    if (x1 < 26) break;
    h.stack.forEach((e, j) => {
      const y = at[h.stack.length - j]; if (!y) return;
      lcd.line(x1 - FLAT, y, i ? x1 : 130, y, 2);
      if (!prev || !prev.stack.some(p => p.id === e.id || e.from.includes(p.id))) lcd.rect(x1 - FLAT - 1, y - 1, 2, 3, 2);
    });
    if (prev && x1 - COL >= 20) for (const [f, t] of self.links(prev.stack, h.stack)) if (at[f] && at[t]) lcd.line(x1 - COL, at[f], x1 - FLAT, at[t], 2);
  }
}
let readT;
function draw() {
  compose(); lcd.show();
  $('stage').classList.toggle('writing', writing(S.line));
  lights();
  clearTimeout(readT);
  readT = setTimeout(() => {
    const s = vals(4), t = [...S.msg, S.line.cmd && `Typing ${S.line.cmd}.`, s.length ? s.map((v, i) => `Level ${s.length - i}: ${v}.`).join(' ') : 'Stack empty.'].filter(Boolean).join(' ');
    $('read').textContent = t; $('lcd').setAttribute('aria-label', 'Calculator screen. ' + t);
  }, 250);
}
async function sweep() {
  if (calm.matches) return;
  S.busy = true;
  for (let r = 6; r < 135; r += 7) { S.sweep = r; compose(); lcd.show(true); await new Promise(requestAnimationFrame); }
  S.sweep = 0; S.busy = false; draw();
}

/* ---------- the keypad ---------- */
const KEYS = [
  ['enter', 'ENTER', 'wide word'], ['neg', '+/−', 'six word'], ['eex', 'EEX', 'six word'], ['del', 'DEL', 'six word'], ['bksp', '⌫', 'six', 'DROP', 'CLR'],
  ['alpha', 'α', 'side'], ['d7', '7'], ['d8', '8'], ['d9', '9'], ['div', '÷', 'op'],
  ['or', '↰', 'side or'], ['d4', '4'], ['d5', '5'], ['d6', '6'], ['mul', '×', 'op'],
  ['bl', '↱', 'side bl'], ['d1', '1'], ['d2', '2'], ['d3', '3'], ['sub', '−', 'op', '« »'],
  ['on', 'ON', 'side word'], ['d0', '0', '', '', '→'], ['dot', '.'], ['spc', 'SPC', 'word'], ['add', '+', 'op'],
];
const NAMES = { neg: 'change sign', eex: 'exponent', del: 'delete', bksp: 'backspace; orange DROP, blue CLEAR', or: 'orange shift', bl: 'blue shift', sub: 'minus; orange shift gives program brackets', d0: '0; blue shift gives arrow', add: 'plus', mul: 'times', div: 'divide', dot: 'point', spc: 'space', alpha: 'alpha' };
$('keys').innerHTML = KEYS.map(([id, face, cls = '', o = '', b = '']) => `<button class="key ${cls}" data-k="${id}" ${NAMES[id] ? `aria-label="${NAMES[id]}"` : ''}><i>${o && `<s>${o}</s>`}${b && `<u>${b}</u>`}</i><b>${face}</b></button>`).join('');
$('soft').innerHTML = MENU.map(m => `<button data-k="${m.toLowerCase()}" aria-label="${m}"></button>`).join('');
const keyEl = Object.fromEntries([...document.querySelectorAll('[data-k]')].map(e => [e.dataset.k, e]));
const SHIFTED = { or: { sub: 'prog', bksp: 'drop' }, bl: { d0: 'arrow', bksp: 'clr' } };

function lights() {
  document.querySelectorAll('.lit').forEach(e => e.classList.remove('lit'));
  for (const k of ['or', 'bl']) keyEl[k].classList.toggle('down', S.shift === k);
  if (S.busy || S.hold || S.phase !== 'ask' || S.free) return;
  const D = DRILLS[S.drill]; if (!(S.guide || D.guided)) return;
  let a = D.next(); if (a === undefined) return;
  if (a === 'reset') return $('reset')?.classList.add('lit');
  if (a.startsWith('card')) return document.querySelector(`[data-card=${a.slice(5)}]`)?.classList.add('lit');
  if (a === 'prog') a = S.shift === 'or' ? 'sub' : 'or';
  else if (a === 'arrow') a = S.shift === 'bl' ? 'd0' : 'bl';
  else if (S.shift) a = S.shift;
  keyEl[a]?.classList.add('lit');
}

const tell = (...m) => { S.msg = m; draw(); };
async function press(k) {
  if (S.busy) { S.fast = true; return; }
  if (S.phase === 'watch') return k === 'enter' ? proceed() : tell(S.msg[0], 'CONTINUE WHEN READY.');
  if (S.phase === 'done') return tell('NEXT DRILL, WHEN', 'YOU ARE READY.');
  tone(2100, .012, .03, 'square');
  S.msg = [];
  if (S.hold) return answer(k);
  if (k === 'or' || k === 'bl') { S.shift = S.shift === k ? '' : k; return draw(); }
  if (k === 'alpha') return tell('LETTERS ARE FOR', 'ANOTHER NIGHT.');
  let act = k;
  if (S.shift) {
    const colour = S.shift === 'or' ? 'ORANGE' : 'BLUE';
    act = SHIFTED[S.shift][k]; S.shift = '';
    if (!act) return tell('NOTHING ' + colour, 'ABOVE THAT KEY.');
  }
  await perform(act);
}

async function perform(act) {
  const D = S.free ? FREE : DRILLS[S.drill], w = writing(S.line);
  if (D.noDigits && (act in DIGIT || act === 'eex')) return tell('NO DIGITS.', 'USE WHAT IS THERE.');
  if ((act === 'a' || act === 'b') && !w) return tell('LETTERS GO INSIDE', 'BRACKETS.');
  if (act === 'arrow' && !w) return tell('→ GOES INSIDE', 'BRACKETS.');
  if (w && act === 'neg' && edit(S.line, act) === S.line) return tell('AFTER A NUMBER ONLY,', 'IN HERE.');
  S.keysUsed++;
  if (act === 'on') { S.line = EMPTY; return after({ act }); }
  if (act === 'clr') { S.line = EMPTY; vm.stack = []; mark('CLR'); return after({ act }); }
  if (act === 'prog') {
    if (S.line.cmd && !w) { const r = await commit(); if (r.err) return after(r); }
    S.line = edit(S.line, act); tone(98, .9, .09); await sweep(); return after({ act });
  }
  const editing = act in DIGIT || ['spc', 'eex', 'arrow', 'a', 'b'].includes(act) || (S.line.cmd && ['bksp', 'del', 'neg'].includes(act)) || (w && act !== 'enter');
  if (editing) { S.line = edit(S.line, act); return after({ act }); }
  if (act === 'del') return draw();

  // From here a key acts. Anything still being typed is entered first, as on the real machine.
  if (act === 'enter') {
    if (!S.line.cmd) return exec([{ t: 'cmd', n: 'DUP' }], act);
    const h = D.hold?.(act); if (h) return hold(act, h);
    return after(await commit());
  }
  if (S.line.cmd) { const r = await commit(); if (r.err) return after(r); }
  const h = D.hold?.(act); if (h) return hold(act, h);
  return exec([{ t: 'cmd', n: act === 'bksp' ? 'DROP' : act === 'neg' ? 'NEG' : VERB[act] }], act);
}
async function commit() {
  let nodes;
  try { nodes = R.parse(S.line.cmd); } catch (e) { S.msg = [e.message]; beep(); return { act: 'enter', err: e }; }
  S.line = EMPTY;
  return exec(nodes, 'enter', true);
}

/* Runs nodes on the engine. A program under EVAL is shown one word at a time. */
async function exec(nodes, act, quiet) {
  const before = vm.stack, top = before.at(-1)?.o, slow = act === 'eval' && top?.t === 'prog';
  let err = null;
  S.busy = true; S.fast = false;
  try {
    for (const st of R.run(vm, nodes)) {
      if (hist.at(-1).stack !== vm.stack) mark(st.op);
      if (!slow || S.fast) continue;
      S.msg = [st.op.length > 22 ? 'program' : st.op, Object.entries(st.locals).map(([n, o]) => `${n}:${R.format(o)}`).join(' ')];
      chime(); draw(); await wait(st.op === 'EVAL' ? 500 : 760);
    }
  } catch (e) { if (!(e instanceof R.RplError)) { S.busy = false; throw e; } err = e; }
  S.busy = false;
  if (err) { S.msg = err.op ? [`${err.op} Error:`, err.message] : [err.message]; beep(); if (err.message === 'Too Few Arguments') { save.refused++; keep(); } }
  else { S.msg = []; if (!quiet) chime(); }
  const ev = { act, err, ran: slow && R.format(top), args: before.slice(-2).map(e => R.format(e.o)), before };
  return quiet ? ev : after(ev);
}

function after(ev) {
  if (!S.free && S.phase === 'ask') {
    const D = DRILLS[S.drill], r = D.on(ev);
    if (r?.done) { S.phase = 'done'; S.note = r.done; S.line = EMPTY; }
    else {
      S.say = r?.say || (ev.err?.message === 'Invalid Syntax' ? 'That doesn\'t parse. Every « needs its », and → needs a name after it. Nothing is lost: ⌫ takes back one word.' : '');
      if (ev.err || r?.say) S.guide = true;
      if (!S.say && !S.line.cmd && D.next() === 'reset') { S.say = 'That leads somewhere else. No harm done: Reset puts the numbers back.'; S.guide = true; }
    }
    renderStrip();
  }
  draw();
}

/* ---------- held keys: predict first ---------- */
function hold(act, h) {
  const el = keyEl[act]; el.classList.add('held');
  S.hold = { ...h, act, el, buf: '' };
  S.msg = ['HELD.', 'YOU GO FIRST.']; tone(110, .6, .08);
  renderStrip(); draw();
}
function answer(k) {
  const h = S.hold;
  if (h.type === 'pick') return tell('PICK A STACK.');
  if (k in DIGIT) { if (h.buf.length < 12 && (k !== 'dot' || !h.buf.includes('.'))) h.buf += DIGIT[k]; }
  else if (k === 'neg') h.buf = h.buf.startsWith('-') ? h.buf.slice(1) : '-' + h.buf;
  else if (k === 'bksp') h.buf = h.buf.slice(0, -1);
  else if (k === 'on') h.buf = '';
  else if (k === 'enter' && /\d/.test(h.buf)) return release(Number(h.buf));
  else S.msg = ['A NUMBER,', 'THEN ENTER.'];
  draw();
}
function release(guess) {
  const h = S.hold, right = h.type === 'key' ? guess === h.truth() : guess === 0;
  S.hold = null; S.judged = { h, at: Date.now() };                              // the key stays down until Continue
  save.asked++; if (right) save.called++; keep();
  S.verdict = right ? 'As you said.' : h.type === 'key' ? `You said ${fmt(guess)}. ${h.why(guess) || ''}`.trim() : h.options[guess].why;
  S.msg = [right ? 'YES.' : 'NO.', 'CONTINUE WHEN READY.']; S.phase = 'watch'; renderStrip(); draw();
}
// The verdict waits for the visitor. The short guard stops a double tap from skipping it.
async function proceed() {
  if (Date.now() - S.judged.at < 500) return;
  const { h } = S.judged;
  h.el.classList.remove('held'); $('continue')?.parentNode.remove();
  S.phase = 'ask'; S.msg = [];
  if (h.act === 'enter') after(await commit()); else await exec([{ t: 'cmd', n: VERB[h.act] }], h.act);
}
// What the verbs really leave: used for the truth and for the wrong answers alike.
const real = (inputs, src) => R.trial(inputs, src).stack;
const option = (stack, why) => ({ stack, why });

/* ---------- hints ---------- */
function typed(text, act) {                                                    // next key towards typing `text`, then `act`
  const c = S.line.cmd;
  if (!text.startsWith(c)) return 'bksp';
  return c === text ? act : 'd' + text[c.length];
}
function pair(x, y, op) {
  if (!S.line.cmd && endsWith(x, y)) return op;
  return endsWith(x) ? typed(y, op) : typed(x, 'enter');
}
function writeHint(acts) {
  let l = EMPTY; const i = [l, ...acts.map(a => l = edit(l, a))].findIndex(p => p.cmd === S.line.cmd && p.cur === S.line.cur);
  return i < 0 ? 'bksp' : acts[i];
}
// Shortest way home for the by-hand drill. Searched on two pairs at once, 7 3 and 11 2,
// so a route that only works by coincidence is never suggested.
const twin = () => { try { const r = R.trial([11, 2], hist.slice(3).map(h => h.op).join(' ')).stack.map(Number); return r.some(isNaN) ? null : r; } catch { return null; } };
function search() {
  const ops = ['dup', 'swap', 'mul', 'sub'], start = vals(99).map(Number), other = twin();
  if (!other || start.some(isNaN)) return 'reset';
  let q = [[start, other, null]]; const seen = new Set([start + '|' + other]);
  for (let d = 0; d < 8; d++) {
    const nx = [];
    for (const [s, t, first] of q) for (const o of ops) {
      let a, b; try { a = real(s, VERB[o]).map(Number); b = real(t, VERB[o]).map(Number); } catch { continue; }
      if (a.length > 4) continue;
      if (a.length === 1 && a[0] === 40 && b[0] === 117) return first || o;
      const k = a + '|' + b; if (!seen.has(k)) { seen.add(k); nx.push([a, b, first || o]); }
    }
    q = nx;
  }
  return 'reset';
}

/* ---------- the drills ---------- */
const { square: sq, product: pr, byHand } = R.PROGRAMS;
const W1 = ['prog', 'dup', 'mul'], W2 = ['prog', 'arrow', 'a', 'b', 'prog', 'a', 'b', 'add', 'a', 'b', 'sub', 'mul'];
const pxl = s => `<span class="px">${pretty(s)}</span>`;
const DRILLS = [
{ name: 'Add', setup: [], ask: ['Add 3 and 4.', 'There is no equals key, so don\'t hunt for one. Press what feels right. Nothing here can break.'],
  next: () => pair('3', '4', 'add'),
  on(ev) {
    if (ev.err && ev.act === 'add') return { say: vm.stack.length ? `+ needs two numbers and found one, so it refused. Your ${pretty(vals(1)[0])} is safe on level 1. Give it the other, then ask again.` : '+ needs two numbers on the stack and found none. Numbers first.' };
    if (S.line.cmd === '34' || S.line.cmd === '43') return { say: 'That reads as one number. ENTER is how you say a number is finished.' };
    if (ev.act === 'add' && !ev.err) return ev.args.slice().sort().join() === '3,4'
      ? { done: ['7, and nothing left to press.', '3 ENTER 4 +. When + came, both numbers were already waiting, so it had all it needed. An equals key would have had no job.'] }
      : { say: `${pretty(ev.args[0])} + ${pretty(ev.args[1])} is ${pretty(vals(1)[0])}, true enough. I asked for 3 and 4.` };
  } },
{ name: 'Subtract', setup: [], ask: ['Now take 4 from 10.', 'Same grammar: the numbers, then the verb.'],
  next: () => pair('10', '4', 'sub'),
  hold: act => act === 'sub' && endsWith(10, 4) && { type: 'key', q: 'Before I let go of that key: what will level 1 hold?', p: 'Key in your answer, then ENTER. A real 48 wouldn\'t stop you. This one has rules.',
    truth: () => Number(real([10, 4], '-').at(-1)),
    why: g => g === -6 ? 'That\'s 4 − 10.' : g === 14 ? 'That\'s +.' : g === 4 || g === 10 ? 'But − uses up both numbers.' : '' },
  on(ev) {
    if (ev.act !== 'sub') return;
    if (ev.err) return { say: '− wants two numbers waiting. 10, ENTER, 4, then −.' };
    return ev.args.join() === '10,4'
      ? { done: ['6. The older number goes first.', '− takes level 1 away from level 2. The 10 went in first, so the 4 pushed it up to level 2: ten, take away four.'] }
      : { say: ev.args.join() === '4,10' ? 'That was 4 − 10. The number you enter first is the one taken from.' : `That was ${ev.args.map(pretty).join(' − ')}. I asked for 10 − 4.` };
  } },
{ name: 'Swap', setup: [3, 12], noDigits: true, ask: ['Get 12 ÷ 3 out of these.', 'They went in the wrong way round. No digits this time: use the keys under the screen, then ÷.'],
  next: () => is(3, 12) ? 'swap' : is(12, 3) ? 'div' : 'reset',
  on(ev) {
    if (ev.act !== 'div' || ev.err) return;
    if (is(4)) return { done: ['4. You turned them round.', 'SWAP trades levels 1 and 2 and leaves the rest alone. Look left of the 4: I now draw where each number came from. Lines that cross are a SWAP. Lines that meet are two numbers becoming one.'] };
    if (is('.25')) return { say: '.25 is 3 ÷ 12. Correct, and not what I asked. Reset, and turn them round before you divide.' };
  } },
{ name: 'Depth', setup: [8, 5, 2], noDigits: true, ask: ['DROP, then DUP, then +.', 'Three numbers deep now. Press those three, in that order, and watch level 1.'],
  next: () => is(8, 5, 2) ? 'drop' : is(8, 5) ? 'dup' : is(8, 5, 5) ? 'add' : 'reset',
  hold: act => act === 'add' && is(8, 5, 5) && { type: 'pick', q: 'Held. What will + leave behind?', order: [1, 2, 0], options: [
    option(real([8, 5, 5], '+')),
    option(real([8, 5, 5], '+ +'), 'Not everything: + never looks past level 2.'),
    option([...real([8, 5, 5], ''), ...real([5, 5], '+')], 'The 5s don\'t survive: + uses up what it adds.')] },
  on(ev) { if (ev.act === 'add' && is(8, 10)) return { done: ['+ takes exactly two.', 'DROP threw away the 2. DUP copied the 5. + used up both 5s and left 10. Nobody asked the 8, so it waits on level 2 for whatever comes next.'] }; } },
{ name: 'Square', setup: [], ask: ['Square 6, typing 6 only once.', 'One digit key, one time. After that, work with what\'s on the screen.'],
  next: () => S.line.cmd || !vm.stack.length ? typed('6', 'enter') : endsWith(6, 6) ? 'mul' : endsWith(6) ? 'dup' : 'reset',
  on(ev) {
    if (ev.act !== 'mul') return;
    if (ev.err) return { say: '× needs two numbers, and there is one. You need another 6 without typing it.' };
    if (ev.args.join() !== '6,6') return { say: `That was ${ev.args.map(pretty).join(' × ')}. I asked for 6 × 6.` };
    if (!ev.before.at(-1).from.length) return { say: '36 is right, but you typed 6 twice. Reset, and let the machine make the copy.' };
    return { done: ['36. One line forks, then joins.', 'DUP, then ×. Neither key says anything about 6. They would square whatever they found, and that makes them worth writing down.'] };
  } },
{ name: 'Write', setup: [5], guided: true, ask: ['Write those two keys down.', 'Orange key, then « » on the minus key. Then DUP, ×, ENTER. I\'ll light the way.'],
  next: () => is(5) ? writeHint([...W1, 'enter']) : 'reset',
  hold: act => act === 'enter' && is(5) && S.line.cmd === sq && { type: 'pick', q: 'Held. What does ENTER leave on the stack?', order: [1, 0, 2], options: [
    option(['5', sq]), option(real([5], sq + ' EVAL'), 'One key early: that needs EVAL.'), option(real([5], 'DUP'), 'DUP didn\'t run. It was only written.')] },
  on(ev) {
    if (ev.act === 'prog') return { say: 'Feel that? The keys have stopped doing things. Now they write.' };
    if (ev.act === 'enter' && is(5, sq)) return { done: ['There it sits, like a number.', '« DUP × » is an object on level 1. You could DUP it, SWAP it or DROP it. The 5 hasn\'t been touched, because a program does nothing until EVAL runs it.'] };
  } },
{ name: 'Run', setup: [5, sq], noDigits: true, ask: ['Now run it.', 'Your program is on level 1 and the 5 is under it. EVAL takes a program and presses its keys.'],
  next: () => is(5, sq) ? 'eval' : 'reset',
  hold: act => act === 'eval' && is(5, sq) && { type: 'key', q: 'Held. What will level 1 hold when it stops?', p: 'Run the two keys in your head. Answer, then ENTER.',
    truth: () => Number(real([5], sq + ' EVAL').at(-1)), why: g => g === 10 ? 'That\'s DUP +.' : g === 5 ? 'It doesn\'t stop at DUP.' : '' },
  on(ev) { if (ev.ran === sq && is(25)) return { done: ['25, and you pressed one key.', 'EVAL took the program off the stack, then did DUP and × for you. It\'s gone now: running a program uses it up, the way + uses up its numbers.'] }; } },
{ name: 'Any number', setup: [], cards: ['sq'], ask: ['Your number this time.', 'Any number, then ENTER. I kept a copy of your program: tap it to put it on level 1. Then EVAL.'],
  next: () => { const t = vm.stack.at(-1)?.o; return S.line.cmd ? 'enter' : !t ? undefined : t.t === 'num' ? 'card sq' : vm.stack.length > 1 ? 'eval' : 'reset'; },
  on(ev) {
    if (ev.err?.op === 'DUP') return { say: 'The program ran, and DUP found nothing to copy. It needs your number under it first.' };
    if (ev.ran !== sq || ev.err) return;
    return { done: [`${fmt(ev.before.at(-2).o.v)} squared is ${pretty(vals(1)[0])}.`, 'You never told the program what to square. It takes whatever it finds on level 1. That\'s the whole agreement, and it holds for any number you bring.'] };
  } },
{ name: 'By hand', setup: [7, 3], noDigits: true, ask: ['7² − 3², by hand.', '7 and 3 are on the stack. Square one, turn them round, square the other. Mind the order at the end.'],
  next: search,
  on(ev) {
    if (is(40) && ev.act === 'sub') return { done: [`49 − 9 = 40, in ${S.keysUsed} keys.`, 'Every key was one you already knew, but look at the lines cross. The verbs only reach the bottom two levels, so part of the work was just getting at the number underneath.'] };
    if (is(-40)) return { say: '−40. Right size, wrong way round: − takes level 1 from level 2, so the 49 has to be on level 2. Reset, and mind the end.' };
  } },
{ name: 'Names', setup: [7, 3], names: true, guided: true, ask: ['Stop juggling. Name them.', `Write ${pxl(pr)}, then ENTER. Blue key, then 0, is →. The letters are under the screen.`],
  next: () => is(7, 3) ? writeHint([...W2, 'enter']) : is(7, 3, pr) ? 'eval' : 'reset',
  hold: act => act === 'eval' && is(7, 3, pr) && { type: 'key', q: 'Held. a is 7, b is 3. What will it leave?', p: `Read it as keys: ${pxl('a b + a b - ×')}. Answer, then ENTER.`,
    truth: () => Number(real([7, 3], pr + ' EVAL').at(-1)), why: g => ({ 10: 'That\'s only a + b.', 4: 'That\'s only a − b.', 14: 'That\'s the two halves added.', 58: 'That\'s 49 + 9.', 100: 'That\'s 10 × 10.', 16: 'That\'s 4 × 4.' })[g] || '' },
  on(ev) {
    if (ev.act === 'enter' && is(7, 3, pr)) return { say: 'There it is, one object on level 1, with 7 and 3 above it. Press EVAL.' };
    if (ev.ran === pr && is(40)) return { done: ['(10)(4) = 40. The same 40.', '→ a b took both numbers off the stack and named them, so you could ask for each one twice. By hand it was 49 − 9; by name, (7+3)(7−3). That\'s a² − b² = (a+b)(a−b).'] };
  } },
{ name: 'Any pair', setup: [], cards: ['pr'], guided: true, ask: ['Now two numbers of yours.', 'First, ENTER, second, ENTER. Tap the program, then EVAL. I\'ll run your by-hand keys on the same pair as a check.'],
  next: () => { const t = vm.stack.at(-1)?.o; return S.line.cmd ? 'enter' : t?.t === 'prog' ? (vm.stack.length > 2 ? 'eval' : 'reset') : vm.stack.length >= 2 ? 'card pr' : undefined; },
  on(ev) {
    if (ev.err?.op === '→') return { say: '→ a b wanted two numbers and couldn\'t find them, so it refused. What was there is still there.' };
    if (ev.ran !== pr || ev.err) return;
    const [a, b] = ev.before.slice(-3, -1).map(e => e.o.v), x = vals(1)[0], y = real([a, b], byHand).at(-1);
    return { done: [x === y ? `${pretty(x)}, both ways.` : 'Nearly the same.', `(a+b)(a−b) gives ${pretty(x)}. By hand, a² − b² gives ${pretty(y)}. ` + (x === y ? 'I ran both on your numbers just now; neither answer was waiting in a drawer.' : 'The algebra agrees exactly. The machine rounds to 12 digits at each step, and the two routes round in different places.')] };
  } },
];
const FREE = { cards: ['sq', 'pr'] };
const CARD = { sq, pr };

/* ---------- the teacher's strip ---------- */
const picture = st => st.map((v, i) => `<span>${st.length - i}:<em>${pretty(v)}</em></span>`).join('');
function renderStrip() {
  const D = S.free ? FREE : DRILLS[S.drill], h = S.hold;
  const cards = (D.cards || []).map(c => `<button class="copy" data-card="${c}">${pretty(CARD[c])}</button>`).join('');
  let html;
  if (S.free) html = `<h2>The machine is yours.</h2><p>${save.asked ? `You called ${save.called} of ${save.asked}. ` : ''}Every key works, and both programs are here. Or take a drill again:</p><div class="jump">${DRILLS.map((d, i) => `<button data-go="${i}" aria-label="Drill ${i + 1}: ${d.name}">${i + 1}</button>`).join('')}</div><div class="row">${cards}</div>`;
  else if (h) html = `<h2>${h.q}</h2>` + (h.type === 'key' ? `<p>${h.p}</p>` : `<div class="picks">${h.order.map(i => `<button data-pick="${i}">${picture(h.options[i].stack)}</button>`).join('')}</div>`);
  else if (S.phase === 'watch') html = `<h2>${S.verdict}</h2><p>The key is still held. When you\'re ready, I\'ll let it go and you can watch what it does.</p><div class="row"><button class="go" id="continue">Continue</button></div>`;
  else if (S.phase === 'done') html = `<h2>${S.note[0]}</h2><p>${S.verdict ? `<span class="say">${S.verdict}</span> ` : ''}${S.note[1]}</p><div class="row"><button class="go" id="next">${S.drill === DRILLS.length - 1 ? 'End of class' : 'Next drill'}</button></div>`;
  else html = `<h2>${D.ask[0]}</h2><p class="${S.say ? 'say' : ''}">${S.say || D.ask[1]}</p><div class="row">${cards}${D.guided || S.guide ? '' : '<button class="quiet" id="show">Show me</button>'}<button class="quiet" id="reset">Reset</button></div>`;
  if ($('strip').innerHTML !== html) $('strip').innerHTML = html;
  $('pips').innerHTML = DRILLS.map((d, i) => `<li class="${i < save.drill || save.out ? 'on' : ''} ${i === S.drill && !S.free ? 'now' : ''}"><span class="sr">${i + 1}. ${d.name}</span></li>`).join('');
}
function start(i, guide = false) {
  document.querySelectorAll('.held').forEach(e => e.classList.remove('held'));
  Object.assign(S, { drill: i, phase: 'ask', say: '', verdict: '', note: null, guide, free: false, trace: i >= 2 });
  load(DRILLS[i].setup);
  renderStrip(); draw();
}
function dismiss(jump) {
  document.querySelectorAll('.held').forEach(e => e.classList.remove('held'));
  Object.assign(S, { free: true, phase: 'ask', trace: true, say: '' });
  save.out = true; keep(); load([]);
  S.msg = ['CLASS DISMISSED.'];
  renderStrip(); draw(); open();
  if (jump) $('after').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
}

/* ---------- after class ---------- */
let plates = [];
function open() {
  $('after').hidden = false; $('leave').parentNode.hidden = true;
  const n = save.refused;
  $('refused').textContent = n ? `It has refused you ${n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times'} so far, and lost nothing.` : '';
  if (!plates.length) {
    const runs = [[[6], 'DUP ×', 'Squaring: a fork and a join.'], [[7, 3], byHand, '7² − 3² by hand. The crossings are SWAPs.'], [[7, 3], pr + ' EVAL', '(7+3)(7−3) by name. The lines stop at →, and a and b come back when called.']];
    $('plates').innerHTML = runs.map(r => `<figure><canvas role="img" aria-label="${r[2]}"></canvas><figcaption>${r[2]}</figcaption></figure>`).join('');
    plates = [...$('plates').querySelectorAll('canvas')].map((c, i) => {
      let { steps } = R.trial(runs[i][0], runs[i][1]);
      if (i === 2) steps = steps.filter((s, j) => j === 0 || j > 2);              // leave out placing the program and EVAL itself
      return self.plate(c, steps, 9);
    });
  }
  layout();
}

/* ---------- wiring ---------- */
function layout() {
  const room = innerWidth >= 900 ? (innerWidth >= 1140 && innerHeight >= 760 ? 544 : 413) : Math.min(document.documentElement.clientWidth - 20, 460), w = lcd.fit(room - 20);
  document.documentElement.style.setProperty('--lw', w + 'px');
  document.documentElement.style.setProperty('--w', room + 'px');
  if (!$('after').hidden) for (const p of plates) { p.fit($('plates').clientWidth); p.show(true); }
}
document.addEventListener('mousedown', e => { if (e.target.closest('[data-k]')) e.preventDefault(); });
$('stage').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.k) return void press(d.k);
  if (b.id === 'sound') { save.sound = !save.sound; keep(); setSound(); chime(); return; }
  if (S.busy) return;
  if (b.id === 'leave') return dismiss(true);
  if (b.id === 'continue') return void proceed();
  if (S.phase === 'watch') return;
  if (d.pick) return void release(Number(d.pick));
  if (d.go) return start(Number(d.go));
  if (d.card) { S.line = EMPTY; S.msg = []; vm.stack = [...vm.stack, R.entry(vm, R.parse(CARD[d.card])[0])]; mark(''); chime(); return after({ act: 'card' }); }
  if (b.id === 'show') { S.guide = true; renderStrip(); return DRILLS[S.drill].next() === undefined ? tell('ANY NUMBER.', 'YOU CHOOSE.') : draw(); }
  if (b.id === 'reset') return start(S.drill, S.guide);
  if (b.id === 'next') {
    save.drill = Math.max(save.drill, S.drill + 1); keep();
    if (S.drill === DRILLS.length - 1) dismiss(true); else start(S.drill + 1);
  }
});
const setSound = () => { $('sound').textContent = save.sound ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', save.sound); };
$('again').onclick = () => scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
const TYPED = { Enter: 'enter', Backspace: 'bksp', Delete: 'del', Escape: 'on', ' ': 'spc', '.': 'dot', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div' };
document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || scrollY > innerHeight * .6) return;
  if (document.activeElement !== document.body && /^(Enter| )$/.test(e.key)) return;   // let a focused button have it
  const k = /^\d$/.test(e.key) ? 'd' + e.key : TYPED[e.key]; if (!k) return;
  e.preventDefault(); keyEl[k].click();
});
setInterval(() => {
  if (S.busy || S.phase === 'watch' || !(S.line.cmd || S.hold?.type === 'key')) { blink = true; return; }
  if (calm.matches) return;
  blink = !blink; compose(); lcd.show();
}, 530);
addEventListener('resize', layout);

setSound();
if (save.out) dismiss(false); else start(Math.min(save.drill, DRILLS.length - 1));
if (S.drill === 0 && !S.free) tell('GOOD EVENING.', 'SIT. ADD 3 AND 4.');
layout(); lcd.show(true);
self.__test = { S, vals, save };                                               // read by tests/walk.js
}
