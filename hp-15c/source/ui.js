/* ui.js — draws the machine, wires the keys, runs the stack panel. */
(() => {
  'use strict';
  const calc = createCalculator(Dec, KEYMAP);
  const $ = sel => document.querySelector(sel);
  const el = (tag, cls, html = '') => { const n = document.createElement(tag); n.className = cls; n.innerHTML = html; return n; };

  /* ---------- faceplate ---------- */
  const machine = $('#machine');
  machine.querySelector('.name').innerHTML = [...'HEWLETT·PACKARD'].map(c => `<span>${c}</span>`).join('');
  const PITCH_X = 191.7, PITCH_Y = 212.6, X0 = 136, Y0 = 460;      // measured from the photograph
  const plain = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  for (const k of KEYMAP) {
    const label = k.name + (k.f ? `; f: ${plain(k.f)}` : '') + (k.g ? `; g: ${plain(k.g)}` : '');
    machine.insertAdjacentHTML('beforeend', voyagerKey({ ...k, label, attrs:
      `data-key="${k.id}" style="left:calc(var(--u)*${(X0 + k.col * PITCH_X).toFixed(1)});top:calc(var(--u)*${(Y0 + k.row * PITCH_Y).toFixed(1)})"` }));
  }
  const button = id => machine.querySelector(`[data-key="${id}"]`);

  /* ---------- LCD: seven segments of plain layout ---------- */
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg',
    '-': 'g', E: 'adefg', r: 'eg', o: 'cdeg', ' ': '' };
  const lcd = $('#lcd'), cellBox = lcd.querySelector('.cells');
  const cells = Array.from({ length: 14 }, () => {
    const c = el('span', 'cell', [...'abcdefg'].map(s => `<b class="s${s}"></b>`).join('') + '<b class="dp"></b><b class="cm"></b>');
    cellBox.append(c);
    return Object.fromEntries([...c.children].map(b => [b.className.replace(/^s/, ''), b]));
  });
  const render = () => {
    const v = calc.view();
    v.cells.forEach(({ c, p }, i) => {
      for (const s of 'abcdefg') cells[i][s].classList.toggle('on', SEG[c].includes(s));
      cells[i].dp.classList.toggle('on', p !== ''); cells[i].cm.classList.toggle('on', p === ',');
    });
    for (const a of ['f', 'g', 'rad', 'grad']) lcd.querySelector('.a-' + a).classList.toggle('on', v[a]);
    lcd.classList.toggle('blink', v.blink);
    lcd.dataset.text = v.text;
    const lit = [v.f && 'f', v.g && 'g', v.rad && 'RAD', v.grad && 'GRAD'].filter(Boolean).join(' ');
    $('#lcd-text').textContent = v.on ? v.text + (lit ? ` (${lit})` : '') : 'off';
    const cap = $('#caption');
    cap.textContent = v.caption; cap.classList.toggle('on', !!v.caption);
    return v;
  };

  /* ---------- the teaching extra: Stack X-ray ---------- */
  const ROWS = [['t', 'T'], ['z', 'Z'], ['y', 'Y'], ['x', 'X'], ['last', 'LSTx']];
  const live = Object.fromEntries([...document.querySelectorAll('.live div')].map(d => [d.dataset.r, d]));
  const read = () => Object.fromEntries(ROWS.map(([r]) => [r, calc.full(calc.state[r])]));
  const tape = $('#tape');
  let shown = read(), prefix = '', keyed = null;
  const xray = (id, v) => {
    const now = read(), st = calc.state;
    for (const [r] of ROWS) {
      const d = live[r];
      d.lastElementChild.textContent = now[r].replace('-', '−'); d.title = now[r];
      d.classList.toggle('hit', id !== null && now[r] !== shown[r]);
      if (id !== null) setTimeout(() => d.classList.remove('hit'), 450);
    }
    shown = now;
    $('#lift').classList.toggle('off', !st.lift && !st.entry);
    $('#lift').innerHTML = st.entry ? 'Keying a number.' : `Next number typed: <b>${st.lift ? 'pushes the stack up' : 'replaces X'}</b>`;
    if (id === null) return;
    $('#why').textContent = v.note;
    /* one tape row per finished step, with digits gathered into the number they make */
    const name = plain(KEYMAP.find(k => k.id === id).primary);
    if (v.caption) { prefix = ''; return; }
    if (st.entry) { keyed = v.text; prefix = ''; return; }
    if (st.pending || st.shift) { prefix += name + ' '; return; }
    const row = el('tr', '', `<td>${keyed !== null && id !== 'bsp' ? keyed + ' ' : ''}${prefix}${name}</td>`
      + ['x', 'y', 'z', 't'].map(r => `<td>${now[r].replace('-', '−')}</td>`).join(''));
    keyed = null; prefix = '';
    tape.prepend(row);
    while (tape.children.length > 40) tape.lastChild.remove();
  };

  /* ---------- pressing ---------- */
  let audio = null, sound = true, peekTimer = 0;
  const click = () => {
    if (!sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(220, t + .018);
      g.gain.setValueAtTime(.09, t); g.gain.exponentialRampToValueAtTime(.0005, t + .03);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .035);
    } catch { sound = false; }
  };
  const press = id => {
    click();
    calc.press(id);
    xray(id, render());
    clearTimeout(peekTimer);
    if (calc.state.peek) peekTimer = setTimeout(() => { calc.endPeek(); render(); }, 1600);
  };
  machine.addEventListener('click', e => {
    const b = e.target.closest('.vk');
    if (b) press(b.dataset.key);
  });
  const flash = id => { const b = button(id); b.classList.add('is-down'); setTimeout(() => b.classList.remove('is-down'), 130); return b; };

  /* a real keyboard works too */
  const TYPED = { '.': 'dot', ',': 'dot', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', Enter: 'enter', Backspace: 'bsp', e: 'eex', f: 'f', g: 'g', s: 'sto', r: 'rcl' };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('.aside')) return;
    const id = /^\d$/.test(e.key) ? e.key : TYPED[e.key];
    if (!id) return;
    e.preventDefault();
    if (!e.repeat || id === 'bsp') { flash(id); press(id); }
  });

  /* ---------- lessons: played on the real keys above ---------- */
  const LESSONS = [
    ['3 + 4', '3 enter 4 add'],
    ['T replicates: 1 2 3 4 + + + +', '1 enter 2 enter 3 enter 4 add add add add'],
    ['√(3² + 4²)', '3 g sqrt 4 g sqrt add sqrt'],
    ['LSTx rescues a slip', '5 enter 3 sub g enter add'],
    ['Lift on, lift off', '7 enter 8 bsp bsp 9 add 1'],
    ['Mean of 2, 4, 6', 'f gsb 2 sum 4 sum 6 sum g 0'],
  ];
  const pick = $('#lesson'), play = $('#play');
  LESSONS.forEach(([name], i) => pick.add(new Option(name, i)));
  let timer = 0;
  const stop = () => { clearTimeout(timer); timer = 0; play.textContent = 'Play on the keys'; };
  play.addEventListener('click', () => {
    if (timer) return stop();
    const seq = LESSONS[pick.value][1].split(' ');
    play.textContent = 'Stop';
    const step = () => { flash(seq.shift()).click(); timer = seq.length ? setTimeout(step, 900) : 0; if (!timer) stop(); };
    if (!calc.state.on) press('on');
    if (calc.state.error !== null) press('bsp');
    step();
  });
  $('#sound').addEventListener('click', e => { sound = !sound; e.target.textContent = sound ? 'Key click: on' : 'Key click: off'; });
  $('#wide').addEventListener('click', e => {
    const on = $('.layout').classList.toggle('wide');
    e.target.textContent = on ? 'Show whole machine' : 'Fill width';
    scrollTo(0, 0);
  });

  xray(null, render());
})();
