// node no-equals/tests/monkey.js   Random presses in every drill and in free play. Looks for script errors and stuck states.
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch(), errs = [];
  await Promise.all([0, 1, 2, 3].map(async w => {
    const p = await b.newPage({ viewport: { width: 390, height: 664 }, reducedMotion: 'reduce' });
    p.on('pageerror', e => errs.push(e.message));
    await p.route(/googleapis|gstatic/, r => r.abort());
    await p.goto('file://' + path.join(__dirname, '../index.html'), { waitUntil: 'domcontentloaded' });
    const r = await p.evaluate(async w => {
      const { S, vals } = __test, zz = ms => new Promise(r => setTimeout(r, ms)), seen = new Set(); let n = 0;
      document.querySelector('#leave').click();
      const until = Date.now() + 25000; let i = w * 3;
      while (Date.now() < until) {
        document.querySelector(`[data-go="${i % 11}"]`)?.click(); i++;
        for (let k = 0; k < 90; k++) {
          const all = [...document.querySelectorAll('#stage button')].filter(e => e.id !== 'sound' && e.id !== 'leave' && !e.dataset.go);
          const lit = document.querySelector('[data-k].lit');
          (lit && Math.random() < .55 ? lit : all[Math.random() * all.length | 0]).click(); n++;
          await zz(S.phase === 'watch' ? 80 : 1);
          if (vals(99).some(v => /NaN|undefined|Infinity/.test(v))) return { bad: vals(99), drill: S.drill };
          seen.add((S.free ? 'free' : S.drill) + ':' + S.phase + (S.hold ? ':held' : ''));
        }
        S.fast = true; for (let t = 0; S.busy && t < 60; t++) await zz(50);
        if (S.busy) return { stuck: S.drill };
        S.free = true; S.hold = null; S.phase = 'ask'; document.querySelector('[data-k=on]').click();
        document.querySelector('#reset')?.click(); if (!document.querySelector('[data-go]')) { localStorage.clear(); location.hash = ''; S.drill = 10; S.phase = 'done'; document.querySelector('#strip').innerHTML = '<button id="next"></button>'; document.querySelector('#next').click(); }
        await zz(20);
      }
      return { n, states: [...seen].length };
    }, w);
    console.log(JSON.stringify(r)); if (r.bad || r.stuck !== undefined) errs.push(JSON.stringify(r));
  }));
  console.log('script errors:', errs.length ? [...new Set(errs)] : 'none'); await b.close(); process.exitCode = errs.length ? 1 : 0;
})();
