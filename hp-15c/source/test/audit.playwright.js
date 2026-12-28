/* Opens the built single file and presses its on-screen keys. Run: node test/audit.playwright.js (needs playwright) */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const FILE = path.resolve(__dirname, '../../hp-15c.html');
const NAME = { ENTER: 'enter', '+': 'add', '−': 'sub', '×': 'mul', '÷': 'div', 'Σ+': 'sum', 'yˣ': 'pow', '√x': 'sqrt', SIN: 'sin', f: 'f', g: 'g', '.': 'dot' };
const PROOF = [
  ['FIX 4', '3 ENTER 4 +', '7.0000'], ['FIX 4', '0 . 1 ENTER 0 . 2 +', '0.3000'], ['FIX 4', '3 0 SIN', '0.5000'],
  ['FIX 4', '2 ENTER 3 yˣ', '8.0000'], ['FIX 4', '5 ENTER 3 − g ENTER', '3.0000'], ['FIX 4', '2 Σ+ 4 Σ+ 6 Σ+ g 0', '4.0000'],
  ['FIX 9', '1 ENTER 3 ÷', '0.333333333'], ['FIX 9', '2 ENTER 3 ÷', '0.666666667'], ['FIX 9', '2 √x', '1.414213562'],
  ['FIX 4', '1 ENTER 2 ENTER 3 ENTER 4 + +', '9.0000'], ['FIX 4', '1 ENTER 2 ENTER 3 ENTER 4 + + + +', '11.0000'],
];
(async () => {
  const browser = await chromium.launch(); let bad = 0;
  const say = (ok, msg) => { if (!ok) bad++; console.log((ok ? 'ok    ' : 'FAIL  ') + msg); };
  const requests = [];
  const open = async opt => {
    const ctx = await browser.newContext(opt), p = await ctx.newPage();
    p.on('request', r => { if (!/^(file|data):/.test(r.url())) requests.push(r.url()); }); p.on('pageerror', e => say(false, 'page error ' + e));
    await p.goto('file://' + FILE); return p;
  };
  /* read the LCD the way an eye does: from the lit segments, not from any text */
  const lcd = p => p.evaluate(() => {
    const T = { abcdef: '0', bc: '1', abdeg: '2', abcdg: '3', bcfg: '4', acdfg: '5', acdefg: '6', abc: '7', abcdefg: '8', abcdfg: '9', g: '-', adefg: 'E', eg: 'r', cdeg: 'o', '': ' ' };
    return [...document.querySelectorAll('.cell')].map(c => {
      const on = s => getComputedStyle(c.querySelector('.' + s)).visibility === 'visible';
      return T[[...'abcdefg'].filter(s => on('s' + s)).join('')] + (on('cm') ? ',' : on('dp') ? '.' : '');
    }).join('').trim();
  });
  await Promise.all(PROOF.map(async ([mode, seq, want]) => {
    const p = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    for (const k of ['f', '7', mode.slice(-1), ...seq.split(' ')]) await p.locator(`[data-key="${NAME[k] || k}"]`).tap();
    const got = await lcd(p); say(got === want, `${mode}: ${seq} → ${got}`); await p.context().close();
  }));
  await Promise.all([[844, 390], [667, 375], [915, 412], [1024, 768], [1440, 900], [1920, 1080], [2560, 1080], [390, 844], [768, 1024]].map(async ([w, h]) => {
    const p = await open({ viewport: { width: w, height: h } });
    const r = await p.evaluate(() => {
      const m = document.querySelector('#machine').getBoundingClientRect();
      const keys = [...document.querySelectorAll('.vk')].map(b => {
        const r = b.getBoundingClientRect(), a = getComputedStyle(b, '::after'), x = r.x + r.width / 2, y = r.y + r.height / 2;
        return { id: b.dataset.key, seen: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, hit: document.elementFromPoint(x, y)?.closest('.vk') === b, w: parseFloat(a.width), h: parseFloat(a.height) };
      });
      return { mw: m.width, mh: m.height, n: keys.length, bad: keys.filter(k => !k.seen || !k.hit).map(k => k.id), tw: Math.min(...keys.map(k => k.w)), th: Math.min(...keys.map(k => k.h)), over: document.documentElement.scrollWidth > innerWidth, rot: getComputedStyle(document.querySelector('.rotate')).display !== 'none' };
    });
    say(r.n === 39 && !r.bad.length && !r.over && Math.abs(r.mw / r.mh - 2145 / 1312) < .003 && r.rot === (h > w),
      `${w}x${h}: machine ${r.mw.toFixed(0)}x${r.mh.toFixed(0)}, ratio ${(r.mw / r.mh).toFixed(3)}, ${r.n} keys all visible and tappable, smallest target ${r.tw.toFixed(0)}x${r.th.toFixed(0)}px${r.rot ? ', rotate note shown' : ''}${r.bad.length ? ' BAD ' + r.bad : ''}`);
    await p.context().close();
  }));
  // every legend announces or acts; stack and glass untouched by an announcement
  const pressOn = p => id => p.locator(`[data-key="${id}"]`).click();
  const said = (await Promise.all(['', 'f', 'g'].flatMap(sh => [0, 1].map(async half => {
    const p = await open({ viewport: { width: 1100, height: 800 } }), press = pressOn(p), said = [];
    const ids = (await p.$$eval('.vk', b => b.map(x => x.dataset.key))).filter((id, i) => i % 2 === half && !['f', 'g', 'on'].includes(id));
    const snap = () => p.$$eval('.live dd', d => d.map(x => x.textContent).join('|'));
    for (const id of ids) {
      await p.reload(); for (const k of ['1', 'enter', '2', 'enter', '3', 'enter', '4']) await press(k);
      const before = await snap(), glass = await lcd(p);
      if (sh) await press(sh); await press(id);
      const cap = await p.textContent('#caption');
      if (!cap) continue;
      said.push(cap.replace('Not in this clone: ', ''));
      if (await snap() !== before || await lcd(p) !== glass) say(false, 'announcement moved the stack: ' + cap);
    }
    await p.context().close(); return said;
  })))).flat();
  {
    const p = await open({ viewport: { width: 1100, height: 800 } }), press = pressOn(p);
    say(said.length === 33, `${said.length} announcements, stack and display untouched by each: ${said.join(' · ')}`);
    await p.reload(); await press('f'); say(await p.$eval('.a-f', e => getComputedStyle(e).visibility) === 'visible', 'f annunciator lit');
    await press('g'); say(await p.$eval('.a-g', e => getComputedStyle(e).visibility) === 'visible', 'g annunciator lit'); await press('8'); say(await p.$eval('.a-rad', e => getComputedStyle(e).visibility) === 'visible', 'RAD lit');
    await press('g'); await press('9'); say(await p.$eval('.a-grad', e => getComputedStyle(e).visibility) === 'visible', 'GRAD lit');
    await p.reload(); await press('5'); await press('enter'); await press('0'); await press('div'); say(await lcd(p) === 'Error 0', 'Error 0 on the glass');
    await p.reload(); await p.keyboard.type('12.5'); await p.keyboard.press('Enter'); await p.keyboard.type('2*'); say(await lcd(p) === '25.0000', 'typing on a keyboard works');
    await p.reload(); await p.selectOption('#lesson', '1'); await p.click('#play'); await p.waitForFunction(() => document.querySelector('#play').textContent.startsWith('Play'), null, { timeout: 20000 }); say(await lcd(p) === '11.0000', 'lesson "T replicates" plays to 11.0000');
    await p.setViewportSize({ width: 844, height: 390 }); await p.click('#wide'); const w = await p.$eval('#machine', m => m.getBoundingClientRect().width); say(w > 820, `"Fill width" at 844x390 gives a ${w.toFixed(0)}px machine`);
  }
  const src = fs.readFileSync(FILE, 'utf8');
  say(!requests.length, 'no network requests'); say(!/<img|<svg|<canvas|https?:\/\/|collector/i.test(src), 'no image, svg, canvas, web address or Collector\'s Edition text in the file');
  const engine = fs.readFileSync(path.resolve(__dirname, '../decimal.js'), 'utf8') + fs.readFileSync(path.resolve(__dirname, '../calculator.js'), 'utf8');
  say(!/parseFloat|toFixed|toPrecision|Math\.(sin|cos|tan|exp|log|sqrt|pow|random|PI|E|a\w+h?\()/.test(engine.replace(/Math\.abs/g, '')), 'no floating-point math functions in the engine');
  await browser.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})();
