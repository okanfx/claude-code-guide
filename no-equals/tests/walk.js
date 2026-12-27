// node no-equals/tests/walk.js [shotDir] [WxH]
// Plays the whole class by taps, wrong answers included, and checks layout at every stop.
const { chromium } = require('playwright');
const path = require('path'), http = require('http'), fs = require('fs');
const root = path.join(__dirname, '..'), out = process.argv[2] === '-' ? '' : process.argv[2];
const [W, H] = (process.argv[3] || '390x664').split('x').map(Number);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || '' }); r.end(d); }); }).listen(0);
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined;
  const b = await chromium.launch({ proxy });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: W < 900 ? 3 : 2, hasTouch: true, isMobile: W < 900, ignoreHTTPSErrors: true });
  const p = await ctx.newPage(), errs = [], bad = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/favicon/.test(m.location().url) && errs.push(m.text()));
  await p.goto(`http://localhost:${srv.address().port}/`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
  const fonts = await p.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family));
  let n = 0, lowest = 0; const tops = new Set();
  const audit = async where => {
    await p.waitForTimeout(300);
    if (out) await p.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-${where.replace(/ /g, '-')}.png` });
    const r = await p.evaluate(() => {
      const vis = e => e.offsetParent, kids = [...document.querySelectorAll('#strip button,#strip h2,#strip p')], keys = document.querySelector('#keys').getBoundingClientRect(), y = scrollY;
      const box = [...document.querySelectorAll('#stage button')].filter(vis).map(e => [e.dataset.k || e.textContent, e.getBoundingClientRect()]);
      const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      return { side: document.documentElement.scrollWidth - innerWidth, keysTop: Math.round(keys.top + y), bottom: Math.round(keys.bottom + y),
        overlap: box.flatMap(([n, r], i) => box.slice(i + 1).filter(([, s]) => hit(r, s)).map(([m]) => n + '/' + m)),
        spill: innerWidth < 900 && kids.some(k => k.getBoundingClientRect().bottom > keys.top + 1),
        small: box.filter(([, r]) => r.height < 43.5 || r.width < 27.5).map(b => b[0]), wide: kids.filter(k => k.scrollWidth > k.clientWidth + 1).map(k => k.textContent) };
    });
    lowest = Math.max(lowest, r.bottom); tops.add(r.keysTop);
    if (r.side > 0 || r.spill || r.overlap.length || r.small.length || r.wide.length) bad.push([where, r]);
  };
  const tap = async (...ks) => { for (const k of ks) { await p.tap(`[data-k="${k}"]`); await p.waitForTimeout(40); await p.waitForFunction(() => !__test.S.busy); } };
  const settle = () => p.waitForFunction(() => !__test.S.busy && __test.S.phase !== 'watch');
  const expect = async (want, where) => { await settle(); const s = await p.evaluate(() => __test.vals(99)); if (JSON.stringify(s) !== JSON.stringify(want)) bad.push([where, 'got', s, 'wanted', want]); };
  const done = async where => { await settle(); if (await p.evaluate(() => __test.S.phase) !== 'done') bad.push([where, 'not finished']); await audit(where + ' done'); };
  // The verdict must stay until it is dismissed, and a double tap must not skip it.
  let judged = 0;
  const go = async () => {
    const read = () => p.evaluate(() => [__test.S.phase, document.querySelector('#strip h2').textContent, !!document.querySelector('.held')].join('|'));
    const was = await read(); await p.tap('#continue'); await p.waitForTimeout(judged++ ? 700 : 4000);
    if (!was.startsWith('watch|') || !was.endsWith('true') || await read() !== was) bad.push(['verdict', was, await read()]);
    await audit('verdict ' + judged); await p.tap('#continue'); await p.waitForTimeout(100);
  };
  const next = async () => { await p.tap('#next'); await p.waitForTimeout(200); };
  const pick = async i => { await p.tap(`[data-pick="${i}"]`); await go(); };
  const answer = async (...ks) => { for (const k of [...ks, 'enter']) await p.tap(`[data-k="${k}"]`); await go(); };
  const lit = () => p.evaluate(() => document.querySelector('[data-k].lit')?.dataset.k);

  await audit('open');
  await tap('d3', 'add'); await expect(['3'], '1 refusal keeps the 3'); await audit('1 refused');
  await tap('d4', 'add'); await expect(['7'], '1'); await done('1'); await next();
  await tap('d1', 'd0', 'enter', 'd4', 'sub'); await audit('2 held'); await answer('neg', 'd6'); await expect(['6'], '2'); await done('2'); await next();
  await tap('d5', 'div'); await expect(['.25'], '3 wrong, digit refused'); await audit('3 wrong');
  await p.tap('#reset'); await tap('swap', 'div'); await expect(['4'], '3'); await done('3'); await next();
  await tap('drop', 'dup', 'add'); await audit('4 held'); await pick(1); await expect(['8', '10'], '4'); await done('4'); await next();
  await tap('d6', 'enter', 'dup', 'mul'); await expect(['36'], '5'); await done('5'); await next();
  await audit('6 ask'); await tap('or', 'sub'); await audit('6 writing'); await tap('dup', 'mul', 'enter'); await audit('6 held'); await pick(1); await expect(['5', '« DUP × »'], '6'); await done('6'); await next();
  await tap('eval'); await answer('d2', 'd5'); await p.waitForTimeout(1500); await audit('7 running'); await expect(['25'], '7'); await done('7'); await next();
  await audit('8 ask'); await tap('d1', 'dot', 'd5', 'enter'); await p.tap('[data-card=sq]'); await tap('eval'); await expect(['2.25'], '8'); await done('8'); await next();
  await audit('9 ask'); await p.tap('#show');                                   // then follow the machine's own hints
  const route = []; for (let i = 0; i < 12; i++) { const k = await lit(); if (!k) break; route.push(k); await tap(k); }
  await expect(['40'], '9'); await done('9'); await next();
  await audit('10 ask'); await tap('or', 'sub', 'dup'); if (await lit() !== 'bksp') bad.push(['10', 'wrong word should light ⌫']); await audit('10 wrong word');
  const typed = []; for (let i = 0; i < 30; i++) { const k = await lit(); if (!k) break; typed.push(k); await tap(k); if (i === 12) await audit('10 writing'); if (await p.evaluate(() => !!__test.S.hold)) break; }
  await audit('10 held'); await answer('d5', 'd8'); await p.waitForTimeout(4600); await audit('10 running'); await expect(['40'], '10'); await done('10'); await next();
  await audit('11 ask'); await tap('d9', 'enter', 'd4', 'enter'); await p.tap('[data-card=pr]'); await p.tap('[data-k=eval]'); await p.waitForTimeout(100); await p.tap('[data-k=d1]'); await expect(['65'], '11'); await done('11');
  const ledger = await p.evaluate(() => ({ ...__test.save }));
  await next(); await p.waitForTimeout(1200); await audit('after');
  if (out) await p.screenshot({ path: `${out}/99-full.png`, fullPage: true });
  await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await audit('free');
  await p.reload(); await p.waitForTimeout(500); if (!await p.evaluate(() => __test.S.free)) bad.push(['reload', 'lost its place']);
  console.log('fonts:', [...new Set(fonts)].join(', '), '| ledger:', JSON.stringify(ledger));
  console.log('hint route for 7² − 3²:', route.join(' '), '\nhint route for program 2:', typed.join(' '));
  console.log('keypad top moved between', [...tops].sort((a, b) => a - b).join(', '), '| lowest key edge', lowest, 'of', H);
  console.log('page errors:', errs.length ? errs : 'none'); console.log('problems:', bad.length ? JSON.stringify(bad, null, 1) : 'none');
  await b.close(); srv.close(); process.exitCode = bad.length || errs.length ? 1 : 0;
})();
